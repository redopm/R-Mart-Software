from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload
from typing import List
from datetime import datetime
import uuid

import models
import schemas
from database import get_db
from auth import get_current_user, require_active_subscription, require_inventory_access

router = APIRouter(prefix="/api/purchases", tags=["Purchase Orders"], dependencies=[Depends(require_inventory_access)])


@router.post("/", response_model=schemas.PurchaseOrderResponse)
def create_purchase_order(
    po: schemas.PurchaseOrderCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
):
    shop_id = current_user.shop_id
    vendor = (
        db.query(models.Vendor)
        .filter(models.Vendor.id == po.vendor_id, models.Vendor.shop_id == shop_id)
        .first()
    )
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor not found")

    po_number = f"PO-{uuid.uuid4().hex[:8].upper()}"
    total_amt = sum(item.quantity_ordered * item.unit_cost for item in po.items)

    db_po = models.PurchaseOrder(
        shop_id=shop_id,
        vendor_id=po.vendor_id,
        po_number=po_number,
        expected_date=po.expected_date,
        total_amount=total_amt,
        notes=po.notes,
        status="Sent",
    )
    db.add(db_po)
    db.flush()

    for item in po.items:
        product = (
            db.query(models.Product)
            .filter(models.Product.id == item.product_id, models.Product.shop_id == shop_id)
            .first()
        )
        if not product:
            raise HTTPException(status_code=404, detail=f"Product ID {item.product_id} not found!")
        db_item = models.PurchaseOrderItem(
            po_id=db_po.id,
            product_id=item.product_id,
            quantity_ordered=item.quantity_ordered,
            unit_cost=item.unit_cost,
        )
        db.add(db_item)

    db.commit()
    return (
        db.query(models.PurchaseOrder)
        .options(
            joinedload(models.PurchaseOrder.vendor),
            joinedload(models.PurchaseOrder.items).joinedload(models.PurchaseOrderItem.product),
        )
        .filter(models.PurchaseOrder.id == db_po.id)
        .first()
    )


@router.get("/", response_model=List[schemas.PurchaseOrderResponse])
def get_purchase_orders(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return (
        db.query(models.PurchaseOrder)
        .options(
            joinedload(models.PurchaseOrder.vendor),
            joinedload(models.PurchaseOrder.items).joinedload(models.PurchaseOrderItem.product),
        )
        .filter(models.PurchaseOrder.shop_id == current_user.shop_id)
        .order_by(models.PurchaseOrder.order_date.desc())
        .all()
    )


@router.get("/low-stock-suggestions")
def get_low_stock_po_suggestions(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    low_items = (
        db.query(models.Product)
        .filter(
            models.Product.shop_id == current_user.shop_id,
            models.Product.stock_qty <= models.Product.min_stock_alert,
        )
        .order_by(models.Product.stock_qty.asc())
        .all()
    )
    return [
        {
            "product_id": p.id,
            "name": p.name,
            "stock_qty": p.stock_qty,
            "min_stock_alert": p.min_stock_alert,
            "suggested_qty": max(10, (p.min_stock_alert * 3) - p.stock_qty),
            "unit_cost": float(p.cost_price or 0.0),
            "preferred_vendor_id": p.preferred_vendor_id,
        }
        for p in low_items
    ]


@router.post("/{po_id}/receive", response_model=schemas.PurchaseOrderResponse)
def receive_purchase_order(
    po_id: int,
    req: schemas.PurchaseOrderReceiveRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
):
    shop_id = current_user.shop_id
    po = (
        db.query(models.PurchaseOrder)
        .filter(models.PurchaseOrder.id == po_id, models.PurchaseOrder.shop_id == shop_id)
        .first()
    )
    if not po:
        raise HTTPException(status_code=404, detail="Purchase Order not found")

    if po.status in ["Received", "Cancelled"]:
        raise HTTPException(status_code=400, detail=f"Cannot receive items on a {po.status} PO")

    received_map = {item.product_id: item.quantity_received for item in req.items}
    adjustment_items = []
    all_received = True
    any_received = False

    for db_item in po.items:
        if db_item.product_id in received_map:
            qty_rcv = received_map[db_item.product_id]
            if qty_rcv > 0:
                db_item.quantity_received += qty_rcv
                any_received = True

                product = (
                    db.query(models.Product)
                    .filter(models.Product.id == db_item.product_id, models.Product.shop_id == shop_id)
                    .first()
                )
                if product:
                    product.stock_qty += qty_rcv
                    adjustment_items.append(
                        models.InventoryAdjustmentItem(
                            product_id=product.id,
                            qty_available=product.stock_qty - qty_rcv,
                            new_qty_on_hand=product.stock_qty,
                            qty_adjusted=qty_rcv,
                        )
                    )

        if db_item.quantity_received < db_item.quantity_ordered:
            all_received = False

    if not any_received:
        raise HTTPException(status_code=400, detail="No quantities provided for receiving")

    po.status = "Received" if all_received else "Partially Received"

    if adjustment_items:
        adjustment = models.InventoryAdjustment(
            shop_id=shop_id,
            mode="Quantity",
            reference_number=f"RCV-{po.po_number}",
            date=datetime.utcnow().date(),
            account="Inventory Asset",
            reason="Purchase Order Receipt",
            description=f"Auto-generated from PO {po.po_number} receipt.",
        )
        db.add(adjustment)
        db.flush()

        for adj_item in adjustment_items:
            adj_item.adjustment_id = adjustment.id
            db.add(adj_item)

    db.commit()
    return (
        db.query(models.PurchaseOrder)
        .options(
            joinedload(models.PurchaseOrder.vendor),
            joinedload(models.PurchaseOrder.items).joinedload(models.PurchaseOrderItem.product),
        )
        .filter(models.PurchaseOrder.id == po.id)
        .first()
    )
