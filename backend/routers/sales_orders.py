from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload
from typing import List
import uuid

import models
import schemas
from database import get_db
from auth import get_current_user, require_active_subscription, require_inventory_access

router = APIRouter(prefix="/api/sales-orders", tags=["Sales Orders"], dependencies=[Depends(require_inventory_access)])


@router.post("/", response_model=schemas.SalesOrderResponse)
def create_sales_order(
    so: schemas.SalesOrderCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
):
    shop_id = current_user.shop_id
    if so.customer_id:
        customer = (
            db.query(models.Customer)
            .filter(models.Customer.id == so.customer_id, models.Customer.shop_id == shop_id)
            .first()
        )
        if not customer:
            raise HTTPException(status_code=404, detail="Customer not found")

    so_number = f"SO-{uuid.uuid4().hex[:8].upper()}"
    sub_total = sum(item.quantity_ordered * item.unit_price for item in so.items)
    discount_amt = sub_total * (so.discount_percent / 100) if so.discount_percent else so.discount_amount
    total = sub_total - discount_amt

    db_so = models.SalesOrder(
        shop_id=shop_id,
        customer_id=so.customer_id,
        so_number=so_number,
        shipment_date=so.shipment_date,
        delivery_method=so.delivery_method,
        sub_total=sub_total,
        discount_percent=so.discount_percent,
        discount_amount=discount_amt,
        total_amount=total,
        notes=so.notes,
        status="Draft",
    )
    db.add(db_so)
    db.flush()

    for item in so.items:
        product = (
            db.query(models.Product)
            .filter(models.Product.id == item.product_id, models.Product.shop_id == shop_id)
            .first()
        )
        if not product:
            raise HTTPException(status_code=404, detail=f"Product ID {item.product_id} not found!")
        db_item = models.SalesOrderItem(
            so_id=db_so.id,
            product_id=item.product_id,
            quantity_ordered=item.quantity_ordered,
            unit_price=item.unit_price,
            amount=item.quantity_ordered * item.unit_price,
        )
        db.add(db_item)

    db.commit()
    return (
        db.query(models.SalesOrder)
        .options(
            joinedload(models.SalesOrder.customer),
            joinedload(models.SalesOrder.items).joinedload(models.SalesOrderItem.product),
        )
        .filter(models.SalesOrder.id == db_so.id)
        .first()
    )


@router.get("/", response_model=List[schemas.SalesOrderResponse])
def get_sales_orders(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return (
        db.query(models.SalesOrder)
        .options(
            joinedload(models.SalesOrder.customer),
            joinedload(models.SalesOrder.items).joinedload(models.SalesOrderItem.product),
        )
        .filter(models.SalesOrder.shop_id == current_user.shop_id)
        .order_by(models.SalesOrder.order_date.desc())
        .all()
    )


@router.get("/{so_id}", response_model=schemas.SalesOrderResponse)
def get_sales_order(
    so_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    so = (
        db.query(models.SalesOrder)
        .options(
            joinedload(models.SalesOrder.customer),
            joinedload(models.SalesOrder.items).joinedload(models.SalesOrderItem.product),
        )
        .filter(models.SalesOrder.id == so_id, models.SalesOrder.shop_id == current_user.shop_id)
        .first()
    )
    if not so:
        raise HTTPException(status_code=404, detail="Sales Order not found")
    return so


@router.patch("/{so_id}/status", response_model=schemas.SalesOrderResponse)
def update_so_status(
    so_id: int,
    update: schemas.SalesOrderStatusUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
):
    shop_id = current_user.shop_id
    so = (
        db.query(models.SalesOrder)
        .filter(models.SalesOrder.id == so_id, models.SalesOrder.shop_id == shop_id)
        .first()
    )
    if not so:
        raise HTTPException(status_code=404, detail="Sales Order not found")

    valid_transitions = {
        "Draft": ["Confirmed", "Cancelled"],
        "Confirmed": ["Packed", "Cancelled"],
        "Packed": ["Shipped", "Cancelled"],
        "Shipped": ["Delivered"],
        "Delivered": [],
        "Cancelled": [],
    }

    allowed = valid_transitions.get(so.status, [])
    if update.status not in allowed:
        raise HTTPException(status_code=400, detail=f"Cannot transition from '{so.status}' to '{update.status}'. Allowed: {allowed}")

    so.status = update.status

    if update.status == "Shipped":
        for item in so.items:
            product = (
                db.query(models.Product)
                .filter(models.Product.id == item.product_id, models.Product.shop_id == shop_id)
                .first()
            )
            if product:
                if product.stock_qty < item.quantity_ordered:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Insufficient stock for {product.name}. Available: {product.stock_qty}, Required: {item.quantity_ordered}",
                    )
                product.stock_qty -= item.quantity_ordered
                item.quantity_shipped = item.quantity_ordered

    db.commit()
    return (
        db.query(models.SalesOrder)
        .options(
            joinedload(models.SalesOrder.customer),
            joinedload(models.SalesOrder.items).joinedload(models.SalesOrderItem.product),
        )
        .filter(models.SalesOrder.id == so.id)
        .first()
    )


@router.post("/{so_id}/generate-picklist", response_model=schemas.PicklistResponse)
def generate_picklist(
    so_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
):
    shop_id = current_user.shop_id
    so = (
        db.query(models.SalesOrder)
        .options(joinedload(models.SalesOrder.items))
        .filter(models.SalesOrder.id == so_id, models.SalesOrder.shop_id == shop_id)
        .first()
    )

    if not so:
        raise HTTPException(status_code=404, detail="Sales Order not found")
    if so.status not in ["Confirmed", "Packed"]:
        raise HTTPException(status_code=400, detail=f"Cannot generate picklist for '{so.status}' order. Must be Confirmed first.")

    picklist_number = f"PL-{uuid.uuid4().hex[:8].upper()}"

    db_picklist = models.Picklist(
        shop_id=shop_id,
        so_id=so.id,
        picklist_number=picklist_number,
        status="Pending",
    )
    db.add(db_picklist)
    db.flush()

    for item in so.items:
        qty_remaining = item.quantity_ordered - item.quantity_packed
        if qty_remaining > 0:
            db_pick_item = models.PicklistItem(
                picklist_id=db_picklist.id,
                product_id=item.product_id,
                quantity_to_pick=qty_remaining,
                bin_location="Default Location",
            )
            db.add(db_pick_item)

    db.commit()
    return (
        db.query(models.Picklist)
        .options(
            joinedload(models.Picklist.sales_order),
            joinedload(models.Picklist.items).joinedload(models.PicklistItem.product),
        )
        .filter(models.Picklist.id == db_picklist.id)
        .first()
    )
