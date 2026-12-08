import datetime
import enum
from sqlalchemy import Column, Integer, String, Float, ForeignKey, DateTime, Enum, Date, Boolean, UniqueConstraint
from sqlalchemy.orm import relationship
from database import Base


class Unit(str, enum.Enum):
    PCS = "pcs"
    KG = "kg"
    GRAM = "gram"
    BOX = "box"
    PACK = "pack"
    SACK = "sack"
    LTR = "ltr"
    BAG = "bag"


class ItemType(str, enum.Enum):
    GOODS = "Goods"
    SERVICE = "Service"


class AdjustmentMode(str, enum.Enum):
    QUANTITY = "Quantity"
    VALUE = "Value"


class CustomerType(str, enum.Enum):
    RETAIL = "retail"
    WHOLESALE = "wholesale"


class SaleType(str, enum.Enum):
    RETAIL = "retail"
    WHOLESALE = "wholesale"


class PaymentMode(str, enum.Enum):
    CASH = "Cash"
    CARD = "Card"
    UPI = "UPI"
    UDHAAR = "Udhaar"
    SPLIT = "Split"


class UserRole(str, enum.Enum):
    ADMIN = "admin"
    CASHIER = "cashier"
    INVENTORY_MANAGER = "inventory_manager"


# ---------------- MULTI-TENANT SHOP & SUBSCRIPTION ---------------- #
class Shop(Base):
    __tablename__ = "shops"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, default="My ChhotaShop")
    owner_email = Column(String, index=True, nullable=True)
    phone = Column(String, nullable=True)
    address = Column(String, nullable=True)
    gstin = Column(String, nullable=True)
    fssai = Column(String, nullable=True)
    cin = Column(String, nullable=True)
    upi_id = Column(String, nullable=True)
    upi_merchant_name = Column(String, nullable=True)
    default_gst_rate = Column(Float, default=5.0)
    invoice_prefix = Column(String, default="INV")
    receipt_footer = Column(String, default="*** THANK YOU VISIT AGAIN ***")
    enable_token_slip = Column(Boolean, default=False)
    token_counter_label = Column(String, default="COUNTER / DELIVERY COPY")
    business_type = Column(String, default="retail")  # retail, sweet_shop, restaurant, pharmacy

    plan_type = Column(String, default="trial")  # trial, yearly, lifetime
    subscription_status = Column(String, default="trialing")  # trialing, active, expired
    trial_ends_at = Column(DateTime, default=lambda: datetime.datetime.utcnow() + datetime.timedelta(days=14))
    subscription_ends_at = Column(DateTime, nullable=True)
    razorpay_customer_id = Column(String, nullable=True)
    razorpay_subscription_id = Column(String, nullable=True)
    terms_accepted_at = Column(DateTime, nullable=True)
    terms_version = Column(String, nullable=True)
    lead_status = Column(String, default="new")
    followup_reason = Column(String, nullable=True)
    last_contacted_at = Column(DateTime, nullable=True)
    next_followup_at = Column(DateTime, nullable=True)
    last_reminder_stage = Column(String, nullable=True)
    phone_verified_at = Column(DateTime, nullable=True)
    welcome_email_sent_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    users = relationship("User", back_populates="shop")
    subscription_payments = relationship("SubscriptionPayment", back_populates="shop")


class SubscriptionPayment(Base):
    __tablename__ = "subscription_payments"

    id = Column(Integer, primary_key=True, index=True)
    shop_id = Column(Integer, ForeignKey("shops.id"), nullable=False, index=True)
    razorpay_order_id = Column(String, index=True, nullable=False)
    razorpay_payment_id = Column(String, index=True, nullable=True)
    razorpay_signature = Column(String, nullable=True)
    amount_paise = Column(Integer, default=299900)
    currency = Column(String, default="INR")
    plan_code = Column(String, default="yearly_pro")
    status = Column(String, default="created")  # created, paid, failed
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    paid_at = Column(DateTime, nullable=True)

    shop = relationship("Shop", back_populates="subscription_payments")


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, index=True)
    hashed_password = Column(String)
    role = Column(Enum(UserRole), default=UserRole.CASHIER)
    shop_id = Column(Integer, ForeignKey("shops.id"), nullable=True, index=True)
    display_name = Column(String, nullable=True)
    is_active = Column(Boolean, default=True)

    shop = relationship("Shop", back_populates="users")
    sales = relationship("Sale", back_populates="user")


