import datetime
import hashlib
import hmac
import os
import sys
import tempfile
import unittest
from unittest.mock import patch, MagicMock

# Ensure backend directory is on sys.path and uses an isolated temporary SQLite DB
BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

_TEST_DB_FILE = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_TEST_DB_FILE.close()
os.environ["DATABASE_URL"] = ""
os.environ["SQLITE_URL"] = f"sqlite:///{_TEST_DB_FILE.name}"
os.environ["RAZORPAY_KEY_ID"] = "rzp_test_12345"
os.environ["RAZORPAY_KEY_SECRET"] = "test_secret_abc"
os.environ["SUBSCRIPTION_ENFORCEMENT"] = "true"

from fastapi.testclient import TestClient  # noqa: E402
import main  # noqa: E402
import models  # noqa: E402
from database import SessionLocal  # noqa: E402


class TestChhotaShopSecurityAndFeatures(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(main.app)

    def _auth_header(self, uid: str, email: str):
        return {"Authorization": f"Bearer fake-{uid}-{email}"}

    def _mock_verify(self, token: str):
        # Token format: fake-<uid>-<email>
        parts = token.split("-", 2)
        return {"uid": parts[1], "email": parts[2]}

    def test_01_unauthenticated_access_blocked(self):
        protected_gets = [
            "/api/products/",
            "/api/customers/",
            "/api/sales/",
            "/api/held-bills/",
            "/api/reports/daily-sales",
            "/api/reports/low-stock",
            "/api/cash-sessions/",
            "/api/returns/",
            "/api/vendors/",
            "/api/purchases/",
            "/api/bills/",
            "/api/vendor-credits/",
            "/api/price-lists/",
            "/api/sales-orders/",
            "/api/picklists/",
            "/api/categories/",
            "/api/item-groups/",
            "/api/inventory/adjustments",
            "/api/shop/profile",
            "/api/billing/status",
        ]
        for path in protected_gets:
            resp = self.client.get(path)
            self.assertIn(resp.status_code, (401, 403), f"Expected 401/403 on GET {path}, got {resp.status_code}")

    def test_02_multi_tenant_isolation_and_pos_flows(self):
        with patch("auth.firebase_auth.verify_id_token", side_effect=self._mock_verify):
            hdr_a = self._auth_header("uA", "shopa@test.com")
            hdr_b = self._auth_header("uB", "shopb@test.com")

            # Shop A & Shop B profiles are isolated
            prof_a = self.client.get("/api/shop/profile", headers=hdr_a)
            prof_b = self.client.get("/api/shop/profile", headers=hdr_b)
            self.assertEqual(prof_a.status_code, 200)
            self.assertEqual(prof_b.status_code, 200)
            self.assertNotEqual(prof_a.json()["id"], prof_b.json()["id"])

            # Update Shop A profile
            upd_a = self.client.put(
                "/api/shop/profile",
                headers=hdr_a,
                json={
                    "name": "Sharma Kirana Mart",
                    "phone": "9876543210",
                    "address": "Main Market, Varanasi",
                    "gstin": "09ABCDE1234F1Z5",
                    "upi_id": "sharma@upi",
                    "default_gst_rate": 5.0,
                    "invoice_prefix": "SKM",
                    "receipt_footer": "Visit Again!",
                },
            )
            self.assertEqual(upd_a.status_code, 200)
            self.assertEqual(upd_a.json()["name"], "Sharma Kirana Mart")
            self.assertEqual(upd_a.json()["invoice_prefix"], "SKM")

            # Both shops can create product with SAME barcode "890123456"
            prod_a_res = self.client.post(
                "/api/products/",
                headers=hdr_a,
                json={
                    "name": "Aashirvaad Atta 5kg",
                    "barcode": "890123456",
                    "sku": "ATTA-5",
                    "retail_price": 250.0,
                    "wholesale_price": 230.0,
                    "stock_qty": 20,
                    "hsn_code": "1101",
                    "gst_rate": 5.0,
                },
            )
            self.assertEqual(prod_a_res.status_code, 200)
            prod_a_id = prod_a_res.json()["id"]

            prod_b_res = self.client.post(
                "/api/products/",
                headers=hdr_b,
                json={
                    "name": "Shop B Atta 5kg",
                    "barcode": "890123456",
                    "sku": "ATTA-5",
                    "retail_price": 260.0,
                    "wholesale_price": 240.0,
                    "stock_qty": 10,
                },
            )
            self.assertEqual(prod_b_res.status_code, 200)

            # Shop B cannot see or edit Shop A's product
            self.assertEqual(self.client.get(f"/api/products/{prod_a_id}", headers=hdr_b).status_code, 404)
            self.assertEqual(
                self.client.patch(f"/api/products/{prod_a_id}/stock", headers=hdr_b, json={"quantity": 5}).status_code,
                404,
            )

            # Both shops can create customer with SAME phone "9998887776"
            cust_a = self.client.post(
                "/api/customers/",
                headers=hdr_a,
                json={"name": "Ramesh Ji", "phone_number": "9998887776", "customer_type": "retail"},
            )
            self.assertEqual(cust_a.status_code, 200)
            cust_a_id = cust_a.json()["id"]

            cust_b = self.client.post(
                "/api/customers/",
                headers=hdr_b,
                json={"name": "Suresh Ji", "phone_number": "9998887776", "customer_type": "retail"},
            )
            self.assertEqual(cust_b.status_code, 200)

            # Shop B cannot access Shop A's customer or pay their dues
            self.assertEqual(self.client.get(f"/api/customers/{cust_a_id}", headers=hdr_b).status_code, 404)
            self.assertEqual(
                self.client.post(f"/api/customers/{cust_a_id}/pay", headers=hdr_b, json={"amount": 10}).status_code,
                404,
            )

            # Shop B cannot create a Sale referencing Shop A's product or customer
            idor_sale = self.client.post(
                "/api/sales/",
                headers=hdr_b,
                json={
                    "sale_type": "retail",
                    "payment_mode": "Cash",
                    "items": [{"product_id": prod_a_id, "quantity": 1}],
                },
            )
            self.assertEqual(idor_sale.status_code, 404)

            # Shop A creates an Udhaar Sale -> increases pending_balance & returns product details
            sale_a = self.client.post(
                "/api/sales/",
                headers=hdr_a,
                json={
                    "customer_id": cust_a_id,
                    "sale_type": "retail",
                    "discount": 50.0,
                    "payment_mode": "Udhaar",
                    "items": [{"product_id": prod_a_id, "quantity": 2}],
                },
            )
            self.assertEqual(sale_a.status_code, 200)
            sale_data = sale_a.json()
            self.assertTrue(sale_data["invoice_no"].startswith("SKM-"))
            self.assertEqual(sale_data["final_amount"], 450.0)
            self.assertEqual(sale_data["items"][0]["product"]["hsn_code"], "1101")

            # Verify Udhaar balance is 450.0, then pay 200.0
            cust_check = self.client.get(f"/api/customers/{cust_a_id}", headers=hdr_a).json()
            self.assertEqual(cust_check["pending_balance"], 450.0)

            pay_res = self.client.post(
                f"/api/customers/{cust_a_id}/pay",
                headers=hdr_a,
                json={"amount": 200.0, "payment_mode": "UPI", "notes": "GPay partial"},
            )
            self.assertEqual(pay_res.status_code, 200)
            self.assertEqual(pay_res.json()["remaining_balance"], 250.0)

            # Ledger shows both Udhaar sale and Payment
            ledger_res = self.client.get(f"/api/customers/{cust_a_id}/ledger", headers=hdr_a)
            self.assertEqual(ledger_res.status_code, 200)
            entries = ledger_res.json()["entries"]
            self.assertEqual(len(entries), 2)
            types = {e["entry_type"] for e in entries}
            self.assertEqual(types, {"UDHAAR_SALE", "PAYMENT"})

            # Hold & Recall Bills isolated per shop
            held_a = self.client.post(
                "/api/held-bills/",
                headers=hdr_a,
                json={"label": "Table 1", "sale_type": "retail", "items": [{"product_id": prod_a_id, "quantity": 1}]},
            )
            self.assertEqual(held_a.status_code, 200)
            held_id = held_a.json()["id"]
            self.assertEqual(len(self.client.get("/api/held-bills/", headers=hdr_a).json()), 1)
            self.assertEqual(len(self.client.get("/api/held-bills/", headers=hdr_b).json()), 0)
            self.assertEqual(self.client.delete(f"/api/held-bills/{held_id}", headers=hdr_b).status_code, 404)
            self.assertEqual(self.client.delete(f"/api/held-bills/{held_id}", headers=hdr_a).status_code, 200)

            # Reports isolated
            rep_a = self.client.get("/api/reports/daily-sales", headers=hdr_a).json()
            rep_b = self.client.get("/api/reports/daily-sales", headers=hdr_b).json()
            self.assertEqual(rep_a["total_sales_count"], 1)
            self.assertEqual(rep_a["total_udhaar_pending"], 250.0)
            self.assertEqual(rep_b["total_sales_count"], 0)

    def test_03_subscription_gate_and_razorpay_verification(self):
        with patch("auth.firebase_auth.verify_id_token", side_effect=self._mock_verify):
            hdr_c = self._auth_header("uC", "shopc@test.com")
            prof = self.client.get("/api/shop/profile", headers=hdr_c).json()
            shop_id = prof["id"]

            prod = self.client.post(
                "/api/products/",
                headers=hdr_c,
                json={"name": "Soap", "retail_price": 30.0, "wholesale_price": 25.0, "stock_qty": 10},
            ).json()

            # Expire trial manually in DB
            db = SessionLocal()
            try:
                shop = db.query(models.Shop).filter(models.Shop.id == shop_id).first()
                shop.trial_ends_at = datetime.datetime.utcnow() - datetime.timedelta(days=1)
                shop.subscription_status = "expired"
                db.commit()
            finally:
                db.close()

            # Creating a sale now returns 402 Payment Required
            blocked_res = self.client.post(
                "/api/sales/",
                headers=hdr_c,
                json={"sale_type": "retail", "payment_mode": "Cash", "items": [{"product_id": prod["id"], "quantity": 1}]},
            )
            self.assertEqual(blocked_res.status_code, 402)

            # Mock Razorpay order creation
            mock_rzp_resp = MagicMock()
            mock_rzp_resp.status_code = 200
            mock_rzp_resp.json.return_value = {"id": "order_test_999", "amount": 299900, "currency": "INR"}

            with patch("routers.billing.requests.post", return_value=mock_rzp_resp):
                order_res = self.client.post("/api/billing/create-order", headers=hdr_c)
                self.assertEqual(order_res.status_code, 200)
                self.assertEqual(order_res.json()["order_id"], "order_test_999")

            # Invalid signature rejected with 400
            bad_verify = self.client.post(
                "/api/billing/verify-payment",
                headers=hdr_c,
                json={
                    "razorpay_order_id": "order_test_999",
                    "razorpay_payment_id": "pay_test_111",
                    "razorpay_signature": "bad_signature",
                },
            )
            self.assertEqual(bad_verify.status_code, 400)

            # Valid HMAC-SHA256 signature activates yearly plan and unblocks billing
            msg = b"order_test_999|pay_test_111"
            valid_sig = hmac.new(b"test_secret_abc", msg, hashlib.sha256).hexdigest()
            ok_verify = self.client.post(
                "/api/billing/verify-payment",
                headers=hdr_c,
                json={
                    "razorpay_order_id": "order_test_999",
                    "razorpay_payment_id": "pay_test_111",
                    "razorpay_signature": valid_sig,
                },
            )
            self.assertEqual(ok_verify.status_code, 200)
            self.assertTrue(ok_verify.json()["is_active"])
            self.assertEqual(ok_verify.json()["plan_type"], "yearly")
            self.assertGreaterEqual(ok_verify.json()["days_remaining"], 364)

            # Sale succeeds now!
            unblocked_res = self.client.post(
                "/api/sales/",
                headers=hdr_c,
                json={"sale_type": "retail", "payment_mode": "Cash", "items": [{"product_id": prod["id"], "quantity": 1}]},
            )
            self.assertEqual(unblocked_res.status_code, 200)

    def test_04_sprints_1_2_3_zoho_features(self):
        with patch("auth.firebase_auth.verify_id_token", side_effect=self._mock_verify):
            hdr_owner = self._auth_header("uD", "owner@zohotest.com")
            hdr_other = self._auth_header("uE", "other@zohotest.com")

            # Ensure owner shop & other shop exist
            self.assertEqual(self.client.get("/api/shop/profile", headers=hdr_owner).status_code, 200)
            self.assertEqual(self.client.get("/api/shop/profile", headers=hdr_other).status_code, 200)

            # 1. Products (one active seller, one dead stock / low stock) + Batch expiring in 10 days + PriceList tier
            p_rice = self.client.post(
                "/api/products/",
                headers=hdr_owner,
                json={
                    "name": "Basmati Rice 1kg",
                    "hsn_code": "1006",
                    "gst_rate": 5.0,
                    "cost_price": 60.0,
                    "retail_price": 100.0,
                    "wholesale_price": 90.0,
                    "stock_qty": 30,
                    "min_stock_alert": 5,
                },
            ).json()

            p_dead = self.client.post(
                "/api/products/",
                headers=hdr_owner,
                json={
                    "name": "Dead Stock Spice",
                    "cost_price": 40.0,
                    "retail_price": 60.0,
                    "stock_qty": 3,
                    "min_stock_alert": 5,
                },
            ).json()

            # Add PriceList tier: qty >= 5 -> ₹80/unit
            pl_res = self.client.post(
                "/api/price-lists/",
                headers=hdr_owner,
                json={"product_id": p_rice["id"], "tier_name": "Bulk 5+", "min_qty": 5, "price_per_unit": 80.0},
            )
            self.assertEqual(pl_res.status_code, 200)

            # Add expiring batch
            exp_date = (datetime.date.today() + datetime.timedelta(days=10)).isoformat()
            b_res = self.client.post(
                f"/api/products/{p_rice['id']}/batches/",
                headers=hdr_owner,
                json={"batch_number": "B-EXP-10", "expiry_date": exp_date, "quantity": 10},
            )
            self.assertEqual(b_res.status_code, 200)

            # Customer for Split Pay, Store Credit, Loyalty
            cust = self.client.post(
                "/api/customers/",
                headers=hdr_owner,
                json={"name": "Priya Traders", "phone_number": "9112233445", "customer_type": "wholesale"},
            ).json()

            # 2. Split Sale with Auto Tier Pricing (qty 5 * 80 = 400): ₹150 Cash + ₹250 Udhaar, IGST=True
            split_sale = self.client.post(
                "/api/sales/",
                headers=hdr_owner,
                json={
                    "customer_id": cust["id"],
                    "sale_type": "retail",
                    "payment_mode": "Split",
                    "is_igst": True,
                    "split_payments": [
                        {"mode": "Cash", "amount": 150.0},
                        {"mode": "Udhaar", "amount": 250.0},
                    ],
                    "items": [{"product_id": p_rice["id"], "quantity": 5}],
                },
            )
            self.assertEqual(split_sale.status_code, 200)
            s_data = split_sale.json()
            self.assertEqual(s_data["final_amount"], 400.0)
            self.assertTrue(s_data["is_igst"])
            self.assertEqual(s_data["items"][0]["price_used"], 80.0)

            cust_after = self.client.get(f"/api/customers/{cust['id']}", headers=hdr_owner).json()
            self.assertEqual(cust_after["pending_balance"], 250.0)
            self.assertEqual(cust_after["loyalty_points"], 4)  # 400 // 100

            # 3. Return 1 unit for Store Credit (₹80) -> Redeem ₹50 Store Credit + Cash tendered ₹100 on ₹80 bill -> change ₹70
            ret_res = self.client.post(
                "/api/returns/",
                headers=hdr_owner,
                json={
                    "original_invoice_no": s_data["invoice_no"],
                    "customer_id": cust["id"],
                    "refund_mode": "Store Credit",
                    "reason": "Extra pack",
                    "items": [{"product_id": p_rice["id"], "quantity_returned": 1, "price_per_unit": 80.0, "restock": True}],
                },
            )
            self.assertEqual(ret_res.status_code, 200)
            cust_credit = self.client.get(f"/api/customers/{cust['id']}", headers=hdr_owner).json()
            self.assertEqual(cust_credit["store_credit_balance"], 80.0)

            redeem_sale = self.client.post(
                "/api/sales/",
                headers=hdr_owner,
                json={
                    "customer_id": cust["id"],
                    "sale_type": "retail",
                    "payment_mode": "Cash",
                    "store_credit_used": 50.0,
                    "cash_tendered": 100.0,
                    "items": [{"product_id": p_rice["id"], "quantity": 1}],  # 1 * 100 = 100 - 50 credit = 50 due; 100 given -> 50 change
                },
            )
            self.assertEqual(redeem_sale.status_code, 200)
            self.assertEqual(redeem_sale.json()["change_returned"], 50.0)
            self.assertEqual(redeem_sale.json()["store_credit_used"], 50.0)
            cust_credit_after = self.client.get(f"/api/customers/{cust['id']}", headers=hdr_owner).json()
            self.assertEqual(cust_credit_after["store_credit_balance"], 30.0)

            # 4. Expenses + Analytics + GSTR-1 CSV
            exp_res = self.client.post(
                "/api/expenses/",
                headers=hdr_owner,
                json={"category": "Electricity", "amount": 50.0, "payment_mode": "Cash", "description": "Shop meter"},
            )
            self.assertEqual(exp_res.status_code, 200)

            analytics = self.client.get("/api/reports/analytics", headers=hdr_owner)
            self.assertEqual(analytics.status_code, 200)
            a_json = analytics.json()
            # Sales: 400 (5*80) + 100 (1*100) = 500; Cost: 6 * 60 = 360; Gross Profit: 140; Expense: 50; Net Profit: 90
            self.assertEqual(a_json["total_revenue"], 500.0)
            self.assertEqual(a_json["gross_profit"], 140.0)
            self.assertEqual(a_json["total_expenses"], 50.0)
            self.assertEqual(a_json["net_profit"], 90.0)
            self.assertTrue(any(d["id"] == p_dead["id"] for d in a_json["dead_stock"]))
            self.assertTrue(any(b["batch_number"] == "B-EXP-10" for b in a_json["expiring_batches"]))

            gst_csv = self.client.get("/api/reports/gst-summary?export_csv=true", headers=hdr_owner)
            self.assertEqual(gst_csv.status_code, 200)
            self.assertIn("1006", gst_csv.text)

            # 5. Low-stock PO suggestions
            low_po = self.client.get("/api/purchases/low-stock-suggestions", headers=hdr_owner)
            self.assertEqual(low_po.status_code, 200)
            self.assertTrue(any(item["product_id"] == p_dead["id"] for item in low_po.json()))

            # 6. Staff RBAC & Audit Logs
            inv_res = self.client.post(
                "/api/staff/",
                headers=hdr_owner,
                json={"email": "cashier1@zohotest.com", "display_name": "Raju Cashier", "role": "cashier"},
            )
            self.assertEqual(inv_res.status_code, 200)
            cashier_id = inv_res.json()["id"]

            hdr_cashier = self._auth_header("uCash1", "cashier1@zohotest.com")
            # Cashier can bill, CANNOT access admin analytics/expenses/staff
            self.assertEqual(
                self.client.post(
                    "/api/sales/",
                    headers=hdr_cashier,
                    json={"sale_type": "retail", "payment_mode": "Cash", "items": [{"product_id": p_rice["id"], "quantity": 1}]},
                ).status_code,
                200,
            )
            self.assertEqual(self.client.get("/api/reports/analytics", headers=hdr_cashier).status_code, 403)
            self.assertEqual(self.client.get("/api/expenses/", headers=hdr_cashier).status_code, 403)
            self.assertEqual(self.client.get("/api/staff/", headers=hdr_cashier).status_code, 403)

            # Deactivate cashier -> 403 on any authenticated endpoint
            self.assertEqual(
                self.client.patch(f"/api/staff/{cashier_id}", headers=hdr_owner, json={"is_active": False}).status_code,
                200,
            )
            self.assertEqual(self.client.get("/api/products/", headers=hdr_cashier).status_code, 403)

            # Activity logs isolated to owner's shop
            logs_owner = self.client.get("/api/staff/activity-logs", headers=hdr_owner).json()
            logs_other = self.client.get("/api/staff/activity-logs", headers=hdr_other).json()
            self.assertGreaterEqual(len(logs_owner), 4)
            self.assertEqual(len(logs_other), 0)

    def test_05_batch_edit_delete_vendor_and_decimal_weight(self):
        with patch("auth.firebase_auth.verify_id_token", side_effect=self._mock_verify):
            hdr_a = self._auth_header("uF", "weightshop@test.com")
            hdr_b = self._auth_header("uG", "othershop@test.com")
            self.assertEqual(self.client.get("/api/shop/profile", headers=hdr_a).status_code, 200)
            self.assertEqual(self.client.get("/api/shop/profile", headers=hdr_b).status_code, 200)

            # Loose kg product (initial stock 10.0 kg)
            sugar = self.client.post(
                "/api/products/",
                headers=hdr_a,
                json={"name": "Loose Sugar", "unit": "kg", "retail_price": 44.0, "wholesale_price": 40.0, "stock_qty": 10.0},
            ).json()

            # Add batch of 5.5 kg -> stock becomes 15.5 kg
            batch = self.client.post(
                f"/api/products/{sugar['id']}/batches/",
                headers=hdr_a,
                json={"batch_number": "SUG-01", "expiry_date": "2027-06-30", "quantity": 5.5},
            )
            self.assertEqual(batch.status_code, 200)
            batch_id = batch.json()["id"]
            self.assertEqual(self.client.get(f"/api/products/{sugar['id']}", headers=hdr_a).json()["stock_qty"], 15.5)

            # Edit batch quantity 5.5 -> 8.0 -> stock becomes 18.0 kg
            upd_batch = self.client.put(
                f"/api/batches/{batch_id}",
                headers=hdr_a,
                json={"batch_number": "SUG-01-REV", "quantity": 8.0},
            )
            self.assertEqual(upd_batch.status_code, 200)
            self.assertEqual(upd_batch.json()["batch_number"], "SUG-01-REV")
            self.assertEqual(self.client.get(f"/api/products/{sugar['id']}", headers=hdr_a).json()["stock_qty"], 18.0)

            # Cross-tenant batch edit/delete rejected with 404
            self.assertEqual(self.client.put(f"/api/batches/{batch_id}", headers=hdr_b, json={"quantity": 1.0}).status_code, 404)
            self.assertEqual(self.client.delete(f"/api/batches/{batch_id}", headers=hdr_b).status_code, 404)

            # Loose decimal sale: 1.25 kg * ₹44 = ₹55.0 -> stock becomes 16.75 kg
            sale_res = self.client.post(
                "/api/sales/",
                headers=hdr_a,
                json={"sale_type": "retail", "payment_mode": "Cash", "items": [{"product_id": sugar["id"], "quantity": 1.25}]},
            )
            self.assertEqual(sale_res.status_code, 200)
            self.assertEqual(sale_res.json()["final_amount"], 55.0)
            self.assertEqual(self.client.get(f"/api/products/{sugar['id']}", headers=hdr_a).json()["stock_qty"], 16.75)

            # Delete batch (remaining batch qty 6.75) -> stock becomes 10.0 kg
            del_batch = self.client.delete(f"/api/batches/{batch_id}", headers=hdr_a)
            self.assertEqual(del_batch.status_code, 200)
            self.assertEqual(self.client.get(f"/api/products/{sugar['id']}", headers=hdr_a).json()["stock_qty"], 10.0)

            # Vendor Edit & Delete
            ven = self.client.post("/api/vendors/", headers=hdr_a, json={"name": "Old Vendor", "display_name": "Old Vendor"}).json()
            upd_ven = self.client.put(f"/api/vendors/{ven['id']}", headers=hdr_a, json={"name": "New Vendor", "display_name": "New Vendor"})
            self.assertEqual(upd_ven.status_code, 200)
            self.assertEqual(upd_ven.json()["display_name"], "New Vendor")
            self.assertEqual(self.client.delete(f"/api/vendors/{ven['id']}", headers=hdr_b).status_code, 404)
            self.assertEqual(self.client.delete(f"/api/vendors/{ven['id']}", headers=hdr_a).status_code, 200)

    def test_06_smart_barcode_lookup_and_shared_catalog(self):
        # Unauthenticated lookup blocked
        self.assertIn(self.client.get("/api/products/lookup-barcode/8901058851427").status_code, (401, 403))

        with patch("auth.firebase_auth.verify_id_token", side_effect=self._mock_verify):
            hdr_a = self._auth_header("uCatA", "cata@test.com")
            hdr_b = self._auth_header("uCatB", "catb@test.com")
            self.assertEqual(self.client.get("/api/shop/profile", headers=hdr_a).status_code, 200)
            self.assertEqual(self.client.get("/api/shop/profile", headers=hdr_b).status_code, 200)

            # Shop A creates Maggi with EAN-13 -> seeds MasterBarcodeCatalog without leaking prices
            p_res = self.client.post(
                "/api/products/",
                headers=hdr_a,
                json={
                    "name": "Maggi 2-Minute Noodles 70g",
                    "barcode": "8901058851427",
                    "brand": "Nestle",
                    "hsn_code": "1902",
                    "gst_rate": 12.0,
                    "unit": "pack",
                    "cost_price": 10.0,
                    "retail_price": 14.0,
                    "wholesale_price": 12.0,
                    "stock_qty": 50,
                },
            )
            self.assertEqual(p_res.status_code, 200)

            # Shop A sees already_in_shop=True from shop_inventory
            res_a = self.client.get("/api/products/lookup-barcode/8901058851427", headers=hdr_a)
            self.assertEqual(res_a.status_code, 200)
            data_a = res_a.json()
            self.assertTrue(data_a["found"])
            self.assertTrue(data_a["already_in_shop"])
            self.assertEqual(data_a["source"], "shop_inventory")
            self.assertEqual(data_a["product"]["id"], p_res.json()["id"])

            # Shop B gets suggestion from shared master_catalog, NO private cost/stock leaked
            res_b = self.client.get("/api/products/lookup-barcode/8901058851427", headers=hdr_b)
            self.assertEqual(res_b.status_code, 200)
            data_b = res_b.json()
            self.assertTrue(data_b["found"])
            self.assertFalse(data_b["already_in_shop"])
            self.assertEqual(data_b["source"], "master_catalog")
            self.assertIsNone(data_b["product"])
            self.assertEqual(data_b["suggestion"]["name"], "Maggi 2-Minute Noodles 70g")
            self.assertEqual(data_b["suggestion"]["brand"], "Nestle")
            self.assertEqual(data_b["suggestion"]["hsn_code"], "1902")
            self.assertNotIn("cost_price", data_b["suggestion"])

            # Level 3: Mocked OpenFoodFacts API lookup caches into MasterBarcodeCatalog
            mock_off_resp = MagicMock()
            mock_off_resp.status_code = 200
            mock_off_resp.json.return_value = {
                "status": 1,
                "product": {
                    "product_name": "Sunfeast YiPPee! Noodles",
                    "brands": "ITC, Sunfeast",
                    "quantity": "240 g",
                    "image_front_small_url": "https://images.openfoodfacts.org/yippee.jpg",
                    "categories": "Noodles",
                },
            }
            with patch("routers.products.requests.get", return_value=mock_off_resp) as mock_get:
                off1 = self.client.get("/api/products/lookup-barcode/8901725133719", headers=hdr_b)
                self.assertEqual(off1.status_code, 200)
                d1 = off1.json()
                self.assertTrue(d1["found"])
                self.assertFalse(d1["already_in_shop"])
                self.assertEqual(d1["source"], "openfoodfacts")
                self.assertEqual(d1["suggestion"]["name"], "Sunfeast YiPPee! Noodles")
                self.assertEqual(d1["suggestion"]["brand"], "ITC")
                self.assertEqual(d1["suggestion"]["unit"], "gram")
                self.assertEqual(d1["suggestion"]["weight"], 240.0)
                self.assertEqual(mock_get.call_count, 1)

                # Second call uses cached master_catalog -> does NOT hit requests.get again
                off2 = self.client.get("/api/products/lookup-barcode/8901725133719", headers=hdr_a)
                self.assertEqual(off2.status_code, 200)
                self.assertEqual(off2.json()["source"], "master_catalog")
                self.assertEqual(mock_get.call_count, 1)

            # Level 4: Unknown barcode returns found=False cleanly
            mock_miss = MagicMock()
            mock_miss.status_code = 200
            mock_miss.json.return_value = {"status": 0}
            with patch("routers.products.requests.get", return_value=mock_miss):
                miss = self.client.get("/api/products/lookup-barcode/9999999999999", headers=hdr_b)
                self.assertEqual(miss.status_code, 200)
                self.assertFalse(miss.json()["found"])
                self.assertEqual(miss.json()["source"], "none")

    def test_07_autofill_v2_and_mixed_per_item_gst(self):
        with patch("auth.firebase_auth.verify_id_token", side_effect=self._mock_verify):
            hdr = self._auth_header("uGst1", "gstshop@test.com")
            self.assertEqual(self.client.get("/api/shop/profile", headers=hdr).status_code, 200)

            # Create "Snacks" category in shop to verify fuzzy/keyword category auto-match
            cat_res = self.client.post("/api/categories/", headers=hdr, json={"name": "Snacks"})
            self.assertEqual(cat_res.status_code, 200)
            snacks_cat_id = cat_res.json()["id"]

            # 1. Mock OpenFoodFacts for Lay's Classics Salted 20rs -> HSN 2106, GST 5% (GST 2.0), PepsiCo India, SKU LAY-1837, MRP 20
            lays_mock = MagicMock()
            lays_mock.status_code = 200
            lays_mock.json.return_value = {
                "status": 1,
                "product": {
                    "product_name": "Lays Classics Salted 20rs",
                    "brands": "Lay's",
                    "quantity": "50g",
                },
            }
            with patch("routers.products.requests.get", return_value=lays_mock):
                r_lays = self.client.get("/api/products/lookup-barcode/8901491101837", headers=hdr)
                self.assertEqual(r_lays.status_code, 200)
                s_lays = r_lays.json()["suggestion"]
                self.assertEqual(s_lays["hsn_code"], "2106")
                self.assertEqual(s_lays["gst_rate"], 5.0)
                self.assertEqual(s_lays["manufacturer"], "PepsiCo India")
                self.assertEqual(s_lays["sku"], "LAY-1837")
                self.assertEqual(s_lays["mrp"], 20.0)
                self.assertEqual(s_lays["matched_category_id"], snacks_cat_id)
                self.assertTrue(s_lays["gst_inferred"])

            # 2. Mock OpenFoodFacts for Coca-Cola -> HSN 2202, GST 40% (GST 2.0), Coca-Cola India
            coke_mock = MagicMock()
            coke_mock.status_code = 200
            coke_mock.json.return_value = {
                "status": 1,
                "product": {"product_name": "Coca Cola 750ml", "brands": "Coca-Cola", "quantity": "750 ml"},
            }
            with patch("routers.products.requests.get", return_value=coke_mock):
                r_coke = self.client.get("/api/products/lookup-barcode/8901764012273", headers=hdr)
                s_coke = r_coke.json()["suggestion"]
                self.assertEqual(s_coke["hsn_code"], "2202")
                self.assertEqual(s_coke["gst_rate"], 40.0)
                self.assertEqual(s_coke["manufacturer"], "Coca-Cola India")

            # 3. Mock OpenFoodFacts for Tata Salt 1kg -> HSN 2501, GST 0%, Tata Consumer Products
            salt_mock = MagicMock()
            salt_mock.status_code = 200
            salt_mock.json.return_value = {
                "status": 1,
                "product": {"product_name": "Tata Salt 1kg", "brands": "Tata", "quantity": "1 kg"},
            }
            with patch("routers.products.requests.get", return_value=salt_mock):
                r_salt = self.client.get("/api/products/lookup-barcode/8904043901015", headers=hdr)
                s_salt = r_salt.json()["suggestion"]
                self.assertEqual(s_salt["hsn_code"], "2501")
                self.assertEqual(s_salt["gst_rate"], 0.0)
                self.assertEqual(s_salt["manufacturer"], "Tata Consumer Products")

            # 3b. Mock OpenFoodFacts for Surf Excel Detergent -> HSN 3402, GST 18% (GST 2.0)
            surf_mock = MagicMock()
            surf_mock.status_code = 200
            surf_mock.json.return_value = {
                "status": 1,
                "product": {"product_name": "Surf Excel Quick Wash Detergent 1kg", "brands": "Surf", "quantity": "1 kg"},
            }
            with patch("routers.products.requests.get", return_value=surf_mock):
                r_surf = self.client.get("/api/products/lookup-barcode/8901030712345", headers=hdr)
                s_surf = r_surf.json()["suggestion"]
                self.assertEqual(s_surf["hsn_code"], "3402")
                self.assertEqual(s_surf["gst_rate"], 18.0)

            # 4. Mixed Per-Item GST 2.0 Invoice (0% + 5% decimal 0.5kg + 18% + 40%)
            p_salt = self.client.post(
                "/api/products/",
                headers=hdr,
                json={"name": "Tata Salt", "hsn_code": "2501", "gst_rate": 0.0, "retail_price": 20.0, "stock_qty": 20},
            ).json()
            p_atta = self.client.post(
                "/api/products/",
                headers=hdr,
                json={"name": "Loose Chakki Atta", "unit": "kg", "hsn_code": "1101", "gst_rate": 5.0, "retail_price": 105.0, "stock_qty": 20.0},
            ).json()
            p_det = self.client.post(
                "/api/products/",
                headers=hdr,
                json={"name": "Surf Excel Detergent", "hsn_code": "3402", "gst_rate": 18.0, "retail_price": 118.0, "stock_qty": 30},
            ).json()
            p_cola = self.client.post(
                "/api/products/",
                headers=hdr,
                json={"name": "Coca-Cola 750ml", "hsn_code": "2202", "gst_rate": 40.0, "retail_price": 70.0, "stock_qty": 20},
            ).json()

            mixed_sale = self.client.post(
                "/api/sales/",
                headers=hdr,
                json={
                    "sale_type": "retail",
                    "payment_mode": "Cash",
                    "items": [
                        {"product_id": p_salt["id"], "quantity": 1},      # 20.00 @ 0% -> taxable 20.00, tax 0
                        {"product_id": p_atta["id"], "quantity": 0.5},    # 52.50 @ 5% -> taxable 50.00, cgst 1.25, sgst 1.25
                        {"product_id": p_det["id"], "quantity": 1},       # 118.00 @ 18% -> taxable 100.00, cgst 9.00, sgst 9.00
                        {"product_id": p_cola["id"], "quantity": 1},      # 70.00 @ 40% -> taxable 50.00, cgst 10.00, sgst 10.00
                    ],
                },
            )
            self.assertEqual(mixed_sale.status_code, 200)
            self.assertEqual(mixed_sale.json()["final_amount"], 260.5)

            gst_summary = self.client.get("/api/reports/gst-summary", headers=hdr).json()
            by_hsn = {r["hsn_code"]: r for r in gst_summary["rows"]}
            self.assertEqual(len(by_hsn), 4)
            self.assertEqual(by_hsn["2501"]["cgst"], 0.0)
            self.assertEqual(by_hsn["2501"]["taxable_value"], 20.0)
            self.assertEqual(by_hsn["1101"]["qty"], 0.5)
            self.assertEqual(by_hsn["1101"]["taxable_value"], 50.0)
            self.assertEqual(by_hsn["1101"]["cgst"], 1.25)
            self.assertEqual(by_hsn["1101"]["sgst"], 1.25)
            self.assertEqual(by_hsn["3402"]["taxable_value"], 100.0)
            self.assertEqual(by_hsn["3402"]["cgst"], 9.0)
            self.assertEqual(by_hsn["3402"]["sgst"], 9.0)
            self.assertEqual(by_hsn["2202"]["taxable_value"], 50.0)
            self.assertEqual(by_hsn["2202"]["cgst"], 10.0)
            self.assertEqual(by_hsn["2202"]["sgst"], 10.0)

            # 5. Inter-State IGST sale puts tax strictly in igst with 0 cgst/sgst
            igst_sale = self.client.post(
                "/api/sales/",
                headers=hdr,
                json={
                    "sale_type": "retail",
                    "payment_mode": "UPI",
                    "is_igst": True,
                    "items": [{"product_id": p_atta["id"], "quantity": 1.0}],  # 105 @ 5% -> taxable 100, igst 5.0
                },
            )
            self.assertEqual(igst_sale.status_code, 200)
            # Check on another shop for isolated pure IGST verification
            hdr_igst = self._auth_header("uIgstOnly", "igstonly@test.com")
            self.client.get("/api/shop/profile", headers=hdr_igst)
            p_ig = self.client.post(
                "/api/products/",
                headers=hdr_igst,
                json={"name": "Sugar", "hsn_code": "1701", "gst_rate": 5.0, "retail_price": 105.0, "stock_qty": 10},
            ).json()
            self.client.post(
                "/api/sales/",
                headers=hdr_igst,
                json={"sale_type": "retail", "payment_mode": "UPI", "is_igst": True, "items": [{"product_id": p_ig["id"], "quantity": 1}]},
            )
            igst_report = self.client.get("/api/reports/gst-summary", headers=hdr_igst).json()
            row_ig = igst_report["rows"][0]
            self.assertEqual(row_ig["taxable_value"], 100.0)
            self.assertEqual(row_ig["igst"], 5.0)
            self.assertEqual(row_ig["cgst"], 0.0)
            self.assertEqual(row_ig["sgst"], 0.0)

    def test_08_three_role_rbac_and_product_archive(self):
        with patch("auth.firebase_auth.verify_id_token", side_effect=self._mock_verify):
            hdr_admin = self._auth_header("uRbacAdmin", "rbac_owner@test.com")
            self.assertEqual(self.client.get("/api/shop/profile", headers=hdr_admin).status_code, 200)

            # Admin invites 2 distinct staff roles: cashier + inventory_manager
            self.assertEqual(
                self.client.post(
                    "/api/staff/",
                    headers=hdr_admin,
                    json={"email": "counter1@test.com", "display_name": "Counter Raju", "role": "cashier"},
                ).status_code,
                200,
            )
            self.assertEqual(
                self.client.post(
                    "/api/staff/",
                    headers=hdr_admin,
                    json={"email": "godown1@test.com", "display_name": "Godown Mohan", "role": "inventory_manager"},
                ).status_code,
                200,
            )

            hdr_cashier = self._auth_header("uRbacCash", "counter1@test.com")
            hdr_inv = self._auth_header("uRbacInv", "godown1@test.com")

            # Inventory Manager creates a product with real cost_price=45.0
            prod_res = self.client.post(
                "/api/products/",
                headers=hdr_inv,
                json={
                    "name": "Billed Lays Packet",
                    "barcode": "8901491199999",
                    "cost_price": 45.0,
                    "retail_price": 60.0,
                    "wholesale_price": 55.0,
                    "stock_qty": 25,
                },
            )
            self.assertEqual(prod_res.status_code, 200)
            prod_id = prod_res.json()["id"]
            self.assertEqual(prod_res.json()["cost_price"], 45.0)

            # Inventory Manager sees real cost_price + can access vendors/low-stock/batches, BLOCKED from POS & profit analytics
            inv_list = self.client.get("/api/products/", headers=hdr_inv).json()
            self.assertEqual(inv_list[0]["cost_price"], 45.0)
            self.assertEqual(self.client.get("/api/vendors/", headers=hdr_inv).status_code, 200)
            self.assertEqual(self.client.get("/api/reports/low-stock", headers=hdr_inv).status_code, 200)
            self.assertEqual(
                self.client.post(
                    "/api/sales/",
                    headers=hdr_inv,
                    json={"sale_type": "retail", "payment_mode": "Cash", "items": [{"product_id": prod_id, "quantity": 1}]},
                ).status_code,
                403,
            )
            self.assertEqual(self.client.get("/api/reports/daily-sales", headers=hdr_inv).status_code, 403)
            self.assertEqual(self.client.get("/api/reports/analytics", headers=hdr_inv).status_code, 403)
            self.assertEqual(self.client.get("/api/staff/", headers=hdr_inv).status_code, 403)
            self.assertEqual(self.client.put("/api/shop/profile", headers=hdr_inv, json={"name": "Hack"}).status_code, 403)

            # Cashier gets masked cost_price==0.0 on GET /api/products/, CAN sell, BLOCKED from inventory writes/vendors/analytics
            cash_list = self.client.get("/api/products/", headers=hdr_cashier).json()
            self.assertEqual(cash_list[0]["cost_price"], 0.0)
            self.assertEqual(cash_list[0]["retail_price"], 60.0)
            self.assertEqual(self.client.get("/api/vendors/", headers=hdr_cashier).status_code, 403)
            self.assertEqual(self.client.get("/api/purchases/", headers=hdr_cashier).status_code, 403)
            self.assertEqual(self.client.get("/api/bills/", headers=hdr_cashier).status_code, 403)
            self.assertEqual(self.client.get("/api/batches/", headers=hdr_cashier).status_code, 403)
            self.assertEqual(
                self.client.post(
                    "/api/products/",
                    headers=hdr_cashier,
                    json={"name": "Bypass", "retail_price": 10.0},
                ).status_code,
                403,
            )
            self.assertEqual(
                self.client.patch(f"/api/products/{prod_id}/archive", headers=hdr_cashier, json={"is_active": False}).status_code,
                403,
            )

            # Cashier creates a sale -> now product cannot be deleted (400), but Inventory Manager/Admin can ARCHIVE it!
            sale_res = self.client.post(
                "/api/sales/",
                headers=hdr_cashier,
                json={"sale_type": "retail", "payment_mode": "Cash", "items": [{"product_id": prod_id, "quantity": 1}]},
            )
            self.assertEqual(sale_res.status_code, 200)
            self.assertEqual(self.client.get("/api/reports/daily-sales", headers=hdr_cashier).status_code, 200)

            del_blocked = self.client.delete(f"/api/products/{prod_id}", headers=hdr_inv)
            self.assertEqual(del_blocked.status_code, 400)
            self.assertIn("Archive", del_blocked.json()["detail"])

            # Archive product -> hidden from default GET /products/ & barcode lookup, visible on include_inactive=true
            arch_res = self.client.patch(
                f"/api/products/{prod_id}/archive",
                headers=hdr_inv,
                json={"is_active": False},
            )
            self.assertEqual(arch_res.status_code, 200)
            self.assertFalse(arch_res.json()["is_active"])
            self.assertEqual(len(self.client.get("/api/products/", headers=hdr_cashier).json()), 0)
            self.assertEqual(self.client.get("/api/products/barcode/8901491199999", headers=hdr_cashier).status_code, 404)
            self.assertEqual(len(self.client.get("/api/products/?include_inactive=true", headers=hdr_inv).json()), 1)
            # Even if Cashier requests include_inactive=true, Cashier still sees only active items
            self.assertEqual(len(self.client.get("/api/products/?include_inactive=true", headers=hdr_cashier).json()), 0)

            # Restore product -> visible again everywhere
            rest_res = self.client.patch(
                f"/api/products/{prod_id}/archive",
                headers=hdr_admin,
                json={"is_active": True},
            )
            self.assertEqual(rest_res.status_code, 200)
            self.assertTrue(rest_res.json()["is_active"])
            self.assertEqual(len(self.client.get("/api/products/", headers=hdr_cashier).json()), 1)

    def test_09_enterprise_zoho_pack(self):
        with patch("auth.firebase_auth.verify_id_token", side_effect=self._mock_verify):
            hdr_admin = self._auth_header("uZohoAdmin", "zoho_ent@test.com")
            hdr_other = self._auth_header("uZohoOther", "zoho_other@test.com")
            self.assertEqual(self.client.get("/api/shop/profile", headers=hdr_admin).status_code, 200)
            self.assertEqual(self.client.get("/api/shop/profile", headers=hdr_other).status_code, 200)

            # Invite a cashier
            self.assertEqual(
                self.client.post(
                    "/api/staff/",
                    headers=hdr_admin,
                    json={"email": "zoho_cash@test.com", "display_name": "Zoho Cashier", "role": "cashier"},
                ).status_code,
                200,
            )
            hdr_cash = self._auth_header("uZohoCash", "zoho_cash@test.com")

            # 1. Onboarding Checklist starts at 1/6 (user_count > 1 gives staff_or_register) then advances as data is added
            ob0 = self.client.get("/api/shop/onboarding-status", headers=hdr_admin).json()
            self.assertEqual(ob0["total_steps"], 6)

            self.client.put(
                "/api/shop/profile",
                headers=hdr_admin,
                json={"name": "Zoho Mart", "phone": "9876543210", "gstin": "09ZZZZZ1234Z1Z5", "upi_id": "zoho@upi"},
            )
            cat = self.client.post("/api/categories/", headers=hdr_admin, json={"name": "Beverages"}).json()
            ven = self.client.post("/api/vendors/", headers=hdr_admin, json={"name": "Metro Wholesale"}).json()
            prod = self.client.post(
                "/api/products/",
                headers=hdr_admin,
                json={
                    "name": "Cold Coffee Can",
                    "category_id": cat["id"],
                    "preferred_vendor_id": ven["id"],
                    "hsn_code": "2202",
                    "gst_rate": 18.0,
                    "cost_price": 40.0,
                    "retail_price": 100.0,
                    "stock_qty": 30,
                },
            ).json()
            cust = self.client.post(
                "/api/customers/",
                headers=hdr_admin,
                json={"name": "Amit Patel", "phone_number": "9000011111"},
            ).json()

            # 2. Cash Register Open -> Split Sale (₹120 Cash + ₹80 UPI = ₹200 -> earns 2 loyalty pts) -> Active -> Close
            sess_open = self.client.post("/api/cash-sessions/open", headers=hdr_cash, json={"opening_balance": 1000.0})
            self.assertEqual(sess_open.status_code, 200)
            sess_id = sess_open.json()["id"]

            s1 = self.client.post(
                "/api/sales/",
                headers=hdr_cash,
                json={
                    "customer_id": cust["id"],
                    "sale_type": "retail",
                    "payment_mode": "Split",
                    "split_payments": [{"mode": "Cash", "amount": 120.0}, {"mode": "UPI", "amount": 80.0}],
                    "items": [{"product_id": prod["id"], "quantity": 2}],
                },
            )
            self.assertEqual(s1.status_code, 200)

            active = self.client.get("/api/cash-sessions/active", headers=hdr_cash).json()
            self.assertEqual(active["cash_sales_total"], 120.0)
            self.assertEqual(active["upi_sales_total"], 80.0)
            self.assertEqual(active["expected_cash"], 1120.0)

            closed = self.client.patch(
                f"/api/cash-sessions/{sess_id}/close",
                headers=hdr_cash,
                json={"closing_balance": 1100.0, "notes": "Short 20"},
            )
            self.assertEqual(closed.status_code, 200)
            self.assertEqual(closed.json()["difference"], 20.0)

            # 3. Loyalty Points Redeem on next bill (Amit earned 2 pts on ₹200 -> redeems 2 pts for ₹2 off ₹100 = ₹98)
            cust_pts = self.client.get(f"/api/customers/{cust['id']}", headers=hdr_admin).json()["loyalty_points"]
            self.assertEqual(cust_pts, 2)

            s2 = self.client.post(
                "/api/sales/",
                headers=hdr_cash,
                json={
                    "customer_id": cust["id"],
                    "sale_type": "retail",
                    "payment_mode": "Cash",
                    "loyalty_points_redeemed": 2,
                    "items": [{"product_id": prod["id"], "quantity": 1}],
                },
            )
            self.assertEqual(s2.status_code, 200)
            self.assertEqual(s2.json()["loyalty_points_redeemed"], 2)
            self.assertEqual(s2.json()["loyalty_discount"], 2.0)
            self.assertEqual(s2.json()["final_amount"], 98.0)

            # 4. Onboarding checklist now 6/6 (100%)
            ob_done = self.client.get("/api/shop/onboarding-status", headers=hdr_admin).json()
            self.assertEqual(ob_done["completed_count"], 6)
            self.assertEqual(ob_done["progress_pct"], 100)

            # 5. All Reports Hub (18 reports) + CSV + RBAC check
            cat_meta = self.client.get("/api/reports/catalog", headers=hdr_admin)
            self.assertEqual(cat_meta.status_code, 200)
            self.assertEqual(len(cat_meta.json()), 18)
            self.assertEqual(self.client.get("/api/reports/catalog", headers=hdr_cash).status_code, 403)

            for rid in (
                "sales_by_item",
                "sales_by_category",
                "sales_by_customer",
                "sales_by_staff",
                "inventory_valuation",
                "vendor_payables",
                "invoice_register",
            ):
                rep = self.client.get(f"/api/reports/catalog/{rid}", headers=hdr_admin)
                self.assertEqual(rep.status_code, 200, f"Failed report {rid}")
                self.assertGreaterEqual(len(rep.json()["rows"]), 1, f"Empty rows on {rid}")

            csv_rep = self.client.get("/api/reports/catalog/sales_by_item?export_csv=true", headers=hdr_admin)
            self.assertEqual(csv_rep.status_code, 200)
            self.assertIn("Cold Coffee Can", csv_rep.text)
            self.assertEqual(self.client.get("/api/reports/catalog/unknown_xyz", headers=hdr_admin).status_code, 404)

            # 6. 1-Click Shop Backup JSON (Admin allowed, Cashier 403, strictly tenant-scoped)
            self.assertEqual(self.client.get("/api/shop/backup", headers=hdr_cash).status_code, 403)
            bkp = self.client.get("/api/shop/backup", headers=hdr_admin)
            self.assertEqual(bkp.status_code, 200)
            bkp_json = bkp.json()
            self.assertEqual(bkp_json["shop"]["name"], "Zoho Mart")
            self.assertEqual(len(bkp_json["products"]), 1)
            self.assertEqual(len(bkp_json["sales"]), 2)

            bkp_other = self.client.get("/api/shop/backup", headers=hdr_other).json()
            self.assertEqual(len(bkp_other["products"]), 0)
            self.assertEqual(len(bkp_other["sales"]), 0)

    def test_10_sweet_shop_dual_token_slip(self):
        with patch("auth.firebase_auth.verify_id_token", side_effect=self._mock_verify):
            hdr_sweet = self._auth_header("uSweetA", "sweetmart@test.com")
            hdr_kirana = self._auth_header("uKiranaB", "kirana@test.com")

            self.assertEqual(self.client.get("/api/shop/profile", headers=hdr_sweet).status_code, 200)
            self.assertEqual(self.client.get("/api/shop/profile", headers=hdr_kirana).status_code, 200)

            # Enable dual-part token slip on Sweet Shop A
            upd = self.client.put(
                "/api/shop/profile",
                headers=hdr_sweet,
                json={
                    "name": "Bikanerwala Sweets",
                    "enable_token_slip": True,
                    "token_counter_label": "SWEET COUNTER COPY",
                },
            )
            self.assertEqual(upd.status_code, 200)
            self.assertTrue(upd.json()["enable_token_slip"])
            self.assertEqual(upd.json()["token_counter_label"], "SWEET COUNTER COPY")

            kaju = self.client.post(
                "/api/products/",
                headers=hdr_sweet,
                json={"name": "Kaju Katli", "unit": "kg", "retail_price": 900.0, "stock_qty": 20.0},
            ).json()

            s1 = self.client.post(
                "/api/sales/",
                headers=hdr_sweet,
                json={"sale_type": "retail", "payment_mode": "Cash", "items": [{"product_id": kaju["id"], "quantity": 0.5}]},
            )
            self.assertEqual(s1.status_code, 200)
            self.assertEqual(s1.json()["token_number"], 1)

            s2 = self.client.post(
                "/api/sales/",
                headers=hdr_sweet,
                json={"sale_type": "retail", "payment_mode": "UPI", "items": [{"product_id": kaju["id"], "quantity": 1.0}]},
            )
            self.assertEqual(s2.status_code, 200)
            self.assertEqual(s2.json()["token_number"], 2)

            # Kirana Shop B has token slip disabled -> token_number stays None
            soap = self.client.post(
                "/api/products/",
                headers=hdr_kirana,
                json={"name": "Lux Soap", "retail_price": 35.0, "stock_qty": 10},
            ).json()
            s_kirana = self.client.post(
                "/api/sales/",
                headers=hdr_kirana,
                json={"sale_type": "retail", "payment_mode": "Cash", "items": [{"product_id": soap["id"], "quantity": 1}]},
            )
            self.assertEqual(s_kirana.status_code, 200)
            self.assertIsNone(s_kirana.json()["token_number"])

    def test_11_staff_password_provisioning_and_reset(self):
        with patch("auth.firebase_auth.verify_id_token", side_effect=self._mock_verify):
            hdr_admin = self._auth_header("uPwAdmin", "pwowner@test.com")
            hdr_other = self._auth_header("uPwOther", "pwother@test.com")
            self.assertEqual(self.client.get("/api/shop/profile", headers=hdr_admin).status_code, 200)
            self.assertEqual(self.client.get("/api/shop/profile", headers=hdr_other).status_code, 200)

            # Short password rejected with 400
            bad = self.client.post(
                "/api/staff/",
                headers=hdr_admin,
                json={"email": "shortpw@test.com", "role": "cashier", "password": "123"},
            )
            self.assertEqual(bad.status_code, 400)

            # Admin invites cashier with password -> Firebase create_user called
            with patch("routers.staff.firebase_auth.create_user") as mock_create:
                ok = self.client.post(
                    "/api/staff/",
                    headers=hdr_admin,
                    json={
                        "email": "raju.cashier@test.com",
                        "display_name": "Raju Counter",
                        "role": "cashier",
                        "password": "Shop@2026",
                    },
                )
                self.assertEqual(ok.status_code, 200)
                data = ok.json()
                self.assertTrue(data["firebase_provisioned"])
                self.assertEqual(data["username"], "raju.cashier@test.com")
                mock_create.assert_called_once_with(
                    email="raju.cashier@test.com",
                    password="Shop@2026",
                    display_name="Raju Counter",
                )
                staff_id = data["id"]

            # Cross-shop admin cannot reset another shop's staff password
            cross = self.client.post(
                f"/api/staff/{staff_id}/set-password",
                headers=hdr_other,
                json={"password": "Hack@9999"},
            )
            self.assertEqual(cross.status_code, 404)

            # Same shop admin resets password -> update_user called, password NOT leaked in audit logs
            mock_fb_user = MagicMock()
            mock_fb_user.uid = "fb_uid_raju"
            with patch("routers.staff.firebase_auth.get_user_by_email", return_value=mock_fb_user) as mock_get, \
                 patch("routers.staff.firebase_auth.update_user") as mock_upd:
                rst = self.client.post(
                    f"/api/staff/{staff_id}/set-password",
                    headers=hdr_admin,
                    json={"password": "NewPass@77"},
                )
                self.assertEqual(rst.status_code, 200)
                mock_get.assert_called_once_with("raju.cashier@test.com")
                mock_upd.assert_called_once_with("fb_uid_raju", password="NewPass@77")

            logs = self.client.get("/api/staff/activity-logs", headers=hdr_admin).json()
            pw_logs = [l for l in logs if l["action"] == "STAFF_PASSWORD_SET"]
            self.assertEqual(len(pw_logs), 1)
            self.assertNotIn("NewPass@77", pw_logs[0]["details"])
            self.assertNotIn("Shop@2026", str(logs))

    def test_12_industry_modes_restaurant_kot_and_pharmacy(self):
        with patch("auth.firebase_auth.verify_id_token", side_effect=self._mock_verify):
            hdr_rest = self._auth_header("uRestA", "dhaba@test.com")
            hdr_med = self._auth_header("uMedB", "chemist@test.com")

            # 1. Switch Shop A to Restaurant -> auto-seeds T1..T6 tables
            prof_rest = self.client.put(
                "/api/shop/profile",
                headers=hdr_rest,
                json={"name": "Royal Spice Cafe", "business_type": "restaurant"},
            )
            self.assertEqual(prof_rest.status_code, 200)
            self.assertEqual(prof_rest.json()["business_type"], "restaurant")

            tables = self.client.get("/api/tables/", headers=hdr_rest).json()
            self.assertEqual(len(tables), 6)
            t1_id = tables[0]["id"]

            # Create two dishes
            paneer = self.client.post(
                "/api/products/",
                headers=hdr_rest,
                json={"name": "Paneer Tikka", "food_type": "veg", "retail_price": 240.0, "gst_rate": 5.0, "stock_qty": 50},
            ).json()
            naan = self.client.post(
                "/api/products/",
                headers=hdr_rest,
                json={"name": "Butter Naan", "food_type": "veg", "retail_price": 45.0, "gst_rate": 5.0, "stock_qty": 100},
            ).json()

            # Save initial running order on T1 -> status occupied
            upd1 = self.client.put(
                f"/api/tables/{t1_id}/order",
                headers=hdr_rest,
                json={
                    "order_type": "dine_in",
                    "guest_name": "Arjun",
                    "items": [
                        {"product_id": paneer["id"], "quantity": 1, "note": "Less spicy"},
                        {"product_id": naan["id"], "quantity": 2},
                    ],
                },
            )
            self.assertEqual(upd1.status_code, 200)
            self.assertEqual(upd1.json()["status"], "occupied")
            self.assertEqual(upd1.json()["running_total"], 330.0)
            self.assertEqual(upd1.json()["pending_kot_count"], 2)

            # Issue KOT #1 -> only newly ordered items sent
            kot1 = self.client.post(f"/api/tables/{t1_id}/kot", headers=hdr_rest, json={"reprint_all": False})
            self.assertEqual(kot1.status_code, 200)
            self.assertEqual(kot1.json()["kot_number"], 1)
            self.assertEqual(len(kot1.json()["items"]), 2)

            # Calling KOT again immediately fails because 0 unsent delta
            self.assertEqual(self.client.post(f"/api/tables/{t1_id}/kot", headers=hdr_rest, json={"reprint_all": False}).status_code, 400)

            # Add 2 more Butter Naans -> KOT #2 must ONLY include delta quantity = 2
            self.client.put(
                f"/api/tables/{t1_id}/order",
                headers=hdr_rest,
                json={
                    "order_type": "dine_in",
                    "guest_name": "Arjun",
                    "items": [
                        {"product_id": paneer["id"], "quantity": 1, "note": "Less spicy"},
                        {"product_id": naan["id"], "quantity": 4},
                    ],
                },
            )
            kot2 = self.client.post(f"/api/tables/{t1_id}/kot", headers=hdr_rest, json={"reprint_all": False})
            self.assertEqual(kot2.status_code, 200)
            self.assertEqual(kot2.json()["kot_number"], 2)
            self.assertEqual(len(kot2.json()["items"]), 1)
            self.assertEqual(kot2.json()["items"][0]["quantity"], 2.0)

            # Cross-tenant Shop B cannot access Shop A's table
            self.assertEqual(self.client.get("/api/shop/profile", headers=hdr_med).status_code, 200)
            self.assertEqual(self.client.put(f"/api/tables/{t1_id}/order", headers=hdr_med, json={"items": []}).status_code, 404)
            self.assertEqual(self.client.post(f"/api/tables/{t1_id}/clear", headers=hdr_med).status_code, 404)

            # Settle Sale with table metadata & clear T1
            rest_sale = self.client.post(
                "/api/sales/",
                headers=hdr_rest,
                json={
                    "sale_type": "retail",
                    "payment_mode": "UPI",
                    "order_type": "dine_in",
                    "table_number": "T1",
                    "kot_number": 2,
                    "items": [
                        {"product_id": paneer["id"], "quantity": 1},
                        {"product_id": naan["id"], "quantity": 4},
                    ],
                },
            )
            self.assertEqual(rest_sale.status_code, 200)
            self.assertEqual(rest_sale.json()["table_number"], "T1")
            self.assertEqual(rest_sale.json()["kot_number"], 2)
            cleared = self.client.post(f"/api/tables/{t1_id}/clear?settled=true", headers=hdr_rest)
            self.assertEqual(cleared.status_code, 200)
            self.assertEqual(cleared.json()["status"], "available")

            # 2. Switch Shop B to Pharmacy -> salt_composition search + doctor/patient billing
            self.client.put(
                "/api/shop/profile",
                headers=hdr_med,
                json={"name": "Apollo Care Chemist", "business_type": "pharmacy"},
            )
            dolo = self.client.post(
                "/api/products/",
                headers=hdr_med,
                json={
                    "name": "Dolo 650 Strip",
                    "salt_composition": "Paracetamol IP 650mg",
                    "retail_price": 33.0,
                    "gst_rate": 5.0,
                    "stock_qty": 100,
                },
            )
            self.assertEqual(dolo.status_code, 200)
            self.assertEqual(dolo.json()["salt_composition"], "Paracetamol IP 650mg")

            salt_search = self.client.get("/api/products/?search=Paracetamol", headers=hdr_med).json()
            self.assertEqual(len(salt_search), 1)
            self.assertEqual(salt_search[0]["name"], "Dolo 650 Strip")

            rx_sale = self.client.post(
                "/api/sales/",
                headers=hdr_med,
                json={
                    "sale_type": "retail",
                    "payment_mode": "Cash",
                    "patient_name": "Ramesh Kumar",
                    "doctor_name": "Dr. S. K. Verma",
                    "items": [{"product_id": dolo.json()["id"], "quantity": 2}],
                },
            )
            self.assertEqual(rx_sale.status_code, 200)
            self.assertEqual(rx_sale.json()["patient_name"], "Ramesh Kumar")
            self.assertEqual(rx_sale.json()["doctor_name"], "Dr. S. K. Verma")

    def test_13_multitier_plans_and_addons_billing(self):
        with patch("auth.firebase_auth.verify_id_token", side_effect=self._mock_verify):
            hdr_plan = self._auth_header("uPlan", "plan@test.com")
            self.client.get("/api/shop/profile", headers=hdr_plan)

            mock_rzp_resp = MagicMock()
            mock_rzp_resp.status_code = 200
            mock_rzp_resp.json.side_effect = [
                {"id": "order_std_m_01"},
                {"id": "order_pro_a_02"},
                {"id": "order_prem_a_03"},
            ]

            with patch("routers.billing.requests.post", return_value=mock_rzp_resp):
                # 1. Standard Monthly = ₹299 -> 29900 paise
                res_std = self.client.post(
                    "/api/billing/create-order",
                    headers=hdr_plan,
                    json={"plan_id": "standard", "billing_cycle": "monthly"},
                )
                self.assertEqual(res_std.status_code, 200)
                self.assertEqual(res_std.json()["amount_paise"], 29900)
                self.assertEqual(res_std.json()["plan_id"], "standard")

                # 2. Professional Annual (₹5,988) + 2 users (₹998) + 1 register (₹999) = ₹7,985 -> 798500 paise
                res_pro = self.client.post(
                    "/api/billing/create-order",
                    headers=hdr_plan,
                    json={
                        "plan_id": "professional",
                        "billing_cycle": "annual",
                        "extra_users": 2,
                        "extra_registers": 1,
                        "extra_locations": 0,
                    },
                )
                self.assertEqual(res_pro.status_code, 200)
                self.assertEqual(res_pro.json()["amount_paise"], 798500)
                self.assertEqual(res_pro.json()["plan_id"], "professional")

                # 3. Premium Annual = ₹10,788 -> 1078800 paise
                res_prem = self.client.post(
                    "/api/billing/create-order",
                    headers=hdr_plan,
                    json={"plan_id": "premium", "billing_cycle": "annual"},
                )
                self.assertEqual(res_prem.status_code, 200)
                self.assertEqual(res_prem.json()["amount_paise"], 1078800)

                # 4. Invalid plan rejected with 400
                res_bad = self.client.post(
                    "/api/billing/create-order",
                    headers=hdr_plan,
                    json={"plan_id": "enterprise_fake", "billing_cycle": "annual"},
                )
                self.assertEqual(res_bad.status_code, 400)

            # Verify payment signature for Standard Monthly first (extends 30 days)
            secret = os.environ["RAZORPAY_KEY_SECRET"].encode("utf-8")
            sig_std = hmac.new(secret, b"order_std_m_01|pay_std_01", hashlib.sha256).hexdigest()
            ver_std = self.client.post(
                "/api/billing/verify-payment",
                headers=hdr_plan,
                json={
                    "razorpay_order_id": "order_std_m_01",
                    "razorpay_payment_id": "pay_std_01",
                    "razorpay_signature": sig_std,
                },
            )
            self.assertEqual(ver_std.status_code, 200)
            self.assertEqual(ver_std.json()["plan_type"], "standard_monthly")
            self.assertEqual(ver_std.json()["subscription_status"], "active")
            self.assertLessEqual(ver_std.json()["days_remaining"], 31)

            # Verify Professional Annual extends from expiry by +365 days
            sig_pro = hmac.new(secret, b"order_pro_a_02|pay_pro_02", hashlib.sha256).hexdigest()
            ver_pro = self.client.post(
                "/api/billing/verify-payment",
                headers=hdr_plan,
                json={
                    "razorpay_order_id": "order_pro_a_02",
                    "razorpay_payment_id": "pay_pro_02",
                    "razorpay_signature": sig_pro,
                },
            )
            self.assertEqual(ver_pro.status_code, 200)
            self.assertEqual(ver_pro.json()["plan_type"], "professional_annual")
            self.assertGreaterEqual(ver_pro.json()["days_remaining"], 390)

    def test_14_plan_user_limits_enforced(self):
        with patch("auth.firebase_auth.verify_id_token", side_effect=self._mock_verify):
            hdr = self._auth_header("uLim", "limitowner@test.com")
            prof = self.client.get("/api/shop/profile", headers=hdr).json()
            shop_id = prof["id"]

            # Trial = Premium-level limits (15 users), so staff creation works
            with patch("routers.staff.firebase_auth.create_user"):
                first = self.client.post(
                    "/api/staff/", headers=hdr,
                    json={"email": "lim.one@test.com", "role": "cashier", "password": "Shop@2026"},
                )
                self.assertEqual(first.status_code, 200)

            status = self.client.get("/api/billing/status", headers=hdr).json()
            self.assertEqual(status["plan_tier"], "trial")
            self.assertEqual(status["max_users"], 15)

            # Move shop to Standard plan (2 users): admin + lim.one = 2 -> next staff blocked
            db = SessionLocal()
            try:
                shop = db.query(models.Shop).filter(models.Shop.id == shop_id).first()
                shop.plan_type = "standard_annual"
                shop.subscription_status = "active"
                shop.subscription_ends_at = datetime.datetime.utcnow() + datetime.timedelta(days=300)
                db.commit()
            finally:
                db.close()

            with patch("routers.staff.firebase_auth.create_user"):
                blocked = self.client.post(
                    "/api/staff/", headers=hdr,
                    json={"email": "lim.two@test.com", "role": "cashier", "password": "Shop@2026"},
                )
            self.assertEqual(blocked.status_code, 403)
            self.assertIn("User limit reached", blocked.json()["detail"])

            # Paid add-on (+1 user) in latest payment unlocks one more seat
            db = SessionLocal()
            try:
                db.add(models.SubscriptionPayment(
                    shop_id=shop_id, razorpay_order_id="order_lim_1", amount_paise=348700,
                    plan_code="standard_annual|+1u", status="paid",
                    paid_at=datetime.datetime.utcnow(),
                ))
                db.commit()
            finally:
                db.close()

            status2 = self.client.get("/api/billing/status", headers=hdr).json()
            self.assertEqual(status2["max_users"], 3)
            with patch("routers.staff.firebase_auth.create_user"):
                allowed = self.client.post(
                    "/api/staff/", headers=hdr,
                    json={"email": "lim.two@test.com", "role": "cashier", "password": "Shop@2026"},
                )
            self.assertEqual(allowed.status_code, 200)

    def test_15_multiregister_and_locations_limits(self):
        with patch("auth.firebase_auth.verify_id_token", side_effect=self._mock_verify):
            hdr = self._auth_header("uRegLoc", "regloc@test.com")
            prof = self.client.get("/api/shop/profile", headers=hdr).json()
            shop_id = prof["id"]

            # Put shop on Standard Annual (1 register, 1 location)
            db = SessionLocal()
            try:
                shop = db.query(models.Shop).filter(models.Shop.id == shop_id).first()
                shop.plan_type = "standard_annual"
                shop.subscription_status = "active"
                shop.subscription_ends_at = datetime.datetime.utcnow() + datetime.timedelta(days=300)
                db.commit()
            finally:
                db.close()

            # Register 1 opens OK; Register 2 blocked by plan limit (403)
            r1 = self.client.post(
                "/api/cash-sessions/open",
                headers=hdr,
                json={"opening_balance": 1000.0, "register_name": "Register 1"},
            )
            self.assertEqual(r1.status_code, 200)
            self.assertEqual(r1.json()["register_name"], "Register 1")

            r2_blocked = self.client.post(
                "/api/cash-sessions/open",
                headers=hdr,
                json={"opening_balance": 500.0, "register_name": "Register 2"},
            )
            self.assertEqual(r2_blocked.status_code, 403)
            self.assertIn("Register limit reached", r2_blocked.json()["detail"])

            # Listing locations auto-seeds primary location; adding 2nd blocked (403)
            locs = self.client.get("/api/locations/", headers=hdr).json()
            self.assertEqual(len(locs), 1)
            self.assertTrue(locs[0]["is_primary"])

            loc2_blocked = self.client.post(
                "/api/locations/",
                headers=hdr,
                json={"name": "Branch 2", "code": "BR2"},
            )
            self.assertEqual(loc2_blocked.status_code, 403)
            self.assertIn("Location limit reached", loc2_blocked.json()["detail"])

            # Upgrade payment with +1r, +1l unlocks 2nd register and 2nd location
            db = SessionLocal()
            try:
                db.add(models.SubscriptionPayment(
                    shop_id=shop_id,
                    razorpay_order_id="order_rl_addons",
                    amount_paise=598600,
                    plan_code="standard_annual|+1r,+1l",
                    status="paid",
                    paid_at=datetime.datetime.utcnow(),
                ))
                db.commit()
            finally:
                db.close()

            st = self.client.get("/api/billing/status", headers=hdr).json()
            self.assertEqual(st["max_registers"], 2)
            self.assertEqual(st["max_locations"], 2)

            r2_ok = self.client.post(
                "/api/cash-sessions/open",
                headers=hdr,
                json={"opening_balance": 500.0, "register_name": "Register 2"},
            )
            self.assertEqual(r2_ok.status_code, 200)

            loc2_ok = self.client.post(
                "/api/locations/",
                headers=hdr,
                json={"name": "Branch 2", "code": "BR2"},
            )
            self.assertEqual(loc2_ok.status_code, 200)
            self.assertEqual(loc2_ok.json()["name"], "Branch 2")

    def test_16_terms_audit_and_subscription_gst_invoice(self):
        with patch("auth.firebase_auth.verify_id_token", side_effect=self._mock_verify):
            hdr_a = self._auth_header("uInvA", "inva@test.com")
            hdr_b = self._auth_header("uInvB", "invb@test.com")
            prof_a = self.client.get("/api/shop/profile", headers=hdr_a).json()
            self.client.get("/api/shop/profile", headers=hdr_b)

            # Record Terms acceptance on Shop A
            acc = self.client.post("/api/shop/accept-terms", headers=hdr_a, json={"terms_version": "2026-12"})
            self.assertEqual(acc.status_code, 200)
            self.assertEqual(acc.json()["terms_version"], "2026-12")
            self.assertIsNotNone(acc.json()["terms_accepted_at"])

            prof_a2 = self.client.get("/api/shop/profile", headers=hdr_a).json()
            self.assertIsNotNone(prof_a2["terms_accepted_at"])
            self.assertEqual(prof_a2["terms_version"], "2026-12")

            # Seed paid Professional Annual payment on Shop A (₹5,988)
            db = SessionLocal()
            try:
                p = models.SubscriptionPayment(
                    shop_id=prof_a["id"],
                    razorpay_order_id="order_inv_5988",
                    razorpay_payment_id="pay_inv_5988",
                    amount_paise=598800,
                    plan_code="professional_annual",
                    status="paid",
                    paid_at=datetime.datetime.utcnow(),
                )
                db.add(p)
                db.commit()
                db.refresh(p)
                pay_id = p.id
            finally:
                db.close()

            inv = self.client.get(f"/api/billing/payments/{pay_id}/invoice", headers=hdr_a)
            self.assertEqual(inv.status_code, 200)
            data = inv.json()
            self.assertEqual(data["sac_code"], "998314")
            self.assertEqual(data["amount_inr"], 5988.0)
            self.assertAlmostEqual(data["taxable_value"] + data["cgst"] + data["sgst"], 5988.0, places=2)

            # Tenant isolation: Shop B cannot view Shop A's GST invoice
            cross = self.client.get(f"/api/billing/payments/{pay_id}/invoice", headers=hdr_b)
            self.assertEqual(cross.status_code, 404)

    def test_17_super_admin_security_and_lead_management(self):
        with patch("auth.firebase_auth.verify_id_token", side_effect=self._mock_verify):
            hdr_user = self._auth_header("uRegular", "regularshop@test.com")
            hdr_founder = self._auth_header("uFounder", "opmaury001@gmail.com")

            p_user = self.client.get("/api/shop/profile", headers=hdr_user)
            self.assertEqual(p_user.headers.get("X-Content-Type-Options"), "nosniff")
            self.assertEqual(p_user.headers.get("X-Frame-Options"), "DENY")
            self.assertFalse(p_user.json()["is_super_admin"])
            target_shop_id = p_user.json()["id"]

            # Regular shop blocked from Super-Admin endpoints (403)
            denied = self.client.get("/api/super-admin/overview", headers=hdr_user)
            self.assertEqual(denied.status_code, 403)

            # Founder sees is_super_admin=True and platform overview + shops + extend + CSV
            p_founder = self.client.get("/api/shop/profile", headers=hdr_founder)
            self.assertTrue(p_founder.json()["is_super_admin"])

            ov = self.client.get("/api/super-admin/overview", headers=hdr_founder)
            self.assertEqual(ov.status_code, 200)
            self.assertGreaterEqual(ov.json()["total_shops"], 2)

            ext = self.client.post(
                f"/api/super-admin/shops/{target_shop_id}/extend",
                headers=hdr_founder,
                json={"days": 30, "plan_type": "professional_annual", "note": "Partner demo grant"},
            )
            self.assertEqual(ext.status_code, 200)
            self.assertEqual(ext.json()["plan_type"], "professional_annual")
            self.assertEqual(ext.json()["effective_status"], "active")

            csv_res = self.client.get("/api/super-admin/leads.csv", headers=hdr_founder)
            self.assertEqual(csv_res.status_code, 200)
            self.assertIn("regularshop@test.com", csv_res.text)

            # Verify rate limiter triggers 429 on tight per-minute threshold
            main._RATE_BUCKETS.clear()
            with patch.dict(os.environ, {"RATE_LIMIT_PER_MIN": "2"}):
                self.client.get("/api/billing/status", headers=hdr_user)
                self.client.get("/api/billing/status", headers=hdr_user)
                limited = self.client.get("/api/billing/status", headers=hdr_user)
                self.assertEqual(limited.status_code, 429)
            main._RATE_BUCKETS.clear()

    def test_18_razorpay_payment_webhook_and_pharmacy_reports(self):
        import json as _json

        with patch("auth.firebase_auth.verify_id_token", side_effect=self._mock_verify):
            hdr_rx = self._auth_header("uWhRx", "whrx@test.com")
            hdr_founder = self._auth_header("uFounder2", "opmaury001@gmail.com")
            prof = self.client.get("/api/shop/profile", headers=hdr_rx).json()
            shop_id = prof["id"]

            # Create two pending orders: one to capture & refund, one to fail
            db = SessionLocal()
            try:
                db.add(models.SubscriptionPayment(
                    shop_id=shop_id,
                    razorpay_order_id="order_wh_cap_1",
                    amount_paise=598800,
                    plan_code="professional_annual",
                    status="created",
                ))
                db.add(models.SubscriptionPayment(
                    shop_id=shop_id,
                    razorpay_order_id="order_wh_fail_2",
                    amount_paise=29900,
                    plan_code="standard_monthly",
                    status="created",
                ))
                db.commit()
            finally:
                db.close()

            wh_secret = "H!m_test_wh_secret"
            with patch.dict(os.environ, {"RAZORPAY_WEBHOOK_SECRET": wh_secret}):
                def _post_wh(payload_dict, override_sig=None):
                    raw = _json.dumps(payload_dict).encode("utf-8")
                    sig = override_sig or hmac.new(wh_secret.encode("utf-8"), raw, hashlib.sha256).hexdigest()
                    return self.client.post(
                        "/api/payment/webhook",
                        content=raw,
                        headers={"X-Razorpay-Signature": sig, "Content-Type": "application/json"},
                    )

                # Invalid signature rejected with 400
                bad = _post_wh({"event": "payment.captured"}, override_sig="deadbeef")
                self.assertEqual(bad.status_code, 400)

                # 1. payment.captured activates subscription
                cap = _post_wh({
                    "event": "payment.captured",
                    "payload": {"payment": {"entity": {"id": "pay_wh_1", "order_id": "order_wh_cap_1"}}},
                })
                self.assertEqual(cap.status_code, 200)
                st = self.client.get("/api/billing/status", headers=hdr_rx).json()
                self.assertEqual(st["effective_status"], "active")
                self.assertEqual(st["plan_type"], "professional_annual")

                # 2. payment.failed marks created order failed
                fl = _post_wh({
                    "event": "payment.failed",
                    "payload": {"payment": {"entity": {"id": "pay_wh_2", "order_id": "order_wh_fail_2"}}},
                })
                self.assertEqual(fl.status_code, 200)

                # 3. refund.processed marks paid order refunded
                rf = _post_wh({
                    "event": "refund.processed",
                    "payload": {"refund": {"entity": {"id": "rfnd_1", "payment_id": "pay_wh_1"}}},
                })
                self.assertEqual(rf.status_code, 200)

                # 4. Super-Admin system health check
                hl = self.client.get("/api/super-admin/system-health", headers=hdr_founder)
                self.assertEqual(hl.status_code, 200)
                self.assertEqual(hl.json()["db_integrity"], "ok")
                self.assertTrue(hl.json()["razorpay_webhook_configured"])

            db = SessionLocal()
            try:
                p1 = db.query(models.SubscriptionPayment).filter_by(razorpay_order_id="order_wh_cap_1").first()
                p2 = db.query(models.SubscriptionPayment).filter_by(razorpay_order_id="order_wh_fail_2").first()
                self.assertEqual(p1.status, "refunded")
                self.assertEqual(p2.status, "failed")
            finally:
                db.close()

            # 5. Pharmacy Schedule H Register & Expiry Return Tracker reports + CSV
            med = self.client.post(
                "/api/products/",
                headers=hdr_rx,
                json={
                    "name": "Augmentin 625 Duo",
                    "salt_composition": "Amoxycillin 500mg + Clavulanic Acid 125mg",
                    "retail_price": 210.0,
                    "cost_price": 150.0,
                    "stock_qty": 20,
                },
            ).json()

            near_exp = (datetime.date.today() + datetime.timedelta(days=10)).isoformat()
            b_res = self.client.post(
                f"/api/products/{med['id']}/batches/",
                headers=hdr_rx,
                json={
                    "batch_number": "AUG-2026",
                    "expiry_date": near_exp,
                    "quantity": 10,
                },
            )
            self.assertEqual(b_res.status_code, 200)

            self.client.post(
                "/api/sales/",
                headers=hdr_rx,
                json={
                    "sale_type": "retail",
                    "payment_mode": "Cash",
                    "patient_name": "Suresh Verma",
                    "doctor_name": "Dr. A. Nair",
                    "items": [{"product_id": med["id"], "quantity": 2}],
                },
            )

            sched_h = self.client.get("/api/reports/catalog/schedule_h_register", headers=hdr_rx)
            self.assertEqual(sched_h.status_code, 200)
            self.assertGreaterEqual(len(sched_h.json()["rows"]), 1)
            self.assertEqual(sched_h.json()["rows"][0]["patient_name"], "Suresh Verma")

            exp_ret = self.client.get("/api/reports/catalog/expiry_return_tracker", headers=hdr_rx)
            self.assertEqual(exp_ret.status_code, 200)
            self.assertGreaterEqual(len(exp_ret.json()["rows"]), 1)
            self.assertEqual(exp_ret.json()["rows"][0]["batch_number"], "AUG-2026")

            exp_csv = self.client.get(
                "/api/reports/catalog/schedule_h_register?export_csv=true",
                headers=hdr_rx,
            )
            self.assertEqual(exp_csv.status_code, 200)
            self.assertIn("Suresh Verma", exp_csv.text)

    def test_19_followup_crm_reminders_wal_and_auth_lockout(self):
        import send_expiry_reminders
        from sqlalchemy import text

        with patch("auth.firebase_auth.verify_id_token", side_effect=self._mock_verify):
            hdr_lead = self._auth_header("uCrmLead", "crmlead@test.com")
            hdr_founder = self._auth_header("uFounder3", "opmaury001@gmail.com")
            lead_shop = self.client.get("/api/shop/profile", headers=hdr_lead).json()
            lead_id = lead_shop["id"]

            # 1. Follow-up CRM update & CSV export
            crm_res = self.client.patch(
                f"/api/super-admin/shops/{lead_id}/lead",
                headers=hdr_founder,
                json={
                    "lead_status": "price_objection",
                    "followup_reason": "Asked for monthly billing demo",
                    "next_followup_date": (datetime.date.today() + datetime.timedelta(days=2)).isoformat(),
                },
            )
            self.assertEqual(crm_res.status_code, 200)
            self.assertEqual(crm_res.json()["lead_status"], "price_objection")
            self.assertEqual(crm_res.json()["followup_reason"], "Asked for monthly billing demo")

            csv_out = self.client.get("/api/super-admin/leads.csv", headers=hdr_founder).text
            self.assertIn("price_objection", csv_out)
            self.assertIn("Asked for monthly billing demo", csv_out)

            # 2. Daily reminder runner idempotency for 3d / 1d / expired stages
            db = SessionLocal()
            try:
                s_row = db.query(models.Shop).filter(models.Shop.id == lead_id).first()
                s_row.trial_ends_at = datetime.datetime.utcnow() + datetime.timedelta(days=2, hours=12)
                s_row.subscription_status = "trialing"
                s_row.last_reminder_stage = None
                db.commit()

                r1 = send_expiry_reminders.run_reminders(db)
                self.assertGreaterEqual(r1["triggered"], 1)
                db.refresh(s_row)
                self.assertEqual(s_row.last_reminder_stage, "3d")

                # Re-running immediately skips already-notified 3d shop
                r2 = send_expiry_reminders.run_reminders(db)
                self.assertEqual(r2["triggered"], 0)

                # Verify SQLite WAL mode active
                jm = db.execute(text("PRAGMA journal_mode")).fetchone()[0]
                self.assertEqual(str(jm).lower(), "wal")
            finally:
                db.close()

            # 3. Backend invalid-auth brute-force lockout -> 429
            main._AUTH_FAIL_BUCKETS.clear()
            with patch("auth.firebase_auth.verify_id_token", side_effect=Exception("bad token")):
                with patch.dict(os.environ, {"AUTH_FAIL_LIMIT": "2"}):
                    self.client.get("/api/shop/profile", headers={"Authorization": "Bearer bad1"})
                    self.client.get("/api/shop/profile", headers={"Authorization": "Bearer bad2"})
                    locked = self.client.get("/api/shop/profile", headers={"Authorization": "Bearer bad3"})
                    self.assertEqual(locked.status_code, 429)
            main._AUTH_FAIL_BUCKETS.clear()

    def test_20_email_branding_welcome_and_firebase_phone_otp(self):
        import schemas

        self.assertEqual(schemas.SubscriptionInvoiceResponse.model_fields["supplier_email"].default, "chhotashop@gmail.com")

        with patch("auth.firebase_auth.verify_id_token", side_effect=self._mock_verify):
            hdr_brand = self._auth_header("uBrandFounder", "chhotashop@gmail.com")
            prof = self.client.get("/api/shop/profile", headers=hdr_brand)
            self.assertEqual(prof.status_code, 200)
            self.assertTrue(prof.json()["is_super_admin"])

            hdr_otp = self._auth_header("uOtpShop", "otpshop@test.com")
            self.client.get("/api/shop/profile", headers=hdr_otp)

            # 1. accept-terms fires send_welcome_email once (idempotent)
            with patch("routers.shop.send_welcome_email", return_value={"sent": True, "reason": "ok"}) as mock_welcome:
                res1 = self.client.post("/api/shop/accept-terms", headers=hdr_otp, json={"terms_version": "2026-12"})
                self.assertEqual(res1.status_code, 200)
                self.assertTrue(res1.json()["welcome_email_sent"])
                self.assertEqual(mock_welcome.call_count, 1)

                res2 = self.client.post("/api/shop/accept-terms", headers=hdr_otp, json={"terms_version": "2026-12"})
                self.assertEqual(res2.status_code, 200)
                self.assertFalse(res2.json()["welcome_email_sent"])
                self.assertEqual(mock_welcome.call_count, 1)

            # 2. verify-phone rejects tokens lacking Firebase phone_number claim (400)
            no_phone = self.client.post("/api/shop/verify-phone", headers=hdr_otp, json={})
            self.assertEqual(no_phone.status_code, 400)

        # 3. verify-phone accepts cryptographically verified Firebase phone_number token claim
        def _mock_with_phone(token):
            if token == "firebase-otp-token":
                return {"uid": "uOtpShop", "email": "otpshop@test.com", "phone_number": "+919876543210"}
            return self._mock_verify(token)

        with patch("auth.firebase_auth.verify_id_token", side_effect=_mock_with_phone):
            ok_phone = self.client.post(
                "/api/shop/verify-phone",
                headers=self._auth_header("uOtpShop", "otpshop@test.com"),
                json={"phone_id_token": "firebase-otp-token"},
            )
            self.assertEqual(ok_phone.status_code, 200)
            self.assertEqual(ok_phone.json()["phone"], "+919876543210")
            self.assertIsNotNone(ok_phone.json()["phone_verified_at"])


if __name__ == "__main__":
    unittest.main()
