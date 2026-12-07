from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload
from typing import List, Optional
import datetime
import json
import uuid
import models, schemas
from database import get_db
from auth import get_current_user, require_active_subscription, require_pos_access
from utils.audit import log_activity

router = APIRouter(prefix="/api/sales", tags=["Sales"], dependencies=[Depends(require_pos_access)])


def generate_invoice_no(prefix: str = "INV"):
    clean_prefix = (prefix or "INV").strip().upper()[:8] or "INV"
    return f"{clean_prefix}-{uuid.uuid4().hex[:8].upper()}"


def _resolve_item_price(db: Session, shop_id: int, product: models.Product, item: schemas.SaleItemCreate, sale_type: models.SaleType) -> float:
    if item.override_price is not None and item.override_price >= 0:
        return float(item.override_price)

    # Check multi-tier PriceList first
    tier = (
        db.query(models.PriceList)
        .filter(
            models.PriceList.shop_id == shop_id,
            models.PriceList.product_id == product.id,
            models.PriceList.min_qty <= item.quantity,
        )
        .order_by(models.PriceList.min_qty.desc())
        .first()
    )
    if tier:
        return float(tier.price_per_unit)

    return float(
        product.wholesale_price
        if sale_type == models.SaleType.WHOLESALE
        else product.retail_price
    )


