from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
import models, schemas
from database import get_db
from auth import get_current_user, require_active_subscription, require_inventory_access

router = APIRouter(prefix="/api/categories", tags=["Categories"])


@router.post("/", response_model=schemas.CategoryResponse)
def create_category(
    category: schemas.CategoryCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
    _role: models.User = Depends(require_inventory_access),
):
    shop_id = current_user.shop_id
    if category.parent_id:
        parent = (
            db.query(models.Category)
            .filter(models.Category.id == category.parent_id, models.Category.shop_id == shop_id)
            .first()
        )
        if not parent:
            raise HTTPException(status_code=404, detail="Parent category not found")

    db_cat = models.Category(**category.model_dump(), shop_id=shop_id)
    db.add(db_cat)
    db.commit()
    db.refresh(db_cat)
    return db_cat


@router.get("/", response_model=List[schemas.CategoryResponse])
def get_categories(
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return (
        db.query(models.Category)
        .filter(models.Category.shop_id == current_user.shop_id)
        .offset(skip)
        .limit(limit)
        .all()
    )
