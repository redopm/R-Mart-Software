from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload
from typing import List
from datetime import datetime

import models
import schemas
from database import get_db
from auth import get_current_user, require_active_subscription, require_inventory_access

router = APIRouter(prefix="/api/picklists", tags=["Picklists"], dependencies=[Depends(require_inventory_access)])


@router.get("/", response_model=List[schemas.PicklistResponse])
def get_picklists(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return (
        db.query(models.Picklist)
        .options(
            joinedload(models.Picklist.sales_order).joinedload(models.SalesOrder.customer),
            joinedload(models.Picklist.items).joinedload(models.PicklistItem.product),
        )
        .filter(models.Picklist.shop_id == current_user.shop_id)
        .order_by(models.Picklist.created_at.desc())
        .all()
    )


@router.get("/{picklist_id}", response_model=schemas.PicklistResponse)
def get_picklist(
    picklist_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    pl = (
        db.query(models.Picklist)
        .options(
            joinedload(models.Picklist.sales_order),
            joinedload(models.Picklist.items).joinedload(models.PicklistItem.product),
        )
        .filter(models.Picklist.id == picklist_id, models.Picklist.shop_id == current_user.shop_id)
        .first()
    )
    if not pl:
        raise HTTPException(status_code=404, detail="Picklist not found")
    return pl


@router.patch("/{picklist_id}/pick")
def mark_items_picked(
    picklist_id: int,
    req: schemas.PicklistPickRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
):
    shop_id = current_user.shop_id
    picklist = (
        db.query(models.Picklist)
        .options(joinedload(models.Picklist.items))
        .filter(models.Picklist.id == picklist_id, models.Picklist.shop_id == shop_id)
        .first()
    )

    if not picklist:
        raise HTTPException(status_code=404, detail="Picklist not found")
    if picklist.status == "Completed":
        raise HTTPException(status_code=400, detail="Picklist already completed")

    pick_map = {item["product_id"]: item["quantity_picked"] for item in req.items}
    picklist.status = "In Progress"

    all_picked = True
    for pl_item in picklist.items:
        if pl_item.product_id in pick_map:
            qty = pick_map[pl_item.product_id]
            pl_item.quantity_picked = min(qty, pl_item.quantity_to_pick)
            pl_item.is_picked = pl_item.quantity_picked >= pl_item.quantity_to_pick

        if not pl_item.is_picked:
            all_picked = False

    if all_picked:
        picklist.status = "Completed"
        picklist.completed_at = datetime.utcnow()

        so = (
            db.query(models.SalesOrder)
            .options(joinedload(models.SalesOrder.items))
            .filter(models.SalesOrder.id == picklist.so_id, models.SalesOrder.shop_id == shop_id)
            .first()
        )

        if so:
            for pl_item in picklist.items:
                for so_item in so.items:
                    if so_item.product_id == pl_item.product_id:
                        so_item.quantity_packed += pl_item.quantity_picked
                        break

            fully_packed = all(i.quantity_packed >= i.quantity_ordered for i in so.items)
            if fully_packed and so.status == "Confirmed":
                so.status = "Packed"

    db.commit()
    return {"message": f"Picklist updated. Status: {picklist.status}", "status": picklist.status}
