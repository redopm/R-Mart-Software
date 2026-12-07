import os
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
import models
import schemas
from database import get_db
from auth import get_current_user, require_admin, is_shop_subscription_active

router = APIRouter(prefix="/api/shop", tags=["Shop Profile"])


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
        plan_type=shop.plan_type or "trial",
        subscription_status=shop.subscription_status or "trialing",
        effective_status=effective_status,
        is_active=is_active,
        days_remaining=days_remaining,
        trial_ends_at=shop.trial_ends_at,
        subscription_ends_at=shop.subscription_ends_at,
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

    db.commit()
    db.refresh(shop)
    return _build_shop_profile_response(shop, current_user)
