from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
import models, schemas
from database import get_db
from auth import get_current_user, require_active_subscription, require_inventory_access

router = APIRouter(prefix="/api/item-groups", tags=["Item Groups"])


@router.post("/", response_model=schemas.ItemGroupResponse)
def create_item_group(
    group: schemas.ItemGroupCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
    _role: models.User = Depends(require_inventory_access),
):
    shop_id = current_user.shop_id
    if group.category_id:
        cat = (
            db.query(models.Category)
            .filter(models.Category.id == group.category_id, models.Category.shop_id == shop_id)
            .first()
        )
        if not cat:
            raise HTTPException(status_code=404, detail="Category not found!")

    db_group = models.ItemGroup(**group.dict(), shop_id=shop_id)
    db.add(db_group)
    db.commit()
    db.refresh(db_group)
    return db_group


@router.get("/", response_model=List[schemas.ItemGroupResponse])
def get_item_groups(
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return (
        db.query(models.ItemGroup)
        .filter(models.ItemGroup.shop_id == current_user.shop_id)
        .offset(skip)
        .limit(limit)
        .all()
    )


@router.get("/{group_id}", response_model=schemas.ItemGroupResponse)
def get_item_group(
    group_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    group = (
        db.query(models.ItemGroup)
        .filter(models.ItemGroup.id == group_id, models.ItemGroup.shop_id == current_user.shop_id)
        .first()
    )
    if not group:
        raise HTTPException(status_code=404, detail="Item Group not found!")
    return group


@router.put("/{group_id}", response_model=schemas.ItemGroupResponse)
def update_item_group(
    group_id: int,
    group: schemas.ItemGroupCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
    _role: models.User = Depends(require_inventory_access),
):
    shop_id = current_user.shop_id
    db_group = (
        db.query(models.ItemGroup)
        .filter(models.ItemGroup.id == group_id, models.ItemGroup.shop_id == shop_id)
        .first()
    )
    if not db_group:
        raise HTTPException(status_code=404, detail="Item Group not found!")

    for key, value in group.dict().items():
        setattr(db_group, key, value)

    db.commit()
    db.refresh(db_group)
    return db_group


@router.delete("/{group_id}")
def delete_item_group(
    group_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
    _role: models.User = Depends(require_inventory_access),
):
    db_group = (
        db.query(models.ItemGroup)
        .filter(models.ItemGroup.id == group_id, models.ItemGroup.shop_id == current_user.shop_id)
        .first()
    )
    if not db_group:
        raise HTTPException(status_code=404, detail="Item Group not found!")

    db.delete(db_group)
    db.commit()
    return {"detail": "Item Group deleted successfully"}
