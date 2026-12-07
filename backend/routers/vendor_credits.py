from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload
from typing import List
import uuid

import models
import schemas
from database import get_db
from auth import get_current_user, require_active_subscription, require_inventory_access

router = APIRouter(prefix="/api/vendor-credits", tags=["Vendor Credits"], dependencies=[Depends(require_inventory_access)])


@router.post("/", response_model=schemas.VendorCreditResponse)
def create_vendor_credit(
    credit: schemas.VendorCreditCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
):
    shop_id = current_user.shop_id
    vendor = (
        db.query(models.Vendor)
        .filter(models.Vendor.id == credit.vendor_id, models.Vendor.shop_id == shop_id)
        .first()
    )
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor not found")

    credit_number = f"VCRED-{uuid.uuid4().hex[:8].upper()}"
    total_amt = sum(item.quantity * item.rate for item in credit.items)

    db_credit = models.VendorCredit(
        shop_id=shop_id,
        vendor_id=credit.vendor_id,
        credit_note_number=credit_number,
        order_number=credit.order_number,
        subject=credit.subject,
        sub_total=credit.sub_total,
        discount_percent=credit.discount_percent,
        discount_amount=credit.discount_amount,
        tds_amount=credit.tds_amount,
        tcs_amount=credit.tcs_amount,
        adjustment=credit.adjustment,
        total_amount=total_amt,
        balance_available=total_amt,
        notes=credit.notes,
        status="Open",
    )
    db.add(db_credit)
    db.flush()

    for item in credit.items:
        product = (
            db.query(models.Product)
            .filter(models.Product.id == item.product_id, models.Product.shop_id == shop_id)
            .first()
        )
        if not product:
            raise HTTPException(status_code=404, detail=f"Product ID {item.product_id} not found!")
        db_item = models.VendorCreditItem(
            vendor_credit_id=db_credit.id,
            product_id=item.product_id,
            account_id=item.account_id,
            quantity=item.quantity,
            rate=item.rate,
            amount=item.quantity * item.rate,
        )
        db.add(db_item)

    db.commit()
    return (
        db.query(models.VendorCredit)
        .options(
            joinedload(models.VendorCredit.vendor),
            joinedload(models.VendorCredit.items).joinedload(models.VendorCreditItem.product),
        )
        .filter(models.VendorCredit.id == db_credit.id)
        .first()
    )


@router.get("/", response_model=List[schemas.VendorCreditResponse])
def get_vendor_credits(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return (
        db.query(models.VendorCredit)
        .options(
            joinedload(models.VendorCredit.vendor),
            joinedload(models.VendorCredit.items).joinedload(models.VendorCreditItem.product),
        )
        .filter(models.VendorCredit.shop_id == current_user.shop_id)
        .order_by(models.VendorCredit.credit_date.desc())
        .all()
    )
