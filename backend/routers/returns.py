from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload
from typing import List
import uuid

import models
import schemas
from database import get_db
from auth import get_current_user, require_active_subscription, require_pos_access
from utils.audit import log_activity

router = APIRouter(prefix="/api/returns", tags=["Returns & Refunds"], dependencies=[Depends(require_pos_access)])


@router.post("/", response_model=schemas.ReturnResponse)
def process_return(
    ret: schemas.ReturnCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
):
    """Process a return — refund money/store credit and optionally restock items (shop-isolated)."""
    if not ret.items:
        raise HTTPException(status_code=400, detail="No items to return")

    shop_id = current_user.shop_id
    return_number = f"RET-{uuid.uuid4().hex[:8].upper()}"

    original_sale_id = None
    sale_customer_id = ret.customer_id
    if ret.original_invoice_no:
        sale = (
            db.query(models.Sale)
            .filter(
                models.Sale.invoice_no == ret.original_invoice_no,
                models.Sale.shop_id == shop_id,
            )
            .first()
        )
        if sale:
            original_sale_id = sale.id
            if not sale_customer_id and sale.customer_id:
                sale_customer_id = sale.customer_id

    customer = None
    if sale_customer_id:
        customer = (
            db.query(models.Customer)
            .filter(models.Customer.id == sale_customer_id, models.Customer.shop_id == shop_id)
            .first()
        )
        if not customer:
            raise HTTPException(status_code=404, detail="Customer not found")

    if ret.refund_mode == "Store Credit" and not customer:
        raise HTTPException(status_code=400, detail="Customer is required for Store Credit refund!")

    total_refund = round(sum(i.quantity_returned * i.price_per_unit for i in ret.items), 2)

    db_return = models.Return(
        shop_id=shop_id,
        return_number=return_number,
        original_sale_id=original_sale_id,
        original_invoice_no=ret.original_invoice_no,
        customer_id=customer.id if customer else None,
        reason=ret.reason,
        refund_amount=total_refund,
        refund_mode=ret.refund_mode,
        notes=ret.notes,
        status="Completed",
    )
    db.add(db_return)
    db.flush()

    for item in ret.items:
        product = (
            db.query(models.Product)
            .filter(models.Product.id == item.product_id, models.Product.shop_id == shop_id)
            .first()
        )
        if not product:
            raise HTTPException(status_code=404, detail=f"Product ID {item.product_id} not found!")

        db_item = models.ReturnItem(
            return_id=db_return.id,
            product_id=item.product_id,
            quantity_returned=item.quantity_returned,
            price_per_unit=item.price_per_unit,
            restock=item.restock,
        )
        db.add(db_item)

        if item.restock:
            product.stock_qty = round(float(product.stock_qty or 0.0) + float(item.quantity_returned), 3)

    if ret.refund_mode == "Store Credit" and customer:
        customer.store_credit_balance = round((customer.store_credit_balance or 0.0) + total_refund, 2)

    log_activity(
        db,
        current_user,
        "RETURN_PROCESSED",
        "Return",
        return_number,
        f"Refund ₹{total_refund:.2f} ({ret.refund_mode})",
    )

    db.commit()
    return (
        db.query(models.Return)
        .options(joinedload(models.Return.items).joinedload(models.ReturnItem.product))
        .filter(models.Return.id == db_return.id)
        .first()
    )


@router.get("/", response_model=List[schemas.ReturnResponse])
def list_returns(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return (
        db.query(models.Return)
        .options(joinedload(models.Return.items).joinedload(models.ReturnItem.product))
        .filter(models.Return.shop_id == current_user.shop_id)
        .order_by(models.Return.return_date.desc())
        .all()
    )


@router.get("/{return_id}", response_model=schemas.ReturnResponse)
def get_return(
    return_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    ret = (
        db.query(models.Return)
        .options(joinedload(models.Return.items).joinedload(models.ReturnItem.product))
        .filter(models.Return.id == return_id, models.Return.shop_id == current_user.shop_id)
        .first()
    )
    if not ret:
        raise HTTPException(status_code=404, detail="Return not found")
    return ret
