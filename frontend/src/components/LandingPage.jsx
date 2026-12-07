import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
    Store, ArrowRight, CheckCircle2, Camera, Printer, Scale,
    FileSpreadsheet, Shield, WifiOff, BookUser, Split, Vault,
    BarChart3, CalendarClock, Database, Receipt, Sparkles,
    ChevronDown, ChevronUp, Smartphone, Laptop, PackageCheck,
    UtensilsCrossed, ShoppingBag, Users, X, Zap, Lock, Play,
} from 'lucide-react';

const WORKFLOW_STEPS = [
    {
        step: '01',
        title: 'Create Shop in 1 Min',
        desc: 'Enter Shop Name, GSTIN, default GST 2.0 slab & UPI QR. Get a 14-day full-featured free trial with zero card needed.',
        icon: <Store size={20} />,
        color: 'bg-orange-50 text-orange-600 border-orange-200',
    },
    {
        step: '02',
        title: 'Scan & Stock Up',
        desc: 'Point your phone camera or USB scanner at any packet barcode — ChhotaShop auto-fills Name, HSN, GST 2.0%, Brand & SKU.',
        icon: <Camera size={20} />,
        color: 'bg-indigo-50 text-indigo-600 border-indigo-200',
    },
    {
        step: '03',
        title: '3-Second F9 Checkout',
        desc: 'Bill Retail/Wholesale items, auto-read digital weighing scales, split Cash+UPI+Udhaar, or redeem loyalty points offline or online.',
        icon: <Zap size={20} />,
        color: 'bg-emerald-50 text-emerald-600 border-emerald-200',
    },
    {
        step: '04',
        title: 'Thermal Print & GSTR-1',
        desc: 'Print 58/80mm Bluetooth receipts (or Sweet Shop dual counter tokens) and export 1-click CA-ready HSN GSTR-1 CSVs.',
        icon: <FileSpreadsheet size={20} />,
        color: 'bg-amber-50 text-amber-700 border-amber-200',
    },
];

const SHOP_TYPES = [
    {
        icon: <ShoppingBag size={20} />,
        title: 'Kirana & Supermarts',
        desc: 'USB weighing scale sync for loose dal/atta/sugar, 250g/500g quick buttons, and instant MRP barcode billing.',
    },
    {
        icon: <UtensilsCrossed size={20} />,
        title: 'Mithai, Sweet & Bakery',
        desc: '1-click Dual-Part Counter Token Slip: Customer Tax Bill at top + Tear-Off Sweet Counter Stub (#001, #002) at bottom.',
    },
    {
        icon: <PackageCheck size={20} />,
        title: 'Wholesale & Distributors',
        desc: 'Instant F3 Retail/Wholesale toggle, custom tier price lists, inter-state IGST bills, purchase orders & vendor credits.',
    },
    {
        icon: <Sparkles size={20} />,
        title: 'Cosmetics & General Stores',
        desc: 'FIFO batch & 30-day expiry alerts so older stock sells first and near-expiry creams or foods are never wasted.',
    },
    {
        icon: <Users size={20} />,
        title: 'Multi-Counter Staff Shops',
        desc: 'Separate Cashier (cost price hidden) and Inventory Manager logins with Admin-set passwords & full audit logs.',
    },
];

