import csv
import datetime
import io
import json
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import func
import models
from database import get_db
from auth import get_current_user, require_admin, require_pos_access, require_inventory_access

router = APIRouter(prefix="/api/reports", tags=["Reports"])


@router.get("/daily-sales")
def get_daily_sales(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_pos_access),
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
    current_user: models.User = Depends(require_inventory_access),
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
        gross_line_sum = sum(float(i.price_used or 0.0) * float(i.quantity or 0.0) for i in sale.items)
        discount_ratio = (rev / gross_line_sum) if gross_line_sum > 0 else 1.0

        for it in sale.items:
            sold_product_ids.add(it.product_id)
            prod = it.product
            unit_cost = float(prod.cost_price or 0.0) if prod else 0.0
            qty = float(it.quantity or 0.0)
            line_rev = float(it.price_used or 0.0) * qty * discount_ratio
            line_cost = unit_cost * qty
            sale_cost += line_cost

            if it.product_id not in product_stats:
                product_stats[it.product_id] = {
                    "product_id": it.product_id,
                    "name": prod.name if prod else f"Product #{it.product_id}",
                    "qty_sold": 0.0,
                    "revenue": 0.0,
                    "profit": 0.0,
                }
            product_stats[it.product_id]["qty_sold"] = round(product_stats[it.product_id]["qty_sold"] + qty, 3)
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
    default_gst = float(shop.default_gst_rate if shop and shop.default_gst_rate is not None else 5.0)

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
        gross_sum = sum(float(i.price_used or 0.0) * float(i.quantity or 0.0) for i in sale.items)
        ratio = (rev / gross_sum) if gross_sum > 0 else 1.0
        is_igst = bool(getattr(sale, "is_igst", False))

        for it in sale.items:
            prod = it.product
            hsn = (prod.hsn_code if prod and prod.hsn_code else "UNMAPPED").strip() or "UNMAPPED"
            gst_rate = float(prod.gst_rate if prod and prod.gst_rate is not None else default_gst)
            qty = float(it.quantity or 0.0)
            line_total = float(it.price_used or 0.0) * qty * ratio
            taxable = line_total / (1 + gst_rate / 100.0) if gst_rate > 0 else line_total
            tax = line_total - taxable

            key = (hsn, round(gst_rate, 2))
            if key not in hsn_map:
                hsn_map[key] = {
                    "hsn_code": hsn,
                    "gst_rate": round(gst_rate, 2),
                    "qty": 0.0,
                    "taxable_value": 0.0,
                    "cgst": 0.0,
                    "sgst": 0.0,
                    "igst": 0.0,
                    "total_value": 0.0,
                }
            row = hsn_map[key]
            row["qty"] = round(row["qty"] + qty, 3)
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


REPORT_CATALOG_META = [
    {"id": "sales_summary", "title": "Sales Summary", "category": "Sales", "description": "Daily invoice count, gross amount, discount, net revenue & estimated profit"},
    {"id": "sales_by_item", "title": "Sales by Item", "category": "Sales", "description": "Item-wise quantity sold, revenue, cost & gross profit margin"},
    {"id": "sales_by_category", "title": "Sales by Category", "category": "Sales", "description": "Category-wise product demand, revenue & profit breakup"},
    {"id": "sales_by_customer", "title": "Sales by Customer", "category": "Sales", "description": "Customer purchase volume, pending udhaar & loyalty points"},
    {"id": "sales_by_staff", "title": "Sales by Staff / Cashier", "category": "Sales", "description": "Bills & revenue rung up by each staff account"},
    {"id": "profit_by_item", "title": "Profit by Item", "category": "Sales", "description": "Unit cost vs selling revenue, profit & margin % ranked by profit"},
    {"id": "stock_summary", "title": "Stock Summary", "category": "Inventory", "description": "Current on-hand stock qty, alert threshold & Low/OK status"},
    {"id": "inventory_valuation", "title": "Inventory Valuation Summary", "category": "Inventory", "description": "Stock worth at Cost Price vs Retail Value & potential profit"},
    {"id": "low_stock", "title": "Low Stock Alert Report", "category": "Inventory", "description": "Items below minimum stock level with deficit & preferred vendor"},
    {"id": "expiring_batches", "title": "Expiring & Expired Batches", "category": "Inventory", "description": "Batches expired or expiring within 30 days"},
    {"id": "dead_stock", "title": "Dead Stock Report", "category": "Inventory", "description": "In-stock items with zero sales in selected date range"},
    {"id": "customer_balances", "title": "Customer Balance Summary", "category": "Receivables & Payables", "description": "Customer Udhaar dues, store credit wallets & loyalty points"},
    {"id": "payments_received", "title": "Payments Received (Udhaar)", "category": "Receivables & Payables", "description": "Customer udhaar collections by payment mode & date"},
    {"id": "vendor_payables", "title": "Vendor Payable Summary", "category": "Receivables & Payables", "description": "Vendor bills count, billed total, amount paid & balance due"},
    {"id": "purchases_by_vendor", "title": "Purchases by Vendor", "category": "Receivables & Payables", "description": "Purchase order volume & open PO count per supplier"},
    {"id": "invoice_register", "title": "GST Invoice Register", "category": "GST & Compliance", "description": "Line-by-line invoice register with IGST flag, discount & final total"},
    {"id": "schedule_h_register", "title": "Schedule H / Rx Drug Register", "category": "Pharmacy & Compliance", "description": "Prescription sales log with Patient Name, Doctor Name, Medicine, Salt & Qty"},
    {"id": "expiry_return_tracker", "title": "Expiry & Near-Expiry Return Tracker", "category": "Pharmacy & Compliance", "description": "Expired and 30-day expiring batches with stock value for supplier return claims"},
]


