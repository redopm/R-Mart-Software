"""Daily idempotent trial-expiry reminder job (3-day, 1-day, and expired stages).

Run manually or via cron inside backend/:
  python send_expiry_reminders.py
"""
import datetime
import os
import sys

_BASE_DIR = os.path.dirname(os.path.abspath(__file__))
if _BASE_DIR not in sys.path:
    sys.path.insert(0, _BASE_DIR)

from auth import is_shop_subscription_active  # noqa: E402
from database import SessionLocal, engine  # noqa: E402
import migrate_db  # noqa: E402
import models  # noqa: E402
from utils.mailer import send_trial_expiry_reminder  # noqa: E402


def _stage_for_shop(effective_status: str, days_remaining: int):
    if effective_status == "expired":
        return "expired", 0
    if effective_status == "trialing":
        if days_remaining <= 1:
            return "1d", 1
        if days_remaining <= 3:
            return "3d", days_remaining
    return None, days_remaining


def run_reminders(db=None) -> dict:
    own_session = db is None
    if own_session:
        migrate_db.run_migrations(engine)
        db = SessionLocal()

    processed = 0
    triggered = 0
    emails_sent = 0
    skipped = 0
    try:
        shops = db.query(models.Shop).all()
        for shop in shops:
            processed += 1
            _, days_left, eff_status = is_shop_subscription_active(shop)
            stage, mail_days = _stage_for_shop(eff_status, days_left)
            if not stage or getattr(shop, "last_reminder_stage", None) == stage:
                skipped += 1
                continue

            res = send_trial_expiry_reminder(shop, mail_days)
            shop.last_reminder_stage = stage
            triggered += 1
            if res.get("sent"):
                emails_sent += 1

        if triggered:
            db.commit()
    finally:
        if own_session:
            db.close()

    return {
        "processed": processed,
        "triggered": triggered,
        "emails_sent": emails_sent,
        "skipped": skipped,
        "timestamp": datetime.datetime.utcnow().isoformat() + "Z",
    }


if __name__ == "__main__":
    summary = run_reminders()
    print(f"[{summary['timestamp']}] Reminders summary: {summary}")