const FEATURES = [
    {
        icon: <FileSpreadsheet size={18} />,
        title: 'GST 2.0 Mixed Billing & GSTR-1',
        desc: 'Built for India’s 0%, 5%, 18%, 40% (+ 3% Bullion) GST slabs on mixed carts, CGST/SGST or IGST & 1-click CA CSV.',
    },
    {
        icon: <Camera size={18} />,
        title: 'Camera Scan & Auto-Fill v2',
        desc: 'Scan EAN/UPC packet barcodes on phone camera or USB scanner to auto-fill HSN, GST 2.0%, Brand, Manufacturer & MRP.',
    },
    {
        icon: <Printer size={18} />,
        title: 'Bluetooth 58/80mm & Token Slip',
        desc: 'Direct Chrome BLE ESC/POS thermal print, RawBT Android fallback, WhatsApp receipt share & Mithai dual-part token slips.',
    },
    {
        icon: <Scale size={18} />,
        title: 'Digital Weighing Scale & Loose Qty',
        desc: 'Connect USB weighing scales via Web Serial or tap 250g/500g/1kg chips for exact decimal weight billing & profit.',
    },
    {
        icon: <Shield size={18} />,
        title: '3-Role Staff RBAC & Passwords',
        desc: 'Admin sets & resets passwords for Cashiers (cost/profit hidden) & Inventory Managers (no cash counter access).',
    },
    {
        icon: <WifiOff size={18} />,
        title: 'Offline-First Installable PWA',
        desc: 'Keep billing smoothly even if internet drops; offline invoices queue safely in IndexedDB and sync once back online.',
    },
    {
        icon: <BookUser size={18} />,
        title: 'Udhaar Khata & WhatsApp',
        desc: 'Track customer pending balances, record partial Khata repayments, and send polite 1-click WhatsApp payment reminders.',
    },
    {
        icon: <Split size={18} />,
        title: 'Split Pay, Store Credit & Loyalty',
        desc: 'Accept Cash + UPI + Udhaar in one bill, return refunds to Store Credit Wallet, and reward customers with Loyalty Points.',
    },
    {
        icon: <Vault size={18} />,
        title: 'Cash Register Shifts (Z-Report)',
        desc: 'Open daily counter shift, count ₹500 to ₹5 note denominations at closing, check variance & print shift Z-Report.',
    },
    {
        icon: <BarChart3 size={18} />,
        title: '16-Report Enterprise Hub',
        desc: 'Profit by item, valuation summary, receivables, vendor payables, tax reports & instant CSV downloads for your CA.',
    },
    {
        icon: <CalendarClock size={18} />,
        title: 'Purchases, Batches & Expiry',
        desc: 'Manage vendor bills, auto-deduct earliest expiring stock via FIFO batches, and catch expiring stock 30 days early.',
    },
    {
        icon: <Database size={18} />,
        title: '1-Click Shop Backup & Archive',
        desc: 'Export complete shop JSON snapshots anytime. Archive old products safely without breaking past GST invoices.',
    },
];

const FAQS = [
    {
        q: 'Kya internet band hone par bhi billing chalti rahegi?',
        a: 'Haan! ChhotaShop ek Offline-First PWA hai. Product catalog cache rehta hai, aur bina internet ke bane bills browser ke IndexedDB me save hokar network aate hi automatic cloud par sync ho jate hain.',
    },
    {
        q: 'Cashier aur Inventory Manager ka login password kaise banta hai?',
        a: 'Shop Admin Settings/Staff RBAC -> Add Cashier / Staff me jakar worker ka Email, Role aur Password khud set (ya 1-click auto-generate) karta hai. Worker wahi Email + Password pos.ikkish.in/login par daal kar turant login kar sakta hai.',
    },
    {
        q: 'Kya ye 58mm aur 80mm Bluetooth thermal printer support karta hai?',
        a: 'Bilkul! Chrome par direct Web Bluetooth ESC/POS printing aur Android phones par RawBT app fallback dono built-in hain — bina kisi extra driver CD ke.',
    },
    {
        q: 'Sweet / Mithai / Bakery shop ke dual-part counter token slip kaise kaam karte hain?',
        a: 'Settings -> Hardware me Counter Token Slip on karte hi har bill par top me Customer Tax Copy aur cut line ke niche ek chhota sequential Token Stub (#001, #002...) print hota hai jo counter wala customer ko item dene ke baad rakh sakta hai.',
    },
    {
        q: 'Kya GST rates latest Indian GST 2.0 (0%, 5%, 18%, 40%) ke hisab se hain?',
        a: 'Haan! Removed 12% aur 28% standard slabs hata kar 0%, 5%, 18%, 40% (+ 3% Bullion) GST 2.0 rules apply kiye gaye hain, aur kisi purane saved item ka rate bhi safely preserve rehta hai.',
    },
];

