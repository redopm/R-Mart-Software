from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime, date
from models import CustomerType, SaleType, PaymentMode, UserRole, Unit, ItemType, AdjustmentMode

# --- Auth Schemas ---
class Token(BaseModel):
    access_token: str
    token_type: str

class TokenData(BaseModel):
    username: Optional[str] = None

class UserBase(BaseModel):
    username: str
    role: UserRole = UserRole.CASHIER

class UserCreate(UserBase):
    password: str

class UserResponse(UserBase):
    id: int
    
    class Config:
        from_attributes = True

# --- Customer Schemas ---
class CustomerBase(BaseModel):
    name: str
    phone_number: Optional[str] = None
    customer_type: CustomerType = CustomerType.RETAIL

class CustomerCreate(CustomerBase):
    pass

class CustomerResponse(CustomerBase):
    id: int
    pending_balance: float
    
    class Config:
        from_attributes = True

# --- Batch Schemas ---
class BatchBase(BaseModel):
    batch_number: str
    mfg_date: Optional[date] = None
    expiry_date: Optional[date] = None
    quantity: int

class BatchCreate(BatchBase):
    pass

class BatchResponse(BatchBase):
    id: int
    product_id: int
    created_at: datetime
    
    class Config:
        from_attributes = True

# --- Category Schemas ---
class CategoryBase(BaseModel):
    name: str
    parent_id: Optional[int] = None
    image_url: Optional[str] = None

class CategoryCreate(CategoryBase):
    pass

class CategoryResponse(CategoryBase):
    id: int
    
    class Config:
        from_attributes = True

# --- Vendor Schemas ---
class VendorBase(BaseModel):
    name: str # Keep for compatibility
    phone_number: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    gst_number: Optional[str] = None
    
    # Phase 2.5 Fields
    salutation: Optional[str] = None
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    company_name: Optional[str] = None
    display_name: Optional[str] = None
    phone_work: Optional[str] = None
    phone_mobile: Optional[str] = None
    pan: Optional[str] = None
    msme_registered: bool = False
    currency: str = "INR"
    payment_terms: Optional[str] = None
    tds_applicable: bool = False
    website_url: Optional[str] = None
    bank_details_json: Optional[str] = None
    contact_persons_json: Optional[str] = None
    remarks: Optional[str] = None

class VendorCreate(VendorBase):
    pass

class VendorResponse(VendorBase):
    id: int

    class Config:
        from_attributes = True

# --- Item Group Schemas ---
class ItemGroupBase(BaseModel):
    name: str
    category_id: Optional[int] = None
    description: Optional[str] = None

class ItemGroupCreate(ItemGroupBase):
    pass

class ItemGroupResponse(ItemGroupBase):
    id: int
    
    class Config:
        from_attributes = True

# --- Product & Kitting Schemas ---
class CompositeItemBase(BaseModel):
    child_id: int
    quantity: int

class CompositeItemCreate(CompositeItemBase):
    pass

class CompositeItemResponse(CompositeItemBase):
    id: int
    parent_id: int
    
    class Config:
        from_attributes = True

# This Vendor schema is likely intended to be an enhanced VendorResponse for POs
# It's placed here based on the instruction's context, before ProductBase
class Vendor(VendorBase):
    id: int
    products: List['ProductResponse'] = [] # Forward reference to ProductResponse

    class Config:
        from_attributes = True

# ----------------- PURCHASE ORDERS ----------------- #

class PurchaseOrderItemBase(BaseModel):
    product_id: int
    quantity_ordered: int
    unit_cost: float

class PurchaseOrderItemCreate(PurchaseOrderItemBase):
    pass

class PurchaseOrderItemResponse(PurchaseOrderItemBase):
    id: int
    po_id: int
    quantity_received: int
    product: Optional['ProductResponse'] = None # Forward reference to ProductResponse

    class Config:
        from_attributes = True

class PurchaseOrderBase(BaseModel):
    vendor_id: int
    expected_date: Optional[datetime] = None
    notes: Optional[str] = None
    terms_conditions: Optional[str] = None
    sub_total: float = 0.0
    discount_percent: float = 0.0
    discount_amount: float = 0.0
    tds_amount: float = 0.0
    tcs_amount: float = 0.0
    adjustment: float = 0.0

class PurchaseOrderCreate(PurchaseOrderBase):
    items: List[PurchaseOrderItemCreate]

class PurchaseOrderResponse(PurchaseOrderBase):
    id: int
    po_number: str
    order_date: datetime
    status: str
    total_amount: float
    items: List[PurchaseOrderItemResponse] = []
    vendor: Optional[Vendor] = None

    class Config:
        from_attributes = True

class PurchaseOrderReceiveItem(BaseModel):
    product_id: int
    quantity_received: int

class PurchaseOrderReceiveRequest(BaseModel):
    items: List[PurchaseOrderReceiveItem]

# ----------------- BILLS & PAYMENTS ----------------- #

class BillItemBase(BaseModel):
    product_id: int
    account_id: str = "Cost of Goods Sold"
    quantity: int
    rate: float
    amount: float

class BillItemCreate(BillItemBase):
    pass

class BillItemResponse(BillItemBase):
    id: int
    bill_id: int
    product: Optional['ProductResponse'] = None

    class Config:
        from_attributes = True

class BillBase(BaseModel):
    vendor_id: int
    po_id: Optional[int] = None
    order_number: Optional[str] = None
    due_date: Optional[datetime] = None
    payment_terms: Optional[str] = None
    subject: Optional[str] = None
    sub_total: float = 0.0
    discount_percent: float = 0.0
    discount_amount: float = 0.0
    tds_amount: float = 0.0
    tcs_amount: float = 0.0
    adjustment: float = 0.0
    notes: Optional[str] = None

