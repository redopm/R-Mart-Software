from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload
from typing import List

import models
import schemas
from database import get_db
from auth import get_current_user, require_active_subscription, require_pos_access

router = APIRouter(prefix="/api/held-bills", tags=["Hold & Recall Bills"], dependencies=[Depends(require_pos_access)])


@router.post("/", response_model=schemas.HeldBillResponse)
def hold_bill(
    bill: schemas.HeldBillCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
):
    """Save the current cart as a held bill so cashier can serve another customer."""
    if not bill.items:
        raise HTTPException(status_code=400, detail="Cannot hold an empty bill")

    shop_id = current_user.shop_id
    db_held = models.HeldBill(
        shop_id=shop_id,
        cashier_id=current_user.id,
        label=bill.label,
        sale_type=bill.sale_type,
    )
    db.add(db_held)
    db.flush()

    for item in bill.items:
        product = (
            db.query(models.Product)
            .filter(models.Product.id == item.product_id, models.Product.shop_id == shop_id)
            .first()
        )
        if not product:
            raise HTTPException(status_code=404, detail=f"Product ID {item.product_id} not found!")
        db_item = models.HeldBillItem(
            held_bill_id=db_held.id,
            product_id=item.product_id,
            quantity=item.quantity,
        )
        db.add(db_item)

    db.commit()
    return (
        db.query(models.HeldBill)
        .options(joinedload(models.HeldBill.items).joinedload(models.HeldBillItem.product))
        .filter(models.HeldBill.id == db_held.id)
        .first()
    )


@router.get("/", response_model=List[schemas.HeldBillResponse])
def list_held_bills(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return (
        db.query(models.HeldBill)
        .options(joinedload(models.HeldBill.items).joinedload(models.HeldBillItem.product))
        .filter(models.HeldBill.shop_id == current_user.shop_id)
        .order_by(models.HeldBill.created_at.desc())
        .all()
    )


@router.get("/{held_id}", response_model=schemas.HeldBillResponse)
def get_held_bill(
    held_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    bill = (
        db.query(models.HeldBill)
        .options(joinedload(models.HeldBill.items).joinedload(models.HeldBillItem.product))
        .filter(models.HeldBill.id == held_id, models.HeldBill.shop_id == current_user.shop_id)
        .first()
    )
    if not bill:
        raise HTTPException(status_code=404, detail="Held bill not found")
    return bill


@router.delete("/{held_id}")
def recall_held_bill(
    held_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Delete held bill after recalling it back to the cart."""
    bill = (
        db.query(models.HeldBill)
        .filter(models.HeldBill.id == held_id, models.HeldBill.shop_id == current_user.shop_id)
        .first()
    )
    if not bill:
        raise HTTPException(status_code=404, detail="Held bill not found")
    db.delete(bill)
    db.commit()
    return {"message": "Held bill recalled and removed"}
