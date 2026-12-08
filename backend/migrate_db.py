import datetime
import os
from sqlalchemy import inspect, text
from sqlalchemy.orm import sessionmaker
import models


TENANT_TABLES = [
    "users",
    "customers",
    "vendors",
    "categories",
    "item_groups",
    "products",
    "purchase_orders",
    "bills",
    "payments_made",
    "vendor_credits",
    "composite_items",
    "batches",
    "sales",
    "inventory_adjustments",
    "price_lists",
    "sales_orders",
    "picklists",
    "held_bills",
    "cash_sessions",
    "returns",
    "expenses",
    "activity_logs",
    "restaurant_tables",
    "store_locations",
]


def run_migrations(engine):
    """Idempotent schema migration + legacy single-tenant data backfill."""
    models.Base.metadata.create_all(bind=engine)

    inspector = inspect(engine)
    existing_tables = set(inspector.get_table_names())

    with engine.begin() as conn:
        # 1. Add shop_id column to any legacy table that lacks it
        for table in TENANT_TABLES:
            if table not in existing_tables:
                continue
            cols = {c["name"] for c in inspector.get_columns(table)}
            if "shop_id" not in cols:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN shop_id INTEGER"))

        # 2. Add GST/HSN & archive columns to products, and dual token slip columns to shops if missing
        if "shops" in existing_tables:
            sh_cols = {c["name"] for c in inspector.get_columns("shops")}
            if "enable_token_slip" not in sh_cols:
                conn.execute(text("ALTER TABLE shops ADD COLUMN enable_token_slip BOOLEAN DEFAULT 0"))
            if "token_counter_label" not in sh_cols:
                conn.execute(text("ALTER TABLE shops ADD COLUMN token_counter_label VARCHAR DEFAULT 'COUNTER / DELIVERY COPY'"))
            if "business_type" not in sh_cols:
                conn.execute(text("ALTER TABLE shops ADD COLUMN business_type VARCHAR DEFAULT 'retail'"))
            if "terms_accepted_at" not in sh_cols:
                conn.execute(text("ALTER TABLE shops ADD COLUMN terms_accepted_at DATETIME"))
            if "terms_version" not in sh_cols:
                conn.execute(text("ALTER TABLE shops ADD COLUMN terms_version VARCHAR"))
            if "lead_status" not in sh_cols:
                conn.execute(text("ALTER TABLE shops ADD COLUMN lead_status VARCHAR DEFAULT 'new'"))
            if "followup_reason" not in sh_cols:
                conn.execute(text("ALTER TABLE shops ADD COLUMN followup_reason VARCHAR"))
            if "last_contacted_at" not in sh_cols:
                conn.execute(text("ALTER TABLE shops ADD COLUMN last_contacted_at DATETIME"))
            if "next_followup_at" not in sh_cols:
                conn.execute(text("ALTER TABLE shops ADD COLUMN next_followup_at DATETIME"))
            if "last_reminder_stage" not in sh_cols:
                conn.execute(text("ALTER TABLE shops ADD COLUMN last_reminder_stage VARCHAR"))
            if "phone_verified_at" not in sh_cols:
                conn.execute(text("ALTER TABLE shops ADD COLUMN phone_verified_at DATETIME"))
            if "welcome_email_sent_at" not in sh_cols:
                conn.execute(text("ALTER TABLE shops ADD COLUMN welcome_email_sent_at DATETIME"))
            conn.execute(text("UPDATE shops SET business_type = 'retail' WHERE business_type IS NULL"))
            conn.execute(text("UPDATE shops SET lead_status = 'new' WHERE lead_status IS NULL"))

        if "products" in existing_tables:
            prod_cols = {c["name"] for c in inspector.get_columns("products")}
            if "hsn_code" not in prod_cols:
                conn.execute(text("ALTER TABLE products ADD COLUMN hsn_code VARCHAR"))
            if "gst_rate" not in prod_cols:
                conn.execute(text("ALTER TABLE products ADD COLUMN gst_rate FLOAT DEFAULT 5.0"))
            if "is_active" not in prod_cols:
                conn.execute(text("ALTER TABLE products ADD COLUMN is_active BOOLEAN DEFAULT 1"))
            if "salt_composition" not in prod_cols:
                conn.execute(text("ALTER TABLE products ADD COLUMN salt_composition VARCHAR"))
            if "food_type" not in prod_cols:
                conn.execute(text("ALTER TABLE products ADD COLUMN food_type VARCHAR"))
            conn.execute(text("UPDATE products SET is_active = 1 WHERE is_active IS NULL"))

        # 3. Add Sprint 1-3 columns on users, customers, sales if missing
        if "users" in existing_tables:
            u_cols = {c["name"] for c in inspector.get_columns("users")}
            if "display_name" not in u_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN display_name VARCHAR"))
            if "is_active" not in u_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN is_active BOOLEAN DEFAULT 1"))

        if "customers" in existing_tables:
            c_cols = {c["name"] for c in inspector.get_columns("customers")}
            if "store_credit_balance" not in c_cols:
                conn.execute(text("ALTER TABLE customers ADD COLUMN store_credit_balance FLOAT DEFAULT 0.0"))
            if "loyalty_points" not in c_cols:
                conn.execute(text("ALTER TABLE customers ADD COLUMN loyalty_points INTEGER DEFAULT 0"))

        if "sales" in existing_tables:
            s_cols = {c["name"] for c in inspector.get_columns("sales")}
            if "split_payments_json" not in s_cols:
                conn.execute(text("ALTER TABLE sales ADD COLUMN split_payments_json VARCHAR"))
            if "cash_tendered" not in s_cols:
                conn.execute(text("ALTER TABLE sales ADD COLUMN cash_tendered FLOAT"))
            if "change_returned" not in s_cols:
                conn.execute(text("ALTER TABLE sales ADD COLUMN change_returned FLOAT DEFAULT 0.0"))
            if "store_credit_used" not in s_cols:
                conn.execute(text("ALTER TABLE sales ADD COLUMN store_credit_used FLOAT DEFAULT 0.0"))
            if "loyalty_points_redeemed" not in s_cols:
                conn.execute(text("ALTER TABLE sales ADD COLUMN loyalty_points_redeemed INTEGER DEFAULT 0"))
            if "loyalty_discount" not in s_cols:
                conn.execute(text("ALTER TABLE sales ADD COLUMN loyalty_discount FLOAT DEFAULT 0.0"))
            if "is_igst" not in s_cols:
                conn.execute(text("ALTER TABLE sales ADD COLUMN is_igst BOOLEAN DEFAULT 0"))
            if "token_number" not in s_cols:
                conn.execute(text("ALTER TABLE sales ADD COLUMN token_number INTEGER"))
            if "order_type" not in s_cols:
                conn.execute(text("ALTER TABLE sales ADD COLUMN order_type VARCHAR"))
            if "table_number" not in s_cols:
                conn.execute(text("ALTER TABLE sales ADD COLUMN table_number VARCHAR"))
            if "kot_number" not in s_cols:
                conn.execute(text("ALTER TABLE sales ADD COLUMN kot_number INTEGER"))
            if "doctor_name" not in s_cols:
                conn.execute(text("ALTER TABLE sales ADD COLUMN doctor_name VARCHAR"))
            if "patient_name" not in s_cols:
                conn.execute(text("ALTER TABLE sales ADD COLUMN patient_name VARCHAR"))

        if "cash_sessions" in existing_tables:
            cs_cols = {c["name"] for c in inspector.get_columns("cash_sessions")}
            if "register_name" not in cs_cols:
                conn.execute(text("ALTER TABLE cash_sessions ADD COLUMN register_name VARCHAR DEFAULT 'Register 1'"))
            conn.execute(text("UPDATE cash_sessions SET register_name = 'Register 1' WHERE register_name IS NULL"))

    # 3. Backfill default shop for existing legacy users & orphan rows
    Session = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = Session()
    try:
        trial_days = int(os.getenv("TRIAL_DAYS", "14"))
        users_without_shop = db.query(models.User).filter(models.User.shop_id.is_(None)).all()
        default_shop = db.query(models.Shop).order_by(models.Shop.id.asc()).first()

        if users_without_shop and not default_shop:
            owner_email = users_without_shop[0].username
            default_shop = models.Shop(
                name="CHHOTASHOP SUPERMART",
                owner_email=owner_email,
                upi_merchant_name="CHHOTASHOP SUPERMART",
                plan_type="trial",
                subscription_status="trialing",
                trial_ends_at=datetime.datetime.utcnow() + datetime.timedelta(days=trial_days),
            )
            db.add(default_shop)
            db.flush()

        if default_shop:
            for u in users_without_shop:
                u.shop_id = default_shop.id
            db.commit()

            with engine.begin() as conn:
                for table in TENANT_TABLES:
                    if table in existing_tables:
                        conn.execute(
                            text(f"UPDATE {table} SET shop_id = :sid WHERE shop_id IS NULL"),
                            {"sid": default_shop.id},
                        )
    finally:
        db.close()
