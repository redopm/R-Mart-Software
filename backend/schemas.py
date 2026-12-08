from pydantic import BaseModel, Field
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
    shop_id: Optional[int] = None

    class Config:
        from_attributes = True


# --- Shop & Subscription Schemas ---
class ShopProfileUpdate(BaseModel):
    name: str
    phone: Optional[str] = None
    address: Optional[str] = None
    gstin: Optional[str] = None
    fssai: Optional[str] = None
    cin: Optional[str] = None
    upi_id: Optional[str] = None
    upi_merchant_name: Optional[str] = None
    default_gst_rate: float = 5.0
    invoice_prefix: str = "INV"
    receipt_footer: str = "*** THANK YOU VISIT AGAIN ***"
    enable_token_slip: bool = False
    token_counter_label: Optional[str] = "COUNTER / DELIVERY COPY"
    business_type: str = "retail"
    terms_accepted: Optional[bool] = None
    terms_version: Optional[str] = None


class ShopProfileResponse(ShopProfileUpdate):
    id: int
    owner_email: Optional[str] = None
    plan_type: str
    subscription_status: str
    effective_status: str
    is_active: bool
    days_remaining: int
    trial_ends_at: Optional[datetime] = None
    subscription_ends_at: Optional[datetime] = None
    terms_accepted_at: Optional[datetime] = None
    terms_version: Optional[str] = None
    phone_verified_at: Optional[datetime] = None
    welcome_email_sent_at: Optional[datetime] = None
    is_super_admin: bool = False
    yearly_price_inr: int = 2999
    razorpay_configured: bool = False
    user_email: Optional[str] = None
    user_role: Optional[str] = None

    class Config:
        from_attributes = True


class TermsAcceptRequest(BaseModel):
    terms_version: str = "2026-12"


class PhoneVerifyRequest(BaseModel):
    phone_id_token: Optional[str] = None


class SubscriptionPaymentResponse(BaseModel):
    id: int
    razorpay_order_id: str
    razorpay_payment_id: Optional[str] = None
    amount_paise: int
    currency: str
    plan_code: str
    status: str
    created_at: datetime
    paid_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class SubscriptionStatusResponse(BaseModel):
    shop_id: int
    shop_name: str
    plan_type: str
    subscription_status: str
    effective_status: str
    is_active: bool
    days_remaining: int
    trial_ends_at: Optional[datetime] = None
    subscription_ends_at: Optional[datetime] = None
    yearly_price_paise: int
    yearly_price_inr: int
    razorpay_key_id: Optional[str] = None
    razorpay_configured: bool
    payments: List[SubscriptionPaymentResponse] = []
    plan_tier: Optional[str] = None
    max_users: Optional[int] = None
    max_registers: Optional[int] = None
    max_locations: Optional[int] = None
    active_users: Optional[int] = None
    active_registers: Optional[int] = None
    active_locations: Optional[int] = None


class SubscriptionInvoiceResponse(BaseModel):
    invoice_no: str
    payment_id: int
    razorpay_order_id: str
    razorpay_payment_id: Optional[str] = None
    paid_at: Optional[datetime] = None
    sac_code: str = "998314"
    supplier_name: str = "Ikkish Tech (ChhotaShop POS & ERP)"
    supplier_email: str = "chhotashop@gmail.com"
    supplier_address: str = "pos.ikkish.in • India"
    customer_shop_name: str
    customer_email: Optional[str] = None
    customer_phone: Optional[str] = None
    customer_gstin: Optional[str] = None
    customer_address: Optional[str] = None
    plan_code: str
    plan_label: str
    amount_inr: float
    taxable_value: float
    gst_rate: float = 18.0
    cgst: float
    sgst: float
    currency: str = "INR"


class BillingOrderCreateRequest(BaseModel):
    plan_id: str = "yearly_pro"  # standard, professional, premium, yearly_pro
    billing_cycle: str = "annual"  # annual, monthly
    extra_users: int = Field(default=0, ge=0, le=100)
    extra_registers: int = Field(default=0, ge=0, le=50)
    extra_locations: int = Field(default=0, ge=0, le=50)


class BillingOrderCreateResponse(BaseModel):
    order_id: str
    amount_paise: int
    currency: str
    key_id: str
    shop_name: str
    owner_email: Optional[str] = None
    plan_id: str = "yearly_pro"
    billing_cycle: str = "annual"
    plan_label: str = "ChhotaShop Yearly Pro License"


