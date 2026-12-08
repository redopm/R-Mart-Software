import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
    Store, ArrowRight, CheckCircle2, XCircle, Camera, Printer, Scale,
    FileSpreadsheet, Shield, WifiOff, BookUser, Split, Vault,
    BarChart3, CalendarClock, Database, Receipt, Sparkles,
    ChevronDown, ChevronUp, Smartphone, Laptop, PackageCheck,
    UtensilsCrossed, ShoppingBag, Users, X, Zap, Lock, Plus,
    Minus, Menu, Scissors, ScanBarcode, KeyRound, MessageCircle, Check,
    ChefHat, Pill, Stethoscope,
} from 'lucide-react';
import { PLANS, ADDONS } from '../utils/plans';

const DEMO_PRODUCTS = [
    { id: 'lays', name: "Lay's Classic", sub: 'Salted 50g • HSN 2106', price: 20, gst: 5, badge: 'bg-orange-100 text-orange-700', category: 'Snacks' },
    { id: 'surf', name: 'Surf Excel 1kg', sub: 'Quick Wash • HSN 3402', price: 118, gst: 18, badge: 'bg-blue-100 text-blue-700', category: 'Home Care' },
    { id: 'coke', name: 'Coca-Cola 750ml', sub: 'Aerated • HSN 2202', price: 70, gst: 40, badge: 'bg-purple-100 text-purple-700', category: 'Drinks' },
    { id: 'kaju', name: 'Kaju Katli 500g', sub: 'Mithai Box • HSN 2106', price: 450, gst: 5, badge: 'bg-amber-100 text-amber-800', category: 'Mithai' },
    { id: 'salt', name: 'Tata Salt 1kg', sub: 'Iodized • HSN 2501', price: 28, gst: 0, badge: 'bg-emerald-100 text-emerald-700', category: 'Staples' },
    { id: 'butter', name: 'Amul Butter 100g', sub: 'Pasteurised • HSN 0405', price: 60, gst: 5, badge: 'bg-yellow-100 text-yellow-800', category: 'Dairy' },
];

const METRICS = [
    { value: '< 3 Sec', label: 'F9 Counter Checkout', sub: 'Cash, UPI QR, Split & Udhaar' },
    { value: 'GST 2.0', label: '0%, 5%, 18%, 40% Ready', sub: 'Mixed carts + CA HSN CSV' },
    { value: '100%', label: 'Offline-First PWA', sub: 'Bills sync when net returns' },
    { value: '₹249/mo', label: 'Standard Annual Plan', sub: '14-Day Free Trial • Modular Add-Ons' },
];

const COMPARE_ROWS = [
    { feature: 'India GST 2.0 Auto-Fill (0%, 5%, 18%, 40%)', paper: 'Manual Guesswork', old: 'Hardcoded Old 12%/28%', cs: 'Built-In HSN + GST 2.0' },
    { feature: 'Mobile + Laptop Real-Time Sync', paper: 'Shop Register Only', old: 'Single Windows PC Lock', cs: 'Any Phone, Tablet or PC' },
    { feature: 'Works Without Internet + Auto Sync', paper: 'Yes (Paper Only)', old: 'No Cloud Backup', cs: 'Offline PWA + Cloud Sync' },
    { feature: 'Sweet Shop Dual-Part Counter Token Slip', paper: 'Handwritten Slips', old: 'Missing / Paid Add-on', cs: '1-Click Thermal Token Stub' },
    { feature: 'Staff Passwords + Hidden Cashier Cost Price', paper: 'Zero Privacy', old: 'Everyone Sees Profit', cs: 'Admin-Managed 3-Role RBAC' },
    { feature: '58mm / 80mm Bluetooth & Android RawBT Print', paper: 'None', old: 'Costly USB Cable Drivers', cs: 'Direct Wireless BLE + RawBT' },
    { feature: 'Transparent Multi-Tier Plans & Add-Ons', paper: 'Hidden Revenue Leaks', old: '₹12,000–₹25,000 AMC', cs: 'Starts ₹249/mo • 14-Day Free Trial' },
];

const FAQS = [
    {
        q: 'Kya internet band hone par bhi dukan ki billing chalti rahegi?',
        a: 'Haan! ChhotaShop ek Offline-First PWA app hai. Aapke products browser me cached rehte hain aur bina internet ke bane bills IndexedDB me save hokar network wapas aate hi automatic cloud par sync ho jate hain.',
    },
    {
        q: 'Cashier aur Inventory Manager ka password Admin kaise banayega?',
        a: 'Admin Staff RBAC -> Add Cashier / Staff me worker ka Email, Role aur Password khud set (ya 1-click Auto-Generate) karta hai aur WhatsApp se share kar deta hai. Worker wahi Email + Password pos.ikkish.in/login par daal kar turant login kar sakta hai.',
    },
    {
        q: 'Kya 58mm aur 80mm Bluetooth thermal printer bina driver ke chalega?',
        a: 'Bilkul! Chrome/Edge browser par direct Web Bluetooth ESC/POS printing aur Android phones ke liye RawBT fallback dono built-in hain — koi extra PC software install nahi karna padta.',
    },
    {
        q: 'Sweet / Mithai / Bakery counter par dual-part token slip kaise nikalta hai?',
        a: 'Settings -> Hardware me Counter Token Slip ON karte hi har bill par upar Customer Copy aur "TEAR HERE" cut line ke niche ek chhota sequential Token Stub (#042, #043...) print hota hai jo counter wala customer ko item dekar rakh leta hai.',
    },
    {
        q: 'Kya purane GST 12% / 28% wale items ab bhi edit ho sakte hain?',
        a: 'Haan. Humne GST 2.0 ke active 0%, 5%, 18%, 40% (+ 3% Bullion) slabs set kiye hain, saath hi purane saved items ke liye safe Legacy fallback rakha hai taaki purani entries kabhi corrupt na hon.',
    },
];

