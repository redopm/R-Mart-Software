import datetime
import json
import os
from fastapi import APIRouter, Body, Depends, HTTPException, Response
from fastapi.security import HTTPAuthorizationCredentials
from firebase_admin import auth as firebase_auth
from sqlalchemy.orm import Session, joinedload
import models
import schemas
from database import get_db
from auth import get_current_user, require_admin, is_shop_subscription_active, is_super_admin_email, security
from utils.audit import log_activity
from utils.mailer import send_welcome_email

router = APIRouter(prefix="/api/shop", tags=["Shop Profile"])

VALID_BUSINESS_TYPES = {"retail", "sweet_shop", "restaurant", "pharmacy"}


def _seed_default_tables_if_empty(db: Session, shop_id: int) -> None:
    has_tables = db.query(models.RestaurantTable.id).filter(models.RestaurantTable.shop_id == shop_id).first()
    if has_tables:
        return
    for idx in range(1, 7):
        db.add(
            models.RestaurantTable(
                shop_id=shop_id,
                name=f"T{idx}",
                area="Main Hall",
                capacity=4,
                status="available",
                order_type="dine_in",
                active_items_json="[]",
                kot_history_json="[]",
            )
        )


def _build_shop_profile_response(shop: models.Shop, current_user: models.User) -> schemas.ShopProfileResponse:
    is_active, days_remaining, effective_status = is_shop_subscription_active(shop)
    yearly_paise = int(os.getenv("YEARLY_PLAN_AMOUNT_PAISE", "299900"))
    razorpay_configured = bool(
        os.getenv("RAZORPAY_KEY_ID", "").strip() and os.getenv("RAZORPAY_KEY_SECRET", "").strip()
    )

    return schemas.ShopProfileResponse(
        id=shop.id,
        name=shop.name or "My ChhotaShop",
        owner_email=shop.owner_email or current_user.username,
        phone=shop.phone,
        address=shop.address,
        gstin=shop.gstin,
        fssai=shop.fssai,
        cin=shop.cin,
        upi_id=shop.upi_id,
        upi_merchant_name=shop.upi_merchant_name or shop.name,
        default_gst_rate=shop.default_gst_rate if shop.default_gst_rate is not None else 5.0,
        invoice_prefix=shop.invoice_prefix or "INV",
        receipt_footer=shop.receipt_footer or "*** THANK YOU VISIT AGAIN ***",
        enable_token_slip=bool(shop.enable_token_slip),
        token_counter_label=shop.token_counter_label or "COUNTER / DELIVERY COPY",
        business_type=(shop.business_type if getattr(shop, "business_type", None) in VALID_BUSINESS_TYPES else "retail"),
        plan_type=shop.plan_type or "trial",
        subscription_status=shop.subscription_status or "trialing",
        effective_status=effective_status,
        is_active=is_active,
        days_remaining=days_remaining,
        trial_ends_at=shop.trial_ends_at,
        subscription_ends_at=shop.subscription_ends_at,
        terms_accepted_at=getattr(shop, "terms_accepted_at", None),
        terms_version=getattr(shop, "terms_version", None),
        phone_verified_at=getattr(shop, "phone_verified_at", None),
        welcome_email_sent_at=getattr(shop, "welcome_email_sent_at", None),
        is_super_admin=is_super_admin_email(current_user.username),
        yearly_price_inr=yearly_paise // 100,
        razorpay_configured=razorpay_configured,
        user_email=current_user.username,
        user_role=current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role),
    )