class BillingVerifyRequest(BaseModel):
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str


# --- Customer & Udhaar Schemas ---
class CustomerBase(BaseModel):
    name: str
    phone_number: Optional[str] = None
    customer_type: CustomerType = CustomerType.RETAIL


class CustomerCreate(CustomerBase):
    pass


class CustomerUpdate(BaseModel):
    name: Optional[str] = None
    phone_number: Optional[str] = None
    customer_type: Optional[CustomerType] = None


class CustomerResponse(CustomerBase):
    id: int
    pending_balance: float
    store_credit_balance: float = 0.0
    loyalty_points: int = 0

    class Config:
        from_attributes = True


class PaymentCreate(BaseModel):
    amount: float
    payment_mode: str = "Cash"
    notes: Optional[str] = None


class CustomerPaymentResponse(BaseModel):
    id: int
    customer_id: int
    amount: float
    payment_mode: str
    notes: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class CustomerLedgerEntry(BaseModel):
    entry_type: str  # "UDHAAR_SALE" | "PAYMENT"
    reference: str
    amount: float
    payment_mode: Optional[str] = None
    notes: Optional[str] = None
    created_at: datetime


class CustomerLedgerResponse(BaseModel):
    customer: CustomerResponse
    entries: List[CustomerLedgerEntry] = []


# --- Batch Schemas ---
class BatchBase(BaseModel):
    batch_number: str
    mfg_date: Optional[date] = None
    expiry_date: Optional[date] = None
    quantity: float


class BatchCreate(BatchBase):
    pass


class BatchUpdate(BaseModel):
    batch_number: Optional[str] = None
    mfg_date: Optional[date] = None
    expiry_date: Optional[date] = None
    quantity: Optional[float] = None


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
    name: str
    phone_number: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    gst_number: Optional[str] = None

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


class Vendor(VendorBase):
    id: int
    products: List["ProductResponse"] = []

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
    product: Optional["ProductResponse"] = None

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
    product: Optional["ProductResponse"] = None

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
    product: Optional["ProductResponse"] = None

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
    salt_composition: Optional[str] = None
    food_type: Optional[str] = None
    hsn_code: Optional[str] = None
    gst_rate: float = 5.0

    unit: Unit = Unit.PCS
    cost_price: float = 0.0
    mrp: Optional[float] = None
    retail_price: float = 0.0
    wholesale_price: float = 0.0

    stock_qty: float = 0.0
    min_stock_alert: float = 5.0

    weight: Optional[float] = None
    dimensions: Optional[str] = None
    is_returnable: bool = True

    inventory_account: str = "Inventory Asset"
    preferred_vendor_id: Optional[int] = None
    images_json: Optional[str] = None

    is_composite: bool = False
    is_active: bool = True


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
    quantity: float


class ProductArchiveRequest(BaseModel):
    is_active: Optional[bool] = None


# --- Sale Schemas ---
class SaleProductSummary(BaseModel):
    id: int
    name: str
    hsn_code: Optional[str] = None
    gst_rate: float = 5.0
    mrp: Optional[float] = None
    retail_price: float = 0.0
    wholesale_price: float = 0.0
    unit: Unit = Unit.PCS

    class Config:
        from_attributes = True


class SplitPaymentLeg(BaseModel):
    mode: str
    amount: float


class SaleItemBase(BaseModel):
    product_id: int
    batch_id: Optional[int] = None
    quantity: float


class SaleItemCreate(SaleItemBase):
    override_price: Optional[float] = None


class SaleItemResponse(SaleItemBase):
    id: int
    sale_id: int
    price_used: float
    product: Optional[SaleProductSummary] = None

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
    split_payments: Optional[List[SplitPaymentLeg]] = None
    cash_tendered: Optional[float] = None
    store_credit_used: float = 0.0
    loyalty_points_redeemed: int = 0
    is_igst: bool = False
    order_type: Optional[str] = None
    table_number: Optional[str] = None
    kot_number: Optional[int] = None
    doctor_name: Optional[str] = None
    patient_name: Optional[str] = None


