from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload
from typing import List
import uuid

import models
import schemas
from database import get_db
from auth import get_current_user, require_active_subscription, require_inventory_access

router = APIRouter(prefix="/api/bills", tags=["Bills & Payments"], dependencies=[Depends(require_inventory_access)])


@router.post("/", response_model=schemas.BillResponse)
def create_bill(
    bill: schemas.BillCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
):
    shop_id = current_user.shop_id
    vendor = (
        db.query(models.Vendor)
        .filter(models.Vendor.id == bill.vendor_id, models.Vendor.shop_id == shop_id)
        .first()
    )
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor not found")

    if bill.po_id:
        po = (
            db.query(models.PurchaseOrder)
            .filter(models.PurchaseOrder.id == bill.po_id, models.PurchaseOrder.shop_id == shop_id)
            .first()
        )
        if not po:
            raise HTTPException(status_code=404, detail="Purchase Order not found")

    bill_number = f"BILL-{uuid.uuid4().hex[:8].upper()}"
    total_amt = sum(item.quantity * item.rate for item in bill.items)

    db_bill = models.Bill(
        shop_id=shop_id,
        vendor_id=bill.vendor_id,
        po_id=bill.po_id,
        bill_number=bill_number,
        order_number=bill.order_number,
        due_date=bill.due_date,
        payment_terms=bill.payment_terms,
        subject=bill.subject,
        sub_total=bill.sub_total,
        discount_percent=bill.discount_percent,
        discount_amount=bill.discount_amount,
        tds_amount=bill.tds_amount,
        tcs_amount=bill.tcs_amount,
        adjustment=bill.adjustment,
        total_amount=total_amt,
        balance_due=total_amt,
        notes=bill.notes,
        status="Open",
    )
    db.add(db_bill)
    db.flush()

    for item in bill.items:
        product = (
            db.query(models.Product)
            .filter(models.Product.id == item.product_id, models.Product.shop_id == shop_id)
            .first()
        )
        if not product:
            raise HTTPException(status_code=404, detail=f"Product ID {item.product_id} not found!")
        db_item = models.BillItem(
            bill_id=db_bill.id,
            product_id=item.product_id,
            account_id=item.account_id,
            quantity=item.quantity,
            rate=item.rate,
            amount=item.quantity * item.rate,
        )
        db.add(db_item)

    db.commit()
    return (
        db.query(models.Bill)
        .options(
            joinedload(models.Bill.vendor),
            joinedload(models.Bill.items).joinedload(models.BillItem.product),
            joinedload(models.Bill.payments),
        )
        .filter(models.Bill.id == db_bill.id)
        .first()
    )


@router.get("/", response_model=List[schemas.BillResponse])
def get_bills(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return (
        db.query(models.Bill)
        .options(
            joinedload(models.Bill.vendor),
            joinedload(models.Bill.items).joinedload(models.BillItem.product),
            joinedload(models.Bill.payments),
        )
        .filter(models.Bill.shop_id == current_user.shop_id)
        .order_by(models.Bill.bill_date.desc())
        .all()
    )


@router.post("/payments/record", response_model=schemas.PaymentMadeResponse)
def record_vendor_payment(
    payment: schemas.PaymentMadeCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
):
    shop_id = current_user.shop_id
    vendor = (
        db.query(models.Vendor)
        .filter(models.Vendor.id == payment.vendor_id, models.Vendor.shop_id == shop_id)
        .first()
    )
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor not found")

    if payment.amount <= 0:
        raise HTTPException(status_code=400, detail="Payment amount must be positive")

    bill = None
    if payment.bill_id:
        bill = (
            db.query(models.Bill)
            .filter(models.Bill.id == payment.bill_id, models.Bill.shop_id == shop_id)
            .first()
        )
        if not bill:
            raise HTTPException(status_code=404, detail="Bill not found")
        if payment.amount > bill.balance_due:
            raise HTTPException(status_code=400, detail="Payment exceeds balance due")

    db_payment = models.PaymentMade(
        shop_id=shop_id,
        vendor_id=vendor.id,
        bill_id=bill.id if bill else None,
        payment_mode=payment.payment_mode,
        amount=payment.amount,
        reference_number=payment.reference_number,
        notes=payment.notes,
    )
    db.add(db_payment)

    if bill:
        bill.balance_due -= payment.amount
        bill.status = "Paid" if bill.balance_due <= 0 else "Partially Paid"

    db.commit()
    db.refresh(db_payment)
    return db_payment


@router.post("/{bill_id}/payments", response_model=schemas.PaymentMadeResponse)
def create_payment(
    bill_id: int,
    payment: schemas.PaymentMadeCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
):
    shop_id = current_user.shop_id
    bill = (
        db.query(models.Bill)
        .filter(models.Bill.id == bill_id, models.Bill.shop_id == shop_id)
        .first()
    )
    if not bill:
        raise HTTPException(status_code=404, detail="Bill not found")

    if payment.amount <= 0:
        raise HTTPException(status_code=400, detail="Payment amount must be positive")

    if payment.amount > bill.balance_due:
        raise HTTPException(status_code=400, detail="Payment exceeds balance due")

    db_payment = models.PaymentMade(
        shop_id=shop_id,
        vendor_id=bill.vendor_id,
        bill_id=bill.id,
        payment_mode=payment.payment_mode,
        amount=payment.amount,
        reference_number=payment.reference_number,
        notes=payment.notes,
    )
    db.add(db_payment)

    bill.balance_due -= payment.amount
    bill.status = "Paid" if bill.balance_due <= 0 else "Partially Paid"

    db.commit()
    db.refresh(db_payment)
    return db_payment


@router.get("/payments/all", response_model=List[schemas.PaymentMadeResponse])
def get_all_payments(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return (
        db.query(models.PaymentMade)
        .filter(models.PaymentMade.shop_id == current_user.shop_id)
        .order_by(models.PaymentMade.payment_date.desc())
        .all()
    )
