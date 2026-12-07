import datetime
import hashlib
import hmac
import json
import os
import uuid
import requests
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

import models
import schemas
from database import get_db
from auth import get_current_user, is_shop_subscription_active, require_admin

router = APIRouter(prefix="/api/billing", tags=["Subscription Billing"])


def _get_razorpay_config():
    key_id = os.getenv("RAZORPAY_KEY_ID", "").strip()
    key_secret = os.getenv("RAZORPAY_KEY_SECRET", "").strip()
    webhook_secret = os.getenv("RAZORPAY_WEBHOOK_SECRET", "").strip()
    amount_paise = int(os.getenv("YEARLY_PLAN_AMOUNT_PAISE", "299900"))
    return key_id, key_secret, webhook_secret, amount_paise


def _activate_yearly_subscription(db: Session, shop: models.Shop):
    now = datetime.datetime.utcnow()
    base_date = shop.subscription_ends_at if (shop.subscription_ends_at and shop.subscription_ends_at > now) else now
    shop.plan_type = "yearly"
    shop.subscription_status = "active"
    shop.subscription_ends_at = base_date + datetime.timedelta(days=365)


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
    )


@router.post("/create-order", response_model=schemas.BillingOrderCreateResponse)
def create_razorpay_order(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    shop = db.query(models.Shop).filter(models.Shop.id == current_user.shop_id).first()
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")

    key_id, key_secret, _, amount_paise = _get_razorpay_config()
    if not key_id or not key_secret:
        raise HTTPException(
            status_code=503,
            detail="Razorpay keys not configured on server. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in backend/.env.",
        )

    receipt = f"shop_{shop.id}_{uuid.uuid4().hex[:8]}"
    payload = {
        "amount": amount_paise,
        "currency": "INR",
        "receipt": receipt,
        "notes": {
            "shop_id": str(shop.id),
            "plan": "yearly_pro",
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
        plan_code="yearly_pro",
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
        _activate_yearly_subscription(db, shop)
        db.commit()
        db.refresh(shop)

    return get_billing_status(db=db, current_user=current_user)


@router.post("/webhook")
async def razorpay_webhook(request: Request, db: Session = Depends(get_db)):
    """Idempotent Razorpay webhook listener for payment.captured / order.paid."""
    _, _, webhook_secret, _ = _get_razorpay_config()
    if not webhook_secret:
        raise HTTPException(status_code=503, detail="RAZORPAY_WEBHOOK_SECRET not configured")

    body = await request.body()
    signature = request.headers.get("X-Razorpay-Signature", "")
    expected_sig = hmac.new(webhook_secret.encode("utf-8"), body, hashlib.sha256).hexdigest()

    if not hmac.compare_digest(expected_sig, signature):
        raise HTTPException(status_code=400, detail="Invalid webhook signature")

    event = json.loads(body.decode("utf-8"))
    event_type = event.get("event", "")

    if event_type in ("payment.captured", "order.paid"):
        payment_entity = event.get("payload", {}).get("payment", {}).get("entity", {})
        order_entity = event.get("payload", {}).get("order", {}).get("entity", {})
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
                    _activate_yearly_subscription(db, shop)
                db.commit()

    return {"status": "ok"}