@router.post("/", response_model=schemas.SaleResponse)
def create_sale(
    sale: schemas.SaleCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_active_subscription),
):
    shop_id = current_user.shop_id
    shop = db.query(models.Shop).filter(models.Shop.id == shop_id).first()

    # 1. Customer Verification (scoped to shop)
    customer = None
    if sale.customer_id:
        customer = (
            db.query(models.Customer)
            .filter(models.Customer.id == sale.customer_id, models.Customer.shop_id == shop_id)
            .first()
        )
        if not customer:
            raise HTTPException(status_code=404, detail="Customer not found!")

    if sale.payment_mode == models.PaymentMode.UDHAAR and not customer:
        raise HTTPException(status_code=400, detail="Customer ID is required for Udhaar (Credit) sales!")

    if sale.store_credit_used > 0:
        if not customer:
            raise HTTPException(status_code=400, detail="Customer is required to redeem Store Credit!")
        if sale.store_credit_used > (customer.store_credit_balance or 0.0) + 0.01:
            raise HTTPException(status_code=400, detail="Requested store credit exceeds customer wallet balance!")

    if not sale.items:
        raise HTTPException(status_code=400, detail="Sale must include at least one item!")

    # 2. Setup Sale Record
    invoice_no = generate_invoice_no(shop.invoice_prefix if shop else "INV")
    token_number = None
    if shop and getattr(shop, "enable_token_slip", False):
        today_start = datetime.datetime.combine(datetime.date.today(), datetime.time.min)
        max_tok = (
            db.query(func.coalesce(func.max(models.Sale.token_number), 0))
            .filter(models.Sale.shop_id == shop_id, models.Sale.created_at >= today_start)
            .scalar()
        )
        token_number = int(max_tok or 0) + 1

    db_sale = models.Sale(
        shop_id=shop_id,
        invoice_no=invoice_no,
        token_number=token_number,
        order_type=(sale.order_type or "").strip() or None,
        table_number=(sale.table_number or "").strip() or None,
        kot_number=sale.kot_number,
        doctor_name=(sale.doctor_name or "").strip() or None,
        patient_name=(sale.patient_name or "").strip() or None,
        user_id=current_user.id,
        customer_id=sale.customer_id,
        sale_type=sale.sale_type,
        discount=sale.discount,
        payment_mode=sale.payment_mode,
        is_igst=bool(sale.is_igst),
        total_amount=0.0,
        final_amount=0.0,
    )
    db.add(db_sale)
    db.flush()

    total_amount = 0.0

    # 3. Process Items (all strictly scoped to shop_id)
    for item in sale.items:
        product = (
            db.query(models.Product)
            .filter(models.Product.id == item.product_id, models.Product.shop_id == shop_id)
            .first()
        )
        if not product:
            raise HTTPException(status_code=404, detail=f"Product ID {item.product_id} not found!")

        price_to_use = _resolve_item_price(db, shop_id, product, item, sale.sale_type)

        if product.is_composite:
            components = (
                db.query(models.CompositeItem)
                .filter(
                    models.CompositeItem.parent_id == product.id,
                    models.CompositeItem.shop_id == shop_id,
                )
                .all()
            )
            if not components:
                raise HTTPException(status_code=400, detail=f"Bundle '{product.name}' has no components mapped!")

            for comp in components:
                child = (
                    db.query(models.Product)
                    .filter(models.Product.id == comp.child_id, models.Product.shop_id == shop_id)
                    .first()
                )
                if not child:
                    continue

                req_qty = round(comp.quantity * item.quantity, 3)
                if float(child.stock_qty or 0.0) + 1e-6 < req_qty:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Insufficient stock of component '{child.name}' for bundle '{product.name}'. Needed: {req_qty}, Available: {child.stock_qty}",
                    )

                child.stock_qty = round(float(child.stock_qty or 0.0) - req_qty, 3)

                child_batches = (
                    db.query(models.Batch)
                    .filter(
                        models.Batch.product_id == child.id,
                        models.Batch.shop_id == shop_id,
                        models.Batch.quantity > 0,
                    )
                    .order_by(models.Batch.expiry_date.asc())
                    .all()
                )

                if child_batches:
                    rem_qty = req_qty
                    for cb in child_batches:
                        if rem_qty <= 1e-6:
                            break
                        deduct = round(min(float(cb.quantity), rem_qty), 3)
                        cb.quantity = round(float(cb.quantity) - deduct, 3)
                        rem_qty = round(rem_qty - deduct, 3)
                    if rem_qty > 1e-6:
                        raise HTTPException(status_code=400, detail=f"Batch tracking mismatch for '{child.name}'.")

            db_item = models.SaleItem(
                sale_id=db_sale.id,
                product_id=product.id,
                batch_id=item.batch_id,
                quantity=item.quantity,
                price_used=price_to_use,
            )
            db.add(db_item)

        else:
            if float(product.stock_qty or 0.0) + 1e-6 < float(item.quantity):
                raise HTTPException(
                    status_code=400,
                    detail=f"Insufficient stock for {product.name}. Available: {product.stock_qty}",
                )

            product.stock_qty = round(float(product.stock_qty or 0.0) - float(item.quantity), 3)

            if item.batch_id:
                batch = (
                    db.query(models.Batch)
                    .filter(
                        models.Batch.id == item.batch_id,
                        models.Batch.product_id == product.id,
                        models.Batch.shop_id == shop_id,
                    )
                    .first()
                )
                if not batch or float(batch.quantity) + 1e-6 < float(item.quantity):
                    raise HTTPException(status_code=400, detail=f"Insufficient stock in selected batch for {product.name}")
                batch.quantity = round(float(batch.quantity) - float(item.quantity), 3)

                db_item = models.SaleItem(
                    sale_id=db_sale.id,
                    product_id=product.id,
                    batch_id=item.batch_id,
                    quantity=item.quantity,
                    price_used=price_to_use,
                )
                db.add(db_item)
            else:
                batches = (
                    db.query(models.Batch)
                    .filter(
                        models.Batch.product_id == product.id,
                        models.Batch.shop_id == shop_id,
                        models.Batch.quantity > 0,
                    )
                    .order_by(models.Batch.expiry_date.asc())
                    .all()
                )

                if batches:
                    remaining_qty = round(float(item.quantity), 3)
                    for batch in batches:
                        if remaining_qty <= 1e-6:
                            break
                        deduct = round(min(float(batch.quantity), remaining_qty), 3)
                        batch.quantity = round(float(batch.quantity) - deduct, 3)
                        remaining_qty = round(remaining_qty - deduct, 3)

                        db_item = models.SaleItem(
                            sale_id=db_sale.id,
                            product_id=product.id,
                            batch_id=batch.id,
                            quantity=deduct,
                            price_used=price_to_use,
                        )
                        db.add(db_item)

                    if remaining_qty > 1e-6:
                        raise HTTPException(
                            status_code=400,
                            detail=f"Batch stock mismatch. Could not fulfill {remaining_qty} units of {product.name} from batches.",
                        )
                else:
                    db_item = models.SaleItem(
                        sale_id=db_sale.id,
                        product_id=product.id,
                        batch_id=None,
                        quantity=item.quantity,
                        price_used=price_to_use,
                    )
                    db.add(db_item)

        line_total = price_to_use * item.quantity
        total_amount += line_total

    # 4. Finalize Sale Amounts, Loyalty Redeem & Store Credit
    db_sale.total_amount = round(total_amount, 2)
    base_final = round(max(0.0, total_amount - sale.discount), 2)

    if sale.loyalty_points_redeemed and sale.loyalty_points_redeemed > 0:
        if not customer:
            raise HTTPException(status_code=400, detail="Customer is required to redeem Loyalty Points!")
        avail_pts = int(customer.loyalty_points or 0)
        if int(sale.loyalty_points_redeemed) > avail_pts:
            raise HTTPException(
                status_code=400,
                detail=f"Requested {sale.loyalty_points_redeemed} loyalty points exceeds balance ({avail_pts})!",
            )
        redeemable_pts = min(int(sale.loyalty_points_redeemed), int(base_final))
        customer.loyalty_points = max(0, avail_pts - redeemable_pts)
        db_sale.loyalty_points_redeemed = redeemable_pts
        db_sale.loyalty_discount = float(redeemable_pts)
        db_sale.final_amount = round(max(0.0, base_final - float(redeemable_pts)), 2)
    else:
        db_sale.final_amount = base_final

    applied_credit = 0.0
    if sale.store_credit_used > 0 and customer:
        applied_credit = round(min(sale.store_credit_used, db_sale.final_amount, customer.store_credit_balance or 0.0), 2)
        customer.store_credit_balance = round(max(0.0, (customer.store_credit_balance or 0.0) - applied_credit), 2)
        db_sale.store_credit_used = applied_credit

    net_due_after_credit = round(max(0.0, db_sale.final_amount - applied_credit), 2)

    # 5. Split Payments / Udhaar / Cash Tendered
    if sale.payment_mode == models.PaymentMode.SPLIT:
        if not sale.split_payments:
            raise HTTPException(status_code=400, detail="Split payments require at least one payment leg.")
        legs = [{"mode": leg.mode, "amount": round(float(leg.amount), 2)} for leg in sale.split_payments if leg.amount > 0]
        split_sum = round(sum(l["amount"] for l in legs), 2)
        if abs(split_sum - net_due_after_credit) > 0.50:
            raise HTTPException(
                status_code=400,
                detail=f"Split payment sum (₹{split_sum}) must equal payable amount (₹{net_due_after_credit}).",
            )
        db_sale.split_payments_json = json.dumps(legs)
        for leg in legs:
            if leg["mode"] == "Udhaar":
                if not customer:
                    raise HTTPException(status_code=400, detail="Customer ID is required when Split payment includes Udhaar!")
                customer.pending_balance = round((customer.pending_balance or 0.0) + leg["amount"], 2)
    elif sale.payment_mode == models.PaymentMode.UDHAAR and customer:
        customer.pending_balance = round((customer.pending_balance or 0.0) + net_due_after_credit, 2)

    if sale.cash_tendered is not None and sale.cash_tendered > 0:
        db_sale.cash_tendered = round(float(sale.cash_tendered), 2)
        db_sale.change_returned = round(max(0.0, db_sale.cash_tendered - net_due_after_credit), 2)

    # 6. Loyalty Points (1 pt per ₹100 spent)
    if customer and db_sale.final_amount >= 100:
        customer.loyalty_points = int(customer.loyalty_points or 0) + int(db_sale.final_amount // 100)

    log_activity(
        db,
        current_user,
        "SALE_CREATED",
        "Sale",
        db_sale.invoice_no,
        f"Total ₹{db_sale.final_amount:.2f} ({db_sale.payment_mode.value})",
    )

    db.commit()

    return (
        db.query(models.Sale)
        .options(
            joinedload(models.Sale.items).joinedload(models.SaleItem.product),
            joinedload(models.Sale.customer),
        )
        .filter(models.Sale.id == db_sale.id)
        .first()
    )


@router.get("/", response_model=List[schemas.SaleResponse])
def list_sales(
    skip: int = 0,
    limit: int = 100,
    search: Optional[str] = None,
    payment_mode: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    query = (
        db.query(models.Sale)
        .options(
            joinedload(models.Sale.items).joinedload(models.SaleItem.product),
            joinedload(models.Sale.customer),
        )
        .filter(models.Sale.shop_id == current_user.shop_id)
    )
    if search:
        query = query.filter(models.Sale.invoice_no.ilike(f"%{search}%"))
    if payment_mode:
        query = query.filter(models.Sale.payment_mode == payment_mode)

    return query.order_by(models.Sale.created_at.desc()).offset(skip).limit(limit).all()


@router.get("/{sale_id}", response_model=schemas.SaleResponse)
def get_sale(
    sale_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    sale = (
        db.query(models.Sale)
        .options(
            joinedload(models.Sale.items).joinedload(models.SaleItem.product),
            joinedload(models.Sale.customer),
        )
        .filter(models.Sale.id == sale_id, models.Sale.shop_id == current_user.shop_id)
        .first()
    )
    if not sale:
        raise HTTPException(status_code=404, detail="Sale not found")
    return sale
