import datetime
from sqlalchemy import Column, Integer, String, Float, ForeignKey, DateTime, Enum, Date, Boolean
from sqlalchemy.orm import relationship
import enum
from database import Base

class Unit(str, enum.Enum):
    PCS = "pcs"
    KG = "kg"
    GRAM = "gram"
    BOX = "box"
    PACK = "pack"
    SACK = "sack"
    LTR = "ltr"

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
    UPI = "UPI"
    UDHAAR = "Udhaar"

class UserRole(str, enum.Enum):
    ADMIN = "admin"
    CASHIER = "cashier"

class User(Base):
    __tablename__ = "users"
    
    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, index=True)
    hashed_password = Column(String)
    role = Column(Enum(UserRole), default=UserRole.CASHIER)
    
    sales = relationship("Sale", back_populates="user")

class Customer(Base):
    __tablename__ = "customers"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)
    phone_number = Column(String, unique=True, index=True, nullable=True)
    customer_type = Column(Enum(CustomerType), default=CustomerType.RETAIL)
    pending_balance = Column(Float, default=0.0)

    sales = relationship("Sale", back_populates="customer")

class Vendor(Base):
    __tablename__ = "vendors"

    id = Column(Integer, primary_key=True, index=True)
    # Core legacy fields
    name = Column(String, index=True) 
    phone_number = Column(String, nullable=True)
    email = Column(String, nullable=True)
    address = Column(String, nullable=True)
    gst_number = Column(String, nullable=True)
    
    # New Phase 2.5 Zoho CRM Fields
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
    name = Column(String, index=True, nullable=False)
    parent_id = Column(Integer, ForeignKey("categories.id"), nullable=True)
    image_url = Column(String, nullable=True)
    
    subcategories = relationship("Category", backref="parent", remote_side=[id])
    products = relationship("Product", back_populates="category_rel")

class ItemGroup(Base):
    __tablename__ = "item_groups"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)     # e.g., "Polo T-Shirt"
    category_id = Column(Integer, ForeignKey("categories.id"), nullable=True)
    description = Column(String, nullable=True)

    variants = relationship("Product", back_populates="group", cascade="all, delete-orphan")

class Product(Base):
    __tablename__ = "products"

    id = Column(Integer, primary_key=True, index=True)
    group_id = Column(Integer, ForeignKey("item_groups.id"), nullable=True) # None = Standalone Item
    item_type = Column(Enum(ItemType), default=ItemType.GOODS)
    
    barcode = Column(String, unique=True, index=True, nullable=True)
    sku = Column(String, unique=True, index=True, nullable=True)
    name = Column(String, index=True)     
    variant_name = Column(String, nullable=True) 
    
    category_id = Column(Integer, ForeignKey("categories.id"), nullable=True) 
    brand = Column(String, nullable=True)
    manufacturer = Column(String, nullable=True)
    
    unit = Column(Enum(Unit), default=Unit.PCS)
    
    cost_price = Column(Float, default=0.0)
    mrp = Column(Float, nullable=True)
    retail_price = Column(Float, default=0.0)     
    wholesale_price = Column(Float, default=0.0)  
    
    stock_qty = Column(Integer, default=0)
    min_stock_alert = Column(Integer, default=5)
    
    weight = Column(Float, nullable=True) # e.g. 1.5 (kg)
    dimensions = Column(String, nullable=True) # e.g. "10x20x5"
    is_returnable = Column(Boolean, default=True)
    
    inventory_account = Column(String, default="Inventory Asset")
    preferred_vendor_id = Column(Integer, ForeignKey("vendors.id"), nullable=True)
    
    images_json = Column(String, nullable=True) # e.g. '["url1", "url2"]' max 15
    
    is_composite = Column(Boolean, default=False)

    group = relationship("ItemGroup", back_populates="variants")
    category_rel = relationship("Category", back_populates="products")
    preferred_vendor = relationship("Vendor", back_populates="products")
    batches = relationship("Batch", back_populates="product")
    composite_components = relationship("CompositeItem", foreign_keys="CompositeItem.parent_id", back_populates="parent", cascade="all, delete-orphan")
    images = relationship("ProductImage", back_populates="product", cascade="all, delete-orphan")
    components = relationship("CompositeComponent", back_populates="parent_product", cascade="all, delete-orphan")