class BillCreate(BillBase):
    items: List[BillItemCreate]

class PaymentMadeBase(BaseModel):
    vendor_id: int
    bill_id: Optional[int] = None
    payment_mode: str = "Cash"
    amount: float
    reference_number: Optional[str] = None
    notes: Optional[str] = None

class PaymentMadeCreate(PaymentMadeBase):
    pass

class PaymentMadeResponse(PaymentMadeBase):
    id: int
    payment_date: datetime
    
    class Config:
        from_attributes = True

class BillResponse(BillBase):
    id: int
    bill_number: str
    bill_date: datetime
    total_amount: float
    balance_due: float
    status: str
    items: List[BillItemResponse] = []
    payments: List[PaymentMadeResponse] = []
    vendor: Optional[Vendor] = None

    class Config:
        from_attributes = True

# ----------------- VENDOR CREDITS ----------------- #

class VendorCreditItemBase(BaseModel):
    product_id: int
    account_id: str = "Inventory Asset"
    quantity: int
    rate: float
    amount: float

class VendorCreditItemCreate(VendorCreditItemBase):
    pass

class VendorCreditItemResponse(VendorCreditItemBase):
    id: int
    vendor_credit_id: int
    product: Optional['ProductResponse'] = None

    class Config:
        from_attributes = True

class VendorCreditBase(BaseModel):
    vendor_id: int
    order_number: Optional[str] = None
    subject: Optional[str] = None
    sub_total: float = 0.0
    discount_percent: float = 0.0
    discount_amount: float = 0.0
    tds_amount: float = 0.0
    tcs_amount: float = 0.0
    adjustment: float = 0.0
    notes: Optional[str] = None

class VendorCreditCreate(VendorCreditBase):
    items: List[VendorCreditItemCreate]

class VendorCreditResponse(VendorCreditBase):
    id: int
    credit_note_number: str
    credit_date: datetime
    total_amount: float
    balance_available: float
    status: str
    items: List[VendorCreditItemResponse] = []
    vendor: Optional[Vendor] = None

    class Config:
        from_attributes = True

class ProductBase(BaseModel):
    group_id: Optional[int] = None
    item_type: ItemType = ItemType.GOODS
    barcode: Optional[str] = None
    sku: Optional[str] = None
    name: str
    variant_name: Optional[str] = None
    
    category_id: Optional[int] = None
    brand: Optional[str] = None
    manufacturer: Optional[str] = None
    
    unit: Unit = Unit.PCS
    cost_price: float = 0.0
    mrp: Optional[float] = None
    retail_price: float = 0.0
    wholesale_price: float = 0.0
    
    stock_qty: int = 0
    min_stock_alert: int = 5
    
    weight: Optional[float] = None
    dimensions: Optional[str] = None
    is_returnable: bool = True
    
    inventory_account: str = "Inventory Asset"
    preferred_vendor_id: Optional[int] = None
    images_json: Optional[str] = None
    
    is_composite: bool = False

class ProductCreate(ProductBase):
    composite_components: List[CompositeItemCreate] = []

class ProductResponse(ProductBase):
    id: int
    group: Optional[ItemGroupResponse] = None
    batches: List[BatchResponse] = []
    composite_components: List[CompositeItemResponse] = []
    
    class Config:
        from_attributes = True

class StockUpdate(BaseModel):
    quantity: int

# --- Sale Schemas ---
class SaleItemBase(BaseModel):
    product_id: int
    batch_id: Optional[int] = None
    quantity: int

class SaleItemCreate(SaleItemBase):
    pass # price_used will be calculated from Backend

class SaleItemResponse(SaleItemBase):
    id: int
    sale_id: int
    price_used: float
    
    class Config:
        from_attributes = True

class SaleBase(BaseModel):
    user_id: Optional[int] = None
    customer_id: Optional[int] = None
    sale_type: SaleType = SaleType.RETAIL
    discount: float = 0.0
    payment_mode: PaymentMode = PaymentMode.CASH

class SaleCreate(SaleBase):
    items: List[SaleItemCreate]

class SaleResponse(SaleBase):
    id: int
    invoice_no: str
    total_amount: float
    final_amount: float
    created_at: datetime
    items: List[SaleItemResponse] = []
    
    class Config:
        from_attributes = True

# --- Payment Schema ---
class PaymentCreate(BaseModel):
    amount: float

# --- Inventory Adjustment ---
class InventoryAdjustmentItemBase(BaseModel):
    product_id: int
    batch_id: Optional[int] = None
    qty_available: int = 0
    new_qty_on_hand: int
    qty_adjusted: int

class InventoryAdjustmentItemCreate(InventoryAdjustmentItemBase):
    pass

class InventoryAdjustmentItemResponse(InventoryAdjustmentItemBase):
    id: int
    adjustment_id: int
    
    class Config:
        from_attributes = True

class InventoryAdjustmentBase(BaseModel):
    mode: AdjustmentMode = AdjustmentMode.QUANTITY
    reference_number: Optional[str] = None
    date: date
    account: str = "Cost of Goods Sold"
    reason: str
    description: Optional[str] = None
    file_attachments: Optional[str] = None

class InventoryAdjustmentCreate(InventoryAdjustmentBase):
    items: List[InventoryAdjustmentItemCreate]

class InventoryAdjustmentResponse(InventoryAdjustmentBase):
    id: int
    created_at: datetime
    items: List[InventoryAdjustmentItemResponse] = []
    
    class Config:
        from_attributes = True