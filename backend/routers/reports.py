import csv
import datetime
import io
import json
from typing import Optional
from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import func
import models
from database import get_db
from auth import get_current_user, require_admin

router = APIRouter(prefix="/api/reports", tags=["Reports"])


@router.get("/daily-sales")
def get_daily_sales(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    today = datetime.date.today()
    today_start = datetime.datetime.combine(today, datetime.time.min)
    today_end = datetime.datetime.combine(today, datetime.time.max)

    sales_query = db.query(models.Sale).filter(
        models.Sale.shop_id == current_user.shop_id,
        models.Sale.created_at >= today_start,
        models.Sale.created_at <= today_end,
    )

    all_sales = sales_query.all()
    total_revenue = sum(sale.final_amount for sale in all_sales)
    total_sales = len(all_sales)

    breakdown = {}
    for sale in all_sales:
        mode = sale.payment_mode.value
        breakdown[mode] = breakdown.get(mode, 0) + sale.final_amount

    total_udhaar_pending = (
        db.query(func.coalesce(func.sum(models.Customer.pending_balance), 0.0))
        .filter(models.Customer.shop_id == current_user.shop_id)
        .scalar()
    )

    return {
        "date": today,
        "total_revenue": total_revenue,
        "total_sales_count": total_sales,
        "payment_breakdown": breakdown,
        "total_udhaar_pending": float(total_udhaar_pending or 0.0),
    }


@router.get("/low-stock")
def get_low_stock(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    low_stock_items = (
        db.query(models.Product)
        .filter(
            models.Product.shop_id == current_user.shop_id,
            models.Product.stock_qty <= models.Product.min_stock_alert,
        )
        .all()
    )

    return [
        {
            "id": p.id,
            "name": p.name,
            "barcode": p.barcode,
            "stock_qty": p.stock_qty,
            "alert_level": p.min_stock_alert,
        }
        for p in low_stock_items
    ]


@router.get("/analytics")
def get_analytics(
    start_date: Optional[datetime.date] = None,
    end_date: Optional[datetime.date] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    shop_id = current_user.shop_id
    today = datetime.date.today()
    if not end_date:
        end_date = today
    if not start_date:
        start_date = end_date - datetime.timedelta(days=29)

    start_dt = datetime.datetime.combine(start_date, datetime.time.min)
    end_dt = datetime.datetime.combine(end_date, datetime.time.max)

    sales = (
        db.query(models.Sale)
        .options(joinedload(models.Sale.items).joinedload(models.SaleItem.product))
        .filter(
            models.Sale.shop_id == shop_id,
            models.Sale.created_at >= start_dt,
            models.Sale.created_at <= end_dt,
        )
        .all()
    )

    expenses = (
        db.query(models.Expense)
        .filter(
            models.Expense.shop_id == shop_id,
            models.Expense.expense_date >= start_date,
            models.Expense.expense_date <= end_date,
        )
        .all()
    )

    all_products = (
        db.query(models.Product)
        .filter(models.Product.shop_id == shop_id)
        .all()
    )

    total_udhaar_pending = (
        db.query(func.coalesce(func.sum(models.Customer.pending_balance), 0.0))
        .filter(models.Customer.shop_id == shop_id)
        .scalar()
    )

    total_revenue = 0.0
    total_cost = 0.0
    payment_breakdown = {}
    daily_map = {}
    product_stats = {}
    sold_product_ids = set()

    for sale in sales:
        rev = float(sale.final_amount or 0.0)
        total_revenue += rev

        # Payment breakdown (handle Split legs properly)
        if sale.payment_mode == models.PaymentMode.SPLIT and sale.split_payments_json:
            try:
                legs = json.loads(sale.split_payments_json)
                for leg in legs:
                    m = leg.get("mode", "Cash")
                    payment_breakdown[m] = round(payment_breakdown.get(m, 0.0) + float(leg.get("amount", 0.0)), 2)
            except Exception:
                payment_breakdown["Split"] = round(payment_breakdown.get("Split", 0.0) + rev, 2)
        else:
            mode = sale.payment_mode.value if hasattr(sale.payment_mode, "value") else str(sale.payment_mode)
            payment_breakdown[mode] = round(payment_breakdown.get(mode, 0.0) + rev, 2)

        sale_cost = 0.0
        gross_line_sum = sum(float(i.price_used or 0.0) * int(i.quantity or 0) for i in sale.items)
        discount_ratio = (rev / gross_line_sum) if gross_line_sum > 0 else 1.0

        for it in sale.items:
            sold_product_ids.add(it.product_id)
            prod = it.product
            unit_cost = float(prod.cost_price or 0.0) if prod else 0.0
            qty = int(it.quantity or 0)
            line_rev = float(it.price_used or 0.0) * qty * discount_ratio
            line_cost = unit_cost * qty
            sale_cost += line_cost

            if it.product_id not in product_stats:
                product_stats[it.product_id] = {
                    "product_id": it.product_id,
                    "name": prod.name if prod else f"Product #{it.product_id}",
                    "qty_sold": 0,
                    "revenue": 0.0,
                    "profit": 0.0,
                }
            product_stats[it.product_id]["qty_sold"] += qty
            product_stats[it.product_id]["revenue"] += line_rev
            product_stats[it.product_id]["profit"] += (line_rev - line_cost)

        total_cost += sale_cost
        day_key = sale.created_at.date().isoformat()
        if day_key not in daily_map:
            daily_map[day_key] = {"date": day_key, "revenue": 0.0, "profit": 0.0, "orders": 0}
        daily_map[day_key]["revenue"] += rev
        daily_map[day_key]["profit"] += (rev - sale_cost)
        daily_map[day_key]["orders"] += 1

    total_expenses = sum(float(e.amount or 0.0) for e in expenses)
    gross_profit = total_revenue - total_cost
    net_profit = gross_profit - total_expenses
    total_orders = len(sales)
    avg_order_value = (total_revenue / total_orders) if total_orders > 0 else 0.0

    daily_trend = [
        {
            "date": k,
            "revenue": round(v["revenue"], 2),
            "profit": round(v["profit"], 2),
            "orders": v["orders"],
        }
        for k, v in sorted(daily_map.items())
    ]

    top_products = sorted(
        [
            {
                **p,
                "revenue": round(p["revenue"], 2),
                "profit": round(p["profit"], 2),
            }
            for p in product_stats.values()
        ],
        key=lambda x: x["revenue"],
        reverse=True,
    )[:10]

    dead_stock = [
        {
            "id": p.id,
            "name": p.name,
            "sku": p.sku,
            "stock_qty": p.stock_qty,
            "stock_value": round((p.stock_qty or 0) * (p.cost_price or 0.0), 2),
        }
        for p in all_products
        if (p.stock_qty or 0) > 0 and p.id not in sold_product_ids
    ][:30]

    expiry_cutoff = today + datetime.timedelta(days=30)
    batches = (
        db.query(models.Batch)
        .options(joinedload(models.Batch.product))
        .filter(
            models.Batch.shop_id == shop_id,
            models.Batch.quantity > 0,
            models.Batch.expiry_date.isnot(None),
            models.Batch.expiry_date <= expiry_cutoff,
        )
        .order_by(models.Batch.expiry_date.asc())
        .all()
    )
    expiring_batches = [
        {
            "id": b.id,
            "product_id": b.product_id,
            "product_name": b.product.name if b.product else f"Product #{b.product_id}",
            "batch_number": b.batch_number,
            "expiry_date": b.expiry_date.isoformat(),
            "quantity": b.quantity,
            "days_left": (b.expiry_date - today).days,
        }
        for b in batches
    ]

    return {
        "start_date": start_date.isoformat(),
        "end_date": end_date.isoformat(),
        "total_revenue": round(total_revenue, 2),
        "total_cost": round(total_cost, 2),
        "gross_profit": round(gross_profit, 2),
        "total_expenses": round(total_expenses, 2),
        "net_profit": round(net_profit, 2),
        "total_orders": total_orders,
        "avg_order_value": round(avg_order_value, 2),
        "total_udhaar_pending": round(float(total_udhaar_pending or 0.0), 2),
        "payment_breakdown": payment_breakdown,
        "daily_trend": daily_trend,
        "top_products": top_products,
        "dead_stock": dead_stock,
        "expiring_batches": expiring_batches,
    }


@router.get("/gst-summary")
def get_gst_summary(
    start_date: Optional[datetime.date] = None,
    end_date: Optional[datetime.date] = None,
    export_csv: bool = False,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    shop_id = current_user.shop_id
    shop = db.query(models.Shop).filter(models.Shop.id == shop_id).first()
    default_gst = float(shop.default_gst_rate or 5.0) if shop else 5.0

    today = datetime.date.today()
    if not end_date:
        end_date = today
    if not start_date:
        start_date = today.replace(day=1)

    start_dt = datetime.datetime.combine(start_date, datetime.time.min)
    end_dt = datetime.datetime.combine(end_date, datetime.time.max)

    sales = (
        db.query(models.Sale)
        .options(joinedload(models.Sale.items).joinedload(models.SaleItem.product))
        .filter(
            models.Sale.shop_id == shop_id,
            models.Sale.created_at >= start_dt,
            models.Sale.created_at <= end_dt,
        )
        .all()
    )

    hsn_map = {}
    for sale in sales:
        rev = float(sale.final_amount or 0.0)
        gross_sum = sum(float(i.price_used or 0.0) * int(i.quantity or 0) for i in sale.items)
        ratio = (rev / gross_sum) if gross_sum > 0 else 1.0
        is_igst = bool(getattr(sale, "is_igst", False))

        for it in sale.items:
            prod = it.product
            hsn = (prod.hsn_code if prod and prod.hsn_code else "UNMAPPED").strip() or "UNMAPPED"
            gst_rate = float(prod.gst_rate if prod and prod.gst_rate is not None else default_gst)
            qty = int(it.quantity or 0)
            line_total = float(it.price_used or 0.0) * qty * ratio
            taxable = line_total / (1 + gst_rate / 100.0) if gst_rate > 0 else line_total
            tax = line_total - taxable

            key = (hsn, round(gst_rate, 2))
            if key not in hsn_map:
                hsn_map[key] = {
                    "hsn_code": hsn,
                    "gst_rate": round(gst_rate, 2),
                    "qty": 0,
                    "taxable_value": 0.0,
                    "cgst": 0.0,
                    "sgst": 0.0,
                    "igst": 0.0,
                    "total_value": 0.0,
                }
            row = hsn_map[key]
            row["qty"] += qty
            row["taxable_value"] += taxable
            if is_igst:
                row["igst"] += tax
            else:
                row["cgst"] += tax / 2.0
                row["sgst"] += tax / 2.0
            row["total_value"] += line_total

    rows = [
        {
            "hsn_code": r["hsn_code"],
            "gst_rate": r["gst_rate"],
            "qty": r["qty"],
            "taxable_value": round(r["taxable_value"], 2),
            "cgst": round(r["cgst"], 2),
            "sgst": round(r["sgst"], 2),
            "igst": round(r["igst"], 2),
            "total_value": round(r["total_value"], 2),
        }
        for r in sorted(hsn_map.values(), key=lambda x: (x["hsn_code"], x["gst_rate"]))
    ]

    if export_csv:
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(["HSN Code", "GST Rate (%)", "Total Qty", "Taxable Value", "CGST", "SGST", "IGST", "Total Invoice Value"])
        for r in rows:
            writer.writerow([
                r["hsn_code"],
                r["gst_rate"],
                r["qty"],
                r["taxable_value"],
                r["cgst"],
                r["sgst"],
                r["igst"],
                r["total_value"],
            ])
        return Response(
            content=buf.getvalue(),
            media_type="text/csv",
            headers={"Content-Disposition": f"attachment; filename=gstr1_hsn_summary_{start_date}_{end_date}.csv"},
        )

    return {
        "start_date": start_date.isoformat(),
        "end_date": end_date.isoformat(),
        "rows": rows,
        "totals": {
            "taxable_value": round(sum(r["taxable_value"] for r in rows), 2),
            "cgst": round(sum(r["cgst"] for r in rows), 2),
            "sgst": round(sum(r["sgst"] for r in rows), 2),
            "igst": round(sum(r["igst"] for r in rows), 2),
            "total_value": round(sum(r["total_value"] for r in rows), 2),
        },
    }
