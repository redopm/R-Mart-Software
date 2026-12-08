import os
import smtplib
from email.message import EmailMessage


SUPPORT_EMAIL = "chhotashop@gmail.com"


def is_smtp_configured() -> bool:
    return bool(
        os.getenv("SMTP_HOST", "").strip()
        and os.getenv("SMTP_USER", "").strip()
        and os.getenv("SMTP_PASS", "").strip()
    )


def send_email(to_email: str, subject: str, body: str) -> dict:
    """Send transactional email via SMTP when configured; otherwise return clean status without failing."""
    recipient = (to_email or "").strip()
    if not recipient or "@" not in recipient:
        return {"sent": False, "reason": "invalid_recipient"}

    if not is_smtp_configured():
        return {"sent": False, "reason": "smtp_not_configured"}

    host = os.getenv("SMTP_HOST", "").strip()
    port = int(os.getenv("SMTP_PORT", "587"))
    user = os.getenv("SMTP_USER", "").strip()
    password = os.getenv("SMTP_PASS", "").strip()
    sender = os.getenv("SMTP_FROM", user or SUPPORT_EMAIL).strip()

    msg = EmailMessage()
    msg["From"] = f"ChhotaShop POS <{sender}>"
    msg["To"] = recipient
    msg["Subject"] = subject
    msg.set_content(body)

    try:
        with smtplib.SMTP(host, port, timeout=12) as server:
            server.ehlo()
            server.starttls()
            server.login(user, password)
            server.send_message(msg)
        return {"sent": True, "reason": "ok"}
    except Exception as exc:
        return {"sent": False, "reason": str(exc)}


def send_welcome_email(shop) -> dict:
    to_email = getattr(shop, "owner_email", None)
    shop_name = getattr(shop, "name", None) or "Your Shop"
    subject = f"Welcome to ChhotaShop POS! Your 14-Day Free Trial is Active ({shop_name})"
    body = (
        f"Namaste,\n\n"
        f"Welcome to ChhotaShop POS & ERP! Aapki dukan '{shop_name}' ka 14-day full free trial activate ho gaya hai.\n\n"
        f"Quick Setup Checklist:\n"
        f"1. Store GSTIN, UPI QR & Mobile OTP Verification complete karein: https://pos.ikkish.in/business\n"
        f"2. Camera Barcode Auto-Fill se products fast add karein (Name, HSN, GST 2.0 auto-fill)\n"
        f"3. 58mm/80mm Bluetooth Printer pair karke <3 sec checkout + GSTR-1 CA CSV download karein\n\n"
        f"Koi bhi onboarding help chahiye to seedha reply karein: {SUPPORT_EMAIL}\n\n"
        f"Happy Billing!\nTeam ChhotaShop POS (https://pos.ikkish.in)"
    )
    return send_email(to_email, subject, body)


def send_trial_expiry_reminder(shop, days_remaining: int) -> dict:
    to_email = getattr(shop, "owner_email", None)
    shop_name = getattr(shop, "name", None) or "Your Shop"
    if days_remaining <= 0:
        subject = f"ChhotaShop Trial Expired — Renew {shop_name} Now"
        status_line = "Your ChhotaShop free trial / subscription has expired."
    else:
        subject = f"ChhotaShop Reminder: {days_remaining} day(s) left for {shop_name}"
        status_line = f"Only {days_remaining} day(s) remaining in your ChhotaShop plan for {shop_name}."

    body = (
        f"Namaste,\n\n"
        f"{status_line}\n\n"
        f"Renew seamlessly via Razorpay (UPI / Card / NetBanking) at https://pos.ikkish.in/business?tab=subscription "
        f"or reply to {SUPPORT_EMAIL} for onboarding help.\n\n"
        f"Thank you,\nChhotaShop POS & ERP (pos.ikkish.in)"
    )
    return send_email(to_email, subject, body)


def send_payment_receipt_email(shop, payment) -> dict:
    to_email = getattr(shop, "owner_email", None)
    shop_name = getattr(shop, "name", None) or "Your Shop"
    amount_inr = round((getattr(payment, "amount_paise", 0) or 0) / 100.0, 2)
    pay_id = getattr(payment, "razorpay_payment_id", None) or getattr(payment, "razorpay_order_id", "")
    plan_code = getattr(payment, "plan_code", "yearly_pro")
    subject = f"Payment Confirmed (₹{amount_inr:.2f}) — {shop_name} | ChhotaShop POS"
    body = (
        f"Namaste,\n\n"
        f"Thank you! We received ₹{amount_inr:.2f} for {shop_name} ({plan_code}).\n"
        f"Razorpay Ref: {pay_id}\n\n"
        f"You can download your 18% GST Tax Invoice (SAC 998314) anytime inside Settings -> Subscription & Plan.\n\n"
        f"Team ChhotaShop POS ({SUPPORT_EMAIL})"
    )
    return send_email(to_email, subject, body)
