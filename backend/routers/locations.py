from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

import models
import schemas
from database import get_db
from auth import get_current_user, require_admin
from utils.audit import log_activity
from utils.plan_limits import location_limit_error

router = APIRouter(prefix="/api/locations", tags=["Store Locations"])


def _ensure_primary_location(db: Session, shop: models.Shop) -> None:
    """Ensure every shop has its default Primary Store location seeded."""
    existing = (
        db.query(models.StoreLocation.id)
        .filter(models.StoreLocation.shop_id == shop.id)
        .first()
    )
    if existing:
        return
    primary = models.StoreLocation(
        shop_id=shop.id,
        name=shop.name or "Main Store",
        code="MAIN",
        address=shop.address,
        phone=shop.phone,
        is_primary=True,
        is_active=True,
    )
    db.add(primary)
    db.commit()


@router.get("/", response_model=List[schemas.StoreLocationResponse])
def list_locations(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    shop = db.query(models.Shop).filter(models.Shop.id == current_user.shop_id).first()
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")
    _ensure_primary_location(db, shop)
    return (
        db.query(models.StoreLocation)
        .filter(models.StoreLocation.shop_id == shop.id)
        .order_by(models.StoreLocation.is_primary.desc(), models.StoreLocation.id.asc())
        .all()
    )


@router.post("/", response_model=schemas.StoreLocationResponse)
def create_location(
    req: schemas.StoreLocationCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    shop = db.query(models.Shop).filter(models.Shop.id == current_user.shop_id).first()
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")
    _ensure_primary_location(db, shop)

    clean_name = (req.name or "").strip()[:80]
    if not clean_name:
        raise HTTPException(status_code=400, detail="Location name is required")

    limit_msg = location_limit_error(db, shop, adding=1)
    if limit_msg:
        raise HTTPException(status_code=403, detail=limit_msg)

    loc = models.StoreLocation(
        shop_id=shop.id,
        name=clean_name,
        code=(req.code or "").strip().upper()[:12] or None,
        address=req.address,
        phone=req.phone,
        is_primary=False,
        is_active=True,
    )
    db.add(loc)
    db.flush()
    log_activity(db, current_user, "LOCATION_ADDED", "StoreLocation", loc.id, f"Added location {clean_name}")
    db.commit()
    db.refresh(loc)
    return loc


@router.patch("/{loc_id}", response_model=schemas.StoreLocationResponse)
def update_location(
    loc_id: int,
    req: schemas.StoreLocationUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    loc = (
        db.query(models.StoreLocation)
        .filter(models.StoreLocation.id == loc_id, models.StoreLocation.shop_id == current_user.shop_id)
        .first()
    )
    if not loc:
        raise HTTPException(status_code=404, detail="Location not found")

    if req.is_active is False and loc.is_primary:
        raise HTTPException(status_code=400, detail="Cannot deactivate the primary store location.")

    if req.is_active is True and not loc.is_active:
        shop = db.query(models.Shop).filter(models.Shop.id == current_user.shop_id).first()
        limit_msg = location_limit_error(db, shop, adding=1)
        if limit_msg:
            raise HTTPException(status_code=403, detail=limit_msg)

    if req.name is not None:
        clean_name = req.name.strip()[:80]
        if not clean_name:
            raise HTTPException(status_code=400, detail="Location name cannot be empty")
        loc.name = clean_name
    if req.code is not None:
        loc.code = req.code.strip().upper()[:12] or None
    if req.address is not None:
        loc.address = req.address
    if req.phone is not None:
        loc.phone = req.phone
    if req.is_active is not None:
        loc.is_active = req.is_active

    db.commit()
    db.refresh(loc)
    return loc


@router.delete("/{loc_id}")
def delete_location(
    loc_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    loc = (
        db.query(models.StoreLocation)
        .filter(models.StoreLocation.id == loc_id, models.StoreLocation.shop_id == current_user.shop_id)
        .first()
    )
    if not loc:
        raise HTTPException(status_code=404, detail="Location not found")
    if loc.is_primary:
        raise HTTPException(status_code=400, detail="Cannot delete primary store location.")
    db.delete(loc)
    db.commit()
    return {"status": "deleted", "id": loc_id}
