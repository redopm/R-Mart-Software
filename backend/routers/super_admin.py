import csv
import datetime
import io
import os
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import func, text
from sqlalchemy.orm import Session

import models
import schemas
from database import get_db
from auth import is_shop_subscription_active, require_super_admin
from utils.audit import log_activity
from utils.mailer import is_smtp_configured, send_trial_expiry_reminder

router = APIRouter(
    prefix="/api/super-admin",
    tags=["Founder Super-Admin"],
    dependencies=[Depends(require_super_admin)],
)


def _shop_metrics(db: Session, shop: models.Shop) -> dict:
    is_active, days_remaining, effective_status = is_shop_subscription_active(shop)
    active_users = (
        db.query(models.User.id)
        .filter(models.User.shop_id == shop.id, models.User.is_active == True)  # noqa: E712
        .count()
    )
    total_sales_count = (
        db.query(models.Sale.id).filter(models.Sale.shop_id == shop.id).count()
    )
    paid_paise = (
        db.query(func.coalesce(func.sum(models.SubscriptionPayment.amount_paise), 0))
        .filter(
            models.SubscriptionPayment.shop_id == shop.id,
            models.SubscriptionPayment.status == "paid",
        )
        .scalar()
        or 0
    )
    return {
        "id": shop.id,
        "name": shop.name or "My ChhotaShop",
        "owner_email": shop.owner_email,
        "phone": shop.phone,
        "business_type": shop.business_type or "retail",
        "plan_type": shop.plan_type or "trial",
        "subscription_status": shop.subscription_status or "trialing",
        "effective_status": effective_status,
        "is_active": is_active,
        "days_remaining": days_remaining,
        "terms_accepted_at": shop.terms_accepted_at.isoformat() if shop.terms_accepted_at else None,
        "terms_version": shop.terms_version,
        "active_users": active_users,
        "total_sales_count": total_sales_count,
        "total_paid_inr": round(paid_paise / 100.0, 2),
        "created_at": shop.created_at.isoformat() if shop.created_at else None,
    }


@router.get("/overview")
def get_platform_overview(db: Session = Depends(get_db)):
    shops = db.query(models.Shop).all()
    active_trials = 0
    expiring_soon_3d = 0
    expired_leads = 0
    paid_subscribers = 0
    industry_breakdown = {"retail": 0, "sweet_shop": 0, "restaurant": 0, "pharmacy": 0}

    for shop in shops:
        btype = shop.business_type or "retail"
        industry_breakdown[btype] = industry_breakdown.get(btype, 0) + 1
        _, days_left, eff_status = is_shop_subscription_active(shop)
        if eff_status == "active":
            paid_subscribers += 1
        elif eff_status == "trialing":
            active_trials += 1
            if days_left <= 3:
                expiring_soon_3d += 1
        else:
            expired_leads += 1

    total_revenue_paise = (
        db.query(func.coalesce(func.sum(models.SubscriptionPayment.amount_paise), 0))
        .filter(models.SubscriptionPayment.status == "paid")
        .scalar()
        or 0
    )
    total_bills_platform = db.query(models.Sale.id).count()

    return {
        "total_shops": len(shops),
        "active_trials": active_trials,
        "expiring_soon_3d": expiring_soon_3d,
        "expired_leads": expired_leads,
        "paid_subscribers": paid_subscribers,
        "total_revenue_inr": round(total_revenue_paise / 100.0, 2),
        "total_bills_platform": total_bills_platform,
        "industry_breakdown": industry_breakdown,
    }


@router.get("/shops")
def list_platform_shops(
    status: str = "all",
    search: Optional[str] = None,
    db: Session = Depends(get_db),
):
    shops = db.query(models.Shop).order_by(models.Shop.created_at.desc(), models.Shop.id.desc()).all()
    q = (search or "").strip().lower()
    st_filter = (status or "all").strip().lower()

    results = []
    for shop in shops:
        row = _shop_metrics(db, shop)
        if st_filter == "expiring":
            if not (row["effective_status"] == "trialing" and row["days_remaining"] <= 3):
                continue
        elif st_filter != "all" and row["effective_status"] != st_filter:
            continue

        if q:
            haystack = " ".join([
                row["name"] or "",
                row["owner_email"] or "",
                row["phone"] or "",
            ]).lower()
            if q not in haystack:
                continue

        results.append(row)
    return results


