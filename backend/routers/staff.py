from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session
import models
import schemas
from database import get_db
from auth import require_admin
from utils.audit import log_activity

router = APIRouter(prefix="/api/staff", tags=["Staff & Activity Logs"])


@router.get("/", response_model=List[schemas.StaffResponse])
def list_staff(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    return (
        db.query(models.User)
        .filter(models.User.shop_id == current_user.shop_id)
        .order_by(models.User.id.asc())
        .all()
    )


@router.post("/", response_model=schemas.StaffResponse)
def invite_staff(
    req: schemas.StaffCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    email = req.email.strip().lower()
    if not email or "@" not in email:
        raise HTTPException(status_code=400, detail="Valid email address is required")

    existing = db.query(models.User).filter(func.lower(models.User.username) == email).first()
    if existing:
        if existing.shop_id == current_user.shop_id:
            raise HTTPException(status_code=400, detail="This user is already in your shop staff list.")
        raise HTTPException(status_code=400, detail="This email already belongs to another shop.")

    staff_user = models.User(
        username=email,
        display_name=req.display_name or email.split("@")[0],
        hashed_password="firebase_managed",
        role=req.role,
        shop_id=current_user.shop_id,
        is_active=True,
    )
    db.add(staff_user)
    db.flush()

    log_activity(
        db,
        current_user,
        "STAFF_ADDED",
        "User",
        staff_user.id,
        f"Added {email} as {req.role.value}",
    )
    db.commit()
    db.refresh(staff_user)
    return staff_user


@router.patch("/{user_id}", response_model=schemas.StaffResponse)
def update_staff(
    user_id: int,
    req: schemas.StaffUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    target = (
        db.query(models.User)
        .filter(models.User.id == user_id, models.User.shop_id == current_user.shop_id)
        .first()
    )
    if not target:
        raise HTTPException(status_code=404, detail="Staff member not found")

    if target.id == current_user.id:
        if req.is_active is False:
            raise HTTPException(status_code=400, detail="You cannot deactivate your own admin account.")
        if req.role and req.role != models.UserRole.ADMIN:
            raise HTTPException(status_code=400, detail="You cannot demote your own admin role.")

    if req.display_name is not None:
        target.display_name = req.display_name
    if req.role is not None:
        target.role = req.role
    if req.is_active is not None:
        target.is_active = req.is_active

    log_activity(
        db,
        current_user,
        "STAFF_UPDATED",
        "User",
        target.id,
        f"Updated {target.username} (role={target.role.value}, active={target.is_active})",
    )
    db.commit()
    db.refresh(target)
    return target


@router.get("/activity-logs", response_model=List[schemas.ActivityLogResponse])
def list_activity_logs(
    limit: int = 200,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    return (
        db.query(models.ActivityLog)
        .filter(models.ActivityLog.shop_id == current_user.shop_id)
        .order_by(models.ActivityLog.created_at.desc())
        .limit(limit)
        .all()
    )
