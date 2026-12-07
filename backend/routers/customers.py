from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
import models, schemas
from database import get_db
from auth import get_current_user, require_active_subscription, require_pos_access
from utils.audit import log_activity

router = APIRouter(prefix="/api/customers", tags=["Customers"])


@router.post("/", response_model=schemas.CustomerResponse)
def create_customer(
    customer: schemas.CustomerCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
    _role: models.User = Depends(require_pos_access),
):
    shop_id = current_user.shop_id
    if customer.phone_number:
        existing = (
            db.query(models.Customer)
            .filter(
                models.Customer.shop_id == shop_id,
                models.Customer.phone_number == customer.phone_number,
            )
            .first()
        )
        if existing:
            raise HTTPException(status_code=400, detail="Phone number already registered!")

    db_customer = models.Customer(**customer.dict(), shop_id=shop_id)
    db.add(db_customer)
    db.commit()
    db.refresh(db_customer)
    return db_customer


@router.get("/", response_model=List[schemas.CustomerResponse])
def get_customers(
    search: str = None,
    skip: int = 0,
    limit: int = 200,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    query = db.query(models.Customer).filter(models.Customer.shop_id == current_user.shop_id)
    if search:
        query = query.filter(
            models.Customer.name.ilike(f"%{search}%")
            | models.Customer.phone_number.ilike(f"%{search}%")
        )
    return query.order_by(models.Customer.pending_balance.desc(), models.Customer.name.asc()).offset(skip).limit(limit).all()


@router.get("/{customer_id}", response_model=schemas.CustomerResponse)
def get_customer(
    customer_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    customer = (
        db.query(models.Customer)
        .filter(models.Customer.id == customer_id, models.Customer.shop_id == current_user.shop_id)
        .first()
    )
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found!")
    return customer


@router.put("/{customer_id}", response_model=schemas.CustomerResponse)
def update_customer(
    customer_id: int,
    payload: schemas.CustomerUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
    _role: models.User = Depends(require_pos_access),
):
    shop_id = current_user.shop_id
    customer = (
        db.query(models.Customer)
        .filter(models.Customer.id == customer_id, models.Customer.shop_id == shop_id)
        .first()
    )
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found!")

    if payload.phone_number and payload.phone_number != customer.phone_number:
        dup = (
            db.query(models.Customer)
            .filter(
                models.Customer.shop_id == shop_id,
                models.Customer.phone_number == payload.phone_number,
                models.Customer.id != customer_id,
            )
            .first()
        )
        if dup:
            raise HTTPException(status_code=400, detail="Phone number already registered!")

    for k, v in payload.dict(exclude_unset=True).items():
        setattr(customer, k, v)

    db.commit()
    db.refresh(customer)
    return customer


@router.post("/{customer_id}/pay")
def pay_dues(
    customer_id: int,
    payment: schemas.PaymentCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_pos_access),
):
    shop_id = current_user.shop_id
    customer = (
        db.query(models.Customer)
        .filter(models.Customer.id == customer_id, models.Customer.shop_id == shop_id)
        .first()
    )
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found!")

    if payment.amount <= 0:
        raise HTTPException(status_code=400, detail="Payment must be greater than 0")

    if payment.amount > customer.pending_balance + 0.01:
        raise HTTPException(status_code=400, detail="Payment amount exceeds pending balance!")

    applied_amount = min(payment.amount, customer.pending_balance)
    customer.pending_balance = round(max(0.0, customer.pending_balance - applied_amount), 2)

    record = models.CustomerPayment(
        shop_id=shop_id,
        customer_id=customer.id,
        user_id=current_user.id,
        amount=applied_amount,
        payment_mode=payment.payment_mode or "Cash",
        notes=payment.notes,
    )
    db.add(record)
    log_activity(
        db,
        current_user,
        "UDHAAR_PAID",
        "Customer",
        customer.id,
        f"{customer.name} paid ₹{applied_amount:.2f} ({record.payment_mode})",
    )
    db.commit()
    db.refresh(customer)
    db.refresh(record)

    return {
        "message": f"Payment of {applied_amount} recorded.",
        "remaining_balance": customer.pending_balance,
        "payment": {
            "id": record.id,
            "amount": record.amount,
            "payment_mode": record.payment_mode,
            "notes": record.notes,
            "created_at": record.created_at,
        },
    }


@router.get("/{customer_id}/ledger", response_model=schemas.CustomerLedgerResponse)
def get_customer_ledger(
    customer_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_pos_access),
):
    shop_id = current_user.shop_id
    customer = (
        db.query(models.Customer)
        .filter(models.Customer.id == customer_id, models.Customer.shop_id == shop_id)
        .first()
    )
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found!")

    udhaar_sales = (
        db.query(models.Sale)
        .filter(
            models.Sale.shop_id == shop_id,
            models.Sale.customer_id == customer_id,
            models.Sale.payment_mode == models.PaymentMode.UDHAAR,
        )
        .all()
    )
    payments = (
        db.query(models.CustomerPayment)
        .filter(
            models.CustomerPayment.shop_id == shop_id,
            models.CustomerPayment.customer_id == customer_id,
        )
        .all()
    )

    entries = []
    for s in udhaar_sales:
        entries.append(
            schemas.CustomerLedgerEntry(
                entry_type="UDHAAR_SALE",
                reference=s.invoice_no,
                amount=s.final_amount,
                payment_mode="Udhaar",
                notes="Credit bill",
                created_at=s.created_at,
            )
        )
    for p in payments:
        entries.append(
            schemas.CustomerLedgerEntry(
                entry_type="PAYMENT",
                reference=f"RCPT-{p.id}",
                amount=p.amount,
                payment_mode=p.payment_mode,
                notes=p.notes,
                created_at=p.created_at,
            )
        )

    entries.sort(key=lambda e: e.created_at, reverse=True)
    return schemas.CustomerLedgerResponse(customer=customer, entries=entries)