@router.get("/profile", response_model=schemas.ShopProfileResponse)
def get_shop_profile(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    shop = db.query(models.Shop).filter(models.Shop.id == current_user.shop_id).first()
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")
    return _build_shop_profile_response(shop, current_user)


@router.put("/profile", response_model=schemas.ShopProfileResponse)
def update_shop_profile(
    payload: schemas.ShopProfileUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    shop = db.query(models.Shop).filter(models.Shop.id == current_user.shop_id).first()
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")

    shop.name = payload.name.strip() or shop.name
    shop.phone = payload.phone
    shop.address = payload.address
    shop.gstin = payload.gstin
    shop.fssai = payload.fssai
    shop.cin = payload.cin
    shop.upi_id = payload.upi_id
    shop.upi_merchant_name = payload.upi_merchant_name or shop.name
    shop.default_gst_rate = payload.default_gst_rate
    shop.invoice_prefix = (payload.invoice_prefix or "INV").strip().upper()[:8] or "INV"
    shop.receipt_footer = payload.receipt_footer
    shop.enable_token_slip = bool(payload.enable_token_slip)
    shop.token_counter_label = (payload.token_counter_label or "COUNTER / DELIVERY COPY").strip()[:40] or "COUNTER / DELIVERY COPY"
    clean_btype = (payload.business_type or "retail").strip().lower()
    if clean_btype not in VALID_BUSINESS_TYPES:
        clean_btype = "retail"
    shop.business_type = clean_btype
    if payload.terms_accepted and not shop.terms_accepted_at:
        shop.terms_accepted_at = datetime.datetime.utcnow()
        shop.terms_version = (payload.terms_version or "2026-12")[:24]
    if clean_btype == "restaurant":
        _seed_default_tables_if_empty(db, shop.id)

    db.commit()
    db.refresh(shop)
    return _build_shop_profile_response(shop, current_user)


@router.post("/accept-terms")
def accept_shop_terms(
    req: schemas.TermsAcceptRequest = Body(default=None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Record server-side legal consent audit timestamp & trigger one-time welcome email."""
    shop = db.query(models.Shop).filter(models.Shop.id == current_user.shop_id).first()
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")
    version = ((req.terms_version if req else None) or "2026-12").strip()[:24]
    if not shop.terms_accepted_at:
        shop.terms_accepted_at = datetime.datetime.utcnow()
    shop.terms_version = version
    log_activity(db, current_user, "TERMS_ACCEPTED", "Shop", shop.id, f"Accepted legal terms v{version}")

    welcome_sent = False
    if not getattr(shop, "welcome_email_sent_at", None):
        try:
            mail_res = send_welcome_email(shop)
            if mail_res.get("sent"):
                shop.welcome_email_sent_at = datetime.datetime.utcnow()
                welcome_sent = True
                log_activity(db, current_user, "WELCOME_EMAIL_SENT", "Shop", shop.id, f"Welcome email sent to {shop.owner_email}")
        except Exception:
            pass

    db.commit()
    return {
        "status": "ok",
        "terms_accepted_at": shop.terms_accepted_at.isoformat() if shop.terms_accepted_at else None,
        "terms_version": shop.terms_version,
        "welcome_email_sent": welcome_sent,
    }


@router.post("/verify-phone", response_model=schemas.ShopProfileResponse)
def verify_shop_phone(
    req: schemas.PhoneVerifyRequest = Body(default=None),
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    """Verify shop mobile number cryptographically via Firebase ID token phone_number claim."""
    shop = db.query(models.Shop).filter(models.Shop.id == current_user.shop_id).first()
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")

    token_to_verify = (req.phone_id_token if (req and req.phone_id_token) else credentials.credentials)
    try:
        decoded = firebase_auth.verify_id_token(token_to_verify)
    except Exception as exc:
        raise HTTPException(status_code=401, detail=f"Invalid Firebase token for phone verification: {str(exc)}")

    verified_phone = (decoded.get("phone_number") or "").strip()
    if not verified_phone:
        raise HTTPException(
            status_code=400,
            detail="Phone number is not verified by Firebase SMS OTP yet. Verify OTP first.",
        )

    shop.phone = verified_phone
    shop.phone_verified_at = datetime.datetime.utcnow()
    log_activity(db, current_user, "PHONE_VERIFIED", "Shop", shop.id, f"Verified mobile via SMS OTP: {verified_phone}")
    db.commit()
    db.refresh(shop)
    return _build_shop_profile_response(shop, current_user)


@router.get("/onboarding-status")
def get_onboarding_status(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    shop_id = current_user.shop_id
    shop = db.query(models.Shop).filter(models.Shop.id == shop_id).first()
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")

    prod_count = db.query(models.Product.id).filter(models.Product.shop_id == shop_id).count()
    vendor_count = db.query(models.Vendor.id).filter(models.Vendor.shop_id == shop_id).count()
    po_count = db.query(models.PurchaseOrder.id).filter(models.PurchaseOrder.shop_id == shop_id).count()
    session_count = db.query(models.CashSession.id).filter(models.CashSession.shop_id == shop_id).count()
    user_count = db.query(models.User.id).filter(models.User.shop_id == shop_id).count()
    sale_count = db.query(models.Sale.id).filter(models.Sale.shop_id == shop_id).count()

    steps = [
        {
            "id": "store_profile",
            "title": "Complete Store Profile",
            "description": "Add shop address & phone for thermal/A4 receipts",
            "completed": bool((shop.phone or "").strip() or (shop.address or "").strip()),
            "route": "/business",
            "cta": "Edit Profile",
        },
        {
            "id": "tax_setup",
            "title": "Configure GSTIN & UPI QR",
            "description": "Set GSTIN, default tax slab & merchant UPI ID",
            "completed": bool((shop.gstin or "").strip() or (shop.upi_id or "").strip()),
            "route": "/business",
            "cta": "Configure Tax/UPI",
        },
        {
            "id": "first_product",
            "title": "Build Your Inventory",
            "description": "Add or barcode-scan your first product item",
            "completed": prod_count > 0,
            "route": "/inventory?action=new-item",
            "cta": "Add Item",
        },
        {
            "id": "vendor_or_stock",
            "title": "Add Supplier / Purchase Order",
            "description": "Track wholesalers, bills & stock purchases",
            "completed": (vendor_count > 0 or po_count > 0),
            "route": "/vendors",
            "cta": "Add Vendor",
        },
        {
            "id": "staff_or_register",
            "title": "Open Cash Register or Invite Staff",
            "description": "Start a counter shift or add Cashier/Inventory staff",
            "completed": (session_count > 0 or user_count > 1),
            "route": "/sessions",
            "cta": "Open Register",
        },
        {
            "id": "first_sale",
            "title": "Create Your First POS Bill",
            "description": "Ring up your first retail or wholesale invoice",
            "completed": sale_count > 0,
            "route": "/",
            "cta": "Open POS",
        },
    ]

    completed_count = sum(1 for s in steps if s["completed"])
    total_steps = len(steps)
    progress_pct = round((completed_count / total_steps) * 100) if total_steps else 0

    return {
        "completed_count": completed_count,
        "total_steps": total_steps,
        "progress_pct": progress_pct,
        "steps": steps,
    }


def _row_to_dict(obj, exclude=None):
    skip = set(exclude or [])
    out = {}
    for col in obj.__table__.columns:
        if col.name in skip:
            continue
        val = getattr(obj, col.name)
        if hasattr(val, "value"):
            val = val.value
        elif isinstance(val, (datetime.datetime, datetime.date)):
            val = val.isoformat()
        out[col.name] = val
    return out


@router.get("/backup")
def export_shop_backup(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    """Export a strictly tenant-scoped JSON backup of all shop business data."""
    shop_id = current_user.shop_id
    shop = db.query(models.Shop).filter(models.Shop.id == shop_id).first()
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")

    categories = db.query(models.Category).filter(models.Category.shop_id == shop_id).all()
    item_groups = db.query(models.ItemGroup).filter(models.ItemGroup.shop_id == shop_id).all()
    products = db.query(models.Product).filter(models.Product.shop_id == shop_id).all()
    batches = db.query(models.Batch).filter(models.Batch.shop_id == shop_id).all()
    customers = db.query(models.Customer).filter(models.Customer.shop_id == shop_id).all()
    customer_payments = db.query(models.CustomerPayment).filter(models.CustomerPayment.shop_id == shop_id).all()
    vendors = db.query(models.Vendor).filter(models.Vendor.shop_id == shop_id).all()
    sales = (
        db.query(models.Sale)
        .options(joinedload(models.Sale.items))
        .filter(models.Sale.shop_id == shop_id)
        .all()
    )
    expenses = db.query(models.Expense).filter(models.Expense.shop_id == shop_id).all()
    purchase_orders = (
        db.query(models.PurchaseOrder)
        .options(joinedload(models.PurchaseOrder.items))
        .filter(models.PurchaseOrder.shop_id == shop_id)
        .all()
    )
    bills = (
        db.query(models.Bill)
        .options(joinedload(models.Bill.items))
        .filter(models.Bill.shop_id == shop_id)
        .all()
    )
    returns = (
        db.query(models.Return)
        .options(joinedload(models.Return.items))
        .filter(models.Return.shop_id == shop_id)
        .all()
    )

    backup_payload = {
        "backup_version": "1.0",
        "exported_at": datetime.datetime.utcnow().isoformat() + "Z",
        "exported_by": current_user.username,
        "shop": _row_to_dict(shop),
        "categories": [_row_to_dict(x) for x in categories],
        "item_groups": [_row_to_dict(x) for x in item_groups],
        "products": [_row_to_dict(x) for x in products],
        "batches": [_row_to_dict(x) for x in batches],
        "customers": [_row_to_dict(x) for x in customers],
        "customer_payments": [_row_to_dict(x) for x in customer_payments],
        "vendors": [_row_to_dict(x) for x in vendors],
        "sales": [{**_row_to_dict(s), "items": [_row_to_dict(i) for i in s.items]} for s in sales],
        "expenses": [_row_to_dict(x) for x in expenses],
        "purchase_orders": [{**_row_to_dict(po), "items": [_row_to_dict(i) for i in po.items]} for po in purchase_orders],
        "bills": [{**_row_to_dict(b), "items": [_row_to_dict(i) for i in b.items]} for b in bills],
        "returns": [{**_row_to_dict(r), "items": [_row_to_dict(i) for i in r.items]} for r in returns],
    }

    log_activity(db, current_user, "SHOP_BACKUP_EXPORTED", "Shop", shop_id, "Exported full JSON backup")
    db.commit()

    today_str = datetime.date.today().isoformat()
    return Response(
        content=json.dumps(backup_payload, indent=2),
        media_type="application/json",
        headers={
            "Content-Disposition": f"attachment; filename=chhotashop_backup_shop{shop_id}_{today_str}.json"
        },
    )
