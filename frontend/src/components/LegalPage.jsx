import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, FileText, RefreshCw, Store, Mail } from 'lucide-react';

const DOCS = {
    terms: {
        title: 'Terms of Service',
        badge: 'Legal Agreement',
        updated: 'December 2026',
        intro: 'These Terms of Service ("Terms") govern your access to and use of ChhotaShop POS & ERP (pos.ikkish.in), operated by Ikkish Tech ("we", "our", "us"). By creating a shop account or using our software, you agree to these Terms.',
        sections: [
            {
                heading: '1. Account Eligibility & Multi-Tenant Responsibility',
                body: 'You must provide accurate shop details, phone number, and email address during registration. The shop owner (Admin) is solely responsible for safeguarding login credentials and managing permissions for Cashier and Inventory Manager accounts created under their shop workspace.',
            },
            {
                heading: '2. Subscription Plans, Trials & Add-Ons',
                body: 'Every new shop receives a 14-day free trial with full access. Paid subscriptions (Standard, Professional, Premium) and optional Add-Ons (Additional Users, Registers, or Storage Locations) are billed in Indian Rupees (INR) via Razorpay on an annual or monthly cycle. Active subscription periods extend automatically from your current expiry date upon renewal.',
            },
            {
                heading: '3. GST, Tax & Regulatory Responsibility',
                body: 'ChhotaShop provides GST 2.0 tax slab presets (0%, 5%, 18%, 40%), HSN mapping, and CA-ready GSTR-1 CSV exports to simplify store operations. However, accurate HSN classification, invoice compliance, pharmacy Schedule H/H1 drug dispensing verification, and statutory tax filing remain the sole legal responsibility of the merchant.',
            },
            {
                heading: '4. Acceptable Use & Fair Usage',
                body: 'You agree not to reverse-engineer, probe, scrape, or attempt to access another shop tenant’s isolated database records. Automated abuse or unlawful commercial usage may result in immediate account suspension.',
            },
            {
                heading: '5. Limitation of Liability & Contact',
                body: 'To the maximum extent permitted under Indian law, ChhotaShop is provided on an "as-is" and "as-available" basis. Our total aggregate liability for any claim shall not exceed the subscription fees paid by you in the preceding 12 months. For legal or account inquiries, contact chhotashop@gmail.com.',
            },
        ],
    },
    privacy: {
        title: 'Privacy Policy',
        badge: 'DPDP Act 2023 Compliant',
        updated: 'December 2026',
        intro: 'This Privacy Policy explains how ChhotaShop POS & ERP (pos.ikkish.in) collects, uses, stores, and protects personal and business information in alignment with India’s Digital Personal Data Protection (DPDP) Act, 2023.',
        sections: [
            {
                heading: '1. Data We Collect',
                body: 'When you register or use ChhotaShop, we collect your name, email address, phone number (for onboarding support and account recovery), shop details (name, GSTIN, business type, address), staff account usernames, and operational POS records (inventory, invoices, purchase orders, and customer Khata entries).',
            },
            {
                heading: '2. How We Use Your Data',
                body: 'Your data is used strictly to operate your POS billing counter, isolate tenant data per shop, calculate GST reports, generate thermal/A4 receipts, authenticate Google Sign-In/password sessions, process Razorpay subscriptions, and contact you regarding onboarding or support.',
            },
            {
                heading: '3. Payment Security & Third-Party Services',
                body: 'Online subscription payments are processed securely by Razorpay. We never store your full debit/credit card numbers, CVV, or UPI PINs on our servers. Authentication may optionally use Google OAuth (Firebase Auth) solely to verify your identity.',
            },
            {
                heading: '4. Strict Tenant Isolation & Data Ownership',
                body: 'Your store’s customer list, product catalog, and sales history belong 100% to you. We never sell, rent, or share merchant sales intelligence or customer phone numbers with third-party advertisers or competitors.',
            },
            {
                heading: '5. Data Retention, Export & Deletion Rights',
                body: 'You can export your GSTR-1 sales CSV and invoice records anytime from the dashboard. To request account closure or permanent personal data deletion under the DPDP Act, email chhotashop@gmail.com from your registered owner email address.',
            },
        ],
    },
    refund: {
        title: 'Cancellation & Refund Policy',
        badge: 'Transparent Billing',
        updated: 'December 2026',
        intro: 'We want every retail store, sweet shop, restaurant, and pharmacy to evaluate ChhotaShop with complete confidence before paying.',
        sections: [
            {
                heading: '1. 14-Day Free Evaluation Trial',
                body: 'Every new shop workspace includes a 14-day free trial with no credit card required upfront so you can verify thermal printing, barcode scanning, GST CSV exports, and staff workflows prior to purchasing a plan.',
            },
            {
                heading: '2. 7-Day Full Refund Window',
                body: 'For first-time Annual or Monthly paid subscriptions purchased via Razorpay, you may request a 100% refund within 7 calendar days of the initial transaction date if ChhotaShop does not fit your store requirements.',
            },
            {
                heading: '3. How to Request a Refund or Cancel',
                body: 'Send an email to chhotashop@gmail.com from your registered shop email with your Razorpay Payment ID / Order ID and shop name. Approved refunds are processed back to the original payment source within 5–7 business days via Razorpay.',
            },
            {
                heading: '4. Cancellations After 7 Days & Add-Ons',
                body: 'Subscriptions cancelled after the 7-day refund window remain active until the end of the current paid billing cycle (Annual or Monthly) and are not auto-debited unless you manually renew. Mid-cycle pro-rata refunds for unused months or Add-On seats are not provided after 7 days.',
            },
        ],
    },
};