class PurchaseOrder(Base):
    __tablename__ = "purchase_orders"
    id = Column(Integer, primary_key=True, index=True)
    vendor_id = Column(Integer, ForeignKey("vendors.id"))
    po_number = Column(String, unique=True, index=True)
    order_date = Column(DateTime, default=datetime.datetime.utcnow)
    expected_date = Column(DateTime, nullable=True)
    status = Column(String, default="Draft") # Draft, Sent, Partially Received, Received, Cancelled, Billed
    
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
    status = Column(String, default="Open") # Open, Partially Paid, Paid
    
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
    vendor_id = Column(Integer, ForeignKey("vendors.id"))
    bill_id = Column(Integer, ForeignKey("bills.id"), nullable=True)
    payment_mode = Column(String, default="Cash") # Cash, ACH, Check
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
    status = Column(String, default="Open") # Open, Closed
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
    parent_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    child_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    quantity = Column(Integer, default=1) # Quantity of child_id needed for 1 unit of parent_id
    
    parent = relationship("Product", foreign_keys=[parent_id], back_populates="composite_components")
    child = relationship("Product", foreign_keys=[child_id])

class Batch(Base):
    """Handles grocery items with expiry dates and batched stock"""
    __tablename__ = "batches"

    id = Column(Integer, primary_key=True, index=True)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    batch_number = Column(String, index=True)
    mfg_date = Column(Date, nullable=True)
    expiry_date = Column(Date, nullable=True)
    quantity = Column(Integer, default=0)
    
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    product = relationship("Product", back_populates="batches")

class Sale(Base):
    __tablename__ = "sales"

    id = Column(Integer, primary_key=True, index=True)
    invoice_no = Column(String, unique=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False) # Cashier
    customer_id = Column(Integer, ForeignKey("customers.id"), nullable=True) # None = Walk-in Cash
    
    sale_type = Column(Enum(SaleType), default=SaleType.RETAIL) # Determines which price was used
    
    total_amount = Column(Float, default=0.0)
    discount = Column(Float, default=0.0)
    final_amount = Column(Float, default=0.0)
    
    payment_mode = Column(Enum(PaymentMode), default=PaymentMode.CASH)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    user = relationship("User", back_populates="sales")
    customer = relationship("Customer", back_populates="sales")
    items = relationship("SaleItem", back_populates="sale")

class SaleItem(Base):
    __tablename__ = "sale_items"

    id = Column(Integer, primary_key=True, index=True)
    sale_id = Column(Integer, ForeignKey("sales.id"), nullable=False)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    batch_id = Column(Integer, ForeignKey("batches.id"), nullable=True) # Helpful if tracking specific batch sold
    
    quantity = Column(Integer, nullable=False)
    price_used = Column(Float, nullable=False) # The actual rate applied at checkout
    
    sale = relationship("Sale", back_populates="items")

class InventoryAdjustment(Base):
    __tablename__ = "inventory_adjustments"

    id = Column(Integer, primary_key=True, index=True)
    mode = Column(Enum(AdjustmentMode), default=AdjustmentMode.QUANTITY)
    reference_number = Column(String, index=True, nullable=True)
    date = Column(Date, default=datetime.date.today)
    account = Column(String, default="Cost of Goods Sold")
    reason = Column(String, nullable=False)
    description = Column(String, nullable=True)
    file_attachments = Column(String, nullable=True) # JSON array max 5 files
    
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
    qty_adjusted = Column(Integer, nullable=False) # Can be negative
    
    adjustment = relationship("InventoryAdjustment", back_populates="items")
    product = relationship("Product")
    batch = relationship("Batch")