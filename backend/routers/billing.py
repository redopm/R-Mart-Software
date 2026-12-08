import datetime
import hashlib
import hmac
import json
import os
import uuid
import requests
from typing import Optional
from fastapi import APIRouter, Body, Depends, HTTPException, Request
from sqlalchemy.orm import Session

import models
import schemas
from database import get_db
from auth import get_current_user, is_shop_subscription_active, require_admin
from utils.plan_limits import (
    get_shop_limits,
    count_active_users,
    count_open_registers,
    count_active_locations,
)
from utils.mailer import send_payment_receipt_email

router = APIRouter(prefix="/api/billing", tags=["Subscription Billing"])
payment_webhook_router = APIRouter(prefix="/api/payment", tags=["Razorpay Webhook Alias"])


def _get_razorpay_config():
    key_id = os.getenv("RAZORPAY_KEY_ID", "").strip()
    key_secret = os.getenv("RAZORPAY_KEY_SECRET", "").strip()
    webhook_secret = os.getenv("RAZORPAY_WEBHOOK_SECRET", "").strip()
    amount_paise = int(os.getenv("YEARLY_PLAN_AMOUNT_PAISE", "299900"))
    return key_id, key_secret, webhook_secret, amount_paise


PLAN_CATALOG = {
    "standard": {
        "name": "ChhotaShop Standard",
        "annual_paise": 298800,   # ₹249/mo * 12 = ₹2,988/yr
        "monthly_paise": 29900,   # ₹299/mo
    },
    "professional": {
        "name": "ChhotaShop Professional",
        "annual_paise": 598800,   # ₹499/mo * 12 = ₹5,988/yr
        "monthly_paise": 59900,   # ₹599/mo
    },
    "premium": {
        "name": "ChhotaShop Premium",
        "annual_paise": 1078800,  # ₹899/mo * 12 = ₹10,788/yr
        "monthly_paise": 109900,  # ₹1,099/mo
    },
}

ADDON_PRICES = {
    "extra_users": {"annual_paise": 49900, "monthly_paise": 5900},
    "extra_registers": {"annual_paise": 99900, "monthly_paise": 11900},
    "extra_locations": {"annual_paise": 199900, "monthly_paise": 24900},
}


def _compute_order_pricing(
    req: Optional[schemas.BillingOrderCreateRequest],
    legacy_yearly_paise: int,
):
    """Authoritative server-side pricing computation for Razorpay checkout orders."""
    if req is None or (req.plan_id or "yearly_pro").strip().lower() == "yearly_pro":
        return (
            legacy_yearly_paise,
            "yearly_pro",
            "annual",
            "yearly_pro",
            "ChhotaShop Yearly Pro License (1 Year)",
        )

    plan_id = req.plan_id.strip().lower()
    billing_cycle = (req.billing_cycle or "annual").strip().lower()
    if plan_id not in PLAN_CATALOG:
        raise HTTPException(status_code=400, detail=f"Unsupported plan_id: {req.plan_id}")
    if billing_cycle not in ("annual", "monthly"):
        raise HTTPException(status_code=400, detail=f"Unsupported billing_cycle: {req.billing_cycle}")

    cycle_key = "annual_paise" if billing_cycle == "annual" else "monthly_paise"
    plan_meta = PLAN_CATALOG[plan_id]
    base_paise = plan_meta[cycle_key]
    addons_paise = (
        req.extra_users * ADDON_PRICES["extra_users"][cycle_key]
        + req.extra_registers * ADDON_PRICES["extra_registers"][cycle_key]
        + req.extra_locations * ADDON_PRICES["extra_locations"][cycle_key]
    )
    total_paise = base_paise + addons_paise
    addon_parts = []
    if req.extra_users:
        addon_parts.append(f"+{req.extra_users}u")
    if req.extra_registers:
        addon_parts.append(f"+{req.extra_registers}r")
    if req.extra_locations:
        addon_parts.append(f"+{req.extra_locations}l")
    suffix = f"|{','.join(addon_parts)}" if addon_parts else ""
    plan_code = f"{plan_id}_{billing_cycle}{suffix}"
    cycle_label = "Annual" if billing_cycle == "annual" else "Monthly"
    addon_label = f" ({', '.join(addon_parts)})" if addon_parts else ""
    plan_label = f"{plan_meta['name']} — {cycle_label}{addon_label}"
    return total_paise, plan_code, billing_cycle, plan_id, plan_label