const LandingPage = () => {
    const [activeTab, setActiveTab] = useState('pos'); // 'pos' | 'token' | 'staff'
    const [openFaq, setOpenFaq] = useState(0);
    const [legalModal, setLegalModal] = useState(null); // 'privacy' | 'terms' | null

    return (
        <div className="min-h-screen bg-white text-gray-900 flex flex-col">
            {/* Sticky Navigation */}
            <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-orange-100">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
                    <Link to="/" className="flex items-center gap-2.5 shrink-0">
                        <div className="w-9 h-9 rounded-xl bg-orange-600 text-white flex items-center justify-center shadow-sm">
                            <Store size={20} />
                        </div>
                        <div className="leading-tight">
                            <span className="font-extrabold text-lg tracking-tight text-gray-900">ChhotaShop</span>
                            <span className="ml-1.5 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-orange-100 text-orange-700">
                                GST 2.0
                            </span>
                        </div>
                    </Link>

                    <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-gray-600">
                        <a href="#how-it-works" className="hover:text-orange-600 transition">How it Works</a>
                        <a href="#industries" className="hover:text-orange-600 transition">Shop Types</a>
                        <a href="#features" className="hover:text-orange-600 transition">Features</a>
                        <a href="#pricing" className="hover:text-orange-600 transition">Pricing</a>
                        <a href="#faq" className="hover:text-orange-600 transition">FAQ</a>
                    </nav>

                    <div className="flex items-center gap-2.5 shrink-0">
                        <Link
                            to="/login"
                            className="px-4 py-2 text-sm font-bold text-gray-700 hover:text-orange-600 rounded-xl hover:bg-orange-50 transition"
                        >
                            Sign In
                        </Link>
                        <Link
                            to="/login?mode=signup"
                            className="px-4 py-2 text-sm font-bold bg-orange-600 hover:bg-orange-700 text-white rounded-xl shadow-sm flex items-center gap-1.5 transition"
                        >
                            Start Free Trial <ArrowRight size={15} />
                        </Link>
                    </div>
                </div>
            </header>

            {/* Hero Section */}
            <section className="relative overflow-hidden bg-gradient-to-b from-orange-50 via-amber-50/40 to-white pt-10 pb-16 lg:pt-14 lg:pb-20 border-b border-orange-100">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
                    <div className="lg:col-span-6 space-y-6">
                        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-orange-200 shadow-xs text-xs font-bold text-orange-700">
                            <Sparkles size={14} className="text-orange-600" />
                            <span>India’s GST 2.0 Ready (0%, 5%, 18%, 40%) Cloud &amp; Offline POS</span>
                        </div>

                        <h1 className="text-3xl sm:text-5xl font-extrabold text-gray-900 tracking-tight leading-[1.12]">
                            Apni Dukaan Ko Banao{' '}
                            <span className="text-orange-600">Smart Supermarket</span> — 5 Minute Me!
                        </h1>

                        <p className="text-base sm:text-lg text-gray-600 leading-relaxed max-w-xl">
                            Superfast barcode billing, <b>58/80mm Bluetooth thermal print</b>, Sweet Shop counter token slips,{' '}
                            <b>Udhaar Khata</b>, Weighing Scale sync aur CA-ready <b>GSTR-1 reports</b> — mobile ya PC par, internet ho ya na ho.
                        </p>

                        <div className="flex flex-wrap items-center gap-3">
                            <Link
                                to="/login?mode=signup"
                                className="px-6 py-3.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-base shadow-lg shadow-orange-200 flex items-center gap-2 transition"
                            >
                                Start 14-Day Free Trial (₹0 Today) <ArrowRight size={18} />
                            </Link>
                            <a
                                href="#how-it-works"
                                className="px-5 py-3.5 rounded-xl bg-white hover:bg-gray-50 border border-gray-200 text-gray-800 font-bold text-sm flex items-center gap-2 transition"
                            >
                                <Play size={15} className="text-orange-600" /> See Working Flow
                            </a>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs font-semibold text-gray-600">
                            <span className="inline-flex items-center gap-1.5"><CheckCircle2 size={14} className="text-emerald-600" /> No Credit Card Needed</span>
                            <span className="inline-flex items-center gap-1.5"><Laptop size={14} className="text-orange-600" /> PC &amp; <Smartphone size={14} className="text-orange-600" /> Mobile PWA</span>
                            <span className="inline-flex items-center gap-1.5"><Lock size={14} className="text-indigo-600" /> Staff Cost-Price Hidden</span>
                        </div>
                    </div>

                    {/* Interactive Product Preview Mockup */}
                    <div className="lg:col-span-6">
                        <div className="bg-white rounded-2xl shadow-2xl border border-orange-200/80 overflow-hidden">
                            {/* Fake Window Chrome + Live Feature Tabs */}
                            <div className="bg-gray-900 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                    <span className="w-2.5 h-2.5 rounded-full bg-red-400" />
                                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                                    <span className="ml-2 text-[11px] font-mono text-gray-300">pos.ikkish.in</span>
                                </div>
                                <div className="flex bg-gray-800 p-0.5 rounded-lg text-[11px] font-bold">
                                    <button
                                        type="button"
                                        onClick={() => setActiveTab('pos')}
                                        className={`px-2.5 py-1 rounded-md transition ${activeTab === 'pos' ? 'bg-orange-600 text-white' : 'text-gray-300 hover:text-white'}`}
                                    >
                                        POS &amp; GST 2.0
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setActiveTab('token')}
                                        className={`px-2.5 py-1 rounded-md transition ${activeTab === 'token' ? 'bg-orange-600 text-white' : 'text-gray-300 hover:text-white'}`}
                                    >
                                        Mithai Token Slip
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setActiveTab('staff')}
                                        className={`px-2.5 py-1 rounded-md transition ${activeTab === 'staff' ? 'bg-orange-600 text-white' : 'text-gray-300 hover:text-white'}`}
                                    >
                                        Barcode &amp; Staff
                                    </button>
                                </div>
                            </div>

                            {/* Tab 1: POS & GST 2.0 Mixed Cart */}
                            {activeTab === 'pos' && (
                                <div className="p-4 sm:p-5 bg-orange-50/40 space-y-3">
                                    <div className="flex items-center justify-between text-xs">
                                        <span className="font-bold text-gray-800 flex items-center gap-1.5">
                                            <Receipt size={15} className="text-orange-600" /> Mixed GST 2.0 Cart (#INV-1048)
                                        </span>
                                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                                            RETAIL • ONLINE SYNCED
                                        </span>
                                    </div>
                                    <div className="bg-white rounded-xl border border-gray-200 divide-y text-xs">
                                        <div className="p-2.5 flex items-center justify-between">
                                            <div>
                                                <p className="font-bold text-gray-800">Lay&apos;s Classic Salted</p>
                                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-orange-50 text-orange-700">HSN 2106 • GST 5%</span>
                                            </div>
                                            <div className="text-right">
                                                <p className="font-bold text-gray-900">₹40.00</p>
                                                <p className="text-[10px] text-gray-500">2 × ₹20</p>
                                            </div>
                                        </div>
                                        <div className="p-2.5 flex items-center justify-between">
                                            <div>
                                                <p className="font-bold text-gray-800">Loose Chakki Atta <span className="text-indigo-600">(0.5 kg)</span></p>
                                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">SCALE SYNC • GST 5%</span>
                                            </div>
                                            <div className="text-right">
                                                <p className="font-bold text-gray-900">₹52.50</p>
                                                <p className="text-[10px] text-gray-500">0.5 kg × ₹105</p>
                                            </div>
                                        </div>
                                        <div className="p-2.5 flex items-center justify-between">
                                            <div>
                                                <p className="font-bold text-gray-800">Surf Excel Quick Wash 1kg</p>
                                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700">HSN 3402 • GST 18%</span>
                                            </div>
                                            <div className="text-right">
                                                <p className="font-bold text-gray-900">₹118.00</p>
                                                <p className="text-[10px] text-gray-500">1 × ₹118</p>
                                            </div>
                                        </div>
                                        <div className="p-2.5 flex items-center justify-between">
                                            <div>
                                                <p className="font-bold text-gray-800">Coca-Cola 750ml</p>
                                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-50 text-purple-700">HSN 2202 • GST 40%</span>
                                            </div>
                                            <div className="text-right">
                                                <p className="font-bold text-gray-900">₹70.00</p>
                                                <p className="text-[10px] text-gray-500">1 × ₹70</p>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-[11px] text-amber-900 flex flex-wrap justify-between gap-2">
                                        <span>Incl. CGST + SGST Breakup:</span>
                                        <span className="font-mono font-bold">5%: ₹4.40 • 18%: ₹18.00 • 40%: ₹20.00</span>
                                    </div>
                                    <div className="flex items-center justify-between bg-gray-900 text-white rounded-xl px-4 py-3">
                                        <div>
                                            <p className="text-[10px] uppercase text-gray-400 font-bold">Grand Total</p>
                                            <p className="text-xl font-extrabold">₹280.50</p>
                                        </div>
                                        <div className="flex items-center gap-2 text-xs font-bold">
                                            <span className="px-2.5 py-1.5 rounded-lg bg-gray-800 text-gray-200">UPI / Udhaar</span>
                                            <span className="px-3 py-1.5 rounded-lg bg-orange-600 text-white">F9 Print Bill</span>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Tab 2: Dual-Part Sweet Shop Token Slip */}
                            {activeTab === 'token' && (
                                <div className="p-5 bg-gray-100 flex justify-center">
                                    <div className="w-full max-w-xs bg-white border border-gray-300 rounded-lg shadow-md p-4 font-mono text-[11px] text-gray-800 space-y-2">
                                        <div className="text-center border-b border-dashed border-gray-300 pb-2">
                                            <p className="font-bold text-xs">BIKANER MITHAI BHANDAR</p>
                                            <p className="text-[10px] text-gray-500">CUSTOMER COPY • BILL #INV-412</p>
                                            <p className="mt-1 inline-block px-2 py-0.5 bg-orange-100 text-orange-800 font-bold rounded">
                                                TOKEN NO: #042
                                            </p>
                                        </div>
                                        <div className="space-y-1 border-b border-dashed border-gray-300 pb-2">
                                            <div className="flex justify-between"><span>Kaju Katli 0.5kg (5%)</span><span>₹450.00</span></div>
                                            <div className="flex justify-between"><span>Motichoor Ladoo 1kg</span><span>₹380.00</span></div>
                                            <div className="flex justify-between font-bold pt-1"><span>TOTAL PAID (UPI)</span><span>₹830.00</span></div>
                                        </div>
                                        <div className="text-center text-[10px] text-orange-600 font-bold tracking-wider py-0.5">
                                            ✂ - - - - TEAR HERE / CUT - - - -
                                        </div>
                                        <div className="bg-orange-50 border border-orange-200 rounded p-2.5 space-y-1">
                                            <p className="text-center font-bold text-xs">SWEET COUNTER DELIVERY</p>
                                            <p className="text-center text-base font-extrabold text-orange-700">TOKEN: #042</p>
                                            <p className="text-[10px] text-gray-600 text-center">Bill #INV-412 • 09:20 PM</p>
                                            <div className="border-t border-orange-200 pt-1 text-[10px] space-y-0.5">
                                                <div className="flex justify-between font-bold"><span>Kaju Katli</span><span>0.5 kg</span></div>
                                                <div className="flex justify-between font-bold"><span>Motichoor Ladoo</span><span>1 kg</span></div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Tab 3: Camera Auto-Fill & 3-Role Staff */}
                            {activeTab === 'staff' && (
                                <div className="p-4 sm:p-5 bg-slate-50 space-y-3.5 text-xs">
                                    <div className="bg-white rounded-xl border border-indigo-200 p-3.5 space-y-2">
                                        <div className="flex items-center justify-between">
                                            <span className="font-bold text-indigo-700 flex items-center gap-1.5">
                                                <Camera size={15} /> Barcode Scanned: 8901491101837
                                            </span>
                                            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 font-bold text-[10px]">AUTO-FILLED</span>
                                        </div>
                                        <div className="grid grid-cols-2 gap-2 text-[11px]">
                                            <div className="bg-gray-50 p-2 rounded"><b>Product:</b> Lay&apos;s Classic Salted</div>
                                            <div className="bg-gray-50 p-2 rounded"><b>Manufacturer:</b> PepsiCo India</div>
                                            <div className="bg-gray-50 p-2 rounded"><b>HSN / GST 2.0:</b> 2106 • 5%</div>
                                            <div className="bg-gray-50 p-2 rounded"><b>SKU / MRP:</b> LAY-1837 • ₹20</div>
                                        </div>
                                    </div>

                                    <div className="bg-white rounded-xl border border-gray-200 p-3.5 space-y-2">
                                        <p className="font-bold text-gray-800 flex items-center gap-1.5">
                                            <Shield size={15} className="text-orange-600" /> 1 Shop, 3 Isolated Logins (Admin Sets Password)
                                        </p>
                                        <div className="grid grid-cols-3 gap-2 text-[11px]">
                                            <div className="p-2 rounded-lg bg-purple-50 border border-purple-200">
                                                <p className="font-bold text-purple-800">Admin</p>
                                                <p className="text-gray-600 mt-0.5">Profit, GSTR-1, Settings &amp; Staff Passwords</p>
                                            </div>
                                            <div className="p-2 rounded-lg bg-blue-50 border border-blue-200">
                                                <p className="font-bold text-blue-800">Cashier</p>
                                                <p className="text-gray-600 mt-0.5">POS &amp; Khata only (Cost Price Hidden!)</p>
                                            </div>
                                            <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200">
                                                <p className="font-bold text-emerald-800">Inventory</p>
                                                <p className="text-gray-600 mt-0.5">Stock, Barcode &amp; Vendor Bills only</p>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </section>

            {/* 4-Step Working Flow */}
            <section id="how-it-works" className="py-16 bg-white">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="text-center max-w-2xl mx-auto mb-12">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-orange-600">Simple Working Flow</span>
                        <h2 className="text-2xl sm:text-3xl font-extrabold text-gray-900 mt-1">
                            Dukaan Setup Se Lekar CA GST Return Tak — 4 Aasan Steps
                        </h2>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                        {WORKFLOW_STEPS.map((s) => (
                            <div key={s.step} className="relative bg-white border border-gray-200 rounded-2xl p-6 shadow-xs hover:shadow-md transition">
                                <div className="flex items-center justify-between mb-4">
                                    <div className={`w-11 h-11 rounded-xl border flex items-center justify-center ${s.color}`}>
                                        {s.icon}
                                    </div>
                                    <span className="text-2xl font-black text-gray-200">{s.step}</span>
                                </div>
                                <h3 className="text-base font-bold text-gray-900 mb-2">{s.title}</h3>
                                <p className="text-sm text-gray-600 leading-relaxed">{s.desc}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Built for Every Indian Shop */}
            <section id="industries" className="py-16 bg-gray-50 border-y border-gray-100">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="text-center max-w-2xl mx-auto mb-10">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-orange-600">Har Dukaan Ke Liye Ready</span>
                        <h2 className="text-2xl sm:text-3xl font-extrabold text-gray-900 mt-1">
                            Kirana Ho Ya Mithai Counter — Sab Kuch Ek Hi App Me
                        </h2>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                        {SHOP_TYPES.map((shop) => (
                            <div key={shop.title} className="bg-white border border-gray-200 rounded-2xl p-5 hover:border-orange-300 transition">
                                <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center mb-3">
                                    {shop.icon}
                                </div>
                                <h3 className="font-bold text-sm text-gray-900 mb-1.5">{shop.title}</h3>
                                <p className="text-xs text-gray-600 leading-relaxed">{shop.desc}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Enterprise 12-Feature Grid */}
            <section id="features" className="py-16 bg-white">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="text-center max-w-2xl mx-auto mb-12">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-orange-600">Enterprise POS &amp; ERP</span>
                        <h2 className="text-2xl sm:text-3xl font-extrabold text-gray-900 mt-1">
                            Wahi Power Jo Bade Supermarkets Use Karte Hain
                        </h2>
                        <p className="text-sm text-gray-600 mt-2">
                            Built for speed at the billing counter and full control for the shop owner.
                        </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                        {FEATURES.map((f) => (
                            <div key={f.title} className="p-5 rounded-2xl border border-gray-200 bg-white hover:border-orange-300 hover:shadow-sm transition flex gap-3.5">
                                <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
                                    {f.icon}
                                </div>
                                <div>
                                    <h3 className="font-bold text-sm text-gray-900">{f.title}</h3>
                                    <p className="text-xs text-gray-600 mt-1 leading-relaxed">{f.desc}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Transparent Pricing */}
            <section id="pricing" className="py-16 bg-orange-50/50 border-y border-orange-100">
                <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="text-center max-w-xl mx-auto mb-10">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-orange-600">Seedha &amp; Sasta Plan</span>
                        <h2 className="text-2xl sm:text-3xl font-extrabold text-gray-900 mt-1">
                            Pehle 14 Din Bilkul Free Chalakar Dekho
                        </h2>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="bg-white rounded-2xl border border-gray-200 p-7 flex flex-col justify-between shadow-xs">
                            <div>
                                <span className="text-xs font-bold uppercase px-2.5 py-1 rounded-full bg-gray-100 text-gray-700">Starter Trial</span>
                                <div className="mt-4 flex items-baseline gap-2">
                                    <span className="text-4xl font-black text-gray-900">₹0</span>
                                    <span className="text-sm text-gray-500 font-semibold">/ 14 Days</span>
                                </div>
                                <p className="text-sm text-gray-600 mt-2">Bina credit card ke poora POS, GST 2.0 billing aur Bluetooth print test karo.</p>
                                <ul className="mt-5 space-y-2.5 text-sm text-gray-700">
                                    <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-emerald-600" /> Unlimited Bills &amp; Items for 14 Days</li>
                                    <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-emerald-600" /> Camera Barcode Auto-Fill v2</li>
                                    <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-emerald-600" /> Cashier &amp; Inventory Manager Accounts</li>
                                    <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-emerald-600" /> Offline PWA + Cloud Sync</li>
                                </ul>
                            </div>
                            <Link
                                to="/login?mode=signup"
                                className="mt-7 w-full py-3 rounded-xl border-2 border-orange-600 text-orange-600 hover:bg-orange-50 font-bold text-sm text-center transition"
                            >
                                Create Free Shop Account
                            </Link>
                        </div>

                        <div className="bg-gray-900 text-white rounded-2xl border-2 border-orange-500 p-7 flex flex-col justify-between shadow-xl relative">
                            <div>
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold uppercase px-2.5 py-1 rounded-full bg-orange-600 text-white">ChhotaShop Pro</span>
                                    <span className="text-xs font-bold text-amber-300">~₹250 / month</span>
                                </div>
                                <div className="mt-4 flex items-baseline gap-2">
                                    <span className="text-4xl font-black">₹2,999</span>
                                    <span className="text-sm text-gray-300 font-semibold">/ Year (All Features)</span>
                                </div>
                                <p className="text-sm text-gray-300 mt-2">Ek saal ka poora Dukaan ERP — koi hidden counter fee ya per-bill charge nahi.</p>
                                <ul className="mt-5 space-y-2.5 text-sm text-gray-200">
                                    <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-orange-400" /> Unlimited GST 2.0 Invoices &amp; HSN CSV</li>
                                    <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-orange-400" /> Unlimited Staff Logins &amp; Audit Trail</li>
                                    <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-orange-400" /> Daily Automated Cloud Backups</li>
                                    <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-orange-400" /> Sweet Shop Dual Token Slip &amp; Z-Reports</li>
                                </ul>
                            </div>
                            <Link
                                to="/login?mode=signup"
                                className="mt-7 w-full py-3.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-sm text-center shadow-lg transition flex items-center justify-center gap-2"
                            >
                                Start 14-Day Free Trial Now <ArrowRight size={16} />
                            </Link>
                        </div>
                    </div>
                </div>
            </section>

            {/* FAQ Section */}
            <section id="faq" className="py-16 bg-white">
                <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="text-center mb-10">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-orange-600">Sawalon Ke Jawab</span>
                        <h2 className="text-2xl sm:text-3xl font-extrabold text-gray-900 mt-1">Frequently Asked Questions</h2>
                    </div>
                    <div className="space-y-3">
                        {FAQS.map((item, idx) => {
                            const isOpen = openFaq === idx;
                            return (
                                <div key={item.q} className="border border-gray-200 rounded-xl overflow-hidden">
                                    <button
                                        type="button"
                                        onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                                        className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 bg-white hover:bg-gray-50 font-bold text-sm text-gray-900"
                                    >
                                        <span>{item.q}</span>
                                        {isOpen ? <ChevronUp size={18} className="text-orange-600 shrink-0" /> : <ChevronDown size={18} className="text-gray-400 shrink-0" />}
                                    </button>
                                    {isOpen && (
                                        <div className="px-5 pb-4 text-sm text-gray-600 leading-relaxed bg-gray-50/50 border-t border-gray-100 pt-3">
                                            {item.a}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            </section>

            {/* Final CTA Banner */}
            <section className="py-12 bg-gradient-to-r from-orange-600 to-amber-600 text-white">
                <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-6 text-center md:text-left">
                    <div>
                        <h2 className="text-2xl sm:text-3xl font-extrabold">Aaj Hi Apni Dukaan Online &amp; Smart Banao</h2>
                        <p className="text-orange-100 text-sm mt-1">
                            60 seconds me account banao, mobile camera se barcode scan karo aur pehla GST bill nikalo.
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-3 shrink-0">
                        <Link
                            to="/login?mode=signup"
                            className="px-6 py-3 bg-white text-orange-700 hover:bg-orange-50 font-extrabold text-sm rounded-xl shadow-md transition"
                        >
                            Create Free Shop
                        </Link>
                        <Link
                            to="/login"
                            className="px-5 py-3 bg-orange-700/60 hover:bg-orange-700 border border-orange-300/40 text-white font-bold text-sm rounded-xl transition"
                        >
                            Staff / Shop Login
                        </Link>
                    </div>
                </div>
            </section>

            {/* Complete Enterprise Footer */}
            <footer className="bg-gray-950 text-gray-300 pt-14 pb-8 mt-auto">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 pb-10 border-b border-gray-800">
                        <div>
                            <div className="flex items-center gap-2 text-white font-extrabold text-lg">
                                <span className="w-8 h-8 rounded-lg bg-orange-600 flex items-center justify-center">
                                    <Store size={18} />
                                </span>
                                ChhotaShop POS
                            </div>
                            <p className="text-xs text-gray-400 mt-3 leading-relaxed">
                                Made for Indian Kirana, Sweet Shops, General Stores &amp; Wholesale Counters. Built for speed, GST 2.0 compliance, and zero-headache staff control.
                            </p>
                        </div>

                        <div>
                            <h4 className="text-white font-bold text-sm mb-3">Product</h4>
                            <ul className="space-y-2 text-xs text-gray-400">
                                <li><a href="#how-it-works" className="hover:text-orange-400">How It Works</a></li>
                                <li><a href="#industries" className="hover:text-orange-400">Shop Categories</a></li>
                                <li><a href="#features" className="hover:text-orange-400">All 12 Features</a></li>
                                <li><a href="#pricing" className="hover:text-orange-400">₹2,999/Yr Pricing</a></li>
                                <li><a href="#faq" className="hover:text-orange-400">FAQ</a></li>
                            </ul>
                        </div>

                        <div>
                            <h4 className="text-white font-bold text-sm mb-3">Key Capabilities</h4>
                            <ul className="space-y-2 text-xs text-gray-400">
                                <li>GST 2.0 (0%, 5%, 18%, 40%) &amp; GSTR-1</li>
                                <li>58mm/80mm Bluetooth &amp; RawBT Print</li>
                                <li>Sweet Shop Dual Counter Token Slip</li>
                                <li>Admin-Managed Staff Passwords</li>
                                <li>Offline Billing &amp; Daily Backups</li>
                            </ul>
                        </div>

                        <div>
                            <h4 className="text-white font-bold text-sm mb-3">Account &amp; Support</h4>
                            <ul className="space-y-2 text-xs text-gray-400">
                                <li><Link to="/login" className="hover:text-orange-400">Shop / Staff Login</Link></li>
                                <li><Link to="/login?mode=signup" className="hover:text-orange-400">Create New Shop (Free Trial)</Link></li>
                                <li><a href="mailto:support@ikkish.in" className="hover:text-orange-400">support@ikkish.in</a></li>
                                <li><a href="https://tools.ikkish.in" target="_blank" rel="noreferrer" className="hover:text-orange-400">Ikkish Business Tools</a></li>
                                <li className="flex gap-3 pt-1">
                                    <button type="button" onClick={() => setLegalModal('privacy')} className="hover:text-white underline">Privacy Policy</button>
                                    <button type="button" onClick={() => setLegalModal('terms')} className="hover:text-white underline">Terms</button>
                                </li>
                            </ul>
                        </div>
                    </div>

                    <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-500">
                        <p>© {new Date().getFullYear()} ChhotaShop POS by Ikkish (`pos.ikkish.in`). All rights reserved.</p>
                        <p>GST 2.0 Compliant • Offline PWA • Multi-Tenant Cloud Security</p>
                    </div>
                </div>
            </footer>

            {/* Legal Info Modal (Privacy / Terms) */}
            {legalModal && (
                <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-3">
                        <div className="flex items-center justify-between border-b pb-3">
                            <h3 className="font-bold text-lg text-gray-900">
                                {legalModal === 'privacy' ? 'Privacy Policy — ChhotaShop POS' : 'Terms of Service — ChhotaShop POS'}
                            </h3>
                            <button type="button" onClick={() => setLegalModal(null)} className="text-gray-500 hover:text-gray-800">
                                <X size={20} />
                            </button>
                        </div>
                        {legalModal === 'privacy' ? (
                            <p className="text-sm text-gray-600 leading-relaxed">
                                Each shop&apos;s inventory, invoices, customer Khata, and sales reports remain strictly isolated to that shop tenant. Authentication is secured via Google Firebase Auth, encrypted over HTTPS, and never shares or sells customer or store data with third parties. You can download a complete JSON backup of your shop data anytime inside Settings.
                            </p>
                        ) : (
                            <p className="text-sm text-gray-600 leading-relaxed">
                                New shops receive a 14-day free trial (`₹0`) followed by an optional ₹2,999/year Pro subscription. Offline bills saved locally in your browser sync automatically when reconnected. Please verify applicable HSN/GST rates with your Chartered Accountant before filing statutory GSTR-1 returns.
                            </p>
                        )}
                        <div className="pt-2 text-right">
                            <button
                                type="button"
                                onClick={() => setLegalModal(null)}
                                className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-sm font-bold"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default LandingPage;