@router.get("/catalog")
def get_reports_catalog(current_user: models.User = Depends(require_admin)):
    return REPORT_CATALOG_META


def _build_report_data(db: Session, shop_id: int, report_id: str, start_date: datetime.date, end_date: datetime.date):
    meta = next((m for m in REPORT_CATALOG_META if m["id"] == report_id), None)
    if not meta:
        raise HTTPException(status_code=404, detail=f"Report '{report_id}' not found")

    start_dt = datetime.datetime.combine(start_date, datetime.time.min)
    end_dt = datetime.datetime.combine(end_date, datetime.time.max)

    columns = []
    rows = []
    totals = {}

    if report_id in ("sales_summary", "sales_by_item", "sales_by_category", "sales_by_customer", "sales_by_staff", "profit_by_item", "invoice_register"):
        sales = (
            db.query(models.Sale)
            .options(
                joinedload(models.Sale.items).joinedload(models.SaleItem.product).joinedload(models.Product.category_rel),
                joinedload(models.Sale.customer),
                joinedload(models.Sale.user),
            )
            .filter(
                models.Sale.shop_id == shop_id,
                models.Sale.created_at >= start_dt,
                models.Sale.created_at <= end_dt,
            )
            .order_by(models.Sale.created_at.desc())
            .all()
        )

        if report_id == "sales_summary":
            columns = [
                {"key": "date", "label": "Date", "align": "left", "format": "text"},
                {"key": "bills", "label": "Bills", "align": "right", "format": "number"},
                {"key": "gross", "label": "Gross Sales", "align": "right", "format": "currency"},
                {"key": "discount", "label": "Discount", "align": "right", "format": "currency"},
                {"key": "revenue", "label": "Net Revenue", "align": "right", "format": "currency"},
                {"key": "profit", "label": "Est. Profit", "align": "right", "format": "currency"},
            ]
            dmap = {}
            for s in sales:
                dk = s.created_at.date().isoformat()
                gross = float(s.total_amount or 0.0)
                disc = float(s.discount or 0.0) + float(getattr(s, "loyalty_discount", 0.0) or 0.0)
                rev = float(s.final_amount or 0.0)
                cost = sum(float(i.product.cost_price or 0.0) * float(i.quantity or 0.0) for i in s.items if i.product)
                if dk not in dmap:
                    dmap[dk] = {"date": dk, "bills": 0, "gross": 0.0, "discount": 0.0, "revenue": 0.0, "profit": 0.0}
                dmap[dk]["bills"] += 1
                dmap[dk]["gross"] += gross
                dmap[dk]["discount"] += disc
                dmap[dk]["revenue"] += rev
                dmap[dk]["profit"] += (rev - cost)
            rows = [
                {
                    "date": r["date"],
                    "bills": r["bills"],
                    "gross": round(r["gross"], 2),
                    "discount": round(r["discount"], 2),
                    "revenue": round(r["revenue"], 2),
                    "profit": round(r["profit"], 2),
                }
                for r in sorted(dmap.values(), key=lambda x: x["date"], reverse=True)
            ]
            totals = {
                "bills": sum(r["bills"] for r in rows),
                "gross": round(sum(r["gross"] for r in rows), 2),
                "discount": round(sum(r["discount"] for r in rows), 2),
                "revenue": round(sum(r["revenue"] for r in rows), 2),
                "profit": round(sum(r["profit"] for r in rows), 2),
            }

        elif report_id in ("sales_by_item", "profit_by_item"):
            imap = {}
            for s in sales:
                rev = float(s.final_amount or 0.0)
                gross_sum = sum(float(i.price_used or 0.0) * float(i.quantity or 0.0) for i in s.items)
                ratio = (rev / gross_sum) if gross_sum > 0 else 1.0
                for it in s.items:
                    p = it.product
                    pid = it.product_id
                    qty = float(it.quantity or 0.0)
                    line_rev = float(it.price_used or 0.0) * qty * ratio
                    unit_cost = float(p.cost_price or 0.0) if p else 0.0
                    line_cost = unit_cost * qty
                    if pid not in imap:
                        imap[pid] = {
                            "name": p.name if p else f"Product #{pid}",
                            "hsn_code": (p.hsn_code if p and p.hsn_code else "-"),
                            "unit_cost": round(unit_cost, 2),
                            "retail_price": round(float(p.retail_price or 0.0), 2) if p else 0.0,
                            "qty_sold": 0.0,
                            "revenue": 0.0,
                            "cost": 0.0,
                            "profit": 0.0,
                        }
                    imap[pid]["qty_sold"] += qty
                    imap[pid]["revenue"] += line_rev
                    imap[pid]["cost"] += line_cost
                    imap[pid]["profit"] += (line_rev - line_cost)

            built = []
            for r in imap.values():
                rev = round(r["revenue"], 2)
                prof = round(r["profit"], 2)
                margin = round((prof / rev) * 100.0, 1) if rev > 0 else 0.0
                built.append({
                    **r,
                    "qty_sold": round(r["qty_sold"], 3),
                    "revenue": rev,
                    "cost": round(r["cost"], 2),
                    "profit": prof,
                    "margin_pct": margin,
                })

            if report_id == "sales_by_item":
                columns = [
                    {"key": "name", "label": "Item Name", "align": "left", "format": "text"},
                    {"key": "hsn_code", "label": "HSN", "align": "left", "format": "text"},
                    {"key": "qty_sold", "label": "Qty Sold", "align": "right", "format": "number"},
                    {"key": "revenue", "label": "Revenue", "align": "right", "format": "currency"},
                    {"key": "cost", "label": "Total Cost", "align": "right", "format": "currency"},
                    {"key": "profit", "label": "Gross Profit", "align": "right", "format": "currency"},
                    {"key": "margin_pct", "label": "Margin %", "align": "right", "format": "percent"},
                ]
                rows = sorted(built, key=lambda x: x["revenue"], reverse=True)
            else:
                columns = [
                    {"key": "name", "label": "Item Name", "align": "left", "format": "text"},
                    {"key": "unit_cost", "label": "Unit Cost", "align": "right", "format": "currency"},
                    {"key": "retail_price", "label": "Retail Price", "align": "right", "format": "currency"},
                    {"key": "qty_sold", "label": "Qty Sold", "align": "right", "format": "number"},
                    {"key": "revenue", "label": "Revenue", "align": "right", "format": "currency"},
                    {"key": "profit", "label": "Profit", "align": "right", "format": "currency"},
                    {"key": "margin_pct", "label": "Margin %", "align": "right", "format": "percent"},
                ]
                rows = sorted(built, key=lambda x: x["profit"], reverse=True)

            totals = {
                "qty_sold": round(sum(r["qty_sold"] for r in rows), 3),
                "revenue": round(sum(r["revenue"] for r in rows), 2),
                "cost": round(sum(r["cost"] for r in rows), 2),
                "profit": round(sum(r["profit"] for r in rows), 2),
            }

        elif report_id == "sales_by_category":
            columns = [
                {"key": "category", "label": "Category", "align": "left", "format": "text"},
                {"key": "items_count", "label": "Distinct Items", "align": "right", "format": "number"},
                {"key": "qty_sold", "label": "Qty Sold", "align": "right", "format": "number"},
                {"key": "revenue", "label": "Revenue", "align": "right", "format": "currency"},
                {"key": "profit", "label": "Gross Profit", "align": "right", "format": "currency"},
            ]
            cmap = {}
            for s in sales:
                rev = float(s.final_amount or 0.0)
                gross_sum = sum(float(i.price_used or 0.0) * float(i.quantity or 0.0) for i in s.items)
                ratio = (rev / gross_sum) if gross_sum > 0 else 1.0
                for it in s.items:
                    p = it.product
                    cname = (p.category_rel.name if p and p.category_rel else "Uncategorized")
                    qty = float(it.quantity or 0.0)
                    line_rev = float(it.price_used or 0.0) * qty * ratio
                    line_cost = (float(p.cost_price or 0.0) if p else 0.0) * qty
                    if cname not in cmap:
                        cmap[cname] = {"category": cname, "pids": set(), "qty_sold": 0.0, "revenue": 0.0, "profit": 0.0}
                    cmap[cname]["pids"].add(it.product_id)
                    cmap[cname]["qty_sold"] += qty
                    cmap[cname]["revenue"] += line_rev
                    cmap[cname]["profit"] += (line_rev - line_cost)
            rows = sorted(
                [
                    {
                        "category": v["category"],
                        "items_count": len(v["pids"]),
                        "qty_sold": round(v["qty_sold"], 3),
                        "revenue": round(v["revenue"], 2),
                        "profit": round(v["profit"], 2),
                    }
                    for v in cmap.values()
                ],
                key=lambda x: x["revenue"],
                reverse=True,
            )
            totals = {
                "qty_sold": round(sum(r["qty_sold"] for r in rows), 3),
                "revenue": round(sum(r["revenue"] for r in rows), 2),
                "profit": round(sum(r["profit"] for r in rows), 2),
            }

        elif report_id == "sales_by_customer":
            columns = [
                {"key": "customer", "label": "Customer", "align": "left", "format": "text"},
                {"key": "phone", "label": "Phone", "align": "left", "format": "text"},
                {"key": "bills", "label": "Bills", "align": "right", "format": "number"},
                {"key": "total_spent", "label": "Total Spent", "align": "right", "format": "currency"},
                {"key": "pending_balance", "label": "Udhaar Due", "align": "right", "format": "currency"},
                {"key": "loyalty_points", "label": "Loyalty Pts", "align": "right", "format": "number"},
            ]
            cmap = {}
            for s in sales:
                c = s.customer
                cid = c.id if c else 0
                if cid not in cmap:
                    cmap[cid] = {
                        "customer": c.name if c else "Walk-in Customer",
                        "phone": (c.phone_number if c and c.phone_number else "-"),
                        "bills": 0,
                        "total_spent": 0.0,
                        "pending_balance": round(float(c.pending_balance or 0.0), 2) if c else 0.0,
                        "loyalty_points": int(c.loyalty_points or 0) if c else 0,
                    }
                cmap[cid]["bills"] += 1
                cmap[cid]["total_spent"] = round(cmap[cid]["total_spent"] + float(s.final_amount or 0.0), 2)
            rows = sorted(cmap.values(), key=lambda x: x["total_spent"], reverse=True)
            totals = {
                "bills": sum(r["bills"] for r in rows),
                "total_spent": round(sum(r["total_spent"] for r in rows), 2),
            }

        elif report_id == "sales_by_staff":
            columns = [
                {"key": "staff_email", "label": "Staff Email", "align": "left", "format": "text"},
                {"key": "role", "label": "Role", "align": "left", "format": "text"},
                {"key": "bills", "label": "Bills", "align": "right", "format": "number"},
                {"key": "revenue", "label": "Revenue", "align": "right", "format": "currency"},
            ]
            smap = {}
            for s in sales:
                u = s.user
                uid = s.user_id or 0
                if uid not in smap:
                    role_val = (u.role.value if u and hasattr(u.role, "value") else str(u.role)) if u else "-"
                    smap[uid] = {
                        "staff_email": u.username if u else f"User #{uid}",
                        "role": role_val,
                        "bills": 0,
                        "revenue": 0.0,
                    }
                smap[uid]["bills"] += 1
                smap[uid]["revenue"] = round(smap[uid]["revenue"] + float(s.final_amount or 0.0), 2)
            rows = sorted(smap.values(), key=lambda x: x["revenue"], reverse=True)
            totals = {
                "bills": sum(r["bills"] for r in rows),
                "revenue": round(sum(r["revenue"] for r in rows), 2),
            }

        elif report_id == "invoice_register":
            columns = [
                {"key": "date", "label": "Date", "align": "left", "format": "text"},
                {"key": "invoice_no", "label": "Invoice #", "align": "left", "format": "text"},
                {"key": "customer", "label": "Customer", "align": "left", "format": "text"},
                {"key": "payment_mode", "label": "Mode", "align": "left", "format": "text"},
                {"key": "igst", "label": "Supply", "align": "left", "format": "text"},
                {"key": "total_amount", "label": "Gross", "align": "right", "format": "currency"},
                {"key": "discount", "label": "Discount", "align": "right", "format": "currency"},
                {"key": "final_amount", "label": "Final Total", "align": "right", "format": "currency"},
            ]
            for s in sales:
                disc = float(s.discount or 0.0) + float(getattr(s, "loyalty_discount", 0.0) or 0.0)
                rows.append({
                    "date": s.created_at.strftime("%Y-%m-%d %H:%M"),
                    "invoice_no": s.invoice_no,
                    "customer": s.customer.name if s.customer else "Walk-in",
                    "payment_mode": s.payment_mode.value if hasattr(s.payment_mode, "value") else str(s.payment_mode),
                    "igst": "IGST" if s.is_igst else "CGST+SGST",
                    "total_amount": round(float(s.total_amount or 0.0), 2),
                    "discount": round(disc, 2),
                    "final_amount": round(float(s.final_amount or 0.0), 2),
                })
            totals = {
                "total_amount": round(sum(r["total_amount"] for r in rows), 2),
                "discount": round(sum(r["discount"] for r in rows), 2),
                "final_amount": round(sum(r["final_amount"] for r in rows), 2),
            }

    elif report_id in ("stock_summary", "inventory_valuation", "low_stock", "dead_stock"):
        products = (
            db.query(models.Product)
            .options(joinedload(models.Product.preferred_vendor))
            .filter(models.Product.shop_id == shop_id)
            .order_by(models.Product.name.asc())
            .all()
        )
        if report_id == "stock_summary":
            columns = [
                {"key": "name", "label": "Item Name", "align": "left", "format": "text"},
                {"key": "sku", "label": "SKU", "align": "left", "format": "text"},
                {"key": "barcode", "label": "Barcode", "align": "left", "format": "text"},
                {"key": "unit", "label": "Unit", "align": "left", "format": "text"},
                {"key": "stock_qty", "label": "In Stock", "align": "right", "format": "number"},
                {"key": "min_stock_alert", "label": "Min Alert", "align": "right", "format": "number"},
                {"key": "status", "label": "Status", "align": "left", "format": "text"},
            ]
            for p in products:
                qty = round(float(p.stock_qty or 0.0), 3)
                min_a = round(float(p.min_stock_alert or 0.0), 3)
                rows.append({
                    "name": p.name,
                    "sku": p.sku or "-",
                    "barcode": p.barcode or "-",
                    "unit": p.unit.value if hasattr(p.unit, "value") else str(p.unit),
                    "stock_qty": qty,
                    "min_stock_alert": min_a,
                    "status": "LOW" if qty <= min_a else "OK",
                })
            totals = {"stock_qty": round(sum(r["stock_qty"] for r in rows), 3)}

        elif report_id == "inventory_valuation":
            columns = [
                {"key": "name", "label": "Item Name", "align": "left", "format": "text"},
                {"key": "stock_qty", "label": "Qty", "align": "right", "format": "number"},
                {"key": "cost_price", "label": "Cost Price", "align": "right", "format": "currency"},
                {"key": "cost_value", "label": "Stock Cost Value", "align": "right", "format": "currency"},
                {"key": "retail_price", "label": "Retail Price", "align": "right", "format": "currency"},
                {"key": "retail_value", "label": "Stock Retail Value", "align": "right", "format": "currency"},
                {"key": "potential_profit", "label": "Potential Profit", "align": "right", "format": "currency"},
            ]
            for p in products:
                qty = max(0.0, float(p.stock_qty or 0.0))
                cp = float(p.cost_price or 0.0)
                rp = float(p.retail_price or 0.0)
                cval = round(qty * cp, 2)
                rval = round(qty * rp, 2)
                rows.append({
                    "name": p.name,
                    "stock_qty": round(qty, 3),
                    "cost_price": round(cp, 2),
                    "cost_value": cval,
                    "retail_price": round(rp, 2),
                    "retail_value": rval,
                    "potential_profit": round(rval - cval, 2),
                })
            totals = {
                "cost_value": round(sum(r["cost_value"] for r in rows), 2),
                "retail_value": round(sum(r["retail_value"] for r in rows), 2),
                "potential_profit": round(sum(r["potential_profit"] for r in rows), 2),
            }

        elif report_id == "low_stock":
            columns = [
                {"key": "name", "label": "Item Name", "align": "left", "format": "text"},
                {"key": "stock_qty", "label": "Current Stock", "align": "right", "format": "number"},
                {"key": "min_stock_alert", "label": "Min Alert", "align": "right", "format": "number"},
                {"key": "deficit", "label": "Shortfall", "align": "right", "format": "number"},
                {"key": "vendor", "label": "Preferred Vendor", "align": "left", "format": "text"},
            ]
            for p in products:
                qty = float(p.stock_qty or 0.0)
                min_a = float(p.min_stock_alert or 0.0)
                if qty <= min_a:
                    rows.append({
                        "name": p.name,
                        "stock_qty": round(qty, 3),
                        "min_stock_alert": round(min_a, 3),
                        "deficit": round(max(0.0, min_a - qty), 3),
                        "vendor": p.preferred_vendor.display_name or p.preferred_vendor.name if p.preferred_vendor else "-",
                    })

        elif report_id == "dead_stock":
            sold_ids = {
                row[0]
                for row in db.query(models.SaleItem.product_id)
                .join(models.Sale, models.Sale.id == models.SaleItem.sale_id)
                .filter(
                    models.Sale.shop_id == shop_id,
                    models.Sale.created_at >= start_dt,
                    models.Sale.created_at <= end_dt,
                )
                .distinct()
                .all()
            }
            columns = [
                {"key": "name", "label": "Item Name", "align": "left", "format": "text"},
                {"key": "sku", "label": "SKU", "align": "left", "format": "text"},
                {"key": "stock_qty", "label": "Unsold Stock", "align": "right", "format": "number"},
                {"key": "stock_value", "label": "Locked Value", "align": "right", "format": "currency"},
            ]
            for p in products:
                qty = float(p.stock_qty or 0.0)
                if qty > 0 and p.id not in sold_ids:
                    rows.append({
                        "name": p.name,
                        "sku": p.sku or "-",
                        "stock_qty": round(qty, 3),
                        "stock_value": round(qty * float(p.cost_price or 0.0), 2),
                    })
            totals = {"stock_value": round(sum(r["stock_value"] for r in rows), 2)}

    elif report_id == "expiring_batches":
        today = datetime.date.today()
        cutoff = today + datetime.timedelta(days=30)
        batches = (
            db.query(models.Batch)
            .options(joinedload(models.Batch.product))
            .filter(
                models.Batch.shop_id == shop_id,
                models.Batch.quantity > 0,
                models.Batch.expiry_date.isnot(None),
                models.Batch.expiry_date <= cutoff,
            )
            .order_by(models.Batch.expiry_date.asc())
            .all()
        )
        columns = [
            {"key": "product_name", "label": "Product", "align": "left", "format": "text"},
            {"key": "batch_number", "label": "Batch #", "align": "left", "format": "text"},
            {"key": "expiry_date", "label": "Expiry Date", "align": "left", "format": "text"},
            {"key": "days_left", "label": "Days Left", "align": "right", "format": "number"},
            {"key": "quantity", "label": "Qty", "align": "right", "format": "number"},
        ]
        for b in batches:
            rows.append({
                "product_name": b.product.name if b.product else f"Product #{b.product_id}",
                "batch_number": b.batch_number,
                "expiry_date": b.expiry_date.isoformat(),
                "days_left": (b.expiry_date - today).days,
                "quantity": round(float(b.quantity or 0.0), 3),
            })

    elif report_id == "customer_balances":
        custs = (
            db.query(models.Customer)
            .filter(models.Customer.shop_id == shop_id)
            .order_by(models.Customer.pending_balance.desc())
            .all()
        )
        columns = [
            {"key": "name", "label": "Customer", "align": "left", "format": "text"},
            {"key": "phone", "label": "Phone", "align": "left", "format": "text"},
            {"key": "customer_type", "label": "Type", "align": "left", "format": "text"},
            {"key": "pending_balance", "label": "Udhaar Pending", "align": "right", "format": "currency"},
            {"key": "store_credit_balance", "label": "Store Credit", "align": "right", "format": "currency"},
            {"key": "loyalty_points", "label": "Loyalty Pts", "align": "right", "format": "number"},
        ]
        for c in custs:
            rows.append({
                "name": c.name,
                "phone": c.phone_number or "-",
                "customer_type": c.customer_type.value if hasattr(c.customer_type, "value") else str(c.customer_type),
                "pending_balance": round(float(c.pending_balance or 0.0), 2),
                "store_credit_balance": round(float(c.store_credit_balance or 0.0), 2),
                "loyalty_points": int(c.loyalty_points or 0),
            })
        totals = {
            "pending_balance": round(sum(r["pending_balance"] for r in rows), 2),
            "store_credit_balance": round(sum(r["store_credit_balance"] for r in rows), 2),
        }

    elif report_id == "payments_received":
        pays = (
            db.query(models.CustomerPayment)
            .options(joinedload(models.CustomerPayment.customer))
            .filter(
                models.CustomerPayment.shop_id == shop_id,
                models.CustomerPayment.created_at >= start_dt,
                models.CustomerPayment.created_at <= end_dt,
            )
            .order_by(models.CustomerPayment.created_at.desc())
            .all()
        )
        columns = [
            {"key": "date", "label": "Date", "align": "left", "format": "text"},
            {"key": "customer", "label": "Customer", "align": "left", "format": "text"},
            {"key": "payment_mode", "label": "Mode", "align": "left", "format": "text"},
            {"key": "amount", "label": "Amount", "align": "right", "format": "currency"},
            {"key": "notes", "label": "Notes", "align": "left", "format": "text"},
        ]
        for p in pays:
            rows.append({
                "date": p.created_at.strftime("%Y-%m-%d %H:%M"),
                "customer": p.customer.name if p.customer else f"Customer #{p.customer_id}",
                "payment_mode": p.payment_mode or "Cash",
                "amount": round(float(p.amount or 0.0), 2),
                "notes": p.notes or "-",
            })
        totals = {"amount": round(sum(r["amount"] for r in rows), 2)}

    elif report_id == "vendor_payables":
        vendors = db.query(models.Vendor).filter(models.Vendor.shop_id == shop_id).all()
        bills = db.query(models.Bill).filter(models.Bill.shop_id == shop_id).all()
        bmap = {}
        for b in bills:
            vid = b.vendor_id
            if vid not in bmap:
                bmap[vid] = {"bills_count": 0, "total_billed": 0.0, "balance_due": 0.0}
            bmap[vid]["bills_count"] += 1
            bmap[vid]["total_billed"] += float(b.total_amount or 0.0)
            bmap[vid]["balance_due"] += float(b.balance_due or 0.0)

        columns = [
            {"key": "vendor", "label": "Vendor", "align": "left", "format": "text"},
            {"key": "bills_count", "label": "Bills", "align": "right", "format": "number"},
            {"key": "total_billed", "label": "Total Billed", "align": "right", "format": "currency"},
            {"key": "paid", "label": "Paid", "align": "right", "format": "currency"},
            {"key": "balance_due", "label": "Balance Due", "align": "right", "format": "currency"},
        ]
        for v in vendors:
            agg = bmap.get(v.id, {"bills_count": 0, "total_billed": 0.0, "balance_due": 0.0})
            tb = round(agg["total_billed"], 2)
            due = round(agg["balance_due"], 2)
            rows.append({
                "vendor": v.display_name or v.name,
                "bills_count": agg["bills_count"],
                "total_billed": tb,
                "paid": round(max(0.0, tb - due), 2),
                "balance_due": due,
            })
        rows.sort(key=lambda x: x["balance_due"], reverse=True)
        totals = {
            "total_billed": round(sum(r["total_billed"] for r in rows), 2),
            "paid": round(sum(r["paid"] for r in rows), 2),
            "balance_due": round(sum(r["balance_due"] for r in rows), 2),
        }

    elif report_id == "purchases_by_vendor":
        vendors = db.query(models.Vendor).filter(models.Vendor.shop_id == shop_id).all()
        pos = (
            db.query(models.PurchaseOrder)
            .filter(
                models.PurchaseOrder.shop_id == shop_id,
                models.PurchaseOrder.order_date >= start_dt,
                models.PurchaseOrder.order_date <= end_dt,
            )
            .all()
        )
        pmap = {}
        for po in pos:
            vid = po.vendor_id
            if vid not in pmap:
                pmap[vid] = {"po_count": 0, "total_ordered": 0.0, "open_pos": 0}
            pmap[vid]["po_count"] += 1
            pmap[vid]["total_ordered"] += float(po.total_amount or 0.0)
            if (po.status or "").lower() != "received":
                pmap[vid]["open_pos"] += 1

        columns = [
            {"key": "vendor", "label": "Vendor", "align": "left", "format": "text"},
            {"key": "po_count", "label": "PO Count", "align": "right", "format": "number"},
            {"key": "open_pos", "label": "Open POs", "align": "right", "format": "number"},
            {"key": "total_ordered", "label": "Total Ordered", "align": "right", "format": "currency"},
        ]
        for v in vendors:
            agg = pmap.get(v.id)
            if not agg:
                continue
            rows.append({
                "vendor": v.display_name or v.name,
                "po_count": agg["po_count"],
                "open_pos": agg["open_pos"],
                "total_ordered": round(agg["total_ordered"], 2),
            })
        rows.sort(key=lambda x: x["total_ordered"], reverse=True)
        totals = {
            "po_count": sum(r["po_count"] for r in rows),
            "total_ordered": round(sum(r["total_ordered"] for r in rows), 2),
        }

    elif report_id == "schedule_h_register":
        columns = [
            {"key": "date", "label": "Date", "align": "left", "format": "text"},
            {"key": "invoice", "label": "Invoice #", "align": "left", "format": "text"},
            {"key": "patient_name", "label": "Patient Name", "align": "left", "format": "text"},
            {"key": "doctor_name", "label": "Prescribing Doctor", "align": "left", "format": "text"},
            {"key": "medicine", "label": "Medicine", "align": "left", "format": "text"},
            {"key": "salt", "label": "Salt / Composition", "align": "left", "format": "text"},
            {"key": "qty", "label": "Qty", "align": "right", "format": "number"},
        ]
        rx_sales = (
            db.query(models.Sale)
            .options(joinedload(models.Sale.items).joinedload(models.SaleItem.product))
            .filter(
                models.Sale.shop_id == shop_id,
                models.Sale.created_at >= start_dt,
                models.Sale.created_at <= end_dt,
            )
            .order_by(models.Sale.created_at.desc())
            .all()
        )
        for s in rx_sales:
            p_name = (getattr(s, "patient_name", None) or "").strip()
            d_name = (getattr(s, "doctor_name", None) or "").strip()
            for item in s.items:
                prod = item.product
                salt = (getattr(prod, "salt_composition", None) or "").strip() if prod else ""
                if p_name or d_name or salt:
                    rows.append({
                        "date": s.created_at.date().isoformat() if s.created_at else "",
                        "invoice": getattr(s, "invoice_no", None) or f"#{s.id}",
                        "patient_name": p_name or "Walk-in",
                        "doctor_name": d_name or "—",
                        "medicine": prod.name if prod else f"Item #{item.product_id}",
                        "salt": salt or "—",
                        "qty": round(float(item.quantity or 0.0), 3),
                    })
        totals = {"rows": len(rows), "qty": round(sum(r["qty"] for r in rows), 2)}

    elif report_id == "expiry_return_tracker":
        columns = [
            {"key": "product", "label": "Item / Medicine", "align": "left", "format": "text"},
            {"key": "batch_number", "label": "Batch #", "align": "left", "format": "text"},
            {"key": "expiry_date", "label": "Expiry Date", "align": "left", "format": "text"},
            {"key": "days_to_expiry", "label": "Days Left", "align": "right", "format": "number"},
            {"key": "status", "label": "Claim Status", "align": "left", "format": "text"},
            {"key": "qty", "label": "Qty in Stock", "align": "right", "format": "number"},
            {"key": "stock_value", "label": "Claim Value", "align": "right", "format": "currency"},
        ]
        today_dt = datetime.date.today()
        cutoff_dt = today_dt + datetime.timedelta(days=30)
        batches = (
            db.query(models.Batch)
            .options(joinedload(models.Batch.product))
            .filter(
                models.Batch.shop_id == shop_id,
                models.Batch.quantity > 0,
                models.Batch.expiry_date.isnot(None),
                models.Batch.expiry_date <= cutoff_dt,
            )
            .order_by(models.Batch.expiry_date.asc())
            .all()
        )
        for b in batches:
            days_left = (b.expiry_date - today_dt).days if b.expiry_date else 0
            unit_cost = float(getattr(b, "cost_price", None) or (b.product.cost_price if b.product else 0.0) or 0.0)
            qty = float(b.quantity or 0.0)
            rows.append({
                "product": b.product.name if b.product else f"Product #{b.product_id}",
                "batch_number": b.batch_number or "—",
                "expiry_date": b.expiry_date.isoformat() if b.expiry_date else "",
                "days_to_expiry": days_left,
                "status": "EXPIRED" if days_left < 0 else "EXPIRING SOON",
                "qty": round(qty, 3),
                "stock_value": round(qty * unit_cost, 2),
            })
        totals = {
            "qty": round(sum(r["qty"] for r in rows), 2),
            "stock_value": round(sum(r["stock_value"] for r in rows), 2),
        }

    return {
        "report_id": report_id,
        "title": meta["title"],
        "category": meta["category"],
        "description": meta["description"],
        "start_date": start_date.isoformat(),
        "end_date": end_date.isoformat(),
        "columns": columns,
        "rows": rows,
        "totals": totals,
    }


@router.get("/catalog/{report_id}")
def run_catalog_report(
    report_id: str,
    start_date: Optional[datetime.date] = None,
    end_date: Optional[datetime.date] = None,
    export_csv: bool = False,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    today = datetime.date.today()
    if not end_date:
        end_date = today
    if not start_date:
        start_date = end_date - datetime.timedelta(days=29)

    data = _build_report_data(db, current_user.shop_id, report_id, start_date, end_date)
    if export_csv:
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow([col["label"] for col in data["columns"]])
        for row in data["rows"]:
            writer.writerow([row.get(col["key"], "") for col in data["columns"]])
        return Response(
            content=buf.getvalue(),
            media_type="text/csv",
            headers={"Content-Disposition": f"attachment; filename={report_id}_{start_date}_{end_date}.csv"},
        )

    return data
