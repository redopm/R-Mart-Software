import os
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

_BASE_DIR = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(_BASE_DIR, ".env"))

from database import engine
import migrate_db

from routers import (
    products,
    customers,
    batches,
    sales,
    reports,
    item_groups,
    inventory,
    categories,
    vendors,
    purchases,
    bills,
    vendor_credits,
    price_lists,
    sales_orders,
    picklists,
    cash_sessions,
    returns,
    held_bills,
    shop,
    billing,
    expenses,
    staff,
    tables,
)

# Run idempotent schema migrations + shop backfill
migrate_db.run_migrations(engine)

app = FastAPI(title="ChhotaShop ERP API", description="Multi-Tenant Wholesale & Retail POS System")

DEFAULT_ORIGINS = (
    "http://localhost:5173,"
    "http://127.0.0.1:5173,"
    "http://localhost:3000,"
    "https://pos.ikkish.in,"
    "https://chhotashop.in,"
    "https://www.chhotashop.in"
)
allowed_origins = [
    origin.strip()
    for origin in os.getenv("ALLOWED_ORIGINS", DEFAULT_ORIGINS).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

# Connect all 20 Routers
app.include_router(shop.router)
app.include_router(billing.router)
app.include_router(expenses.router)
app.include_router(staff.router)
app.include_router(item_groups.router)
app.include_router(products.router)
app.include_router(customers.router)
app.include_router(batches.router)
app.include_router(batches.expiring_router)
app.include_router(sales.router)
app.include_router(held_bills.router)
app.include_router(reports.router)
app.include_router(inventory.router)
app.include_router(categories.router)
app.include_router(vendors.router)
app.include_router(purchases.router)
app.include_router(bills.router)
app.include_router(vendor_credits.router)
app.include_router(price_lists.router)
app.include_router(sales_orders.router)
app.include_router(picklists.router)
app.include_router(cash_sessions.router)
app.include_router(returns.router)
app.include_router(tables.router)


@app.get("/")
def read_root():
    return {"Message": "Welcome to ChhotaShop ERP Backend API"}


@app.get("/api/health")
def health_check():
    return {"status": "ok", "db": engine.dialect.name}