def _activate_subscription(db: Session, shop: models.Shop, plan_code: str = "yearly_pro"):
    now = datetime.datetime.utcnow()
    base_date = shop.subscription_ends_at if (shop.subscription_ends_at and shop.subscription_ends_at > now) else now
    base_code = (plan_code or "yearly_pro").split("|")[0].lower()
    if base_code == "yearly_pro":
        shop.plan_type = "yearly"
        duration_days = 365
    elif base_code.endswith("_monthly"):
        shop.plan_type = base_code
        duration_days = 30
    else:
        shop.plan_type = base_code
        duration_days = 365
    shop.subscription_status = "active"
    shop.subscription_ends_at = base_date + datetime.timedelta(days=duration_days)


def _activate_yearly_subscription(db: Session, shop: models.Shop):
    _activate_subscription(db, shop, "yearly_pro")


@router.get("/status", response_model=schemas.SubscriptionStatusResponse)
def get_billing_status(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    shop = db.query(models.Shop).filter(models.Shop.id == current_user.shop_id).first()
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")

    key_id, key_secret, _, amount_paise = _get_razorpay_config()
    is_active, days_remaining, effective_status = is_shop_subscription_active(shop)

    payments = (
        db.query(models.SubscriptionPayment)
        .filter(models.SubscriptionPayment.shop_id == shop.id)
        .order_by(models.SubscriptionPayment.created_at.desc())
        .limit(20)
        .all()
    )

    limits = get_shop_limits(db, shop)
    return schemas.SubscriptionStatusResponse(
        shop_id=shop.id,
        shop_name=shop.name or "My ChhotaShop",
        plan_type=shop.plan_type or "trial",
        subscription_status=shop.subscription_status or "trialing",
        effective_status=effective_status,
        is_active=is_active,
        days_remaining=days_remaining,
        trial_ends_at=shop.trial_ends_at,
        subscription_ends_at=shop.subscription_ends_at,
        yearly_price_paise=amount_paise,
        yearly_price_inr=amount_paise // 100,
        razorpay_key_id=key_id or None,
        razorpay_configured=bool(key_id and key_secret),
        payments=payments,
        plan_tier=limits["tier"],
        max_users=limits["max_users"],
        max_registers=limits["max_registers"],
        max_locations=limits["max_locations"],
        active_users=count_active_users(db, shop.id),
        active_registers=count_open_registers(db, shop.id),
        active_locations=max(1, count_active_locations(db, shop.id)),
    )


@router.post("/create-order", response_model=schemas.BillingOrderCreateResponse)
def create_razorpay_order(
    req: Optional[schemas.BillingOrderCreateRequest] = Body(default=None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    shop = db.query(models.Shop).filter(models.Shop.id == current_user.shop_id).first()
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")

    key_id, key_secret, _, legacy_amount_paise = _get_razorpay_config()
    if not key_id or not key_secret:
        raise HTTPException(
            status_code=503,
            detail="Razorpay keys not configured on server. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in backend/.env.",
        )

    amount_paise, plan_code, billing_cycle, plan_id, plan_label = _compute_order_pricing(
        req, legacy_amount_paise
    )

    receipt = f"shop_{shop.id}_{uuid.uuid4().hex[:8]}"
    payload = {
        "amount": amount_paise,
        "currency": "INR",
        "receipt": receipt,
        "notes": {
            "shop_id": str(shop.id),
            "plan": plan_code,
            "plan_id": plan_id,
            "billing_cycle": billing_cycle,
            "extra_users": str(req.extra_users if req else 0),
            "extra_registers": str(req.extra_registers if req else 0),
            "extra_locations": str(req.extra_locations if req else 0),
            "owner_email": shop.owner_email or current_user.username,
        },
    }

    try:
        resp = requests.post(
            "https://api.razorpay.com/v1/orders",
            auth=(key_id, key_secret),
            json=payload,
            timeout=15,
        )
    except requests.RequestException as e:
        raise HTTPException(status_code=502, detail=f"Could not reach Razorpay API: {str(e)}")

    if resp.status_code not in (200, 201):
        raise HTTPException(status_code=502, detail=f"Razorpay order creation failed: {resp.text}")

    order_data = resp.json()
    order_id = order_data["id"]

    payment_record = models.SubscriptionPayment(
        shop_id=shop.id,
        razorpay_order_id=order_id,
        amount_paise=amount_paise,
        currency="INR",
        plan_code=plan_code,
        status="created",
    )
    db.add(payment_record)
    db.commit()

    return schemas.BillingOrderCreateResponse(
        order_id=order_id,
        amount_paise=amount_paise,
        currency="INR",
        key_id=key_id,
        shop_name=shop.name or "ChhotaShop Store",
        owner_email=shop.owner_email or current_user.username,
        plan_id=plan_id,
        billing_cycle=billing_cycle,
        plan_label=plan_label,
    )


@router.post("/verify-payment", response_model=schemas.SubscriptionStatusResponse)
def verify_razorpay_payment(
    req: schemas.BillingVerifyRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    shop_id = current_user.shop_id
    shop = db.query(models.Shop).filter(models.Shop.id == shop_id).first()
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")

    key_id, key_secret, _, amount_paise = _get_razorpay_config()
    if not key_secret:
        raise HTTPException(status_code=503, detail="Razorpay secret is not configured on server.")

    payment_record = (
        db.query(models.SubscriptionPayment)
        .filter(
            models.SubscriptionPayment.razorpay_order_id == req.razorpay_order_id,
            models.SubscriptionPayment.shop_id == shop_id,
        )
        .first()
    )
    if not payment_record:
        raise HTTPException(status_code=404, detail="Order not found for this shop")

    msg = f"{req.razorpay_order_id}|{req.razorpay_payment_id}".encode("utf-8")
    expected_sig = hmac.new(key_secret.encode("utf-8"), msg, hashlib.sha256).hexdigest()

    if not hmac.compare_digest(expected_sig, req.razorpay_signature):
        payment_record.status = "failed"
        db.commit()
        raise HTTPException(status_code=400, detail="Invalid Razorpay payment signature")

    if payment_record.status != "paid":
        payment_record.razorpay_payment_id = req.razorpay_payment_id
        payment_record.razorpay_signature = req.razorpay_signature
        payment_record.status = "paid"
        payment_record.paid_at = datetime.datetime.utcnow()
        _activate_subscription(db, shop, payment_record.plan_code)
        db.commit()
        db.refresh(shop)

    return get_billing_status(db=db, current_user=current_user)


def _process_razorpay_webhook_body(body: bytes, signature: str, db: Session):
    """Idempotent Razorpay webhook processor handling captured, paid, failed, and refunded events."""
    _, _, webhook_secret, _ = _get_razorpay_config()
    if not webhook_secret:
        raise HTTPException(status_code=503, detail="RAZORPAY_WEBHOOK_SECRET not configured")

    expected_sig = hmac.new(webhook_secret.encode("utf-8"), body, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected_sig, signature or ""):
        raise HTTPException(status_code=400, detail="Invalid webhook signature")

    event = json.loads(body.decode("utf-8"))
    event_type = event.get("event", "")
    payload = event.get("payload", {})
    payment_entity = payload.get("payment", {}).get("entity", {})
    order_entity = payload.get("order", {}).get("entity", {})
    refund_entity = payload.get("refund", {}).get("entity", {})

    if event_type in ("payment.captured", "order.paid"):
        order_id = payment_entity.get("order_id") or order_entity.get("id")
        payment_id = payment_entity.get("id")
        if order_id:
            record = (
                db.query(models.SubscriptionPayment)
                .filter(models.SubscriptionPayment.razorpay_order_id == order_id)
                .first()
            )
            if record and record.status != "paid":
                shop = db.query(models.Shop).filter(models.Shop.id == record.shop_id).first()
                record.status = "paid"
                record.razorpay_payment_id = payment_id
                record.paid_at = datetime.datetime.utcnow()
                if shop:
                    _activate_subscription(db, shop, record.plan_code)
                db.commit()
                if shop:
                    try:
                        send_payment_receipt_email(shop, record)
                    except Exception:
                        pass

    elif event_type == "payment.failed":
        order_id = payment_entity.get("order_id") or order_entity.get("id")
        payment_id = payment_entity.get("id")
        if order_id:
            record = (
                db.query(models.SubscriptionPayment)
                .filter(models.SubscriptionPayment.razorpay_order_id == order_id)
                .first()
            )
            if record and record.status == "created":
                record.status = "failed"
                if payment_id:
                    record.razorpay_payment_id = payment_id
                db.commit()

    elif event_type == "refund.processed":
        payment_id = refund_entity.get("payment_id") or payment_entity.get("id")
        order_id = payment_entity.get("order_id")
        record = None
        if payment_id:
            record = (
                db.query(models.SubscriptionPayment)
                .filter(models.SubscriptionPayment.razorpay_payment_id == payment_id)
                .first()
            )
        if not record and order_id:
            record = (
                db.query(models.SubscriptionPayment)
                .filter(models.SubscriptionPayment.razorpay_order_id == order_id)
                .first()
            )
        if record:
            record.status = "refunded"
            db.commit()

    return {"status": "ok", "event": event_type}


@router.post("/webhook")
async def razorpay_webhook(request: Request, db: Session = Depends(get_db)):
    """Idempotent Razorpay webhook listener at /api/billing/webhook."""
    body = await request.body()
    signature = request.headers.get("X-Razorpay-Signature", "")
    return _process_razorpay_webhook_body(body, signature, db)


@payment_webhook_router.post("/webhook")
async def razorpay_payment_webhook_alias(request: Request, db: Session = Depends(get_db)):
    """Idempotent Razorpay webhook listener at /api/payment/webhook."""
    body = await request.body()
    signature = request.headers.get("X-Razorpay-Signature", "")
    return _process_razorpay_webhook_body(body, signature, db)


@router.get("/payments/{payment_id}/invoice", response_model=schemas.SubscriptionInvoiceResponse)
def get_subscription_invoice(
    payment_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    """Generate 18% GST Tax Invoice (SAC 998314) for a paid ChhotaShop subscription payment."""
    payment = (
        db.query(models.SubscriptionPayment)
        .filter(
            models.SubscriptionPayment.id == payment_id,
            models.SubscriptionPayment.shop_id == current_user.shop_id,
            models.SubscriptionPayment.status == "paid",
        )
        .first()
    )
    if not payment:
        raise HTTPException(status_code=404, detail="Paid subscription invoice not found")

    shop = db.query(models.Shop).filter(models.Shop.id == current_user.shop_id).first()
    amount_inr = round((payment.amount_paise or 0) / 100.0, 2)
    taxable_value = round(amount_inr / 1.18, 2)
    total_gst = round(amount_inr - taxable_value, 2)
    cgst = round(total_gst / 2.0, 2)
    sgst = round(total_gst - cgst, 2)

    dt = payment.paid_at or payment.created_at or datetime.datetime.utcnow()
    invoice_no = f"CS-SUB-{dt.year}-{payment.id:05d}"

    raw_code = (payment.plan_code or "yearly_pro").split("|")[0].replace("_", " ").title()
    plan_label = f"ChhotaShop {raw_code} Subscription"
    if "|" in (payment.plan_code or ""):
        plan_label += f" ({payment.plan_code.split('|', 1)[1]})"

    return schemas.SubscriptionInvoiceResponse(
        invoice_no=invoice_no,
        payment_id=payment.id,
        razorpay_order_id=payment.razorpay_order_id,
        razorpay_payment_id=payment.razorpay_payment_id,
        paid_at=payment.paid_at or payment.created_at,
        customer_shop_name=shop.name if shop else "ChhotaShop Store",
        customer_email=(shop.owner_email if shop else None) or current_user.username,
        customer_phone=shop.phone if shop else None,
        customer_gstin=shop.gstin if shop else None,
        customer_address=shop.address if shop else None,
        plan_code=payment.plan_code or "yearly_pro",
        plan_label=plan_label,
        amount_inr=amount_inr,
        taxable_value=taxable_value,
        cgst=cgst,
        sgst=sgst,
        currency=payment.currency or "INR",
    )
