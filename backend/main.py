import os
import time
from collections import defaultdict, deque
from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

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
    locations,
    super_admin,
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
app.include_router(billing.payment_webhook_router)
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
app.include_router(locations.router)
app.include_router(super_admin.router)


_RATE_BUCKETS = defaultdict(deque)
_AUTH_FAIL_BUCKETS = defaultdict(deque)
_RATE_PREFIXES = ("/api/billing/", "/api/staff/", "/api/super-admin/")


@app.middleware("http")
async def security_and_rate_limit_middleware(request: Request, call_next):
    path = request.url.path
    rate_enabled = os.getenv("RATE_LIMIT_ENABLED", "true").lower() == "true"
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    client_ip = forwarded or (request.client.host if request.client else "unknown")
    now = time.monotonic()

    if rate_enabled:
        auth_q = _AUTH_FAIL_BUCKETS[client_ip]
        while auth_q and now - auth_q[0] > 300.0:
            auth_q.popleft()
        auth_limit = int(os.getenv("AUTH_FAIL_LIMIT", "20"))
        if len(auth_q) >= auth_limit:
            return JSONResponse(
                status_code=429,
                content={"detail": "Too many failed authentication attempts. Please wait 5 minutes."},
            )

        if path.startswith(_RATE_PREFIXES):
            bucket_key = f"{client_ip}:{path.split('/')[2] if len(path.split('/')) > 2 else 'api'}"
            limit = int(os.getenv("RATE_LIMIT_PER_MIN", "60"))
            q = _RATE_BUCKETS[bucket_key]
            while q and now - q[0] > 60.0:
                q.popleft()
            if len(q) >= limit:
                return JSONResponse(
                    status_code=429,
                    content={"detail": "Too many requests. Please wait a moment and try again."},
                )
            q.append(now)

    response = await call_next(request)
    if rate_enabled and response.status_code == 401:
        _AUTH_FAIL_BUCKETS[client_ip].append(time.monotonic())

    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Permissions-Policy", "geolocation=()")
    return response


@app.get("/")
def read_root():
    return {"Message": "Welcome to ChhotaShop ERP Backend API"}


@app.get("/api/health")
def health_check():
    return {"status": "ok", "db": engine.dialect.name}