class SaleResponse(SaleBase):
    id: int
    invoice_no: str
    total_amount: float
    final_amount: float
    split_payments_json: Optional[str] = None
    cash_tendered: Optional[float] = None
    change_returned: float = 0.0
    store_credit_used: float = 0.0
    loyalty_points_redeemed: int = 0
    loyalty_discount: float = 0.0
    is_igst: bool = False
    token_number: Optional[int] = None
    order_type: Optional[str] = None
    table_number: Optional[str] = None
    kot_number: Optional[int] = None
    doctor_name: Optional[str] = None
    patient_name: Optional[str] = None
    created_at: datetime
    items: List[SaleItemResponse] = []
    customer: Optional[CustomerResponse] = None

    class Config:
        from_attributes = True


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


# ----------------- PRICE LISTS (Multi-Tier) ----------------- #
class PriceListBase(BaseModel):
    product_id: int
    tier_name: str
    min_qty: int = 1
    price_per_unit: float


class PriceListCreate(PriceListBase):
    pass


class PriceListResponse(PriceListBase):
    id: int
    product: Optional[ProductResponse] = None

    class Config:
        from_attributes = True


# ----------------- SALES ORDERS (B2B Wholesale) ----------------- #
class SalesOrderItemBase(BaseModel):
    product_id: int
    quantity_ordered: int = 1
    unit_price: float = 0.0
    amount: float = 0.0


class SalesOrderItemCreate(SalesOrderItemBase):
    pass


class SalesOrderItemResponse(SalesOrderItemBase):
    id: int
    so_id: int
    quantity_packed: int = 0
    quantity_shipped: int = 0
    product: Optional[ProductResponse] = None

    class Config:
        from_attributes = True


class SalesOrderBase(BaseModel):
    customer_id: Optional[int] = None
    shipment_date: Optional[datetime] = None
    delivery_method: Optional[str] = None
    sub_total: float = 0.0
    discount_percent: float = 0.0
    discount_amount: float = 0.0
    notes: Optional[str] = None


class SalesOrderCreate(SalesOrderBase):
    items: List[SalesOrderItemCreate]


class SalesOrderResponse(SalesOrderBase):
    id: int
    so_number: str
    order_date: datetime
    status: str
    total_amount: float
    items: List[SalesOrderItemResponse] = []
    customer: Optional[CustomerResponse] = None

    class Config:
        from_attributes = True


class SalesOrderStatusUpdate(BaseModel):
    status: str


# ----------------- PICKLISTS (Godown Staff) ----------------- #
class PicklistItemBase(BaseModel):
    product_id: int
    quantity_to_pick: int = 0
    quantity_picked: int = 0
    bin_location: Optional[str] = None
    is_picked: bool = False


class PicklistItemResponse(PicklistItemBase):
    id: int
    picklist_id: int
    product: Optional[ProductResponse] = None

    class Config:
        from_attributes = True


class PicklistResponse(BaseModel):
    id: int
    so_id: int
    picklist_number: str
    status: str
    created_at: datetime
    completed_at: Optional[datetime] = None
    items: List[PicklistItemResponse] = []
    sales_order: Optional[SalesOrderResponse] = None

    class Config:
        from_attributes = True


class PicklistPickRequest(BaseModel):
    items: List[dict]


# ----------------- PHASE 3: HELD BILLS ----------------- #
class HeldBillItemBase(BaseModel):
    product_id: int
    quantity: float = 1.0


class HeldBillItemResponse(HeldBillItemBase):
    id: int
    held_bill_id: int
    product: Optional[ProductResponse] = None

    class Config:
        from_attributes = True


class HeldBillCreate(BaseModel):
    label: Optional[str] = None
    sale_type: str = "retail"
    items: List[HeldBillItemBase]


class HeldBillResponse(BaseModel):
    id: int
    label: Optional[str] = None
    sale_type: str
    created_at: datetime
    items: List[HeldBillItemResponse] = []

    class Config:
        from_attributes = True


# ----------------- PHASE 3: CASH SESSIONS ----------------- #
class CashSessionOpen(BaseModel):
    opening_balance: float = 0.0
    register_name: Optional[str] = "Register 1"


class CashSessionClose(BaseModel):
    closing_balance: float
    notes: Optional[str] = None


class CashSessionResponse(BaseModel):
    id: int
    cashier_id: Optional[int] = None
    register_name: Optional[str] = "Register 1"
    opening_balance: float
    closing_balance: Optional[float] = None
    cash_sales_total: float
    upi_sales_total: float
    udhaar_total: float
    expected_cash: float
    difference: float
    status: str
    opened_at: datetime
    closed_at: Optional[datetime] = None
    notes: Optional[str] = None

    class Config:
        from_attributes = True


