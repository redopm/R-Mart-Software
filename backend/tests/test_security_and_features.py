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


if __name__ == "__main__":
    unittest.main()
