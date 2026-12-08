"""Plan limits derived from the shop's subscription plan and its latest paid add-ons.

No schema change: the tier comes from `shop.plan_type`, add-on quantities come from
the `plan_code` suffix of the latest paid SubscriptionPayment (e.g. "professional_annual|+2u,+1r").
`None` for a limit means unlimited (legacy yearly_pro / lifetime shops keep their old behaviour).
"""
import re
from typing import Optional

import models

TIER_LIMITS = {
    "standard": {"max_users": 2, "max_registers": 1, "max_locations": 1},
    "professional": {"max_users": 6, "max_registers": 3, "max_locations": 2},
    "premium": {"max_users": 15, "max_registers": 5, "max_locations": 5},
}
TRIAL_TIER = "premium"  # trial advertises "full access"


def _parse_addons(plan_code: str):
    users = registers = locations = 0
    if plan_code and "|" in plan_code:
        suffix = plan_code.split("|", 1)[1]
        for qty, kind in re.findall(r"\+(\d+)([urlURL])", suffix):
            kind = kind.lower()
            if kind == "u":
                users += int(qty)
            elif kind == "r":
                registers += int(qty)
            elif kind == "l":
                locations += int(qty)
    return users, registers, locations


def get_shop_limits(db, shop) -> dict:
    plan_type = (getattr(shop, "plan_type", None) or "trial").lower()
    base = plan_type.split("_")[0]

    if plan_type in ("lifetime", "yearly", "yearly_pro"):
        return {"tier": plan_type, "max_users": None, "max_registers": None, "max_locations": None}

    if plan_type == "trial" or base not in TIER_LIMITS:
        limits = TIER_LIMITS[TRIAL_TIER]
        return {"tier": "trial", **limits}

    limits = dict(TIER_LIMITS[base])
    latest = (
        db.query(models.SubscriptionPayment)
        .filter(
            models.SubscriptionPayment.shop_id == shop.id,
            models.SubscriptionPayment.status == "paid",
        )
        .order_by(models.SubscriptionPayment.paid_at.desc(), models.SubscriptionPayment.id.desc())
        .first()
    )
    if latest and (latest.plan_code or "").lower().startswith(base):
        add_u, add_r, add_l = _parse_addons(latest.plan_code)
        limits["max_users"] += add_u
        limits["max_registers"] += add_r
        limits["max_locations"] += add_l
    return {"tier": base, **limits}


def count_active_users(db, shop_id: int) -> int:
    return (
        db.query(models.User)
        .filter(models.User.shop_id == shop_id, models.User.is_active == True)  # noqa: E712
        .count()
    )


def count_open_registers(db, shop_id: int) -> int:
    return (
        db.query(models.CashSession)
        .filter(models.CashSession.shop_id == shop_id, models.CashSession.status == "Open")
        .count()
    )


def count_active_locations(db, shop_id: int) -> int:
    return (
        db.query(models.StoreLocation)
        .filter(models.StoreLocation.shop_id == shop_id, models.StoreLocation.is_active == True)  # noqa: E712
        .count()
    )


def user_limit_error(db, shop, adding: int = 1) -> Optional[str]:
    """Return an upgrade message if adding `adding` active users would exceed the plan, else None."""
    limits = get_shop_limits(db, shop)
    max_users = limits["max_users"]
    if max_users is None:
        return None
    current = count_active_users(db, shop.id)
    if current + adding > max_users:
        return (
            f"User limit reached: your {limits['tier'].title()} plan allows {max_users} users "
            f"(you have {current}). Upgrade your plan or buy Additional Users in Store Settings → Subscription."
        )
    return None


def register_limit_error(db, shop, adding: int = 1) -> Optional[str]:
    """Return an upgrade message if opening another concurrent cash register would exceed the plan."""
    limits = get_shop_limits(db, shop)
    max_regs = limits["max_registers"]
    if max_regs is None:
        return None
    current = count_open_registers(db, shop.id)
    if current + adding > max_regs:
        return (
            f"Register limit reached: your {limits['tier'].title()} plan allows {max_regs} active register(s) "
            f"({current} open). Close a register or upgrade / buy Additional Registers in Store Settings → Subscription."
        )
    return None


def location_limit_error(db, shop, adding: int = 1) -> Optional[str]:
    """Return an upgrade message if adding/activating another store location would exceed the plan."""
    limits = get_shop_limits(db, shop)
    max_locs = limits["max_locations"]
    if max_locs is None:
        return None
    current = count_active_locations(db, shop.id)
    if current + adding > max_locs:
        return (
            f"Location limit reached: your {limits['tier'].title()} plan allows {max_locs} active location(s) "
            f"(you have {current}). Upgrade / buy Additional Storage Locations in Store Settings → Subscription."
        )
    return None
