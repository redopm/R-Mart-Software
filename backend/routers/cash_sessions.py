from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func
import json
from typing import List
from datetime import datetime

import models
import schemas
from database import get_db
from auth import get_current_user, require_pos_access
from utils.plan_limits import register_limit_error

router = APIRouter(prefix="/api/cash-sessions", tags=["Cash Sessions"], dependencies=[Depends(require_pos_access)])


@router.post("/open", response_model=schemas.CashSessionResponse)
def open_session(
    req: schemas.CashSessionOpen,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Open a cash register session (multi-register up to plan's max_registers)."""
    shop_id = current_user.shop_id
    shop = db.query(models.Shop).filter(models.Shop.id == shop_id).first()
    reg_name = (req.register_name or "Register 1").strip()[:40] or "Register 1"

    existing = (
        db.query(models.CashSession)
        .filter(
            models.CashSession.shop_id == shop_id,
            models.CashSession.status == "Open",
            models.CashSession.register_name == reg_name,
        )
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=400,
            detail=f"Register '{reg_name}' already has an open session. Close it before opening a new one.",
        )

    limit_msg = register_limit_error(db, shop, adding=1) if shop else None
    if limit_msg:
        raise HTTPException(status_code=403, detail=limit_msg)

    session = models.CashSession(
        shop_id=shop_id,
        cashier_id=current_user.id,
        register_name=reg_name,
        opening_balance=req.opening_balance,
        expected_cash=req.opening_balance,
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return session


def _calc_sales_totals(db, shop_id: int, since):
    """Helper to calculate sales totals by payment mode (including Split payments) for a shop since a given time."""
    sales = (
        db.query(models.Sale)
        .filter(
            models.Sale.shop_id == shop_id,
            models.Sale.created_at >= since,
        )
        .all()
    )
    cash = 0.0
    card = 0.0
    upi = 0.0
    udhaar = 0.0
    for s in sales:
        if s.payment_mode == models.PaymentMode.SPLIT and s.split_payments_json:
            try:
                legs = json.loads(s.split_payments_json)
                for leg in legs:
                    mode = str(leg.get("mode", "")).strip()
                    amt = float(leg.get("amount", 0.0) or 0.0)
                    if mode == "Cash":
                        cash += amt
                    elif mode == "Card":
                        card += amt
                    elif mode == "UPI":
                        upi += amt
                    elif mode == "Udhaar":
                        udhaar += amt
                continue
            except Exception:
                pass
        amt = float(s.final_amount or 0.0)
        if s.payment_mode == models.PaymentMode.CASH:
            cash += amt
        elif s.payment_mode == models.PaymentMode.CARD:
            card += amt
        elif s.payment_mode == models.PaymentMode.UPI:
            upi += amt
        elif s.payment_mode == models.PaymentMode.UDHAAR:
            udhaar += amt

    return round(cash, 2), round(card, 2), round(upi, 2), round(udhaar, 2)


@router.get("/active", response_model=schemas.CashSessionResponse)
def get_active_session(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Get the currently active session for this shop."""
    shop_id = current_user.shop_id
    session = (
        db.query(models.CashSession)
        .filter(models.CashSession.shop_id == shop_id, models.CashSession.status == "Open")
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="No active session")

    cash, card, upi, udhaar = _calc_sales_totals(db, shop_id, session.opened_at)
    session.cash_sales_total = cash
    session.upi_sales_total = card + upi
    session.udhaar_total = udhaar
    session.expected_cash = session.opening_balance + session.cash_sales_total

    db.commit()
    db.refresh(session)
    return session


@router.patch("/{session_id}/close", response_model=schemas.CashSessionResponse)
def close_session(
    session_id: int,
    req: schemas.CashSessionClose,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Close the session with actual closing cash count."""
    shop_id = current_user.shop_id
    session = (
        db.query(models.CashSession)
        .filter(
            models.CashSession.id == session_id,
            models.CashSession.shop_id == shop_id,
            models.CashSession.status == "Open",
        )
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Active session not found")

    cash, card, upi, udhaar = _calc_sales_totals(db, shop_id, session.opened_at)
    session.cash_sales_total = cash
    session.upi_sales_total = card + upi
    session.udhaar_total = udhaar
    session.expected_cash = session.opening_balance + session.cash_sales_total
    session.closing_balance = req.closing_balance
    session.difference = session.expected_cash - req.closing_balance
    session.status = "Closed"
    session.closed_at = datetime.utcnow()
    session.notes = req.notes

    db.commit()
    db.refresh(session)
    return session


@router.get("/", response_model=List[schemas.CashSessionResponse])
def list_sessions(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return (
        db.query(models.CashSession)
        .filter(models.CashSession.shop_id == current_user.shop_id)
        .order_by(models.CashSession.opened_at.desc())
        .all()
    )
