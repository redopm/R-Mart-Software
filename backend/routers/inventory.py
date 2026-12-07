from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
import models, schemas
from database import get_db
from auth import get_current_user, require_active_subscription, require_inventory_access
from utils.audit import log_activity

router = APIRouter(prefix="/api/inventory", tags=["Inventory Adjustments"], dependencies=[Depends(require_inventory_access)])


@router.post("/adjust", response_model=schemas.InventoryAdjustmentResponse)
def adjust_inventory(
    adjustment: schemas.InventoryAdjustmentCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
):
    if not adjustment.items:
        raise HTTPException(status_code=400, detail="An adjustment must contain at least one item.")

    shop_id = current_user.shop_id
    db_adj = models.InventoryAdjustment(
        shop_id=shop_id,
        mode=adjustment.mode,
        reference_number=adjustment.reference_number,
        date=adjustment.date,
        account=adjustment.account,
        reason=adjustment.reason,
        description=adjustment.description,
        file_attachments=adjustment.file_attachments,
    )
    db.add(db_adj)
    db.flush()

    for item in adjustment.items:
        product = (
            db.query(models.Product)
            .filter(models.Product.id == item.product_id, models.Product.shop_id == shop_id)
            .first()
        )
        if not product:
            raise HTTPException(status_code=404, detail=f"Product ID {item.product_id} not found!")

        batch = None
        if item.batch_id:
            batch = (
                db.query(models.Batch)
                .filter(
                    models.Batch.id == item.batch_id,
                    models.Batch.product_id == product.id,
                    models.Batch.shop_id == shop_id,
                )
                .first()
            )
            if not batch:
                raise HTTPException(status_code=400, detail=f"Invalid batch for Product ID {product.id}.")

            if adjustment.mode == models.AdjustmentMode.QUANTITY:
                if batch.quantity + item.qty_adjusted < 0:
                    raise HTTPException(status_code=400, detail=f"Cannot reduce batch {batch.batch_number} below 0.")

        if adjustment.mode == models.AdjustmentMode.QUANTITY:
            if product.stock_qty + item.qty_adjusted < 0:
                raise HTTPException(status_code=400, detail=f"Cannot reduce total stock for {product.name} below 0.")

            product.stock_qty += item.qty_adjusted
            if batch:
                batch.quantity += item.qty_adjusted

        db_item = models.InventoryAdjustmentItem(
            adjustment_id=db_adj.id,
            product_id=product.id,
            batch_id=batch.id if batch else None,
            qty_available=item.qty_available,
            new_qty_on_hand=item.new_qty_on_hand,
            qty_adjusted=item.qty_adjusted,
        )
        db.add(db_item)

    log_activity(
        db,
        current_user,
        "STOCK_ADJUSTED",
        "InventoryAdjustment",
        db_adj.id,
        f"{adjustment.reason} ({len(adjustment.items)} items)",
    )
    db.commit()
    db.refresh(db_adj)
    return db_adj


@router.get("/adjustments", response_model=List[schemas.InventoryAdjustmentResponse])
def get_inventory_adjustments(
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return (
        db.query(models.InventoryAdjustment)
        .filter(models.InventoryAdjustment.shop_id == current_user.shop_id)
        .order_by(models.InventoryAdjustment.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )
