from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from firebase_admin import auth as firebase_auth
from sqlalchemy import func
from sqlalchemy.orm import Session
import models
import schemas
from database import get_db
from auth import require_admin
from utils.audit import log_activity
from utils.plan_limits import user_limit_error

router = APIRouter(prefix="/api/staff", tags=["Staff & Activity Logs"])


def _provision_firebase_password(email: str, password: str, display_name: Optional[str] = None) -> None:
    """Create or update Firebase Auth password for a staff login without storing passwords locally."""
    clean_pw = (password or "").strip()
    if len(clean_pw) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters long.")
    try:
        firebase_auth.create_user(
            email=email,
            password=clean_pw,
            display_name=display_name or email.split("@")[0],
        )
    except firebase_auth.EmailAlreadyExistsError:
        try:
            fb_user = firebase_auth.get_user_by_email(email)
            firebase_auth.update_user(
                fb_user.uid,
                password=clean_pw,
                display_name=display_name or fb_user.display_name,
            )
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"Could not set Firebase login password: {str(exc)}")
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Could not set Firebase login password: {str(exc)}")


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

    shop = db.query(models.Shop).filter(models.Shop.id == current_user.shop_id).first()
    limit_msg = user_limit_error(db, shop, adding=1)
    if limit_msg:
        raise HTTPException(status_code=403, detail=limit_msg)

    firebase_provisioned = False
    clean_pw = (req.password or "").strip()
    if clean_pw:
        _provision_firebase_password(email, clean_pw, req.display_name)
        firebase_provisioned = True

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
    return schemas.StaffResponse(
        id=staff_user.id,
        username=staff_user.username,
        display_name=staff_user.display_name,
        role=staff_user.role,
        is_active=staff_user.is_active,
        firebase_provisioned=firebase_provisioned,
    )


@router.post("/{user_id}/set-password")
def set_staff_password(
    user_id: int,
    req: schemas.StaffSetPasswordRequest,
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

    clean_pw = (req.password or "").strip()
    if len(clean_pw) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters long.")

    try:
        fb_user = firebase_auth.get_user_by_email(target.username)
        firebase_auth.update_user(fb_user.uid, password=clean_pw)
    except firebase_auth.UserNotFoundError:
        try:
            firebase_auth.create_user(
                email=target.username,
                password=clean_pw,
                display_name=target.display_name or target.username.split("@")[0],
            )
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"Could not create Firebase login: {str(exc)}")
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Could not update Firebase login password: {str(exc)}")

    log_activity(
        db,
        current_user,
        "STAFF_PASSWORD_SET",
        "User",
        target.id,
        f"Set/reset login password for {target.username}",
    )
    db.commit()
    return {"status": "ok", "email": target.username, "message": "Login password updated successfully."}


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

    if req.is_active is True and not target.is_active:
        shop = db.query(models.Shop).filter(models.Shop.id == current_user.shop_id).first()
        limit_msg = user_limit_error(db, shop, adding=1)
        if limit_msg:
            raise HTTPException(status_code=403, detail=limit_msg)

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
