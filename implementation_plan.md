

1. ChhotaShop: The Unlimited Advantage
Sabse pehle ye samajho ki hum Zoho ki "Limits" ko kaise khatam karenge:

Users & Registers: Zoho 15 users ke baad paise leta hai, hum PostgreSQL mein users table banayenge jisme tum 100+ staff bhi add kar sakte ho bina ₹1 diye.

Transactions: 10,000 orders ki limit ki jagah hamara system Millions of transactions handle karega (PostgreSQL ki limit tak).

API & Webhooks: Tumhare backend (Python) mein koi daily call limit nahi hogi.

2. Feature-Wise Mapping (Module Breakdown)
A. Smart Inventory (Basement & Store Coordination)
Isme hum wahi features dalenge jo tumne list mein diye hain:

Item Groups & Variants: Ek hi chawal ki alag-alag brand ya textile mein alag-alag colors.

Batch & Serial Tracking: Grocery ke liye Expiry Tracking bahut zaroori hai.

Transfer Orders: Basement (Godown) se Floor 1 ya Floor 2 par maal bThe system has been heavily upgraded with Phase 1.5, matching Zoho's scale for multi-dimensional item tracking and comprehensive batch adjustments using a Master-Detail architecture backed by GCP PostgreSQL.

## Proposed Changes: Phase 2 (Purchase Orders & Wholesaling)

### 1. Vendor & CRM Management
The `Vendor` database table is already active.
#### [NEW] `frontend/src/components/Vendors.jsx`
- A master dashboard to create, read, and manage suppliers/vendors.
- Fields: Company Name, Contact Person, GSTIN, Email, Phone, Address.
- Will integrate into the Left Sidebar navigation.

### 2. Purchase Order (PO) Architecture
We need to track the lifecycle of ordering goods from vendors and receiving them into our exact warehouse batches.

#### [MODIFY] `backend/models.py`
Add the Purchase Order Master-Detail structure:
- `PurchaseOrder`: Tracks `vendor_id`, `po_number`, `order_date`, `expected_date`, `status` (Draft/Sent/Received/Cancelled), `total_amount`.
- `PurchaseOrderItem`: Tracks `po_id`, `product_id`, `quantity_ordered`, `quantity_received`, `unit_cost`.

#### [NEW] `backend/routers/purchases.py`
API endpoints:
- `POST /api/purchases/`: Create a new PO.
- `GET /api/purchases/`: List POs with Vendor details.
- `POST /api/purchases/{po_id}/receive`: **CRITICAL**. When a user clicks "Receive Goods", this endpoint will automatically generate an `InventoryAdjustment` (type: Purchase Receipt) to increase the `stock_qty` of the received items, linking the physical stock gain mathematically to the financial PO.

#### [NEW] `frontend/src/components/Purchases.jsx`
- A dashboard to view all Purchase Orders.
- "Create PO" Form: Select a vendor, add multiple items, set quantities and negotiated cost prices.
- "Receive Items" Action: A modal to confirm how many units of the PO actually arrived on the truck today, triggering the auto-stock update.

### 3. Wholesale POS Toggles
#### [MODIFY] `frontend/src/components/PointOfSale.jsx`
- Add a highly visible toggle switch: `[Retail Mode] <-> [Wholesale Mode]`.
- When set to Wholesale, the barcode scanner and item lookup will inject `product.wholesale_price` into the cart instead of `product.retail_price`.

## Verification Plan
### Automated Tests
- Validate that marking a PO as `Received` correctly mutates the `products.stock_qty`.
- Ensure PostgreSQL correctly enforces the `vendor_id` Foreign Key constraint.

### Manual Verification
1. User tests creating a Vendor.
2. User tests drafting a PO for 100 units of "Ashirvaad Atta".
3. User tests "Receiving" 50 units (Partial Receipt) and verifies the stock dynamically increases by 50 without manual adjustment.

Real-time Dashboard: Tumhare phone par dikhega ki aaj dukan par kitni sale hui, kitna cash aaya aur kitna udhaar gaya.

3. Database Blueprint (For your AI Agent)
Bhai, tumne jo list di hai, uska "Heart" ye database hoga. Jab tum Antigravity agent se code karwaoge, toh ye schema use karna:

SQL
-- 1. Inventory & Variants
CREATE TABLE items (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255),
    sku VARCHAR(50) UNIQUE,
    category_id INTEGER,
    has_variants BOOLEAN DEFAULT FALSE,
    current_stock DECIMAL(10,2),
    reorder_point DECIMAL(10,2) -- Low stock alert
);

-- 2. Multi-Tier Pricing (Retail vs Wholesale)
CREATE TABLE price_lists (
    id SERIAL PRIMARY KEY,
    item_id INTEGER REFERENCES items(id),
    min_qty INTEGER,
    price_per_unit DECIMAL(10,2),
    tier_name VARCHAR(50) -- 'Retail', 'Wholesale Level 1', etc.
);

-- 3. Batch Tracking (Expiry)
CREATE TABLE batches (
    id SERIAL PRIMARY KEY,
    item_id INTEGER REFERENCES items(id),
    batch_no VARCHAR(100),
    expiry_date DATE,
    cost_price DECIMAL(10,2)
);
🚀 Implementation Plan (Step-by-Step)
Phase 1 (Agla 1 hafta): Core Inventory aur Retail POS (Windows/Android app view in React).

Phase 2: Wholesale module, Tax calculation (GST), aur Purchase Orders.

Phase 3: Reports, Dashboards aur WhatsApp/Email automation.