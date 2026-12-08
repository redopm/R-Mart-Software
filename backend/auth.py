import datetime
import math
import os
import firebase_admin
from firebase_admin import credentials, auth as firebase_auth
from fastapi import HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy import func
from sqlalchemy.orm import Session
from database import get_db
import models

_BASE_DIR = os.path.dirname(os.path.abspath(__file__))
_firebase_initialized = False


def _init_firebase():
    global _firebase_initialized
    if _firebase_initialized:
        return

    env_path = os.getenv("FIREBASE_CREDENTIALS_PATH", "").strip()
    key_file = None
    if env_path and os.path.exists(env_path):
        key_file = env_path
    else:
        for f in os.listdir(_BASE_DIR):
            if f.endswith(".json") and "firebase" in f.lower():
                key_file = os.path.join(_BASE_DIR, f)
                break

    if not key_file:
        print("WARNING: No Firebase service account JSON found! Firebase token verification will fail.")
        _firebase_initialized = True
        return

    try:
        cred = credentials.Certificate(key_file)
        firebase_admin.initialize_app(cred)
        print(f"Firebase Admin SDK initialized with: {os.path.basename(key_file)}")
    except ValueError:
        pass
    except Exception as e:
        print(f"ERROR initializing Firebase Admin SDK: {e}")

    _firebase_initialized = True


_init_firebase()

security = HTTPBearer(auto_error=True)


def _create_default_shop_for_user(db: Session, email: str) -> models.Shop:
    trial_days = int(os.getenv("TRIAL_DAYS", "14"))
    prefix_name = email.split("@")[0].replace(".", " ").replace("_", " ").title()
    shop = models.Shop(
        name=f"{prefix_name} Store",
        owner_email=email,
        upi_merchant_name=f"{prefix_name} Store",
        plan_type="trial",
        subscription_status="trialing",
        trial_ends_at=datetime.datetime.utcnow() + datetime.timedelta(days=trial_days),
    )
    db.add(shop)
    db.flush()
    return shop


def get_current_user(
    auth_credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db),
):
    """Verify Firebase ID token, auto-sync User + Shop tenant if first login."""
    token = auth_credentials.credentials

    try:
        decoded_token = firebase_auth.verify_id_token(token)
    except firebase_auth.ExpiredIdTokenError:
        raise HTTPException(
            status_code=401,
            detail="Token has expired. Please login again.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except firebase_auth.RevokedIdTokenError:
        raise HTTPException(
            status_code=401,
            detail="Token has been revoked. Please login again.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except firebase_admin.exceptions.InvalidArgumentError as e:
        raise HTTPException(
            status_code=401,
            detail=f"Invalid token format: {str(e)}",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except Exception as e:
        raise HTTPException(
            status_code=401,
            detail=f"Authentication failed: {type(e).__name__}: {str(e)}",
            headers={"WWW-Authenticate": "Bearer"},
        )

    uid = decoded_token["uid"]
    email = (decoded_token.get("email") or f"{uid}@chhotashop.local").strip().lower()

    user = db.query(models.User).filter(func.lower(models.User.username) == email).first()
    if not user:
        shop = _create_default_shop_for_user(db, email)
        user = models.User(
            username=email,
            hashed_password="firebase_managed",
            role=models.UserRole.ADMIN,
            shop_id=shop.id,
            is_active=True,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    else:
        if user.is_active is False:
            raise HTTPException(
                status_code=403,
                detail="Your staff account has been deactivated by the shop owner.",
            )
        if user.shop_id is None:
            shop = _create_default_shop_for_user(db, email)
            user.shop_id = shop.id
            db.commit()
            db.refresh(user)

    return user


def require_admin(current_user: models.User = Depends(get_current_user)):
    """Restrict management/analytics/settings endpoints to shop admins."""
    if current_user.role != models.UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Admin access required for this action.")
    return current_user


def require_roles(*allowed_roles: models.UserRole):
    def _checker(current_user: models.User = Depends(get_current_user)):
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=403,
                detail="You do not have permission to access this module.",
            )
        return current_user

    return _checker


require_inventory_access = require_roles(models.UserRole.ADMIN, models.UserRole.INVENTORY_MANAGER)
require_pos_access = require_roles(models.UserRole.ADMIN, models.UserRole.CASHIER)


def is_shop_subscription_active(shop: models.Shop) -> tuple[bool, int, str]:
    """Return (is_active, days_remaining, effective_status) for a Shop."""
    if not shop:
        return False, 0, "expired"

    now = datetime.datetime.utcnow()

    if shop.plan_type == "lifetime":
        return True, 9999, "active"

    if shop.subscription_status == "active" and shop.subscription_ends_at and shop.subscription_ends_at > now:
        delta = (shop.subscription_ends_at - now).total_seconds()
        return True, max(1, math.ceil(delta / 86400)), "active"

    if shop.trial_ends_at and shop.trial_ends_at > now:
        delta = (shop.trial_ends_at - now).total_seconds()
        return True, max(1, math.ceil(delta / 86400)), "trialing"

    return False, 0, "expired"


def require_active_subscription(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Gate core write operations when trial/yearly subscription has expired."""
    if os.getenv("SUBSCRIPTION_ENFORCEMENT", "true").lower() != "true":
        return current_user

    shop = db.query(models.Shop).filter(models.Shop.id == current_user.shop_id).first()
    is_active, _, _ = is_shop_subscription_active(shop)
    if not is_active:
        raise HTTPException(
            status_code=402,
            detail={
                "message": "Your ChhotaShop trial/subscription has expired. Renew your yearly plan to continue billing.",
                "code": "SUBSCRIPTION_REQUIRED",
            },
        )
    return current_user


def is_super_admin_email(email: str) -> bool:
    raw = os.getenv("SUPER_ADMIN_EMAILS", "chhotashop@gmail.com,opmaury001@gmail.com,ikkishprep@gmail.com")
    allowlist = {e.strip().lower() for e in raw.split(",") if e.strip()}
    return (email or "").strip().lower() in allowlist


def require_super_admin(current_user: models.User = Depends(get_current_user)) -> models.User:
    if not is_super_admin_email(current_user.username):
        raise HTTPException(status_code=403, detail="Super-Admin access required")
    return current_user
