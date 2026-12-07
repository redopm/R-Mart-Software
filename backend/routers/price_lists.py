from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload
from typing import List

import models
import schemas
from database import get_db
from auth import get_current_user, require_active_subscription, require_inventory_access

router = APIRouter(prefix="/api/price-lists", tags=["Price Lists"])


@router.post("/", response_model=schemas.PriceListResponse)
def create_price_tier(
    tier: schemas.PriceListCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
    _role: models.User = Depends(require_inventory_access),
):
    shop_id = current_user.shop_id
    product = (
        db.query(models.Product)
        .filter(models.Product.id == tier.product_id, models.Product.shop_id == shop_id)
        .first()
    )
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")

    existing = (
        db.query(models.PriceList)
        .filter(
            models.PriceList.shop_id == shop_id,
            models.PriceList.product_id == tier.product_id,
            models.PriceList.tier_name == tier.tier_name,
        )
        .first()
    )
    if existing:
        raise HTTPException(status_code=400, detail=f"Tier '{tier.tier_name}' already exists for this product")

    db_tier = models.PriceList(**tier.model_dump(), shop_id=shop_id)
    db.add(db_tier)
    db.commit()
    db.refresh(db_tier)
    return db_tier


@router.get("/", response_model=List[schemas.PriceListResponse])
def get_all_price_tiers(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return (
        db.query(models.PriceList)
        .options(joinedload(models.PriceList.product))
        .filter(models.PriceList.shop_id == current_user.shop_id)
        .all()
    )


@router.get("/resolve/price")
def resolve_price(
    product_id: int,
    qty: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Returns the best price for a given product and quantity within the current shop."""
    shop_id = current_user.shop_id
    tiers = (
        db.query(models.PriceList)
        .filter(
            models.PriceList.shop_id == shop_id,
            models.PriceList.product_id == product_id,
            models.PriceList.min_qty <= qty,
        )
        .order_by(models.PriceList.min_qty.desc())
        .all()
    )

    if tiers:
        best = tiers[0]
        return {
            "product_id": product_id,
            "qty": qty,
            "tier": best.tier_name,
            "price_per_unit": best.price_per_unit,
            "total": best.price_per_unit * qty,
        }

    product = (
        db.query(models.Product)
        .filter(models.Product.id == product_id, models.Product.shop_id == shop_id)
        .first()
    )
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    return {
        "product_id": product_id,
        "qty": qty,
        "tier": "Default (Retail)",
        "price_per_unit": product.retail_price,
        "total": product.retail_price * qty,
    }


@router.get("/{product_id}", response_model=List[schemas.PriceListResponse])
def get_product_tiers(
    product_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return (
        db.query(models.PriceList)
        .filter(
            models.PriceList.shop_id == current_user.shop_id,
            models.PriceList.product_id == product_id,
        )
        .order_by(models.PriceList.min_qty.asc())
        .all()
    )


@router.delete("/{tier_id}")
def delete_price_tier(
    tier_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
    _role: models.User = Depends(require_inventory_access),
):
    tier = (
        db.query(models.PriceList)
        .filter(models.PriceList.id == tier_id, models.PriceList.shop_id == current_user.shop_id)
        .first()
    )
    if not tier:
        raise HTTPException(status_code=404, detail="Price tier not found")
    db.delete(tier)
    db.commit()
    return {"message": "Price tier deleted"}
