from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from typing import List
import models, schemas
from database import get_db
from auth import get_current_user, require_active_subscription

router = APIRouter(prefix="/api/vendors", tags=["Vendors"])


@router.post("/", response_model=schemas.VendorResponse)
def create_vendor(
    vendor: schemas.VendorCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
):
    db_ven = models.Vendor(**vendor.model_dump(), shop_id=current_user.shop_id)
    db.add(db_ven)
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