# ----------------- PHASE 3: RETURNS & REFUNDS ----------------- #
class ReturnItemBase(BaseModel):
    product_id: int
    quantity_returned: float = 1.0
    price_per_unit: float = 0.0
    restock: bool = True


class ReturnItemResponse(ReturnItemBase):
    id: int
    return_id: int
    product: Optional[ProductResponse] = None

    class Config:
        from_attributes = True


class ReturnCreate(BaseModel):
    original_invoice_no: Optional[str] = None
    customer_id: Optional[int] = None
    reason: Optional[str] = None
    refund_mode: str = "Cash"
    notes: Optional[str] = None
    items: List[ReturnItemBase]


class ReturnResponse(BaseModel):
    id: int
    return_number: str
    original_sale_id: Optional[int] = None
    original_invoice_no: Optional[str] = None
    return_date: datetime
    reason: Optional[str] = None
    refund_amount: float
    refund_mode: str
    status: str
    notes: Optional[str] = None
    items: List[ReturnItemResponse] = []

    class Config:
        from_attributes = True


# ----------------- EXPENSES & STAFF & AUDIT LOGS ----------------- #
class ExpenseCreate(BaseModel):
    category: str = "Other"
    amount: float
    payment_mode: str = "Cash"
    expense_date: Optional[date] = None
    description: Optional[str] = None
    reference_no: Optional[str] = None


class ExpenseResponse(ExpenseCreate):
    id: int
    expense_date: date
    created_at: datetime

    class Config:
        from_attributes = True


class StaffCreate(BaseModel):
    email: str
    display_name: Optional[str] = None
    role: UserRole = UserRole.CASHIER
    password: Optional[str] = None


class StaffSetPasswordRequest(BaseModel):
    password: str


class StaffUpdate(BaseModel):
    display_name: Optional[str] = None
    role: Optional[UserRole] = None
    is_active: Optional[bool] = None


class StaffResponse(BaseModel):
    id: int
    username: str
    display_name: Optional[str] = None
    role: UserRole
    is_active: bool = True
    firebase_provisioned: bool = False

    class Config:
        from_attributes = True


class ActivityLogResponse(BaseModel):
    id: int
    user_email: Optional[str] = None
    action: str
    entity_type: str
    entity_id: Optional[str] = None
    details: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


# --- Restaurant Table & KOT Schemas ---
class RestaurantTableCreate(BaseModel):
    name: str
    area: str = "Main Hall"
    capacity: int = 4


class TableOrderItem(BaseModel):
    product_id: int
    name: Optional[str] = None
    quantity: float
    unit: Optional[str] = "pcs"
    price: Optional[float] = None
    gst_rate: Optional[float] = 5.0
    note: Optional[str] = None
    sent_to_kitchen_qty: Optional[float] = 0.0


class TableOrderUpdateRequest(BaseModel):
    order_type: str = "dine_in"
    guest_name: Optional[str] = None
    items: List[TableOrderItem] = []


class TableKotRequest(BaseModel):
    reprint_all: bool = False


class RestaurantTableResponse(BaseModel):
    id: int
    name: str
    area: str
    capacity: int
    status: str
    order_type: str
    guest_name: Optional[str] = None
    active_items: List[TableOrderItem] = []
    kot_history: List[dict] = []
    running_total: float = 0.0
    pending_kot_count: int = 0
    opened_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# --- Store Locations & Super-Admin Schemas ---
class StoreLocationCreate(BaseModel):
    name: str
    code: Optional[str] = None
    address: Optional[str] = None
    phone: Optional[str] = None


class StoreLocationUpdate(BaseModel):
    name: Optional[str] = None
    code: Optional[str] = None
    address: Optional[str] = None
    phone: Optional[str] = None
    is_active: Optional[bool] = None


class StoreLocationResponse(BaseModel):
    id: int
    shop_id: int
    name: str
    code: Optional[str] = None
    address: Optional[str] = None
    phone: Optional[str] = None
    is_primary: bool
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


class SuperAdminExtendRequest(BaseModel):
    days: int = Field(ge=1, le=365)
    plan_type: Optional[str] = None
    note: Optional[str] = None


class SuperAdminLeadUpdateRequest(BaseModel):
    lead_status: Optional[str] = None
    followup_reason: Optional[str] = None
    next_followup_date: Optional[date] = None
    mark_contacted: bool = True
