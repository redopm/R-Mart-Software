

## Proposed Changes: Phase 2.5 (Full Procure-to-Pay Enterprise Parity)

Based on the Enterprise life-cycle schemas provided, the Purchasing module must be vastly expanded to track the exact financial mapping from ordering goods to paying the vendor.

### 1. Navigation & UI Restructure (`frontend/src/components/Layout.jsx`)
- Collapse the standalone "Vendors" and "Purchase Orders" into a single dropdown menu labeled **Purchases**.
- Sub-menus: `Vendors`, `Purchase Orders`, `Purchase Receives`, `Bills`, `Payments Made`, `Vendor Credits`.

### 2. Expanded Database Models (`backend/models.py`)
- **Vendor (Expanded)**: Add exhaustive CRM fields: `salutation`, `first_name`, `last_name`, `company_name`, `display_name`, `work_phone`, `mobile_phone`, `pan`, `msme_registered`, `currency`, `payment_terms`, `website_url`, `bank_details_json`.
- **Bill & BillItem**: (Converts a Received PO into a financial liability). Tracks `vendor_id`, `po_id`, `bill_number`, `bill_date`, `due_date`, `sub_total`, `discount_percent`, `tds`, `tcs`, `adjustment`, `total`, `status` (Open, Partially Paid, Paid).
- **PaymentMade**: Tracks actual money sent to physical vendors. `vendor_id`, `bill_id`, `payment_mode` (ACH/Check/Manual), `amount`, `payment_date`.
- **VendorCredit**: Tracks returned goods or financial rebates from vendors. `vendor_id`, `credit_note_number`, `amount`, `status` (Open, Applied, Refunded).

### 3. API Routers Customization
- **Vendors**: Upgrade schemas and CRUD to accept 20+ new fields.
- **Purchases (POs)**: Add complex discounting, TDS/TCS, and adjustment math to the PO schemas.
- **Bills & Payments**: Create new router `routers/bills.py` to handle the `Convert PO -> Bill` and `Pay Bill` actions.

### 4. Frontend Ecosystem
- **Vendors.jsx**: Build a massive multi-section form matching Enterprise expectations (Primary Contact, Other Details, Bank Details, PAN/MSME tracking).
- **PurchaseOrders.jsx**: Upgrade PO forms to include Sub Total, Discount (%), TDS, TCS, Adjustments.
- **Bills.jsx**: New UI to map received goods into a structured due-date invoice.
- **PaymentsMade.jsx**: New UI to register manual/ACH money transfers against Bills.

## Verification Plan
### Automated Tests
- Validate that creating a Payment correctly reduces the associated Bill's `balance_due`.
- Validate that POs calculate `total_amount` correctly by applying Discount %, TDS, TCS, and flat Adjustments.

### Manual Verification
1. User tests creating a Vendor with full MSME and PAN details.
2. User tests the full pipeline: `Raise PO -> Receive Goods -> Convert to Bill -> Record Payment`.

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