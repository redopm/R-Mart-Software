import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Sparkles,
    CheckCircle2,
    Circle,
    ChevronRight,
    Users,
    Vault,
    Tags,
    Shield,
    Mail,
    MessageCircle,
    Phone,
    Clock,
    Keyboard,
    Printer,
    Camera,
    Scale,
    WifiOff,
    FileSpreadsheet,
    BookUser,
    Database,
    Split,
    CalendarClock,
    BarChart3,
    Headphones,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

const STEP_DETAILS = {
    store_profile: {
        tip: 'Your shop name, address, phone and receipt footer automatically appear on all 58mm/80mm thermal and A4 GST invoices.',
    },
    tax_setup: {
        tip: 'Add your GSTIN, default tax slab, and Merchant UPI VPA so every bill prints a valid Tax Invoice and instant Pay-via-UPI QR code.',
    },
    first_product: {
        tip: 'Use Camera Scan or type a packet barcode (e.g. 8901491101837) in Inventory to auto-fill Name, Brand, Manufacturer, HSN, GST% & SKU!',
    },
    vendor_or_stock: {
        tip: 'Adding suppliers lets you generate Auto Purchase Orders for low-stock items and track Vendor Bills & Credit Notes.',
    },
    hardware_setup: {
        tip: 'Pair your 58mm/80mm Bluetooth thermal printer (or RawBT Android) and optional USB weighing scale for 1-second counter checkout.',
    },
    staff_or_register: {
        tip: 'Open a daily Cash Register shift with note denominations and invite separate Cashier / Inventory Manager accounts (Cost Price hidden from cashiers).',
    },
    first_sale: {
        tip: 'Press F2 to search/scan items, F3 to toggle Retail/Wholesale, F4 to Hold bill, and F9 for fast Cash/UPI/Udhaar/Split checkout.',
    },
};

const CORE_FEATURES = [
    { icon: <Camera size={16} />, title: 'Camera Scan & Auto-Fill v2', desc: 'Scan packet barcodes to auto-fill Name, HSN, GST%, Brand, Mfg & SKU' },
    { icon: <Printer size={16} />, title: '58/80mm BT & A4 GST Print', desc: 'Direct Chrome BLE ESC/POS + RawBT Android fallback + WhatsApp share' },
    { icon: <Scale size={16} />, title: 'Digital Weighing Scale', desc: 'Auto-read kg/gram/ltr items from USB scale + quick 250g/500g chips' },
    { icon: <FileSpreadsheet size={16} />, title: 'Mixed Per-Item GST 2.0 & GSTR-1', desc: '0%, 5%, 18%, 40% (+ 3% Bullion) mixed bills + IGST + 1-click CA HSN CSV' },
    { icon: <Shield size={16} />, title: '3-Role Staff Control', desc: 'Admin, Cashier (hidden cost price) & Inventory Manager isolation' },
    { icon: <WifiOff size={16} />, title: 'Offline-First PWA', desc: 'Keep billing even when internet drops; bills auto-sync once back online' },
    { icon: <BookUser size={16} />, title: 'Udhaar Khata & Reminders', desc: 'Full customer ledger, partial payments & 1-click WhatsApp reminders' },
    { icon: <Split size={16} />, title: 'Split Pay, Credit & Loyalty', desc: 'Cash + UPI + Udhaar split bills, store credit wallet & points redeem' },
    { icon: <Vault size={16} />, title: 'Cash Register Z-Report', desc: 'Opening float, note denomination counter & closing variance report' },
    { icon: <BarChart3 size={16} />, title: '18-Report Enterprise Hub', desc: 'Profit by item, valuation, vendor payables & CSV exports' },
    { icon: <CalendarClock size={16} />, title: 'FIFO Batch & Expiry Alerts', desc: 'Auto-deduct earliest expiring stock & 30-day expiry warnings' },
    { icon: <Database size={16} />, title: '1-Click Shop Data Backup', desc: 'Download full shop JSON snapshot anytime for peace of mind' },
];

