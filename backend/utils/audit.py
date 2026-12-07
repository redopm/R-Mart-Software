import models


def log_activity(
    db,
    current_user,
    action: str,
    entity_type: str,
    entity_id=None,
    details: str = "",
):
    """Add an ActivityLog entry for the current shop without raising on failure."""
    try:
        if not current_user or not current_user.shop_id:
            return
        entry = models.ActivityLog(
            shop_id=current_user.shop_id,
            user_id=current_user.id,
            user_email=current_user.username,
            action=action,
            entity_type=entity_type,
            entity_id=str(entity_id) if entity_id is not None else None,
            details=details[:500] if details else None,
        )
        db.add(entry)
    except Exception:
        pass
