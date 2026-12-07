import datetime
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload
from typing import List
import models, schemas
from database import get_db
from auth import get_current_user, require_active_subscription, require_inventory_access
from utils.audit import log_activity

router = APIRouter(prefix="/api/products/{product_id}/batches", tags=["Batches"], dependencies=[Depends(require_inventory_access)])
expiring_router = APIRouter(prefix="/api/batches", tags=["Batches"], dependencies=[Depends(require_inventory_access)])


@router.post("/", response_model=schemas.BatchResponse)
def create_batch(
    product_id: int,
    batch: schemas.BatchCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
):
    shop_id = current_user.shop_id
    product = (
        db.query(models.Product)
        .filter(models.Product.id == product_id, models.Product.shop_id == shop_id)
        .first()
    )
    if not product:
        raise HTTPException(status_code=404, detail="Product not found!")

    qty = round(float(batch.quantity), 3)
    db_batch = models.Batch(
        batch_number=batch.batch_number,
        mfg_date=batch.mfg_date,
        expiry_date=batch.expiry_date,
        quantity=qty,
        product_id=product_id,
        shop_id=shop_id,
    )
    db.add(db_batch)

    product.stock_qty = round(float(product.stock_qty or 0.0) + qty, 3)
    log_activity(
        db,
        current_user,
        "BATCH_ADDED",
        "Batch",
        batch.batch_number,
        f"Added {qty} units of {product.name}",
    )

    db.commit()
    db.refresh(db_batch)
    return db_batch


@router.get("/", response_model=List[schemas.BatchResponse])
def get_batches(
    product_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    product = (
        db.query(models.Product)
        .filter(models.Product.id == product_id, models.Product.shop_id == current_user.shop_id)
        .first()
    )
    if not product:
        raise HTTPException(status_code=404, detail="Product not found!")
    return product.batches


@expiring_router.get("/")
def list_all_shop_batches(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    today = datetime.date.today()
    batches = (
        db.query(models.Batch)
        .options(joinedload(models.Batch.product))
        .filter(models.Batch.shop_id == current_user.shop_id)
        .order_by(models.Batch.expiry_date.asc(), models.Batch.id.desc())
        .all()
    )
    return [
        {
            "id": b.id,
            "product_id": b.product_id,
            "product_name": b.product.name if b.product else f"Product #{b.product_id}",
            "batch_number": b.batch_number,
            "mfg_date": b.mfg_date.isoformat() if b.mfg_date else None,
            "expiry_date": b.expiry_date.isoformat() if b.expiry_date else None,
            "quantity": b.quantity,
            "days_left": (b.expiry_date - today).days if b.expiry_date else None,
        }
        for b in batches
    ]


@expiring_router.get("/expiring")
def list_expiring_batches(
    days: int = 30,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    today = datetime.date.today()
    cutoff = today + datetime.timedelta(days=days)
    batches = (
        db.query(models.Batch)
        .options(joinedload(models.Batch.product))
        .filter(
            models.Batch.shop_id == current_user.shop_id,
            models.Batch.quantity > 0,
            models.Batch.expiry_date.isnot(None),
            models.Batch.expiry_date <= cutoff,
        )
        .order_by(models.Batch.expiry_date.asc())
        .all()
    )
    return [
        {
            "id": b.id,
            "product_id": b.product_id,
            "product_name": b.product.name if b.product else f"Product #{b.product_id}",
            "batch_number": b.batch_number,
            "expiry_date": b.expiry_date.isoformat(),
            "quantity": b.quantity,
            "days_left": (b.expiry_date - today).days,
        }
        for b in batches
    ]


@expiring_router.put("/{batch_id}", response_model=schemas.BatchResponse)
def update_batch(
    batch_id: int,
    payload: schemas.BatchUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
):
    shop_id = current_user.shop_id
    db_batch = (
        db.query(models.Batch)
        .filter(models.Batch.id == batch_id, models.Batch.shop_id == shop_id)
        .first()
    )
    if not db_batch:
        raise HTTPException(status_code=404, detail="Batch not found!")

    product = (
        db.query(models.Product)
        .filter(models.Product.id == db_batch.product_id, models.Product.shop_id == shop_id)
        .first()
    )

    if payload.batch_number is not None:
        db_batch.batch_number = payload.batch_number
    if payload.mfg_date is not None:
        db_batch.mfg_date = payload.mfg_date
    if payload.expiry_date is not None:
        db_batch.expiry_date = payload.expiry_date
    if payload.quantity is not None:
        new_qty = round(max(0.0, float(payload.quantity)), 3)
        delta = round(new_qty - float(db_batch.quantity or 0.0), 3)
        db_batch.quantity = new_qty
        if product:
            product.stock_qty = round(max(0.0, float(product.stock_qty or 0.0) + delta), 3)

    log_activity(
        db,
        current_user,
        "BATCH_UPDATED",
        "Batch",
        db_batch.batch_number,
        f"Updated batch #{db_batch.id} (qty={db_batch.quantity})",
    )
    db.commit()
    db.refresh(db_batch)
    return db_batch


@expiring_router.delete("/{batch_id}")
def delete_batch(
    batch_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
):
    shop_id = current_user.shop_id
    db_batch = (
        db.query(models.Batch)
        .filter(models.Batch.id == batch_id, models.Batch.shop_id == shop_id)
        .first()
    )
    if not db_batch:
        raise HTTPException(status_code=404, detail="Batch not found!")

    product = (
        db.query(models.Product)
        .filter(models.Product.id == db_batch.product_id, models.Product.shop_id == shop_id)
        .first()
    )
    if product:
        product.stock_qty = round(max(0.0, float(product.stock_qty or 0.0) - float(db_batch.quantity or 0.0)), 3)

    log_activity(
        db,
        current_user,
        "BATCH_DELETED",
        "Batch",
        db_batch.batch_number,
        f"Deleted batch #{db_batch.id} (removed qty={db_batch.quantity})",
    )
    db.delete(db_batch)
    db.commit()
    return {"message": "Batch deleted"}
