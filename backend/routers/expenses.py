import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
import models
import schemas
from database import get_db
from auth import require_admin, require_active_subscription
from utils.audit import log_activity

router = APIRouter(prefix="/api/expenses", tags=["Shop Expenses"])


@router.get("/", response_model=List[schemas.ExpenseResponse])
def list_expenses(
    start_date: Optional[datetime.date] = None,
    end_date: Optional[datetime.date] = None,
    category: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    query = db.query(models.Expense).filter(models.Expense.shop_id == current_user.shop_id)
    if start_date:
        query = query.filter(models.Expense.expense_date >= start_date)
    if end_date:
        query = query.filter(models.Expense.expense_date <= end_date)
    if category and category != "All":
        query = query.filter(models.Expense.category == category)

    return query.order_by(models.Expense.expense_date.desc(), models.Expense.id.desc()).all()


@router.post("/", response_model=schemas.ExpenseResponse)
def create_expense(
    expense: schemas.ExpenseCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
    _: models.User = Depends(require_active_subscription),
):
    if expense.amount <= 0:
        raise HTTPException(status_code=400, detail="Expense amount must be greater than 0")

    db_exp = models.Expense(
        shop_id=current_user.shop_id,
        user_id=current_user.id,
        category=expense.category,
        amount=round(expense.amount, 2),
        payment_mode=expense.payment_mode,
        expense_date=expense.expense_date or datetime.date.today(),
        description=expense.description,
        reference_no=expense.reference_no,
    )
    db.add(db_exp)
    db.flush()

    log_activity(
        db,
        current_user,
        "EXPENSE_ADDED",
        "Expense",
        db_exp.id,
        f"{db_exp.category}: ₹{db_exp.amount:.2f} ({db_exp.payment_mode})",
    )
    db.commit()
    db.refresh(db_exp)
    return db_exp


@router.delete("/{expense_id}")
def delete_expense(
    expense_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    exp = (
        db.query(models.Expense)
        .filter(models.Expense.id == expense_id, models.Expense.shop_id == current_user.shop_id)
        .first()
    )
    if not exp:
        raise HTTPException(status_code=404, detail="Expense not found")

    log_activity(
        db,
        current_user,
        "EXPENSE_DELETED",
        "Expense",
        exp.id,
        f"Deleted {exp.category}: ₹{exp.amount:.2f}",
    )
    db.delete(exp)
    db.commit()
    return {"message": "Expense deleted"}
