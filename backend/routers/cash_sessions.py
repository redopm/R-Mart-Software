from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import List
from datetime import datetime

import models
import schemas
from database import get_db
from auth import get_current_user

router = APIRouter(prefix="/api/cash-sessions", tags=["Cash Sessions"])


@router.post("/open", response_model=schemas.CashSessionResponse)
def open_session(
    req: schemas.CashSessionOpen,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Open a new cash register session with an opening balance."""
    shop_id = current_user.shop_id
    existing = (
        db.query(models.CashSession)
        .filter(models.CashSession.shop_id == shop_id, models.CashSession.status == "Open")
        .first()
    )
    if existing:
        raise HTTPException(status_code=400, detail="A session is already open. Close it before opening a new one.")

    session = models.CashSession(
        shop_id=shop_id,
        cashier_id=current_user.id,
        opening_balance=req.opening_balance,
        expected_cash=req.opening_balance,
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return session


def _calc_sales_totals(db, shop_id: int, since):
    """Helper to calculate sales totals by payment mode for a specific shop since a given time."""
    cash = (
        db.query(func.coalesce(func.sum(models.Sale.final_amount), 0))
        .filter(
            models.Sale.shop_id == shop_id,
            models.Sale.payment_mode == models.PaymentMode.CASH,
            models.Sale.created_at >= since,
        )
        .scalar()
    )
    card = (
        db.query(func.coalesce(func.sum(models.Sale.final_amount), 0))
        .filter(
            models.Sale.shop_id == shop_id,
            models.Sale.payment_mode == models.PaymentMode.CARD,
            models.Sale.created_at >= since,
        )
        .scalar()
    )
    upi = (
        db.query(func.coalesce(func.sum(models.Sale.final_amount), 0))
        .filter(
            models.Sale.shop_id == shop_id,
            models.Sale.payment_mode == models.PaymentMode.UPI,
            models.Sale.created_at >= since,
        )
        .scalar()
    )
    udhaar = (
        db.query(func.coalesce(func.sum(models.Sale.final_amount), 0))
        .filter(
            models.Sale.shop_id == shop_id,
            models.Sale.payment_mode == models.PaymentMode.UDHAAR,
            models.Sale.created_at >= since,
        )
        .scalar()
    )
    return float(cash), float(card), float(upi), float(udhaar)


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
