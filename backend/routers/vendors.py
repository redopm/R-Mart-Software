from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
import models, schemas
from database import get_db
from auth import get_current_user, require_active_subscription, require_inventory_access
from utils.audit import log_activity

router = APIRouter(prefix="/api/vendors", tags=["Vendors"], dependencies=[Depends(require_inventory_access)])


@router.post("/", response_model=schemas.VendorResponse)
def create_vendor(
    vendor: schemas.VendorCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
):
    db_ven = models.Vendor(**vendor.model_dump(), shop_id=current_user.shop_id)
    db.add(db_ven)
    db.flush()
    log_activity(db, current_user, "VENDOR_CREATED", "Vendor", db_ven.id, f"Created {db_ven.display_name or db_ven.name}")
    db.commit()
    db.refresh(db_ven)
    return db_ven


@router.get("/", response_model=List[schemas.VendorResponse])
def get_vendors(
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return (
        db.query(models.Vendor)
        .filter(models.Vendor.shop_id == current_user.shop_id)
        .offset(skip)
        .limit(limit)
        .all()
    )


@router.put("/{vendor_id}", response_model=schemas.VendorResponse)
def update_vendor(
    vendor_id: int,
    vendor: schemas.VendorCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
):
    db_ven = (
        db.query(models.Vendor)
        .filter(models.Vendor.id == vendor_id, models.Vendor.shop_id == current_user.shop_id)
        .first()
    )
    if not db_ven:
        raise HTTPException(status_code=404, detail="Vendor not found!")

    for key, val in vendor.model_dump().items():
        setattr(db_ven, key, val)

    log_activity(db, current_user, "VENDOR_UPDATED", "Vendor", db_ven.id, f"Updated {db_ven.display_name or db_ven.name}")
    db.commit()
    db.refresh(db_ven)
    return db_ven


@router.delete("/{vendor_id}")
def delete_vendor(
    vendor_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
):
    shop_id = current_user.shop_id
    db_ven = (
        db.query(models.Vendor)
        .filter(models.Vendor.id == vendor_id, models.Vendor.shop_id == shop_id)
        .first()
    )
    if not db_ven:
        raise HTTPException(status_code=404, detail="Vendor not found!")

    has_po = db.query(models.PurchaseOrder).filter(models.PurchaseOrder.vendor_id == vendor_id, models.PurchaseOrder.shop_id == shop_id).first()
    has_bill = db.query(models.Bill).filter(models.Bill.vendor_id == vendor_id, models.Bill.shop_id == shop_id).first()
    if has_po or has_bill:
        raise HTTPException(status_code=400, detail="Cannot delete vendor with existing Purchase Orders or Bills.")

    log_activity(db, current_user, "VENDOR_DELETED", "Vendor", db_ven.id, f"Deleted {db_ven.display_name or db_ven.name}")
    db.delete(db_ven)
    db.commit()
    return {"message": "Vendor deleted"}