export default function LegalPage({ type = 'terms' }) {
    const doc = DOCS[type] || DOCS.terms;

    useEffect(() => {
        window.scrollTo(0, 0);
        document.title = `${doc.title} — ChhotaShop POS & ERP`;
    }, [doc.title, type]);

    return (
        <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
            <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200">
                <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
                    <Link to="/" className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm">
                            <Store className="w-5 h-5" />
                        </div>
                        <div>
                            <span className="font-bold text-slate-900 tracking-tight">ChhotaShop</span>
                            <span className="ml-1.5 text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">
                                POS &amp; ERP
                            </span>
                        </div>
                    </Link>

                    <div className="flex items-center gap-3 text-sm">
                        <Link
                            to="/"
                            className="inline-flex items-center gap-1.5 text-slate-600 hover:text-slate-900 font-medium px-3 py-1.5 rounded-lg hover:bg-slate-100 transition"
                        >
                            <ArrowLeft className="w-4 h-4" />
                            Back to Home
                        </Link>
                        <Link
                            to="/login?mode=signup"
                            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 rounded-lg transition shadow-sm"
                        >
                            Start 14-Day Free Trial
                        </Link>
                    </div>
                </div>
            </header>

            <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-10">
                {/* Switcher Tabs */}
                <div className="flex flex-wrap gap-2 mb-6">
                    <Link
                        to="/terms"
                        className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold border transition ${
                            type === 'terms'
                                ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                        }`}
                    >
                        <FileText className="w-4 h-4" />
                        Terms of Service
                    </Link>
                    <Link
                        to="/privacy"
                        className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold border transition ${
                            type === 'privacy'
                                ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                        }`}
                    >
                        <ShieldCheck className="w-4 h-4" />
                        Privacy Policy
                    </Link>
                    <Link
                        to="/refund-policy"
                        className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold border transition ${
                            type === 'refund'
                                ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                        }`}
                    >
                        <RefreshCw className="w-4 h-4" />
                        Refund Policy
                    </Link>
                </div>

                {/* Document Card */}
                <article className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-10 space-y-8">
                    <div className="border-b border-slate-200 pb-6">
                        <span className="inline-block text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 mb-3">
                            {doc.badge}
                        </span>
                        <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">{doc.title}</h1>
                        <p className="text-sm text-slate-500 mt-1.5">Last Updated: {doc.updated} • Applicable to pos.ikkish.in</p>
                        <p className="mt-4 text-slate-700 leading-relaxed">{doc.intro}</p>
                    </div>

                    <div className="space-y-7">
                        {doc.sections.map((section) => (
                            <section key={section.heading} className="space-y-2">
                                <h2 className="text-lg font-bold text-slate-900">{section.heading}</h2>
                                <p className="text-slate-600 leading-relaxed text-[15px]">{section.body}</p>
                            </section>
                        ))}
                    </div>

                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-start gap-3">
                            <Mail className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                            <div>
                                <p className="text-sm font-bold text-slate-900">Need Legal or Billing Clarification?</p>
                                <p className="text-xs text-slate-600 mt-0.5">
                                    Write directly to our support team at{' '}
                                    <a href="mailto:chhotashop@gmail.com" className="text-blue-600 font-semibold hover:underline">
                                        chhotashop@gmail.com
                                    </a>
                                </p>
                            </div>
                        </div>
                        <Link
                            to="/login?mode=signup"
                            className="text-xs font-bold bg-slate-900 hover:bg-black text-white px-4 py-2.5 rounded-lg text-center transition shrink-0"
                        >
                            Create Free Shop Account
                        </Link>
                    </div>
                </article>
            </main>
        </div>
    );
}