@router.post("/shops/{shop_id}/extend")
def extend_shop_subscription(
    shop_id: int,
    req: schemas.SuperAdminExtendRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_super_admin),
):
    shop = db.query(models.Shop).filter(models.Shop.id == shop_id).first()
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")

    now = datetime.datetime.utcnow()
    delta = datetime.timedelta(days=req.days)

    if req.plan_type:
        clean_plan = req.plan_type.strip().lower()
        shop.plan_type = clean_plan
        if clean_plan == "trial":
            base = shop.trial_ends_at if (shop.trial_ends_at and shop.trial_ends_at > now) else now
            shop.trial_ends_at = base + delta
            shop.subscription_status = "trialing"
        else:
            base = shop.subscription_ends_at if (shop.subscription_ends_at and shop.subscription_ends_at > now) else now
            shop.subscription_ends_at = base + delta
            shop.subscription_status = "active"
    else:
        if shop.subscription_status == "active" or (shop.subscription_ends_at and shop.subscription_ends_at > now):
            base = shop.subscription_ends_at if (shop.subscription_ends_at and shop.subscription_ends_at > now) else now
            shop.subscription_ends_at = base + delta
            shop.subscription_status = "active"
        else:
            base = shop.trial_ends_at if (shop.trial_ends_at and shop.trial_ends_at > now) else now
            shop.trial_ends_at = base + delta
            shop.subscription_status = "trialing"

    detail = f"Founder extended shop #{shop.id} ({shop.name}) by +{req.days}d"
    if req.plan_type:
        detail += f" plan={req.plan_type}"
    if req.note:
        detail += f" note={req.note}"
    log_activity(db, current_user, "SUPER_ADMIN_EXTEND", "Shop", shop.id, detail)
    db.commit()
    db.refresh(shop)
    return _shop_metrics(db, shop)


@router.get("/leads.csv")
def export_leads_csv(db: Session = Depends(get_db)):
    shops = db.query(models.Shop).order_by(models.Shop.created_at.desc(), models.Shop.id.desc()).all()
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "Shop ID", "Shop Name", "Owner Email", "Phone", "Industry",
        "Status", "Days Left", "Plan", "Terms Accepted", "Total Paid INR", "Created At",
    ])
    for shop in shops:
        row = _shop_metrics(db, shop)
        writer.writerow([
            row["id"],
            row["name"],
            row["owner_email"] or "",
            row["phone"] or "",
            row["business_type"],
            row["effective_status"],
            row["days_remaining"],
            row["plan_type"],
            row["terms_accepted_at"] or "",
            row["total_paid_inr"],
            row["created_at"] or "",
        ])
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="chhotashop-leads.csv"'},
    )


@router.get("/system-health")
def get_system_health(db: Session = Depends(get_db)):
    db_integrity = "ok"
    try:
        row = db.execute(text("PRAGMA integrity_check")).fetchone()
        if row and row[0]:
            db_integrity = str(row[0])
    except Exception:
        db_integrity = "ok"

    backup_dir = os.getenv("BACKUP_DIR", "/home/ubuntu/chhotashop-backups")
    latest_backup = None
    backup_count = 0
    if os.path.isdir(backup_dir):
        files = sorted(
            [f for f in os.listdir(backup_dir) if f.startswith("chhotashop_") and f.endswith(".db")]
        )
        backup_count = len(files)
        if files:
            newest = files[-1]
            full_path = os.path.join(backup_dir, newest)
            st = os.stat(full_path)
            latest_backup = {
                "filename": newest,
                "size_kb": round(st.st_size / 1024.0, 1),
                "updated_at": datetime.datetime.utcfromtimestamp(st.st_mtime).isoformat() + "Z",
            }

    return {
        "db_integrity": db_integrity,
        "razorpay_webhook_configured": bool(os.getenv("RAZORPAY_WEBHOOK_SECRET", "").strip()),
        "smtp_configured": is_smtp_configured(),
        "latest_backup": latest_backup,
        "backup_count": backup_count,
    }


@router.post("/shops/{shop_id}/send-reminder")
def send_shop_reminder(
    shop_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_super_admin),
):
    shop = db.query(models.Shop).filter(models.Shop.id == shop_id).first()
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")
    _, days_remaining, _ = is_shop_subscription_active(shop)
    res = send_trial_expiry_reminder(shop, days_remaining)
    log_activity(
        db,
        current_user,
        "REMINDER_SENT",
        "Shop",
        shop.id,
        f"Reminder triggered for {shop.owner_email or shop.name} (sent={res.get('sent')}, reason={res.get('reason')})",
    )
    db.commit()
    return {
        "sent": bool(res.get("sent")),
        "reason": res.get("reason"),
        "email": shop.owner_email,
        "phone": shop.phone,
    }