const LandingPage = () => {
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    // Interactive Hero POS Demo Cart
    const [demoQty, setDemoQty] = useState({ lays: 2, surf: 1, coke: 1 });
    const [demoToast, setDemoToast] = useState('');

    // Dual-Vertical Switcher ('retail' | 'sweet')
    const [vertical, setVertical] = useState('retail');
    const [scaleWeight, setScaleWeight] = useState(0.5);
    const [tokenNum, setTokenNum] = useState(42);

    // FAQ & Pricing Cycle
    const [openFaq, setOpenFaq] = useState(0);
    const [billingCycle, setBillingCycle] = useState('annual');

    const addDemoItem = (id) => {
        setDemoQty((prev) => ({ ...prev, [id]: (prev[id] || 0) + 1 }));
    };

    const adjustDemoItem = (id, delta) => {
        setDemoQty((prev) => {
            const next = (prev[id] || 0) + delta;
            if (next <= 0) {
                const copy = { ...prev };
                delete copy[id];
                return copy;
            }
            return { ...prev, [id]: next };
        });
    };

    const demoSummary = useMemo(() => {
        const items = DEMO_PRODUCTS.filter((p) => (demoQty[p.id] || 0) > 0).map((p) => {
            const qty = demoQty[p.id];
            const lineTotal = p.price * qty;
            const tax = p.gst > 0 ? lineTotal - lineTotal / (1 + p.gst / 100) : 0;
            return { ...p, qty, lineTotal, tax };
        });
        const total = items.reduce((s, it) => s + it.lineTotal, 0);
        const totalTax = items.reduce((s, it) => s + it.tax, 0);
        return { items, total, totalTax };
    }, [demoQty]);

    const triggerDemoCheckout = () => {
        if (demoSummary.items.length === 0) return;
        setDemoToast(`Printed ₹${demoSummary.total.toFixed(2)} GST 2.0 Bill on 58mm BT!`);
        setTimeout(() => setDemoToast(''), 2800);
    };

    return (
        <div className="min-h-screen bg-white text-gray-900 flex flex-col">
            {/* 1. Obsidian Announcement Ribbon */}
            <div className="bg-[#090F1E] text-white text-xs py-2 px-4 border-b border-white/10">
                <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center">
                    <span className="px-2 py-0.5 rounded-full bg-orange-600 text-[10px] font-extrabold uppercase tracking-wider">
                        GST 2.0 Ready
                    </span>
                    <span className="text-slate-200 font-medium">
                        Updated for 0%, 5%, 18%, 40% GST Slabs + Sweet Shop Dual Counter Token Slip + Staff Password Control
                    </span>
                    <Link to="/login?mode=signup" className="text-orange-400 hover:text-orange-300 font-bold inline-flex items-center gap-1">
                        Start 14-Day Free Trial <ArrowRight size={12} />
                    </Link>
                </div>
            </div>

            {/* 2. Enterprise Sticky Navbar */}
            <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
                    <Link to="/" className="flex items-center gap-2.5 shrink-0">
                        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 text-white flex items-center justify-center shadow-sm">
                            <Store size={20} />
                        </div>
                        <div className="flex items-baseline gap-1.5">
                            <span className="font-extrabold text-xl tracking-tight text-slate-900">ChhotaShop</span>
                            <span className="text-[11px] font-bold text-slate-400">POS</span>
                        </div>
                    </Link>

                    <nav className="hidden lg:flex items-center gap-7 text-sm font-semibold text-slate-600">
                        <a href="#solutions" className="hover:text-orange-600 transition">Solutions</a>
                        <a href="#features" className="hover:text-orange-600 transition">Features</a>
                        <a href="#hardware" className="hover:text-orange-600 transition">Hardware</a>
                        <a href="#compare" className="hover:text-orange-600 transition">Compare</a>
                        <a href="#pricing" className="hover:text-orange-600 transition">Pricing</a>
                        <a href="#faq" className="hover:text-orange-600 transition">FAQ</a>
                    </nav>

                    <div className="hidden sm:flex items-center gap-3 shrink-0">
                        <Link
                            to="/login"
                            className="px-4 py-2 text-sm font-bold text-slate-700 hover:text-orange-600 rounded-xl hover:bg-orange-50 transition"
                        >
                            Sign In
                        </Link>
                        <Link
                            to="/login?mode=signup"
                            className="px-5 py-2.5 text-sm font-bold bg-orange-600 hover:bg-orange-700 text-white rounded-full shadow-md shadow-orange-600/20 inline-flex items-center gap-1.5 transition"
                        >
                            Get Started Free <ArrowRight size={15} />
                        </Link>
                    </div>

                    <button
                        type="button"
                        onClick={() => setMobileMenuOpen((v) => !v)}
                        className="lg:hidden p-2 rounded-lg text-slate-700 hover:bg-slate-100"
                        aria-label="Toggle Menu"
                    >
                        {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
                    </button>
                </div>

                {mobileMenuOpen && (
                    <div className="lg:hidden border-t border-slate-100 bg-white px-4 py-4 space-y-3 text-sm font-semibold text-slate-700 shadow-lg">
                        <a href="#solutions" onClick={() => setMobileMenuOpen(false)} className="block py-1.5">Solutions (Retail &amp; Mithai)</a>
                        <a href="#features" onClick={() => setMobileMenuOpen(false)} className="block py-1.5">Features</a>
                        <a href="#hardware" onClick={() => setMobileMenuOpen(false)} className="block py-1.5">Hardware</a>
                        <a href="#compare" onClick={() => setMobileMenuOpen(false)} className="block py-1.5">Compare</a>
                        <a href="#pricing" onClick={() => setMobileMenuOpen(false)} className="block py-1.5">Pricing (From ₹249/mo)</a>
                        <a href="#faq" onClick={() => setMobileMenuOpen(false)} className="block py-1.5">FAQ</a>
                        <div className="pt-2 flex gap-2 border-t border-slate-100">
                            <Link to="/login" className="flex-1 py-2.5 text-center border border-slate-200 rounded-xl font-bold">
                                Sign In
                            </Link>
                            <Link to="/login?mode=signup" className="flex-1 py-2.5 text-center bg-orange-600 text-white rounded-xl font-bold">
                                Start Free Trial
                            </Link>
                        </div>
                    </div>
                )}
            </header>

            {/* 3. Monumental Zoho-Style Hero + Live Interactive POS Frame */}
            <section className="relative overflow-hidden bg-gradient-to-b from-[#FFFBF5] via-white to-white pt-12 pb-20 lg:pt-16 lg:pb-24">
                <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[760px] h-[360px] bg-orange-200/35 blur-3xl rounded-full pointer-events-none" />

                <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="max-w-4xl mx-auto text-center space-y-6">
                        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-orange-200 shadow-xs text-xs font-bold text-orange-700">
                            <Sparkles size={14} className="text-orange-600" />
                            <span>Built for Indian Kirana, Mithai Counters, Retail &amp; Wholesale</span>
                        </div>

                        <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold text-slate-950 tracking-tight leading-[1.08]">
                            The Modern Point of Sale for{' '}
                            <span className="bg-gradient-to-r from-orange-600 to-amber-600 bg-clip-text text-transparent">
                                Every Indian Shop.
                            </span>
                        </h1>

                        <p className="text-base sm:text-xl text-slate-600 leading-relaxed max-w-2xl mx-auto font-medium">
                            Apni dukaan ko 5 minute me smart banao — <b>3-second F9 billing</b>, camera barcode GST 2.0 auto-fill,{' '}
                            <b>58/80mm Bluetooth thermal print</b>, Sweet Shop token slips, Udhaar Khata aur offline auto-sync.
                        </p>

                        <div className="flex flex-wrap items-center justify-center gap-3.5 pt-2">
                            <Link
                                to="/login?mode=signup"
                                className="px-7 py-4 rounded-full bg-orange-600 hover:bg-orange-700 text-white font-bold text-base shadow-xl shadow-orange-600/25 inline-flex items-center gap-2 transition"
                            >
                                Start 14-Day Free Trial (₹0 Today) <ArrowRight size={18} />
                            </Link>
                            <a
                                href="#live-demo"
                                className="px-6 py-4 rounded-full bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 font-bold text-sm inline-flex items-center gap-2 shadow-xs transition"
                            >
                                Try Live Billing Counter Below
                            </a>
                        </div>

                        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 pt-2 text-xs font-semibold text-slate-500">
                            <span className="inline-flex items-center gap-1.5"><CheckCircle2 size={14} className="text-emerald-600" /> No Credit Card Needed</span>
                            <span className="inline-flex items-center gap-1.5"><CheckCircle2 size={14} className="text-emerald-600" /> Works Offline (PWA)</span>
                            <span className="inline-flex items-center gap-1.5"><CheckCircle2 size={14} className="text-emerald-600" /> 58/80mm Bluetooth &amp; RawBT</span>
                            <span className="inline-flex items-center gap-1.5"><CheckCircle2 size={14} className="text-emerald-600" /> Cost Price Hidden for Cashiers</span>
                        </div>
                    </div>

                    {/* Interactive Desktop POS Simulator Frame */}
                    <div id="live-demo" className="mt-12 lg:mt-14 relative max-w-6xl mx-auto">
                        <div className="rounded-3xl bg-[#0B1222] p-2 sm:p-3 shadow-2xl shadow-slate-900/20 border border-slate-800">
                            {/* Top Browser Chrome */}
                            <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-white/10">
                                <div className="flex items-center gap-2">
                                    <span className="w-3 h-3 rounded-full bg-rose-500/90" />
                                    <span className="w-3 h-3 rounded-full bg-amber-400/90" />
                                    <span className="w-3 h-3 rounded-full bg-emerald-500/90" />
                                    <span className="ml-2 px-2.5 py-0.5 rounded-md bg-white/10 text-[11px] font-mono text-slate-300">
                                        https://pos.ikkish.in — Live Interactive Counter Preview
                                    </span>
                                </div>
                                <div className="flex items-center gap-2 text-[11px] font-bold">
                                    <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                        ● Bluetooth 58mm Ready
                                    </span>
                                    <span className="hidden sm:inline-flex px-2.5 py-1 rounded-full bg-orange-500/15 text-orange-300 border border-orange-500/30">
                                        Click any item to test billing!
                                    </span>
                                </div>
                            </div>

                            {/* Inner App Workspace */}
                            <div className="mt-2 rounded-2xl bg-[#F8FAFC] overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[380px] relative">
                                {demoToast && (
                                    <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 bg-slate-900 text-white text-xs font-bold px-4 py-2 rounded-full shadow-lg flex items-center gap-2">
                                        <Printer size={14} className="text-orange-400" /> {demoToast}
                                    </div>
                                )}

                                {/* Mini Zoho-Style Left Icon Rail (Desktop) */}
                                <div className="hidden lg:flex lg:col-span-1 bg-[#0F172A] text-slate-400 flex-col items-center py-4 gap-4 border-r border-slate-800">
                                    <div className="w-8 h-8 rounded-lg bg-orange-600 text-white flex items-center justify-center"><Store size={16} /></div>
                                    <div className="w-8 h-8 rounded-lg bg-white/10 text-white flex items-center justify-center" title="POS"><Receipt size={15} /></div>
                                    <div className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center" title="Inventory"><PackageCheck size={15} /></div>
                                    <div className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center" title="Cash Shift"><Vault size={15} /></div>
                                    <div className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center" title="Reports"><BarChart3 size={15} /></div>
                                    <div className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center" title="Staff"><Shield size={15} /></div>
                                </div>

                                {/* Product Grid */}
                                <div className="lg:col-span-7 p-4 sm:p-5 bg-orange-50/40">
                                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
                                        <div className="flex items-center gap-2">
                                            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700">Quick Product Catalog</span>
                                            <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-orange-100 text-orange-700">GST 2.0 Mapped</span>
                                        </div>
                                        <span className="text-[11px] font-semibold text-slate-500">Tap + to add to bill</span>
                                    </div>

                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                                        {DEMO_PRODUCTS.map((p) => {
                                            const qty = demoQty[p.id] || 0;
                                            return (
                                                <button
                                                    key={p.id}
                                                    type="button"
                                                    onClick={() => addDemoItem(p.id)}
                                                    className={`text-left p-3 rounded-xl border bg-white hover:border-orange-400 hover:shadow-md transition relative group ${
                                                        qty > 0 ? 'border-orange-500 ring-1 ring-orange-200' : 'border-slate-200'
                                                    }`}
                                                >
                                                    <div className="flex items-center justify-between gap-1 mb-1.5">
                                                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${p.badge}`}>
                                                            GST {p.gst}%
                                                        </span>
                                                        {qty > 0 && (
                                                            <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-orange-600 text-white">
                                                                ×{qty}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="font-bold text-xs sm:text-sm text-slate-900 truncate">{p.name}</p>
                                                    <p className="text-[10px] text-slate-500 truncate mt-0.5">{p.sub}</p>
                                                    <div className="mt-2.5 flex items-center justify-between">
                                                        <span className="font-extrabold text-sm text-slate-900">₹{p.price}</span>
                                                        <span className="w-6 h-6 rounded-lg bg-orange-50 group-hover:bg-orange-600 group-hover:text-white text-orange-600 flex items-center justify-center transition">
                                                            <Plus size={13} />
                                                        </span>
                                                    </div>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* Live Cart & GST Breakup */}
                                <div className="lg:col-span-4 bg-white border-t lg:border-t-0 lg:border-l border-slate-200 p-4 sm:p-5 flex flex-col justify-between">
                                    <div>
                                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                                            <div>
                                                <p className="font-extrabold text-sm text-slate-900">Current Counter Bill</p>
                                                <p className="text-[11px] text-slate-500">Mixed Per-Item GST 2.0 Calc</p>
                                            </div>
                                            <span className="text-[10px] font-bold px-2 py-1 rounded bg-slate-100 text-slate-700">RETAIL (F3)</span>
                                        </div>

                                        <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto my-2">
                                            {demoSummary.items.length === 0 ? (
                                                <p className="py-8 text-center text-xs text-slate-400">Tap any item on the left to build a bill</p>
                                            ) : (
                                                demoSummary.items.map((it) => (
                                                    <div key={it.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                                                        <div className="min-w-0">
                                                            <p className="font-bold text-slate-800 truncate">{it.name}</p>
                                                            <p className="text-[10px] text-slate-500">₹{it.price} • Incl. {it.gst}% GST</p>
                                                        </div>
                                                        <div className="flex items-center gap-1.5 shrink-0">
                                                            <button
                                                                type="button"
                                                                onClick={() => adjustDemoItem(it.id, -1)}
                                                                className="w-5 h-5 rounded border border-slate-200 flex items-center justify-center hover:bg-slate-100"
                                                            >
                                                                <Minus size={11} />
                                                            </button>
                                                            <span className="font-bold w-4 text-center">{it.qty}</span>
                                                            <button
                                                                type="button"
                                                                onClick={() => adjustDemoItem(it.id, 1)}
                                                                className="w-5 h-5 rounded border border-slate-200 flex items-center justify-center hover:bg-slate-100"
                                                            >
                                                                <Plus size={11} />
                                                            </button>
                                                            <span className="font-extrabold text-slate-900 w-12 text-right">₹{it.lineTotal}</span>
                                                        </div>
                                                    </div>
                                                ))
                                            )}
                                        </div>
                                    </div>

                                    <div className="pt-3 border-t border-slate-200 space-y-2.5">
                                        <div className="flex justify-between text-[11px] text-slate-500">
                                            <span>Included CGST + SGST</span>
                                            <span className="font-mono font-bold text-slate-700">₹{demoSummary.totalTax.toFixed(2)}</span>
                                        </div>
                                        <div className="flex items-center justify-between">
                                            <span className="text-xs font-bold uppercase text-slate-500">Payable Total</span>
                                            <span className="text-2xl font-black text-slate-950">₹{demoSummary.total.toFixed(2)}</span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={triggerDemoCheckout}
                                            className="w-full py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs shadow-md shadow-orange-600/20 flex items-center justify-center gap-1.5 transition"
                                        >
                                            <Printer size={14} /> F9 Checkout &amp; Print 58mm Receipt
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* 4. Obsidian Enterprise Metrics Strip */}
            <section className="bg-[#090F1E] text-white py-12 border-y border-slate-800">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-2 lg:grid-cols-4 gap-8">
                    {METRICS.map((m) => (
                        <div key={m.label} className="text-center lg:text-left">
                            <p className="text-3xl sm:text-4xl font-extrabold text-orange-400 tracking-tight">{m.value}</p>
                            <p className="text-sm font-bold text-white mt-1">{m.label}</p>
                            <p className="text-xs text-slate-400 mt-0.5">{m.sub}</p>
                        </div>
                    ))}
                </div>
            </section>

            {/* 5. 4-Industry Adaptive Showcase */}
            <section id="solutions" className="py-20 lg:py-24 bg-white">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="text-center max-w-3xl mx-auto">
                        <span className="text-xs font-extrabold uppercase tracking-widest text-orange-600">Zero Confusion • Adaptive Workspace</span>
                        <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-950 tracking-tight mt-2">
                            Har Dukaan Ke Liye{' '}
                            <span className="text-orange-600">Usi Ka Dedicated POS.</span>
                        </h2>
                        <p className="text-slate-600 mt-3 text-base">
                            Signup par apna business type chuno — ChhotaShop sirf aapki dukaan ke modules dikhayega aur baaki sab hide kar dega!
                        </p>

                        {/* 4-Industry Pill Switcher */}
                        <div className="mt-8 inline-flex flex-wrap justify-center gap-1.5 p-1.5 rounded-2xl bg-slate-100 border border-slate-200">
                            {[
                                { id: 'retail', label: 'Kirana & Retail', icon: <ShoppingBag size={15} /> },
                                { id: 'sweet', label: 'Mithai & Bakery', icon: <UtensilsCrossed size={15} /> },
                                { id: 'restaurant', label: 'Restaurant & Cafe', icon: <ChefHat size={15} /> },
                                { id: 'pharmacy', label: 'Medical & Pharmacy', icon: <Pill size={15} /> },
                            ].map((tab) => (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setVertical(tab.id)}
                                    className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition ${
                                        vertical === tab.id ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                >
                                    <span className={vertical === tab.id ? 'text-orange-600' : ''}>{tab.icon}</span>
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {vertical === 'retail' && (
                        <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center bg-[#FFFBF5] border border-orange-200/80 rounded-3xl p-6 sm:p-10">
                            <div className="lg:col-span-6 space-y-5">
                                <span className="inline-block px-3 py-1 rounded-full bg-orange-100 text-orange-800 text-xs font-bold">
                                    Kirana • Supermarkets • Wholesale • General Stores
                                </span>
                                <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-950">
                                    Loose Weight Scaling, Wholesale Tiers &amp; Barcode Auto-Fill
                                </h3>
                                <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
                                    Packaged packets aur loose dal/atta ek hi bill me becho. <b>F3</b> dabate hi Retail/Wholesale rate switch hota hai, aur zero KOT/Doctor clutter!
                                </p>
                                <ul className="space-y-2.5 text-sm font-semibold text-slate-700">
                                    <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-emerald-600 shrink-0" /> USB Digital Weighing Scale sync + 250g / 500g / 1kg quick chips</li>
                                    <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-emerald-600 shrink-0" /> Mixed GST 2.0 calculation per item + inter-state IGST toggle</li>
                                    <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-emerald-600 shrink-0" /> Udhaar Khata ledger + 1-click WhatsApp payment reminders</li>
                                </ul>
                                <Link
                                    to="/login?mode=signup&type=retail"
                                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold shadow"
                                >
                                    Start Free Kirana / Retail Shop <ArrowRight size={14} />
                                </Link>
                            </div>

                            <div className="lg:col-span-6">
                                <div className="bg-white rounded-2xl border border-slate-200 shadow-lg p-6 space-y-5">
                                    <div className="flex items-center justify-between">
                                        <span className="font-bold text-sm text-slate-900 flex items-center gap-2">
                                            <Scale size={18} className="text-emerald-600" /> Interactive Digital Scale &amp; Loose Billing
                                        </span>
                                        <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-700">USB SERIAL SYNC</span>
                                    </div>
                                    <div className="bg-[#0B1222] rounded-xl p-5 flex items-center justify-between text-emerald-400 font-mono border border-slate-800">
                                        <div>
                                            <p className="text-[10px] text-slate-400 uppercase">Scale Readout</p>
                                            <p className="text-3xl sm:text-4xl font-black tracking-wider">{scaleWeight.toFixed(3)} kg</p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-[10px] text-slate-400 uppercase">Chakki Atta @ ₹60/kg</p>
                                            <p className="text-2xl font-extrabold text-white">₹{(scaleWeight * 60).toFixed(2)}</p>
                                            <p className="text-[10px] text-orange-400">GST 5% Included</p>
                                        </div>
                                    </div>
                                    <div>
                                        <p className="text-xs font-bold text-slate-500 uppercase mb-2">Tap Weight to Test Decimal Billing:</p>
                                        <div className="grid grid-cols-4 gap-2">
                                            {[0.25, 0.5, 1.0, 2.5].map((w) => (
                                                <button
                                                    key={w}
                                                    type="button"
                                                    onClick={() => setScaleWeight(w)}
                                                    className={`py-2 rounded-lg text-xs font-bold border transition ${
                                                        scaleWeight === w
                                                            ? 'bg-orange-600 text-white border-orange-600'
                                                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-orange-300'
                                                    }`}
                                                >
                                                    {w < 1 ? `${w * 1000}g` : `${w} kg`}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {vertical === 'sweet' && (
                        <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center bg-[#FFFBF5] border border-orange-200/80 rounded-3xl p-6 sm:p-10">
                            <div className="lg:col-span-6 space-y-5">
                                <span className="inline-block px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                                    Mithai • Sweet Shops • Bakery • Fast Food Counters
                                </span>
                                <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-950">
                                    Dual-Part Counter Token Slip — Zero Confusion at Rush Hour!
                                </h3>
                                <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
                                    Cashier customer se payment lekar ek bill print karta hai: upar poora <b>Customer Tax Invoice</b> aur tear-off line ke niche <b>Sweet Counter Delivery Token Stub</b> jise mithai counter wala customer ko box dekar rakh leta hai!
                                </p>
                                <ul className="space-y-2.5 text-sm font-semibold text-slate-700">
                                    <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-emerald-600 shrink-0" /> Daily auto-incrementing Token Numbers (#001, #002...)</li>
                                    <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-emerald-600 shrink-0" /> Veg / Egg / Non-Veg dot badges &amp; 58/80mm Bluetooth print</li>
                                    <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-emerald-600 shrink-0" /> Loose Mithai weighting (250g/500g/1kg) + GST 5% ready</li>
                                </ul>
                                <div className="flex flex-wrap gap-2.5">
                                    <button
                                        type="button"
                                        onClick={() => setTokenNum((n) => n + 1)}
                                        className="px-4 py-2.5 rounded-full bg-slate-900 hover:bg-black text-white text-xs font-bold inline-flex items-center gap-2 transition"
                                    >
                                        <Scissors size={14} className="text-orange-400" /> Issue Next Token (#{String(tokenNum + 1).padStart(3, '0')})
                                    </button>
                                    <Link
                                        to="/login?mode=signup&type=sweet_shop"
                                        className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold shadow"
                                    >
                                        Start Free Mithai Shop <ArrowRight size={14} />
                                    </Link>
                                </div>
                            </div>

                            <div className="lg:col-span-6 flex justify-center">
                                <div className="w-full max-w-xs bg-white border border-slate-300 rounded-xl shadow-xl p-5 font-mono text-[11px] text-slate-800 space-y-2.5">
                                    <div className="text-center border-b border-dashed border-slate-300 pb-2.5">
                                        <p className="font-extrabold text-xs tracking-wide">BIKANER MITHAI BHANDAR</p>
                                        <p className="text-[10px] text-slate-500">CUSTOMER COPY • BILL #INV-4{tokenNum}</p>
                                        <span className="mt-1.5 inline-block px-2.5 py-0.5 rounded bg-orange-100 text-orange-800 font-extrabold">
                                            TOKEN NO: #{String(tokenNum).padStart(3, '0')}
                                        </span>
                                    </div>
                                    <div className="space-y-1 border-b border-dashed border-slate-300 pb-2.5">
                                        <div className="flex justify-between"><span>Kaju Katli 0.5kg (5%)</span><span>₹450.00</span></div>
                                        <div className="flex justify-between"><span>Motichoor Ladoo 1kg</span><span>₹380.00</span></div>
                                        <div className="flex justify-between font-extrabold text-slate-950 pt-1"><span>TOTAL PAID (UPI)</span><span>₹830.00</span></div>
                                    </div>
                                    <div className="flex items-center justify-center gap-1.5 text-[10px] text-orange-600 font-bold tracking-wider py-0.5">
                                        <Scissors size={12} /> <span>- - - TEAR HERE / CUT - - -</span>
                                    </div>
                                    <div className="bg-orange-50 border border-orange-200 rounded-lg p-3 space-y-1.5">
                                        <p className="text-center font-extrabold text-[11px] text-slate-800">SWEET COUNTER DELIVERY</p>
                                        <p className="text-center text-lg font-black text-orange-700">TOKEN: #{String(tokenNum).padStart(3, '0')}</p>
                                        <p className="text-[10px] text-slate-500 text-center">Bill #INV-4{tokenNum} • Collect Box</p>
                                        <div className="border-t border-orange-200 pt-1.5 text-[10px] space-y-0.5">
                                            <div className="flex justify-between font-bold"><span>Kaju Katli</span><span>0.5 kg</span></div>
                                            <div className="flex justify-between font-bold"><span>Motichoor Ladoo</span><span>1.0 kg</span></div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {vertical === 'restaurant' && (
                        <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center bg-emerald-50/50 border border-emerald-200 rounded-3xl p-6 sm:p-10">
                            <div className="lg:col-span-6 space-y-5">
                                <span className="inline-block px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                                    Restaurants • Cafes • Dhabas • Cloud Kitchens
                                </span>
                                <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-950">
                                    Live Table Map, Running KOT &amp; Kitchen Bluetooth Print
                                </h3>
                                <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
                                    Dining tables manage karo, naye ordered items ka sirf delta <b>KOT (Kitchen Order Ticket)</b> bina price ke kitchen me print bhejo, aur guest ke uthne par 1-click me Final GST Bill settle karo. (Weighing scale &amp; wholesale hidden!)
                                </p>
                                <ul className="space-y-2.5 text-sm font-semibold text-slate-700">
                                    <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-emerald-600 shrink-0" /> Occupied vs Free Table Map + Main Hall / AC / Garden Areas</li>
                                    <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-emerald-600 shrink-0" /> Incremental KOT #001, #002 with spice/no-onion cooking notes</li>
                                    <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-emerald-600 shrink-0" /> Dine-In, Takeaway &amp; Delivery modes + Veg / Non-Veg / Egg tags</li>
                                </ul>
                                <Link
                                    to="/login?mode=signup&type=restaurant"
                                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow"
                                >
                                    Start Free Restaurant / Cafe POS <ArrowRight size={14} />
                                </Link>
                            </div>

                            <div className="lg:col-span-6 grid grid-cols-2 gap-3">
                                <div className="col-span-2 bg-white rounded-2xl border border-slate-200 p-4 shadow-md">
                                    <div className="flex justify-between items-center text-xs font-bold mb-3">
                                        <span className="text-slate-800">Floor Table View (Main Hall)</span>
                                        <span className="text-emerald-700">4 Free • 2 Occupied</span>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2 text-xs">
                                        <div className="p-2.5 rounded-xl bg-orange-50 border-2 border-orange-400">
                                            <div className="flex justify-between font-black"><span>T1</span><span className="text-orange-700">₹640</span></div>
                                            <span className="text-[10px] text-orange-700 font-bold">KOT #014</span>
                                        </div>
                                        <div className="p-2.5 rounded-xl bg-white border-2 border-emerald-200">
                                            <div className="flex justify-between font-black"><span>T2</span><span className="text-emerald-600">Free</span></div>
                                            <span className="text-[10px] text-slate-400">4 Seats</span>
                                        </div>
                                        <div className="p-2.5 rounded-xl bg-orange-50 border-2 border-orange-400">
                                            <div className="flex justify-between font-black"><span>T3</span><span className="text-orange-700">₹390</span></div>
                                            <span className="text-[10px] text-red-600 font-bold">+2 Unsent</span>
                                        </div>
                                    </div>
                                </div>
                                <div className="col-span-2 bg-[#0B1222] text-white rounded-2xl p-4 font-mono text-[11px] space-y-1.5 border border-slate-800">
                                    <div className="flex justify-between text-orange-400 font-bold">
                                        <span>KITCHEN ORDER TICKET • KOT #015</span>
                                        <span>TABLE T3 (DINE-IN)</span>
                                    </div>
                                    <div className="border-t border-white/10 pt-1.5 space-y-1">
                                        <div className="flex justify-between"><span>2 × Paneer Butter Masala</span><span className="text-amber-300">Note: Less Spicy</span></div>
                                        <div className="flex justify-between"><span>4 × Butter Naan</span><span className="text-emerald-400">Kitchen Print (No ₹)</span></div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {vertical === 'pharmacy' && (
                        <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center bg-sky-50/60 border border-sky-200 rounded-3xl p-6 sm:p-10">
                            <div className="lg:col-span-6 space-y-5">
                                <span className="inline-block px-3 py-1 rounded-full bg-sky-100 text-sky-800 text-xs font-bold">
                                    Medical Stores • Chemists • Clinics
                                </span>
                                <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-950">
                                    Salt / Composition Search, Batch Expiry &amp; Doctor / Patient Bill
                                </h3>
                                <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
                                    Brand name ke saath <b>Salt / Formula (jaise Paracetamol 500mg)</b> se medicine turant search karo, FIFO batches se near-expiry dawai pehle becho, aur GST bill par <b>Patient Name aur Doctor Name</b> print karo!
                                </p>
                                <ul className="space-y-2.5 text-sm font-semibold text-slate-700">
                                    <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-sky-600 shrink-0" /> Instant Salt / Composition search at billing &amp; inventory</li>
                                    <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-sky-600 shrink-0" /> Patient &amp; Prescribed Doctor Name printed on Thermal &amp; A4 bills</li>
                                    <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-sky-600 shrink-0" /> 30-Day Expiry Alert + GST 0%/5%/18% Chemist Billing</li>
                                </ul>
                                <Link
                                    to="/login?mode=signup&type=pharmacy"
                                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold shadow"
                                >
                                    Start Free Medical / Chemist Store <ArrowRight size={14} />
                                </Link>
                            </div>

                            <div className="lg:col-span-6">
                                <div className="bg-white rounded-2xl border border-sky-200 shadow-lg p-6 space-y-4">
                                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                                        <span className="font-bold text-sm text-slate-900 flex items-center gap-2">
                                            <Stethoscope size={18} className="text-sky-600" /> Chemist Salt Search &amp; Prescription Bill
                                        </span>
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-sky-100 text-sky-800">FIFO BATCHES</span>
                                    </div>
                                    <div className="space-y-2 text-xs">
                                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex justify-between items-center">
                                            <div>
                                                <p className="font-bold text-slate-900">Dolo 650 Tablet (15s)</p>
                                                <p className="text-sky-700 font-semibold text-[11px]">Salt: Paracetamol IP 650mg • Exp: Aug 2027</p>
                                            </div>
                                            <span className="font-black text-sm">₹33.00</span>
                                        </div>
                                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex justify-between items-center">
                                            <div>
                                                <p className="font-bold text-slate-900">Augmentin 625 Duo (10s)</p>
                                                <p className="text-sky-700 font-semibold text-[11px]">Salt: Amoxycillin + Clavulanic Acid</p>
                                            </div>
                                            <span className="font-black text-sm">₹223.00</span>
                                        </div>
                                    </div>
                                    <div className="bg-sky-50 border border-sky-200 rounded-xl p-3 grid grid-cols-2 gap-2 text-xs">
                                        <div><span className="text-[10px] text-sky-700 uppercase font-bold block">Patient Name</span><b>Ramesh Kumar</b></div>
                                        <div><span className="text-[10px] text-sky-700 uppercase font-bold block">Prescribed By</span><b>Dr. S. K. Verma</b></div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </section>

            {/* 6. 4 Deep Alternating Enterprise Feature Spotlights */}
            <section id="features" className="py-20 lg:py-24 bg-slate-50 border-y border-slate-200/70 space-y-20">
                {/* Spotlight 1: Camera Scan & Auto-Fill v2 */}
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
                    <div className="lg:col-span-6">
                        <div className="bg-white rounded-3xl border border-slate-200 shadow-xl p-6 sm:p-8 space-y-5">
                            <div className="bg-[#0B1222] rounded-2xl p-5 text-white relative overflow-hidden">
                                <div className="flex items-center justify-between text-xs text-slate-400 mb-3">
                                    <span className="flex items-center gap-1.5 font-bold text-white"><Camera size={14} className="text-orange-400" /> Mobile Camera Scanner</span>
                                    <span className="font-mono text-emerald-400">EAN-13 LOCKED</span>
                                </div>
                                {/* Clean SVG Barcode + Red Scan Laser */}
                                <div className="bg-white rounded-xl p-4 flex flex-col items-center relative">
                                    <svg viewBox="0 0 220 56" className="w-52 h-14 text-slate-900" aria-hidden="true">
                                        {[4,10,13,18,24,27,31,37,43,46,52,58,61,68,72,78,84,88,95,99,105,112,116,121,128,133,139,145,149,156,161,168,174,178,185,191,196,204,209,214].map((x, i) => (
                                            <rect key={x} x={x} y="4" width={i % 3 === 0 ? 4 : i % 2 === 0 ? 2.5 : 1.5} height="42" fill="currentColor" />
                                        ))}
                                        <text x="110" y="54" textAnchor="middle" fontSize="9" fontFamily="monospace" fill="#334155">8 901491 101837</text>
                                    </svg>
                                    <div className="absolute left-4 right-4 top-1/2 h-0.5 bg-red-500 shadow-[0_0_8px_#ef4444]" />
                                </div>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                                <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5"><span className="text-[10px] text-slate-400 block">Name</span><b>Lay&apos;s Classic Salted</b></div>
                                <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5"><span className="text-[10px] text-slate-400 block">Manufacturer</span><b>PepsiCo India</b></div>
                                <div className="bg-orange-50 border border-orange-200 rounded-xl p-2.5"><span className="text-[10px] text-orange-600 block">HSN + GST 2.0</span><b className="text-orange-800">2106 • 5%</b></div>
                                <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5"><span className="text-[10px] text-slate-400 block">Auto SKU</span><b className="font-mono">LAY-1837</b></div>
                                <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5"><span className="text-[10px] text-slate-400 block">MRP Hint</span><b>₹20.00</b></div>
                                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5"><span className="text-[10px] text-emerald-700 block">Category</span><b className="text-emerald-800">Snacks</b></div>
                            </div>
                        </div>
                    </div>
                    <div className="lg:col-span-6 space-y-4">
                        <span className="text-xs font-extrabold uppercase tracking-widest text-orange-600">Smart Inventory Intake</span>
                        <h3 className="text-2xl sm:text-4xl font-extrabold text-slate-950 tracking-tight">
                            Scan Packet Barcode. Auto-Fill Everything in 1 Second.
                        </h3>
                        <p className="text-slate-600 text-base leading-relaxed">
                            Naya stock chadhane ke liye haath se naam aur GST type karne ka jhanjhat khatam! Phone camera ya USB scanner se barcode scan karo — ChhotaShop smart catalog aur Indian FMCG rules se <b>Product Name, Manufacturer, HSN, GST 2.0%, MRP aur SKU</b> khud bhar deta hai.
                        </p>
                        <ul className="space-y-2 text-sm font-semibold text-slate-700 pt-1">
                            <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-orange-600" /> 1-Click CSV Bulk Import for thousands of items</li>
                            <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-orange-600" /> Archive old items safely without breaking past GST invoices</li>
                        </ul>
                    </div>
                </div>

                {/* Spotlight 2: Staff Password & 3-Role Security + Z-Report */}
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
                    <div className="lg:col-span-6 space-y-4 order-2 lg:order-1">
                        <span className="text-xs font-extrabold uppercase tracking-widest text-indigo-600">Owner Peace of Mind</span>
                        <h3 className="text-2xl sm:text-4xl font-extrabold text-slate-950 tracking-tight">
                            Staff Login Passwords &amp; Zero-Leak Cost Security.
                        </h3>
                        <p className="text-slate-600 text-base leading-relaxed">
                            Apne <b>Cashier</b> aur <b>Inventory Manager</b> ke liye alag Email &amp; Password seedha Staff RBAC se banao aur WhatsApp par share karo. Cashier ko aapka <b>Cost Price (kharid rate) aur Net Profit kabhi nahi dikhega</b> — aur har shift ke end me note counting Z-Report milegi!
                        </p>
                        <ul className="space-y-2 text-sm font-semibold text-slate-700 pt-1">
                            <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-indigo-600" /> Admin sets &amp; resets staff passwords anytime (Zero-Wait)</li>
                            <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-indigo-600" /> Full Activity Audit Trail tracks every bill, edit &amp; password update</li>
                        </ul>
                    </div>
                    <div className="lg:col-span-6 order-1 lg:order-2">
                        <div className="bg-[#0B1222] text-white rounded-3xl p-6 sm:p-8 shadow-2xl border border-slate-800 space-y-4">
                            <div className="flex items-center justify-between border-b border-white/10 pb-3">
                                <span className="font-bold text-sm flex items-center gap-2"><Shield size={16} className="text-orange-400" /> 1 Shop, 3 Isolated Logins</span>
                                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 inline-flex items-center gap-1">
                                    <KeyRound size={11} /> Admin Sets Password
                                </span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                                <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                                    <p className="font-bold text-purple-300">Owner / Admin</p>
                                    <p className="text-[11px] text-slate-300 mt-1">Full Profit, Reports, GSTR-1, Settings &amp; Passwords</p>
                                </div>
                                <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                                    <p className="font-bold text-sky-300">Cashier</p>
                                    <p className="text-[11px] text-slate-300 mt-1">POS &amp; Khata only • <span className="text-rose-400 font-bold">Cost Price Hidden</span></p>
                                </div>
                                <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                                    <p className="font-bold text-emerald-300">Inventory Mgr</p>
                                    <p className="text-[11px] text-slate-300 mt-1">Stock &amp; Vendor Bills • <span className="text-rose-400 font-bold">Cash Locked</span></p>
                                </div>
                            </div>
                            <div className="rounded-xl bg-white/5 border border-white/10 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                                <div>
                                    <p className="text-slate-400 text-[10px] uppercase font-bold">Closing Cash Register Z-Report</p>
                                    <p className="font-bold text-sm text-white mt-0.5">₹500×12 + ₹200×8 + ₹100×15</p>
                                </div>
                                <div className="text-right">
                                    <span className="text-[10px] text-slate-400 block">Cash Variance</span>
                                    <span className="text-emerald-400 font-extrabold text-sm">₹0.00 (Matched)</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Spotlight 3: 16-Report Hub, Udhaar Khata & CA GSTR-1 */}
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
                    <div className="lg:col-span-6">
                        <div className="bg-white rounded-3xl border border-slate-200 shadow-xl p-6 sm:p-8 space-y-5">
                            <div className="flex items-center justify-between">
                                <span className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                                    <BarChart3 size={18} className="text-orange-600" /> 18 Enterprise Reports &amp; CA GSTR-1
                                </span>
                                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded bg-emerald-100 text-emerald-700">1-Click CSV</span>
                            </div>
                            {/* Crisp SVG Revenue Bar Chart */}
                            <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4">
                                <div className="flex justify-between text-xs mb-2">
                                    <span className="font-bold text-slate-700">Weekly Sales Trend</span>
                                    <span className="font-extrabold text-emerald-600">₹1,84,250 (+18%)</span>
                                </div>
                                <svg viewBox="0 0 280 76" className="w-full h-20" aria-hidden="true">
                                    {[28, 40, 34, 52, 46, 66, 58].map((h, idx) => (
                                        <g key={idx}>
                                            <rect
                                                x={10 + idx * 38}
                                                y={70 - h}
                                                width="24"
                                                height={h}
                                                rx="6"
                                                fill={idx === 5 ? '#EA580C' : '#FDBA74'}
                                            />
                                        </g>
                                    ))}
                                </svg>
                            </div>
                            <div className="grid grid-cols-2 gap-3 text-xs">
                                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-2.5">
                                    <MessageCircle size={18} className="text-emerald-700 shrink-0" />
                                    <div>
                                        <p className="font-bold text-emerald-900">WhatsApp Udhaar</p>
                                        <p className="text-[11px] text-emerald-700">1-click Khata reminder</p>
                                    </div>
                                </div>
                                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-center gap-2.5">
                                    <Database size={18} className="text-amber-700 shrink-0" />
                                    <div>
                                        <p className="font-bold text-amber-900">Shop JSON Backup</p>
                                        <p className="text-[11px] text-amber-700">Instant full download</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div className="lg:col-span-6 space-y-4">
                        <span className="text-xs font-extrabold uppercase tracking-widest text-emerald-600">Analytics, Khata &amp; GST Filing</span>
                        <h3 className="text-2xl sm:text-4xl font-extrabold text-slate-950 tracking-tight">
                            18 Reports + Udhaar Khata + CA Ready HSN CSV.
                        </h3>
                        <p className="text-slate-600 text-base leading-relaxed">
                            Har din ke end me check karo kaun sa item sabse zyada bik raha hai, kitna profit aaya, kis customer ka udhaar baaki hai, aur apne CA ko 1-click me <b>GSTR-1 HSN Summary CSV</b> bhej do.
                        </p>
                        <div className="grid grid-cols-2 gap-2.5 pt-2 text-xs font-bold text-slate-700">
                            <span className="flex items-center gap-1.5"><Split size={14} className="text-orange-600" /> Cash + UPI + Udhaar Split</span>
                            <span className="flex items-center gap-1.5"><BookUser size={14} className="text-orange-600" /> Customer Ledger &amp; Credit</span>
                            <span className="flex items-center gap-1.5"><CalendarClock size={14} className="text-orange-600" /> FIFO Batch &amp; Expiry</span>
                            <span className="flex items-center gap-1.5"><WifiOff size={14} className="text-orange-600" /> Offline Auto-Sync</span>
                        </div>
                    </div>
                </div>
            </section>

            {/* 7. Hardware & Device Ecosystem (Dark Obsidian Section) */}
            <section id="hardware" className="py-20 lg:py-24 bg-[#090F1E] text-white">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="text-center max-w-2xl mx-auto mb-12">
                        <span className="text-xs font-extrabold uppercase tracking-widest text-orange-400">Zero Hardware Lock-In</span>
                        <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight mt-2">
                            Aapke Existing Phone, Laptop &amp; Printer Par Chalta Hai
                        </h2>
                        <p className="text-slate-400 text-sm sm:text-base mt-3">
                            Koi mehenga proprietary POS machine kharidne ki zaroorat nahi — jo device aaj aapke counter par hai usi se shuru karo.
                        </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                        {[
                            { icon: <Laptop size={24} />, title: 'Windows / Mac PC', desc: 'Fast Chrome/Edge desktop billing with F2–F9 shortcuts.' },
                            { icon: <Smartphone size={24} />, title: 'Android Mobile PWA', desc: 'Install on home screen for counter or aisle scanning.' },
                            { icon: <Printer size={24} />, title: '58/80mm Bluetooth', desc: 'Direct Chrome BLE ESC/POS + RawBT Android print.' },
                            { icon: <ScanBarcode size={24} />, title: 'USB & Cam Scanner', desc: 'Works with wired USB guns & phone camera.' },
                            { icon: <Scale size={24} />, title: 'USB Weight Scale', desc: 'Live kg/gram readout directly into cart quantity.' },
                        ].map((hw) => (
                            <div key={hw.title} className="rounded-2xl bg-white/5 border border-white/10 hover:border-orange-500/50 p-6 transition">
                                <div className="w-12 h-12 rounded-xl bg-orange-500/15 text-orange-400 flex items-center justify-center mb-4">
                                    {hw.icon}
                                </div>
                                <h3 className="font-bold text-base text-white">{hw.title}</h3>
                                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{hw.desc}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* 8. Comparison Table */}
            <section id="compare" className="py-20 lg:py-24 bg-white">
                <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="text-center max-w-2xl mx-auto mb-12">
                        <span className="text-xs font-extrabold uppercase tracking-widest text-orange-600">Smart Upgrade</span>
                        <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-950 tracking-tight mt-2">
                            Why Modern Indian Shops Switch to ChhotaShop
                        </h2>
                    </div>

                    <div className="overflow-x-auto rounded-2xl border border-slate-200 shadow-sm">
                        <table className="w-full text-left border-collapse text-sm">
                            <thead>
                                <tr className="bg-slate-50 border-b border-slate-200">
                                    <th className="p-4 font-bold text-slate-700">Capability</th>
                                    <th className="p-4 font-bold text-slate-500">Paper / Register</th>
                                    <th className="p-4 font-bold text-slate-500">Old PC Software</th>
                                    <th className="p-4 font-extrabold text-orange-700 bg-orange-50/70">ChhotaShop POS</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {COMPARE_ROWS.map((row) => (
                                    <tr key={row.feature} className="hover:bg-slate-50/60">
                                        <td className="p-4 font-bold text-slate-800">{row.feature}</td>
                                        <td className="p-4 text-slate-500 text-xs sm:text-sm">
                                            <span className="inline-flex items-center gap-1.5"><XCircle size={14} className="text-slate-300 shrink-0" /> {row.paper}</span>
                                        </td>
                                        <td className="p-4 text-slate-500 text-xs sm:text-sm">
                                            <span className="inline-flex items-center gap-1.5"><XCircle size={14} className="text-amber-400 shrink-0" /> {row.old}</span>
                                        </td>
                                        <td className="p-4 font-bold text-slate-900 bg-orange-50/40 text-xs sm:text-sm">
                                            <span className="inline-flex items-center gap-1.5"><Check size={15} className="text-emerald-600 shrink-0" /> {row.cs}</span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </section>

            {/* 9. Transparent Pricing — Zoho-Style 3-Tier Plans & Add-Ons */}
            <section id="pricing" className="py-20 bg-[#FFFBF5] border-y border-orange-100">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="text-center max-w-2xl mx-auto mb-10">
                        <span className="text-xs font-extrabold uppercase tracking-widest text-orange-600">
                            Simple, Scalable Pricing
                        </span>
                        <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-950 tracking-tight mt-2">
                            Pehle 14 Din Free Chalao. Store Badhe Tab Plan Scale Karo.
                        </h2>
                        <p className="text-sm text-slate-600 mt-3">
                            Har plan me 14-Day Full Free Trial included hai — bina credit card ke. Baad me Standard, Professional ya Premium chuno + zaroorat padne par Users, Registers ya Locations add karo.
                        </p>

                        {/* Annual vs Monthly Toggle */}
                        <div className="mt-6 inline-flex items-center p-1 bg-white border border-orange-200 rounded-full shadow-xs">
                            <button
                                type="button"
                                onClick={() => setBillingCycle('annual')}
                                className={`px-4 py-1.5 rounded-full text-xs font-extrabold transition ${
                                    billingCycle === 'annual'
                                        ? 'bg-orange-600 text-white shadow-xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                Annual Billing (Save ~17%)
                            </button>
                            <button
                                type="button"
                                onClick={() => setBillingCycle('monthly')}
                                className={`px-4 py-1.5 rounded-full text-xs font-extrabold transition ${
                                    billingCycle === 'monthly'
                                        ? 'bg-orange-600 text-white shadow-xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                Monthly Billing
                            </button>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
                        {PLANS.map((plan) => {
                            const isAnnual = billingCycle === 'annual';
                            const displayPrice = isAnnual ? plan.annualMonthlyEqInr : plan.monthlyInr;
                            const isPopular = plan.popular;
                            return (
                                <div
                                    key={plan.id}
                                    className={`rounded-3xl p-7 flex flex-col justify-between transition ${
                                        isPopular
                                            ? 'bg-[#090F1E] text-white border-2 border-orange-500 shadow-2xl relative'
                                            : 'bg-white text-slate-900 border border-slate-200 shadow-sm'
                                    }`}
                                >
                                    <div>
                                        <div className="flex items-center justify-between gap-2">
                                            <span
                                                className={`text-xs font-extrabold uppercase px-3 py-1 rounded-full ${
                                                    isPopular
                                                        ? 'bg-orange-600 text-white'
                                                        : 'bg-slate-100 text-slate-700'
                                                }`}
                                            >
                                                {plan.name}
                                            </span>
                                            {isPopular && (
                                                <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                                                    Most Popular
                                                </span>
                                            )}
                                        </div>

                                        <p className={`text-xs mt-3 leading-relaxed ${isPopular ? 'text-slate-300' : 'text-slate-500'}`}>
                                            {plan.tagline}
                                        </p>

                                        <div className="mt-5 flex items-baseline gap-1.5">
                                            <span className="text-4xl font-black">₹{displayPrice.toLocaleString('en-IN')}</span>
                                            <span className={`text-xs font-semibold ${isPopular ? 'text-slate-300' : 'text-slate-500'}`}>
                                                /location /month
                                            </span>
                                        </div>
                                        <p className={`text-xs mt-1 font-semibold ${isPopular ? 'text-amber-300' : 'text-orange-600'}`}>
                                            {isAnnual
                                                ? `Billed ₹${plan.annualTotalInr.toLocaleString('en-IN')} annually (₹${plan.monthlyInr}/mo if billed monthly)`
                                                : `Billed monthly • Save 17% at ₹${plan.annualTotalInr.toLocaleString('en-IN')}/yr`}
                                        </p>

                                        {/* Plan Limits */}
                                        <div
                                            className={`mt-5 rounded-2xl p-3.5 text-xs space-y-1.5 border ${
                                                isPopular
                                                    ? 'bg-white/5 border-white/10 text-slate-200'
                                                    : 'bg-slate-50 border-slate-100 text-slate-700'
                                            }`}
                                        >
                                            {plan.limits.map((lim) => (
                                                <div key={lim} className="font-bold flex items-center gap-2">
                                                    <Check size={14} className={isPopular ? 'text-orange-400 shrink-0' : 'text-emerald-600 shrink-0'} />
                                                    <span>{lim}</span>
                                                </div>
                                            ))}
                                        </div>

                                        {/* Key Features */}
                                        <div className="mt-5">
                                            <p className={`text-[11px] font-extrabold uppercase tracking-wider mb-2.5 ${isPopular ? 'text-slate-400' : 'text-slate-500'}`}>
                                                {plan.inheritLabel || 'Key Features'}
                                            </p>
                                            <ul className={`space-y-2.5 text-xs font-medium ${isPopular ? 'text-slate-200' : 'text-slate-700'}`}>
                                                {plan.features.map((feat) => (
                                                    <li key={feat} className="flex items-start gap-2">
                                                        <CheckCircle2
                                                            size={15}
                                                            className={`${isPopular ? 'text-orange-400' : 'text-emerald-600'} shrink-0 mt-0.5`}
                                                        />
                                                        <span>{feat}</span>
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>
                                    </div>

                                    <Link
                                        to={`/login?mode=signup&plan=${plan.id}`}
                                        className={`mt-7 w-full py-3.5 rounded-full font-bold text-sm text-center transition inline-flex items-center justify-center gap-2 ${
                                            isPopular
                                                ? 'bg-orange-600 hover:bg-orange-700 text-white shadow-lg'
                                                : 'border-2 border-orange-600 text-orange-600 hover:bg-orange-50'
                                        }`}
                                    >
                                        Start 14-Day Free Trial <ArrowRight size={15} />
                                    </Link>
                                </div>
                            );
                        })}
                    </div>

                    {/* Modular Add-Ons Strip */}
                    <div className="mt-10 bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
                            <div>
                                <span className="text-[11px] font-extrabold uppercase tracking-widest text-orange-600">
                                    Modular Add-Ons (All Plans)
                                </span>
                                <h3 className="text-lg font-extrabold text-slate-900">
                                    Need More Counters, Staff Logins, or Store Locations?
                                </h3>
                            </div>
                            <span className="text-xs text-slate-500 font-semibold">
                                Customize anytime inside Store Settings → Upgrade Plan
                            </span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            {ADDONS.map((addon) => (
                                <div key={addon.key} className="rounded-2xl bg-slate-50 border border-slate-200 p-4 flex flex-col justify-between">
                                    <div>
                                        <p className="text-sm font-extrabold text-slate-900">{addon.label}</p>
                                        <p className="text-xs text-slate-500 mt-1">{addon.description}</p>
                                    </div>
                                    <p className="text-sm font-black text-orange-600 mt-3">
                                        {billingCycle === 'annual'
                                            ? `₹${addon.annualInr.toLocaleString('en-IN')} /${addon.unit} /year`
                                            : `₹${addon.monthlyInr.toLocaleString('en-IN')} /${addon.unit} /month`}
                                    </p>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </section>

            {/* 10. FAQ Accordion */}
            <section id="faq" className="py-20 bg-white">
                <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="text-center mb-10">
                        <span className="text-xs font-extrabold uppercase tracking-widest text-orange-600">FAQ</span>
                        <h2 className="text-3xl font-extrabold text-slate-950 mt-1">Common Questions Answered</h2>
                    </div>
                    <div className="space-y-3">
                        {FAQS.map((item, idx) => {
                            const isOpen = openFaq === idx;
                            return (
                                <div key={item.q} className="border border-slate-200 rounded-2xl overflow-hidden">
                                    <button
                                        type="button"
                                        onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                                        className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 bg-white hover:bg-slate-50 font-bold text-sm text-slate-900"
                                    >
                                        <span>{item.q}</span>
                                        {isOpen ? <ChevronUp size={18} className="text-orange-600 shrink-0" /> : <ChevronDown size={18} className="text-slate-400 shrink-0" />}
                                    </button>
                                    {isOpen && (
                                        <div className="px-5 pb-4 text-sm text-slate-600 leading-relaxed bg-slate-50/70 border-t border-slate-100 pt-3">
                                            {item.a}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            </section>

            {/* 11. Final CTA Banner */}
            <section className="py-14 bg-gradient-to-r from-orange-600 to-amber-600 text-white">
                <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-6 text-center md:text-left">
                    <div>
                        <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Ready to Upgrade Your Billing Counter?</h2>
                        <p className="text-orange-100 text-sm sm:text-base mt-1">
                            60 seconds me store banao, mobile camera se barcode scan karo aur pehla GST 2.0 bill print karo.
                        </p>
                    </div>
                    <div className="flex flex-wrap justify-center gap-3 shrink-0">
                        <Link
                            to="/login?mode=signup"
                            className="px-6 py-3.5 bg-white text-orange-700 hover:bg-orange-50 font-extrabold text-sm rounded-full shadow-lg transition"
                        >
                            Create Free Shop
                        </Link>
                        <Link
                            to="/login"
                            className="px-5 py-3.5 bg-orange-800/40 hover:bg-orange-800/60 border border-white/30 text-white font-bold text-sm rounded-full transition"
                        >
                            Shop / Staff Sign In
                        </Link>
                    </div>
                </div>
            </section>

            {/* 12. 5-Column Enterprise Mega Footer */}
            <footer className="bg-[#070B14] text-slate-300 pt-16 pb-8 mt-auto border-t border-slate-800">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-8 pb-12 border-b border-slate-800">
                        <div className="lg:col-span-2">
                            <div className="flex items-center gap-2.5 text-white font-extrabold text-lg">
                                <span className="w-9 h-9 rounded-xl bg-orange-600 flex items-center justify-center">
                                    <Store size={18} />
                                </span>
                                ChhotaShop POS &amp; ERP
                            </div>
                            <p className="text-xs text-slate-400 mt-3 max-w-sm leading-relaxed">
                                Modern cloud &amp; offline-first POS built for Indian Kirana stores, Mithai counters, bakeries, supermarkets, and wholesale distributors.
                            </p>
                            <p className="text-[11px] font-semibold text-orange-400 mt-3">
                                Hosted at pos.ikkish.in • GST 2.0 Compliant
                            </p>
                            <a href="mailto:chhotashop@gmail.com" className="inline-block text-xs text-slate-300 hover:text-orange-400 mt-2 font-medium">
                                chhotashop@gmail.com
                            </a>
                        </div>

                        <div>
                            <h4 className="text-white font-bold text-sm mb-3">POS &amp; Billing</h4>
                            <ul className="space-y-2 text-xs text-slate-400">
                                <li><a href="#live-demo" className="hover:text-orange-400">Fast Barcode POS (F2–F9)</a></li>
                                <li><a href="#features" className="hover:text-orange-400">GST 2.0 Mixed Bills (0/5/18/40%)</a></li>
                                <li><a href="#hardware" className="hover:text-orange-400">58/80mm Bluetooth &amp; RawBT Print</a></li>
                                <li><a href="#solutions" onClick={() => setVertical('sweet')} className="hover:text-orange-400">Sweet Shop Dual Token Slip</a></li>
                                <li><a href="#solutions" onClick={() => setVertical('retail')} className="hover:text-orange-400">USB Weighing Scale &amp; Loose Qty</a></li>
                                <li><a href="#features" className="hover:text-orange-400">Offline-First PWA Billing</a></li>
                            </ul>
                        </div>

                        <div>
                            <h4 className="text-white font-bold text-sm mb-3">Inventory &amp; Accounts</h4>
                            <ul className="space-y-2 text-xs text-slate-400">
                                <li><a href="#features" className="hover:text-orange-400">Camera Barcode Auto-Fill v2</a></li>
                                <li><a href="#features" className="hover:text-orange-400">FIFO Batch &amp; Expiry Alerts</a></li>
                                <li><a href="#features" className="hover:text-orange-400">Udhaar Khata &amp; WhatsApp</a></li>
                                <li><a href="#features" className="hover:text-orange-400">Vendor Purchases &amp; Payables</a></li>
                                <li><a href="#features" className="hover:text-orange-400">Cash Register Z-Report</a></li>
                                <li><a href="#features" className="hover:text-orange-400">18 Reports &amp; CA GSTR-1 CSV</a></li>
                            </ul>
                        </div>

                        <div>
                            <h4 className="text-white font-bold text-sm mb-3">Account &amp; Support</h4>
                            <ul className="space-y-2 text-xs text-slate-400">
                                <li><Link to="/login" className="hover:text-orange-400">Shop / Staff Sign In</Link></li>
                                <li><Link to="/login?mode=signup" className="hover:text-orange-400">Start 14-Day Free Trial</Link></li>
                                <li><a href="#features" className="hover:text-orange-400">3-Role Staff RBAC &amp; Passwords</a></li>
                                <li><a href="#features" className="hover:text-orange-400">1-Click JSON Shop Backup</a></li>
                                <li><a href="mailto:chhotashop@gmail.com" className="hover:text-orange-400">chhotashop@gmail.com</a></li>
                                <li><a href="https://tools.ikkish.in" target="_blank" rel="noreferrer" className="hover:text-orange-400">tools.ikkish.in</a></li>
                                <li className="flex flex-wrap gap-x-3 gap-y-1 pt-1">
                                    <Link to="/terms" className="hover:text-white underline">Terms of Service</Link>
                                    <Link to="/privacy" className="hover:text-white underline">Privacy Policy</Link>
                                    <Link to="/refund-policy" className="hover:text-white underline">Refund Policy</Link>
                                </li>
                            </ul>
                        </div>
                    </div>

                    <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
                        <p>© {new Date().getFullYear()} ChhotaShop POS by Ikkish (pos.ikkish.in). All rights reserved.</p>
                        <p>Multi-Tenant Data Isolation • DPDP Act 2023 Compliant • Daily Encrypted Backups</p>
                    </div>
                </div>
            </footer>
        </div>
    );
};

export default LandingPage;