class Customer(Base):
    __tablename__ = "customers"
    __table_args__ = (
        UniqueConstraint("shop_id", "phone_number", name="uq_customer_shop_phone"),
    )

    id = Column(Integer, primary_key=True, index=True)
    shop_id = Column(Integer, ForeignKey("shops.id"), nullable=True, index=True)
    name = Column(String, index=True)
    phone_number = Column(String, index=True, nullable=True)
    customer_type = Column(Enum(CustomerType), default=CustomerType.RETAIL)
    pending_balance = Column(Float, default=0.0)
    store_credit_balance = Column(Float, default=0.0)
    loyalty_points = Column(Integer, default=0)

    sales = relationship("Sale", back_populates="customer")
    payments = relationship("CustomerPayment", back_populates="customer")


class CustomerPayment(Base):
    __tablename__ = "customer_payments"

    id = Column(Integer, primary_key=True, index=True)
    shop_id = Column(Integer, ForeignKey("shops.id"), nullable=False, index=True)
    customer_id = Column(Integer, ForeignKey("customers.id"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    amount = Column(Float, nullable=False)
    payment_mode = Column(String, default="Cash")
    notes = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    customer = relationship("Customer", back_populates="payments")


class Vendor(Base):
    __tablename__ = "vendors"

    id = Column(Integer, primary_key=True, index=True)
    shop_id = Column(Integer, ForeignKey("shops.id"), nullable=True, index=True)
    name = Column(String, index=True)
    phone_number = Column(String, nullable=True)
    email = Column(String, nullable=True)
    address = Column(String, nullable=True)
    gst_number = Column(String, nullable=True)

    # Phase 2.5 Zoho CRM Fields
    salutation = Column(String, nullable=True)
    first_name = Column(String, nullable=True)
    last_name = Column(String, nullable=True)
    company_name = Column(String, nullable=True)
    display_name = Column(String, index=True, nullable=True)
    phone_work = Column(String, nullable=True)
    phone_mobile = Column(String, nullable=True)
    pan = Column(String, nullable=True)
    msme_registered = Column(Boolean, default=False)
    currency = Column(String, default="INR")
    payment_terms = Column(String, nullable=True)
    tds_applicable = Column(Boolean, default=False)
    website_url = Column(String, nullable=True)
    bank_details_json = Column(String, nullable=True)
    contact_persons_json = Column(String, nullable=True)
    remarks = Column(String, nullable=True)

    products = relationship("Product", back_populates="preferred_vendor")


class Category(Base):
    __tablename__ = "categories"

    id = Column(Integer, primary_key=True, index=True)
    shop_id = Column(Integer, ForeignKey("shops.id"), nullable=True, index=True)
    name = Column(String, index=True, nullable=False)
    parent_id = Column(Integer, ForeignKey("categories.id"), nullable=True)
    image_url = Column(String, nullable=True)

    subcategories = relationship("Category", backref="parent", remote_side=[id])
    products = relationship("Product", back_populates="category_rel")


class ItemGroup(Base):
    __tablename__ = "item_groups"

    id = Column(Integer, primary_key=True, index=True)
    shop_id = Column(Integer, ForeignKey("shops.id"), nullable=True, index=True)
    name = Column(String, index=True)
    category_id = Column(Integer, ForeignKey("categories.id"), nullable=True)
    description = Column(String, nullable=True)

    variants = relationship("Product", back_populates="group", cascade="all, delete-orphan")


class Product(Base):
    __tablename__ = "products"
    __table_args__ = (
        UniqueConstraint("shop_id", "barcode", name="uq_product_shop_barcode"),
        UniqueConstraint("shop_id", "sku", name="uq_product_shop_sku"),
    )

    id = Column(Integer, primary_key=True, index=True)
    shop_id = Column(Integer, ForeignKey("shops.id"), nullable=True, index=True)
    group_id = Column(Integer, ForeignKey("item_groups.id"), nullable=True)
    item_type = Column(Enum(ItemType), default=ItemType.GOODS)

    barcode = Column(String, index=True, nullable=True)
    sku = Column(String, index=True, nullable=True)
    name = Column(String, index=True)
    variant_name = Column(String, nullable=True)

    category_id = Column(Integer, ForeignKey("categories.id"), nullable=True)
    brand = Column(String, nullable=True)
    manufacturer = Column(String, nullable=True)
    salt_composition = Column(String, nullable=True, index=True)
    food_type = Column(String, nullable=True)  # veg, non_veg, egg
    hsn_code = Column(String, nullable=True)
    gst_rate = Column(Float, default=5.0)

    unit = Column(Enum(Unit), default=Unit.PCS)

    cost_price = Column(Float, default=0.0)
    mrp = Column(Float, nullable=True)
    retail_price = Column(Float, default=0.0)
    wholesale_price = Column(Float, default=0.0)

    stock_qty = Column(Float, default=0.0)
    min_stock_alert = Column(Float, default=5.0)

    weight = Column(Float, nullable=True)
    dimensions = Column(String, nullable=True)
    is_returnable = Column(Boolean, default=True)

    inventory_account = Column(String, default="Inventory Asset")
    preferred_vendor_id = Column(Integer, ForeignKey("vendors.id"), nullable=True)

    images_json = Column(String, nullable=True)
    is_composite = Column(Boolean, default=False)
    is_active = Column(Boolean, default=True)

    group = relationship("ItemGroup", back_populates="variants")
    category_rel = relationship("Category", back_populates="products")
    preferred_vendor = relationship("Vendor", back_populates="products")
    batches = relationship("Batch", back_populates="product")
    composite_components = relationship(
        "CompositeItem",
        foreign_keys="CompositeItem.parent_id",
        back_populates="parent",
        cascade="all, delete-orphan",
    )


class PurchaseOrder(Base):
    __tablename__ = "purchase_orders"

    id = Column(Integer, primary_key=True, index=True)
    shop_id = Column(Integer, ForeignKey("shops.id"), nullable=True, index=True)
    vendor_id = Column(Integer, ForeignKey("vendors.id"))
    po_number = Column(String, unique=True, index=True)
    order_date = Column(DateTime, default=datetime.datetime.utcnow)
    expected_date = Column(DateTime, nullable=True)
    status = Column(String, default="Draft")

    sub_total = Column(Float, default=0.0)
    discount_percent = Column(Float, default=0.0)
    discount_amount = Column(Float, default=0.0)
    tds_amount = Column(Float, default=0.0)
    tcs_amount = Column(Float, default=0.0)
    adjustment = Column(Float, default=0.0)
    total_amount = Column(Float, default=0.0)
    notes = Column(String, nullable=True)
    terms_conditions = Column(String, nullable=True)

    vendor = relationship("Vendor")
    items = relationship("PurchaseOrderItem", back_populates="purchase_order", cascade="all, delete-orphan")


class PurchaseOrderItem(Base):
    __tablename__ = "purchase_order_items"

    id = Column(Integer, primary_key=True, index=True)
    po_id = Column(Integer, ForeignKey("purchase_orders.id"))
    product_id = Column(Integer, ForeignKey("products.id"))
    quantity_ordered = Column(Integer, default=1)
    quantity_received = Column(Integer, default=0)
    quantity_billed = Column(Integer, default=0)
    unit_cost = Column(Float, default=0.0)
    amount = Column(Float, default=0.0)

    purchase_order = relationship("PurchaseOrder", back_populates="items")
    product = relationship("Product")


# ---------------- BILLS & PAYMENTS ---------------- #
class Bill(Base):
    __tablename__ = "bills"

    id = Column(Integer, primary_key=True, index=True)
    shop_id = Column(Integer, ForeignKey("shops.id"), nullable=True, index=True)
    vendor_id = Column(Integer, ForeignKey("vendors.id"))
    po_id = Column(Integer, ForeignKey("purchase_orders.id"), nullable=True)
    bill_number = Column(String, unique=True, index=True)
    order_number = Column(String, nullable=True)
    bill_date = Column(DateTime, default=datetime.datetime.utcnow)
    due_date = Column(DateTime, nullable=True)
    payment_terms = Column(String, nullable=True)
    subject = Column(String, nullable=True)

    sub_total = Column(Float, default=0.0)
    discount_percent = Column(Float, default=0.0)
    discount_amount = Column(Float, default=0.0)
    tds_amount = Column(Float, default=0.0)
    tcs_amount = Column(Float, default=0.0)
    adjustment = Column(Float, default=0.0)
    total_amount = Column(Float, default=0.0)
    balance_due = Column(Float, default=0.0)
    status = Column(String, default="Open")

    notes = Column(String, nullable=True)

    vendor = relationship("Vendor")
    purchase_order = relationship("PurchaseOrder")
    items = relationship("BillItem", back_populates="bill", cascade="all, delete-orphan")
    payments = relationship("PaymentMade", back_populates="bill")


class BillItem(Base):
    __tablename__ = "bill_items"

    id = Column(Integer, primary_key=True, index=True)
    bill_id = Column(Integer, ForeignKey("bills.id"))
    product_id = Column(Integer, ForeignKey("products.id"))
    account_id = Column(String, default="Cost of Goods Sold")
    quantity = Column(Integer, default=1)
    rate = Column(Float, default=0.0)
    amount = Column(Float, default=0.0)

    bill = relationship("Bill", back_populates="items")
    product = relationship("Product")


class PaymentMade(Base):
    __tablename__ = "payments_made"

    id = Column(Integer, primary_key=True, index=True)
    shop_id = Column(Integer, ForeignKey("shops.id"), nullable=True, index=True)
    vendor_id = Column(Integer, ForeignKey("vendors.id"))
    bill_id = Column(Integer, ForeignKey("bills.id"), nullable=True)
    payment_mode = Column(String, default="Cash")
    payment_date = Column(DateTime, default=datetime.datetime.utcnow)
    amount = Column(Float, default=0.0)
    reference_number = Column(String, nullable=True)
    notes = Column(String, nullable=True)

    vendor = relationship("Vendor")
    bill = relationship("Bill", back_populates="payments")


# ---------------- VENDOR CREDITS ---------------- #
class VendorCredit(Base):
    __tablename__ = "vendor_credits"

    id = Column(Integer, primary_key=True, index=True)
    shop_id = Column(Integer, ForeignKey("shops.id"), nullable=True, index=True)
    vendor_id = Column(Integer, ForeignKey("vendors.id"))
    credit_note_number = Column(String, unique=True, index=True)
    order_number = Column(String, nullable=True)
    credit_date = Column(DateTime, default=datetime.datetime.utcnow)
    subject = Column(String, nullable=True)

    sub_total = Column(Float, default=0.0)
    discount_percent = Column(Float, default=0.0)
    discount_amount = Column(Float, default=0.0)
    tds_amount = Column(Float, default=0.0)
    tcs_amount = Column(Float, default=0.0)
    adjustment = Column(Float, default=0.0)
    total_amount = Column(Float, default=0.0)
    balance_available = Column(Float, default=0.0)
    status = Column(String, default="Open")
    notes = Column(String, nullable=True)

    vendor = relationship("Vendor")
    items = relationship("VendorCreditItem", back_populates="vendor_credit", cascade="all, delete-orphan")


class VendorCreditItem(Base):
    __tablename__ = "vendor_credit_items"

    id = Column(Integer, primary_key=True, index=True)
    vendor_credit_id = Column(Integer, ForeignKey("vendor_credits.id"))
    product_id = Column(Integer, ForeignKey("products.id"))
    account_id = Column(String, default="Inventory Asset")
    quantity = Column(Integer, default=1)
    rate = Column(Float, default=0.0)
    amount = Column(Float, default=0.0)

    vendor_credit = relationship("VendorCredit", back_populates="items")
    product = relationship("Product")


class CompositeItem(Base):
    """Junction table for Kitting/Bundling. E.g., 1 Gift Hamper = 2x Tea, 1x Sugar"""
    __tablename__ = "composite_items"

    id = Column(Integer, primary_key=True, index=True)
    shop_id = Column(Integer, ForeignKey("shops.id"), nullable=True, index=True)
    parent_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    child_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    quantity = Column(Integer, default=1)

    parent = relationship("Product", foreign_keys=[parent_id], back_populates="composite_components")
    child = relationship("Product", foreign_keys=[child_id])


class Batch(Base):
    """Handles grocery items with expiry dates and batched stock"""
    __tablename__ = "batches"

    id = Column(Integer, primary_key=True, index=True)
    shop_id = Column(Integer, ForeignKey("shops.id"), nullable=True, index=True)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    batch_number = Column(String, index=True)
    mfg_date = Column(Date, nullable=True)
    expiry_date = Column(Date, nullable=True)
    quantity = Column(Float, default=0.0)

    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    product = relationship("Product", back_populates="batches")


class Sale(Base):
    __tablename__ = "sales"

    id = Column(Integer, primary_key=True, index=True)
    shop_id = Column(Integer, ForeignKey("shops.id"), nullable=True, index=True)
    invoice_no = Column(String, unique=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    customer_id = Column(Integer, ForeignKey("customers.id"), nullable=True)

    sale_type = Column(Enum(SaleType), default=SaleType.RETAIL)

    total_amount = Column(Float, default=0.0)
    discount = Column(Float, default=0.0)
    final_amount = Column(Float, default=0.0)

    payment_mode = Column(Enum(PaymentMode), default=PaymentMode.CASH)
    split_payments_json = Column(String, nullable=True)
    cash_tendered = Column(Float, nullable=True)
    change_returned = Column(Float, default=0.0)
    store_credit_used = Column(Float, default=0.0)
    loyalty_points_redeemed = Column(Integer, default=0)
    loyalty_discount = Column(Float, default=0.0)
    is_igst = Column(Boolean, default=False)
    token_number = Column(Integer, nullable=True)
    order_type = Column(String, nullable=True)  # dine_in, takeaway, delivery
    table_number = Column(String, nullable=True)
    kot_number = Column(Integer, nullable=True)
    doctor_name = Column(String, nullable=True)
    patient_name = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    user = relationship("User", back_populates="sales")
    customer = relationship("Customer", back_populates="sales")
    items = relationship("SaleItem", back_populates="sale")


class SaleItem(Base):
    __tablename__ = "sale_items"

    id = Column(Integer, primary_key=True, index=True)
    sale_id = Column(Integer, ForeignKey("sales.id"), nullable=False)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    batch_id = Column(Integer, ForeignKey("batches.id"), nullable=True)

    quantity = Column(Float, nullable=False)
    price_used = Column(Float, nullable=False)

    sale = relationship("Sale", back_populates="items")
    product = relationship("Product")


class InventoryAdjustment(Base):
    __tablename__ = "inventory_adjustments"

    id = Column(Integer, primary_key=True, index=True)
    shop_id = Column(Integer, ForeignKey("shops.id"), nullable=True, index=True)
    mode = Column(Enum(AdjustmentMode), default=AdjustmentMode.QUANTITY)
    reference_number = Column(String, index=True, nullable=True)
    date = Column(Date, default=datetime.date.today)
    account = Column(String, default="Cost of Goods Sold")
    reason = Column(String, nullable=False)
    description = Column(String, nullable=True)
    file_attachments = Column(String, nullable=True)

    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    items = relationship("InventoryAdjustmentItem", back_populates="adjustment", cascade="all, delete-orphan")


class InventoryAdjustmentItem(Base):
    __tablename__ = "inventory_adjustment_items"

    id = Column(Integer, primary_key=True, index=True)
    adjustment_id = Column(Integer, ForeignKey("inventory_adjustments.id"), nullable=False)

    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    batch_id = Column(Integer, ForeignKey("batches.id"), nullable=True)

    qty_available = Column(Integer, default=0)
    new_qty_on_hand = Column(Integer, nullable=False)
    qty_adjusted = Column(Integer, nullable=False)

    adjustment = relationship("InventoryAdjustment", back_populates="items")
    product = relationship("Product")
    batch = relationship("Batch")


# ---------------- PRICE LISTS (Multi-Tier) ---------------- #
class PriceList(Base):
    __tablename__ = "price_lists"

    id = Column(Integer, primary_key=True, index=True)
    shop_id = Column(Integer, ForeignKey("shops.id"), nullable=True, index=True)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    tier_name = Column(String, nullable=False)
    min_qty = Column(Integer, default=1)
    price_per_unit = Column(Float, nullable=False)

    product = relationship("Product")


# ---------------- SALES ORDERS (B2B Wholesale) ---------------- #
class SalesOrder(Base):
    __tablename__ = "sales_orders"

    id = Column(Integer, primary_key=True, index=True)
    shop_id = Column(Integer, ForeignKey("shops.id"), nullable=True, index=True)
    customer_id = Column(Integer, ForeignKey("customers.id"), nullable=True)
    so_number = Column(String, unique=True, index=True)
    order_date = Column(DateTime, default=datetime.datetime.utcnow)
    shipment_date = Column(DateTime, nullable=True)
    delivery_method = Column(String, nullable=True)
    status = Column(String, default="Draft")

    sub_total = Column(Float, default=0.0)
    discount_percent = Column(Float, default=0.0)
    discount_amount = Column(Float, default=0.0)
    total_amount = Column(Float, default=0.0)
    notes = Column(String, nullable=True)

    customer = relationship("Customer")
    items = relationship("SalesOrderItem", back_populates="sales_order", cascade="all, delete-orphan")
    picklists = relationship("Picklist", back_populates="sales_order")


class SalesOrderItem(Base):
    __tablename__ = "sales_order_items"

    id = Column(Integer, primary_key=True, index=True)
    so_id = Column(Integer, ForeignKey("sales_orders.id"))
    product_id = Column(Integer, ForeignKey("products.id"))
    quantity_ordered = Column(Integer, default=1)
    quantity_packed = Column(Integer, default=0)
    quantity_shipped = Column(Integer, default=0)
    unit_price = Column(Float, default=0.0)
    amount = Column(Float, default=0.0)

    sales_order = relationship("SalesOrder", back_populates="items")
    product = relationship("Product")


# ---------------- PICKLISTS (Godown Staff) ---------------- #
class Picklist(Base):
    __tablename__ = "picklists"

    id = Column(Integer, primary_key=True, index=True)
    shop_id = Column(Integer, ForeignKey("shops.id"), nullable=True, index=True)
    so_id = Column(Integer, ForeignKey("sales_orders.id"), nullable=False)
    picklist_number = Column(String, unique=True, index=True)
    status = Column(String, default="Pending")
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    completed_at = Column(DateTime, nullable=True)

    sales_order = relationship("SalesOrder", back_populates="picklists")
    items = relationship("PicklistItem", back_populates="picklist", cascade="all, delete-orphan")


class PicklistItem(Base):
    __tablename__ = "picklist_items"

    id = Column(Integer, primary_key=True, index=True)
    picklist_id = Column(Integer, ForeignKey("picklists.id"))
    product_id = Column(Integer, ForeignKey("products.id"))
    quantity_to_pick = Column(Integer, default=0)
    quantity_picked = Column(Integer, default=0)
    bin_location = Column(String, nullable=True)
    is_picked = Column(Boolean, default=False)

    picklist = relationship("Picklist", back_populates="items")
    product = relationship("Product")


# ---------------- PHASE 3: HELD BILLS (Hold & Recall) ---------------- #
class HeldBill(Base):
    __tablename__ = "held_bills"

    id = Column(Integer, primary_key=True, index=True)
    shop_id = Column(Integer, ForeignKey("shops.id"), nullable=True, index=True)
    label = Column(String, nullable=True)
    cashier_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    sale_type = Column(String, default="retail")
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    items = relationship("HeldBillItem", back_populates="held_bill", cascade="all, delete-orphan")


class HeldBillItem(Base):
    __tablename__ = "held_bill_items"

    id = Column(Integer, primary_key=True, index=True)
    held_bill_id = Column(Integer, ForeignKey("held_bills.id"))
    product_id = Column(Integer, ForeignKey("products.id"))
    quantity = Column(Float, default=1.0)

    held_bill = relationship("HeldBill", back_populates="items")
    product = relationship("Product")


# ---------------- PHASE 3: CASH SESSIONS ---------------- #
class CashSession(Base):
    __tablename__ = "cash_sessions"

    id = Column(Integer, primary_key=True, index=True)
    shop_id = Column(Integer, ForeignKey("shops.id"), nullable=True, index=True)
    cashier_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    register_name = Column(String, default="Register 1")
    opening_balance = Column(Float, default=0.0)
    closing_balance = Column(Float, nullable=True)
    cash_sales_total = Column(Float, default=0.0)
    upi_sales_total = Column(Float, default=0.0)
    udhaar_total = Column(Float, default=0.0)
    expected_cash = Column(Float, default=0.0)
    difference = Column(Float, default=0.0)
    status = Column(String, default="Open")
    opened_at = Column(DateTime, default=datetime.datetime.utcnow)
    closed_at = Column(DateTime, nullable=True)
    notes = Column(String, nullable=True)

    cashier = relationship("User")


# ---------------- PHASE 3: RETURNS & REFUNDS ---------------- #
class Return(Base):
    __tablename__ = "returns"

    id = Column(Integer, primary_key=True, index=True)
    shop_id = Column(Integer, ForeignKey("shops.id"), nullable=True, index=True)
    return_number = Column(String, unique=True, index=True)
    original_sale_id = Column(Integer, ForeignKey("sales.id"), nullable=True)
    original_invoice_no = Column(String, nullable=True)
    customer_id = Column(Integer, ForeignKey("customers.id"), nullable=True)
    return_date = Column(DateTime, default=datetime.datetime.utcnow)
    reason = Column(String, nullable=True)
    refund_amount = Column(Float, default=0.0)
    refund_mode = Column(String, default="Cash")
    status = Column(String, default="Completed")
    notes = Column(String, nullable=True)

    items = relationship("ReturnItem", back_populates="return_record", cascade="all, delete-orphan")


class ReturnItem(Base):
    __tablename__ = "return_items"

    id = Column(Integer, primary_key=True, index=True)
    return_id = Column(Integer, ForeignKey("returns.id"))
    product_id = Column(Integer, ForeignKey("products.id"))
    quantity_returned = Column(Float, default=1.0)
    price_per_unit = Column(Float, default=0.0)
    restock = Column(Boolean, default=True)

    return_record = relationship("Return", back_populates="items")
    product = relationship("Product")


# ---------------- EXPENSES & ACTIVITY LOGS ---------------- #
class Expense(Base):
    __tablename__ = "expenses"

    id = Column(Integer, primary_key=True, index=True)
    shop_id = Column(Integer, ForeignKey("shops.id"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    category = Column(String, default="Other")
    amount = Column(Float, nullable=False)
    payment_mode = Column(String, default="Cash")
    expense_date = Column(Date, default=datetime.date.today)
    description = Column(String, nullable=True)
    reference_no = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)


class ActivityLog(Base):
    __tablename__ = "activity_logs"

    id = Column(Integer, primary_key=True, index=True)
    shop_id = Column(Integer, ForeignKey("shops.id"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    user_email = Column(String, nullable=True)
    action = Column(String, index=True)
    entity_type = Column(String)
    entity_id = Column(String, nullable=True)
    details = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)


class MasterBarcodeCatalog(Base):
    """Global shared barcode metadata catalog across shops (non-tenant public metadata only)."""
    __tablename__ = "master_barcode_catalog"

    id = Column(Integer, primary_key=True, index=True)
    barcode = Column(String, unique=True, index=True, nullable=False)
    name = Column(String, nullable=False)
    brand = Column(String, nullable=True)
    manufacturer = Column(String, nullable=True)
    category_hint = Column(String, nullable=True)
    unit = Column(String, default="pcs")
    weight = Column(Float, nullable=True)
    hsn_code = Column(String, nullable=True)
    gst_rate = Column(Float, nullable=True)
    mrp = Column(Float, nullable=True)
    image_url = Column(String, nullable=True)
    source = Column(String, default="community")
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)


class RestaurantTable(Base):
    """Restaurant / Cafe tables & running KOT order state (strictly tenant-isolated)."""
    __tablename__ = "restaurant_tables"

    id = Column(Integer, primary_key=True, index=True)
    shop_id = Column(Integer, ForeignKey("shops.id"), nullable=False, index=True)
    name = Column(String, nullable=False)
    area = Column(String, default="Main Hall")
    capacity = Column(Integer, default=4)
    status = Column(String, default="available")  # available, occupied
    order_type = Column(String, default="dine_in")
    guest_name = Column(String, nullable=True)
    active_items_json = Column(String, nullable=True)
    kot_history_json = Column(String, nullable=True)
    opened_at = Column(DateTime, nullable=True)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)


class StoreLocation(Base):
    """Multi-location store branches, counters, or godowns per shop tenant."""
    __tablename__ = "store_locations"

    id = Column(Integer, primary_key=True, index=True)
    shop_id = Column(Integer, ForeignKey("shops.id"), nullable=False, index=True)
    name = Column(String, nullable=False)
    code = Column(String, nullable=True)
    address = Column(String, nullable=True)
    phone = Column(String, nullable=True)
    is_primary = Column(Boolean, default=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