const GettingStarted = ({ embedded = false }) => {
    const navigate = useNavigate();
    const { user, shopProfile } = useAuth();
    const [backendData, setBackendData] = useState(null);
    const [hardwareReady, setHardwareReady] = useState(
        () =>
            localStorage.getItem('chhotashop_hardware_ready') === '1' ||
            Boolean(localStorage.getItem('chhotashop_thermal_mode'))
    );
    const [selectedStepId, setSelectedStepId] = useState('store_profile');
    const [showAllFeatures, setShowAllFeatures] = useState(false);

    useEffect(() => {
        api.get('/shop/onboarding-status')
            .then((res) => setBackendData(res.data))
            .catch(() => setBackendData(null));
    }, []);

    const steps = useMemo(() => {
        const base = backendData?.steps || [
            { id: 'store_profile', title: 'Complete Store Profile', description: 'Add shop address & phone for receipts', completed: false, route: '/business', cta: 'Edit Profile' },
            { id: 'tax_setup', title: 'Configure GSTIN & UPI QR', description: 'Set GSTIN, default tax slab & UPI ID', completed: false, route: '/business', cta: 'Configure Tax/UPI' },
            { id: 'first_product', title: 'Build Your Inventory', description: 'Add or scan your first item', completed: false, route: '/inventory?action=new-item', cta: 'Add Item' },
            { id: 'vendor_or_stock', title: 'Add Supplier / Purchase Order', description: 'Track wholesalers & stock purchases', completed: false, route: '/vendors', cta: 'Add Vendor' },
            { id: 'staff_or_register', title: 'Open Cash Register or Invite Staff', description: 'Start a shift or add staff accounts', completed: false, route: '/sessions', cta: 'Open Register' },
            { id: 'first_sale', title: 'Create Your First POS Bill', description: 'Ring up your first retail/wholesale bill', completed: false, route: '/', cta: 'Open POS' },
        ];

        const hardwareStep = {
            id: 'hardware_setup',
            title: 'Setup Bluetooth Printer & Scale',
            description: 'Pick 58mm/80mm paper width, pair Bluetooth printer or weighing scale',
            completed: hardwareReady,
            route: '/business?tab=hardware',
            cta: 'Open Hardware Setup',
        };

        // Insert hardware step as step 5 (7 steps total)
        return [...base.slice(0, 4), hardwareStep, ...base.slice(4)];
    }, [backendData, hardwareReady]);

    useEffect(() => {
        const firstIncomplete = steps.find((s) => !s.completed);
        if (firstIncomplete) setSelectedStepId(firstIncomplete.id);
    }, [backendData]);

    const completedCount = steps.filter((s) => s.completed).length;
    const progressPct = Math.round((completedCount / steps.length) * 100);
    const activeStep = steps.find((s) => s.id === selectedStepId) || steps[0];

    const toggleHardwareDone = () => {
        const next = !hardwareReady;
        setHardwareReady(next);
        localStorage.setItem('chhotashop_hardware_ready', next ? '1' : '0');
    };

    const supportEmail = import.meta.env.VITE_SUPPORT_EMAIL || 'chhotashop@gmail.com';
    const supportWhatsapp = (import.meta.env.VITE_SUPPORT_WHATSAPP || '919588038150').replace(/\D/g, '');
    const supportPhone = import.meta.env.VITE_SUPPORT_PHONE || '+91 95880 38150';

    return (
        <div className={embedded ? 'space-y-6 max-w-6xl' : 'h-full overflow-y-auto bg-gray-50 p-6 space-y-6'}>
            {/* Header & Progress */}
            <div className="bg-white border border-orange-200 rounded-2xl p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                    <div>
                        <div className="flex items-center gap-2 flex-wrap">
                            <Sparkles size={20} className="text-orange-600" />
                            <h1 className="text-2xl font-black text-gray-900 tracking-tight">
                                Welcome, {shopProfile?.name || user?.username || 'Shop Owner'}!
                            </h1>
                            <span className="px-3 py-1 rounded-full bg-orange-100 text-orange-800 text-xs font-bold">
                                {completedCount}/{steps.length} Steps Completed
                            </span>
                        </div>
                        <p className="text-sm text-gray-500 mt-1">
                            Follow our quick 7-step checklist to get started with ChhotaShop POS
                        </p>
                    </div>
                    {completedCount === steps.length && (
                        <span className="px-3.5 py-1.5 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center gap-1.5">
                            <CheckCircle2 size={15} /> Store 100% Ready for Billing!
                        </span>
                    )}
                </div>

                <div className="w-full h-2.5 bg-orange-100 rounded-full overflow-hidden mb-5">
                    <div
                        style={{ width: `${progressPct}%` }}
                        className="h-full bg-gradient-to-r from-orange-500 to-emerald-500 transition-all duration-300"
                    />
                </div>

                {/* Split Interactive Checklist */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* Left Step List */}
                    <div className="lg:col-span-5 space-y-2">
                        {steps.map((step, idx) => {
                            const isSelected = activeStep?.id === step.id;
                            return (
                                <button
                                    key={step.id}
                                    type="button"
                                    onClick={() => setSelectedStepId(step.id)}
                                    className={`w-full text-left p-3 rounded-xl border transition flex items-center gap-3 ${
                                        isSelected
                                            ? 'border-orange-500 bg-orange-50/80 shadow-sm'
                                            : step.completed
                                            ? 'border-emerald-200 bg-emerald-50/40 hover:bg-emerald-50'
                                            : 'border-gray-200 bg-white hover:border-orange-200'
                                    }`}
                                >
                                    {step.completed ? (
                                        <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
                                    ) : (
                                        <span
                                            className={`w-5 h-5 rounded-full text-[11px] font-black flex items-center justify-center shrink-0 ${
                                                isSelected
                                                    ? 'bg-orange-600 text-white'
                                                    : 'bg-gray-200 text-gray-700'
                                            }`}
                                        >
                                            {idx + 1}
                                        </span>
                                    )}
                                    <span
                                        className={`text-xs font-bold flex-1 ${
                                            step.completed ? 'text-emerald-900' : 'text-gray-800'
                                        }`}
                                    >
                                        {step.title}
                                    </span>
                                    <ChevronRight size={14} className="text-gray-400 shrink-0" />
                                </button>
                            );
                        })}
                    </div>

                    {/* Right Active Step Panel */}
                    {activeStep && (
                        <div className="lg:col-span-7 bg-gray-50 border border-gray-200 rounded-2xl p-6 flex flex-col justify-between space-y-4">
                            <div className="space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                    <span
                                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                                            activeStep.completed
                                                ? 'bg-emerald-100 text-emerald-800'
                                                : 'bg-orange-100 text-orange-800'
                                        }`}
                                    >
                                        {activeStep.completed ? 'Completed' : 'Recommended Next'}
                                    </span>
                                </div>
                                <h2 className="text-xl font-black text-gray-900">{activeStep.title}</h2>
                                <p className="text-sm text-gray-600">{activeStep.description}</p>
                                <div className="p-3.5 bg-white border border-gray-200 rounded-xl text-xs text-gray-600 leading-relaxed">
                                    <b className="text-gray-800">Pro Tip:</b>{' '}
                                    {STEP_DETAILS[activeStep.id]?.tip || activeStep.description}
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-3 pt-2">
                                <button
                                    type="button"
                                    onClick={() => navigate(activeStep.route)}
                                    className="px-5 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shadow"
                                >
                                    {activeStep.cta} <ChevronRight size={14} />
                                </button>
                                {activeStep.id === 'hardware_setup' && (
                                    <button
                                        type="button"
                                        onClick={toggleHardwareDone}
                                        className="px-4 py-2.5 bg-white border border-gray-300 hover:bg-gray-100 text-gray-800 rounded-xl text-xs font-bold"
                                    >
                                        {hardwareReady ? 'Mark as Pending' : 'Mark Hardware Done'}
                                    </button>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* More with ChhotaShop */}
            <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-4">
                <h2 className="text-base font-black text-gray-900">More with ChhotaShop POS</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    {[
                        {
                            title: 'Customers & Udhaar',
                            desc: 'Track Khata dues, loyalty & WhatsApp reminders',
                            to: '/payments',
                            icon: <Users size={18} className="text-emerald-600" />,
                            bg: 'bg-emerald-50',
                        },
                        {
                            title: 'Manage Cash Sessions',
                            desc: 'Open/close shifts, note counts & Z-Reports',
                            to: '/sessions',
                            icon: <Vault size={18} className="text-blue-600" />,
                            bg: 'bg-blue-50',
                        },
                        {
                            title: 'Wholesale Price Lists',
                            desc: 'Set bulk min-qty slab rates automatically',
                            to: '/price-lists',
                            icon: <Tags size={18} className="text-purple-600" />,
                            bg: 'bg-purple-50',
                        },
                        {
                            title: 'Invite Staff & Roles',
                            desc: 'Add Counter Cashiers & Inventory Managers',
                            to: '/staff',
                            icon: <Shield size={18} className="text-orange-600" />,
                            bg: 'bg-orange-50',
                        },
                    ].map((card) => (
                        <button
                            key={card.title}
                            type="button"
                            onClick={() => navigate(card.to)}
                            className="p-4 rounded-xl border border-gray-200 hover:border-orange-300 hover:shadow-sm text-left transition flex items-start gap-3 bg-white"
                        >
                            <div className={`w-10 h-10 rounded-xl ${card.bg} flex items-center justify-center shrink-0`}>
                                {card.icon}
                            </div>
                            <div className="min-w-0">
                                <p className="text-sm font-bold text-gray-900">{card.title}</p>
                                <p className="text-xs text-gray-500 mt-0.5 leading-snug">{card.desc}</p>
                            </div>
                        </button>
                    ))}
                </div>
            </div>

            {/* Need Help + Jumpstart Onboarding */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-4">
                    <div>
                        <h2 className="text-base font-black text-gray-900">Need Help?</h2>
                        <p className="text-xs text-gray-500 mt-0.5">Have questions? Reach ChhotaShop Support directly!</p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                        <a
                            href={`mailto:${supportEmail}`}
                            className="p-3 rounded-xl bg-gray-50 hover:bg-orange-50 font-bold text-gray-800 flex items-center gap-2 border border-gray-100"
                        >
                            <Mail size={15} className="text-orange-600 shrink-0" />
                            <span className="truncate">{supportEmail}</span>
                        </a>
                        <a
                            href={`https://wa.me/${supportWhatsapp}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 font-bold text-emerald-900 flex items-center gap-2 border border-emerald-100"
                        >
                            <MessageCircle size={15} className="text-emerald-600 shrink-0" />
                            <span>WhatsApp Support</span>
                        </a>
                        <a
                            href={`tel:${supportPhone.replace(/\s+/g, '')}`}
                            className="p-3 rounded-xl bg-gray-50 hover:bg-blue-50 font-bold text-gray-800 flex items-center gap-2 border border-gray-100"
                        >
                            <Phone size={15} className="text-blue-600 shrink-0" />
                            <span>{supportPhone}</span>
                        </a>
                        <div className="p-3 rounded-xl bg-gray-50 font-semibold text-gray-600 flex items-center gap-2 border border-gray-100">
                            <Clock size={15} className="text-gray-400 shrink-0" />
                            <span>Mon–Sat • 9AM–7PM IST</span>
                        </div>
                    </div>
                    <div className="p-3 bg-orange-50/70 border border-orange-100 rounded-xl text-xs text-gray-700 flex items-center justify-between gap-2 flex-wrap">
                        <span className="flex items-center gap-1.5 font-semibold">
                            <Keyboard size={15} className="text-orange-600" />
                            POS Shortcuts: <b>F2</b> Search • <b>F3</b> Retail/WS • <b>F4</b> Hold • <b>F6</b> Recall • <b>F9</b> Bill
                        </span>
                        <a
                            href={`https://wa.me/${supportWhatsapp}?text=${encodeURIComponent('Hi, I want to request a live ChhotaShop POS demo.')}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-orange-700 font-bold hover:underline"
                        >
                            Request a Demo →
                        </a>
                    </div>
                </div>

                <div className="bg-gradient-to-br from-slate-900 to-slate-800 text-white rounded-2xl p-6 shadow-sm flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 text-amber-300 text-[11px] font-bold">
                            <Headphones size={13} /> Assisted Store Onboarding
                        </div>
                        <h2 className="text-lg font-black">Need expert help to jumpstart your business?</h2>
                        <p className="text-xs text-slate-300 leading-relaxed">
                            Our onboarding team helps you bulk-import your CSV product sheet, configure GST slabs, pair your Bluetooth thermal printer &amp; weighing scale, and train your counter staff.
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-3 items-center">
                        <a
                            href={`https://wa.me/${supportWhatsapp}?text=${encodeURIComponent(`Hi, I need Jumpstart onboarding help for ${shopProfile?.name || 'my shop'}.`)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-5 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold shadow"
                        >
                            Get in Touch on WhatsApp
                        </a>
                        <button
                            type="button"
                            onClick={() => setShowAllFeatures((v) => !v)}
                            className="px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold"
                        >
                            {showAllFeatures ? 'Hide Feature List' : 'Explore All Features'}
                        </button>
                    </div>
                </div>
            </div>

            {/* Explore All Core Features */}
            <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-4">
                <div className="flex items-center justify-between gap-2">
                    <div>
                        <h2 className="text-base font-black text-gray-900">Explore All ChhotaShop Core Features</h2>
                        <p className="text-xs text-gray-500">Everything a modern Indian store needs in one lightweight app</p>
                    </div>
                    <button
                        type="button"
                        onClick={() => setShowAllFeatures((v) => !v)}
                        className="text-xs font-bold text-orange-600 hover:underline"
                    >
                        {showAllFeatures ? 'Show Compact' : 'Show All 12'}
                    </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {(showAllFeatures ? CORE_FEATURES : CORE_FEATURES.slice(0, 6)).map((f) => (
                        <div key={f.title} className="p-3.5 rounded-xl border border-gray-100 bg-gray-50/70 flex items-start gap-2.5">
                            <div className="p-2 rounded-lg bg-white border border-orange-100 text-orange-600 shrink-0">
                                {f.icon}
                            </div>
                            <div>
                                <p className="text-xs font-bold text-gray-900">{f.title}</p>
                                <p className="text-[11px] text-gray-500 mt-0.5 leading-snug">{f.desc}</p>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default GettingStarted;
