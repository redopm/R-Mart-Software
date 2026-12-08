import React, { useState, useRef, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
    Settings,
    Store,
    CreditCard,
    UploadCloud,
    Download,
    AlertCircle,
    CheckCircle2,
    Save,
    Crown,
    Scale,
    Printer,
    Bluetooth,
    Database,
    Sparkles,
    Plus,
    Minus,
    ArrowRight,
    ArrowLeft,
    MapPin,
    Trash2,
    FileText,
    Power,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useWeighingScale } from '../hooks/useWeighingScale';
import { useBluetoothPrinter } from '../hooks/useBluetoothPrinter';
import { startSubscriptionCheckout } from '../utils/razorpay';
import { PLANS, ADDONS, calculatePlanTotal } from '../utils/plans';
import GettingStarted from './GettingStarted';
import PhoneVerifyWidget from './PhoneVerifyWidget';
import { BUSINESS_TYPES } from '../utils/industryConfig';

const BusinessDetails = () => {
    const { shopProfile, refreshShopProfile } = useAuth();
    const [searchParams] = useSearchParams();
    const [settingsTab, setSettingsTab] = useState(() => searchParams.get('tab') || 'store'); // 'store' | 'hardware' | 'subscription' | 'backup'
    const [backingUp, setBackingUp] = useState(false);

    useEffect(() => {
        const t = searchParams.get('tab');
        if (t && ['store', 'hardware', 'subscription', 'backup', 'getting-started'].includes(t)) {
            setSettingsTab(t);
        }
    }, [searchParams]);
    const {
        isSerialSupported,
        connected: scaleConnected,
        baudRate,
        setBaudRate,
        liveWeightKg,
        scaleError,
        connectScale,
        disconnectScale,
        tareScale,
        demoEnabled,
        setDemoEnabled,
        demoWeightKg,
        setDemoWeightKg,
    } = useWeighingScale();
    const [defaultThermalMode, setDefaultThermalMode] = useState(
        () => localStorage.getItem('chhotashop_thermal_mode') || 'thermal'
    );
    const {
        isBluetoothSupported,
        connected: btConnected,
        printerName: btPrinterName,
        printing: btPrinting,
        printerError: btError,
        connectPrinter,
        disconnectPrinter,
        printTestReceipt,
    } = useBluetoothPrinter();
    const [btTestStatus, setBtTestStatus] = useState('');

    // Editable Shop Profile state
    const [profileForm, setProfileForm] = useState({
        name: import.meta.env.VITE_STORE_NAME || 'CHHOTASHOP SUPERMART',
        phone: import.meta.env.VITE_STORE_PHONE || '',
        address: import.meta.env.VITE_STORE_ADDRESS || '',
        gstin: import.meta.env.VITE_STORE_GSTIN || '',
        fssai: import.meta.env.VITE_STORE_FSSAI || '',
        cin: import.meta.env.VITE_STORE_CIN || '',
        upi_id: import.meta.env.VITE_UPI_ID || '',
        upi_merchant_name: import.meta.env.VITE_UPI_MERCHANT_NAME || '',
        default_gst_rate: 5.0,
        invoice_prefix: 'INV',
        receipt_footer: '*** THANK YOU VISIT AGAIN ***',
        enable_token_slip: false,
        token_counter_label: 'COUNTER / DELIVERY COPY',
        business_type: 'retail',
    });
    const [savingProfile, setSavingProfile] = useState(false);
    const [profileMessage, setProfileMessage] = useState(null);

    // Billing & Locations state
    const [billingStatus, setBillingStatus] = useState(null);
    const [upgrading, setUpgrading] = useState(false);
    const [locations, setLocations] = useState([]);
    const [locForm, setLocForm] = useState({ name: '', code: '', address: '', phone: '' });
    const [locError, setLocError] = useState('');
    const [addingLoc, setAddingLoc] = useState(false);
    const [loadingInvoiceId, setLoadingInvoiceId] = useState(null);

    // CSV Bulk Upload state (preserved)
    const [file, setFile] = useState(null);
    const [isUploading, setIsUploading] = useState(false);
    const [uploadResult, setUploadResult] = useState(null);
    const fileInputRef = useRef(null);

    const loadDetails = async () => {
        try {
            const [pRes, bRes, lRes] = await Promise.allSettled([
                api.get('/shop/profile'),
                api.get('/billing/status'),
                api.get('/locations/'),
            ]);
            if (pRes.status === 'fulfilled') {
                const p = pRes.value.data;
                setProfileForm({
                    name: p.name || '',
                    phone: p.phone || '',
                    address: p.address || '',
                    gstin: p.gstin || '',
                    fssai: p.fssai || '',
                    cin: p.cin || '',
                    upi_id: p.upi_id || '',
                    upi_merchant_name: p.upi_merchant_name || '',
                    default_gst_rate: p.default_gst_rate ?? 5.0,
                    invoice_prefix: p.invoice_prefix || 'INV',
                    receipt_footer: p.receipt_footer || '*** THANK YOU VISIT AGAIN ***',
                    enable_token_slip: Boolean(p.enable_token_slip),
                    token_counter_label: p.token_counter_label || 'COUNTER / DELIVERY COPY',
                    business_type: p.business_type || 'retail',
                });
            }
            if (bRes.status === 'fulfilled') {
                setBillingStatus(bRes.value.data);
            }
            if (lRes.status === 'fulfilled') {
                setLocations(lRes.value.data || []);
            }
        } catch (err) {
            if (shopProfile) {
                setProfileForm((prev) => ({ ...prev, ...shopProfile }));
            }
        }
    };

    const handleAddLocation = async () => {
        if (!locForm.name.trim()) {
            setLocError('Enter a branch or godown name first.');
            return;
        }
        setAddingLoc(true);
        setLocError('');
        try {
            await api.post('/locations/', locForm);
            setLocForm({ name: '', code: '', address: '', phone: '' });
            await loadDetails();
        } catch (err) {
            setLocError(err.response?.data?.detail || 'Could not add location');
        } finally {
            setAddingLoc(false);
        }
    };

    const handleToggleLocation = async (loc) => {
        setLocError('');
        try {
            await api.patch(`/locations/${loc.id}`, { is_active: !loc.is_active });
            await loadDetails();
        } catch (err) {
            setLocError(err.response?.data?.detail || 'Could not update location status');
        }
    };

    const handleDeleteLocation = async (locId) => {
        setLocError('');
        try {
            await api.delete(`/locations/${locId}`);
            await loadDetails();
        } catch (err) {
            setLocError(err.response?.data?.detail || 'Could not delete location');
        }
    };

    const handlePrintGstInvoice = async (paymentId) => {
        setLoadingInvoiceId(paymentId);
        try {
            const res = await api.get(`/billing/payments/${paymentId}/invoice`);
            const inv = res.data;
            const win = window.open('', '_blank', 'width=820,height=900');
            if (!win) {
                alert('Popup blocked! Allow popups to view/print your GST Tax Invoice.');
                return;
            }
            const paidDate = inv.paid_at ? new Date(inv.paid_at).toLocaleDateString('en-IN') : new Date().toLocaleDateString('en-IN');
            win.document.write(`<!doctype html><html><head><title>${inv.invoice_no}</title>
                <style>
                    body{font-family:Arial,sans-serif;padding:32px;color:#111;max-width:740px;margin:0 auto;}
                    .head{display:flex;justify-content:space-between;border-bottom:2px solid #ea580c;padding-bottom:16px;margin-bottom:20px;}
                    h1{margin:0;color:#ea580c;font-size:22px;}
                    .box{background:#f8fafc;border:1px solid #e2e8f0;padding:14px;border-radius:8px;margin-bottom:18px;font-size:13px;}
                    table{width:100%;border-collapse:collapse;margin-top:10px;font-size:13px;}
                    th,td{border:1px solid #cbd5e1;padding:10px;text-align:left;}
                    th{background:#f1f5f9;}
                    .right{text-align:right;}
                    .total{font-size:16px;font-weight:bold;background:#fff7ed;}
                    @media print{.noprint{display:none;}}
                </style></head><body>
                <div class="noprint" style="text-align:right;margin-bottom:12px;">
                    <button onclick="window.print()" style="padding:8px 16px;background:#ea580c;color:#fff;border:0;border-radius:6px;font-weight:bold;cursor:pointer;">Print / Save PDF</button>
                </div>
                <div class="head">
                    <div>
                        <h1>${inv.supplier_name}</h1>
                        <div style="font-size:12px;color:#555;margin-top:4px;">${inv.supplier_address}<br/>Email: ${inv.supplier_email}</div>
                    </div>
                    <div style="text-align:right;">
                        <div style="font-size:18px;font-weight:bold;">TAX INVOICE</div>
                        <div style="font-size:12px;color:#555;margin-top:4px;">Invoice #: <b>${inv.invoice_no}</b><br/>Date: ${paidDate}<br/>SAC Code: ${inv.sac_code}</div>
                    </div>
                </div>
                <div class="box">
                    <b>Billed To:</b> ${inv.customer_shop_name}<br/>
                    ${inv.customer_address ? `Address: ${inv.customer_address}<br/>` : ''}
                    ${inv.customer_phone ? `Phone: ${inv.customer_phone} • ` : ''}Email: ${inv.customer_email || ''}<br/>
                    ${inv.customer_gstin ? `Buyer GSTIN: <b>${inv.customer_gstin}</b><br/>` : ''}
                    Razorpay Payment ID: <code>${inv.razorpay_payment_id || inv.razorpay_order_id}</code>
                </div>
                <table>
                    <thead><tr><th>Description</th><th>SAC</th><th class="right">Taxable Value</th><th class="right">CGST (9%)</th><th class="right">SGST (9%)</th><th class="right">Total (INR)</th></tr></thead>
                    <tbody>
                        <tr>
                            <td>${inv.plan_label}</td>
                            <td>${inv.sac_code}</td>
                            <td class="right">₹${Number(inv.taxable_value).toFixed(2)}</td>
                            <td class="right">₹${Number(inv.cgst).toFixed(2)}</td>
                            <td class="right">₹${Number(inv.sgst).toFixed(2)}</td>
                            <td class="right"><b>₹${Number(inv.amount_inr).toFixed(2)}</b></td>
                        </tr>
                        <tr class="total">
                            <td colspan="5" class="right">Grand Total Paid (${inv.currency})</td>
                            <td class="right">₹${Number(inv.amount_inr).toFixed(2)}</td>
                        </tr>
                    </tbody>
                </table>
                <p style="font-size:11px;color:#64748b;margin-top:24px;">Computer-generated SaaS Subscription Tax Invoice. For support write to chhotashop@gmail.com.</p>
                </body></html>`);
            win.document.close();
        } catch (err) {
            alert(err.response?.data?.detail || 'Could not load GST invoice');
        } finally {
            setLoadingInvoiceId(null);
        }
    };

    useEffect(() => {
        loadDetails();
    }, []);

    const handleSaveProfile = async (e) => {
        e.preventDefault();
        setSavingProfile(true);
        setProfileMessage(null);
        try {
            await api.put('/shop/profile', {
                ...profileForm,
                default_gst_rate: parseFloat(profileForm.default_gst_rate) || 0,
            });
            await refreshShopProfile();
            setProfileMessage({ type: 'success', text: 'Store profile & UPI settings saved!' });
        } catch (err) {
            setProfileMessage({
                type: 'error',
                text: err.response?.data?.detail || 'Failed to save store profile',
            });
        } finally {
            setSavingProfile(false);
        }
    };

    const [wizardStep, setWizardStep] = useState(1); // 1: Plan | 2: Add-Ons | 3: Pay | 4: Confirmation
    const [selectedPlanId, setSelectedPlanId] = useState('professional');
    const [billingCycle, setBillingCycle] = useState('annual');
    const [addons, setAddons] = useState({
        extra_users: 0,
        extra_registers: 0,
        extra_locations: 0,
    });
    const [confirmedOrderSummary, setConfirmedOrderSummary] = useState(null);

    const adjustAddon = (key, delta) => {
        setAddons((prev) => ({
            ...prev,
            [key]: Math.max(0, (prev[key] || 0) + delta),
        }));
    };

    const planSummary = calculatePlanTotal(selectedPlanId, billingCycle, addons);

    const handleUpgradePlan = async () => {
        setUpgrading(true);
        await startSubscriptionCheckout({
            planPayload: {
                plan_id: selectedPlanId,
                billing_cycle: billingCycle,
                extra_users: addons.extra_users,
                extra_registers: addons.extra_registers,
                extra_locations: addons.extra_locations,
            },
            onSuccess: async (statusData) => {
                setBillingStatus(statusData);
                await refreshShopProfile();
                setConfirmedOrderSummary({
                    planName: planSummary.plan.name,
                    billingCycle,
                    grandTotal: planSummary.grandTotal,
                    statusData,
                });
                setUpgrading(false);
                setWizardStep(4);
            },
            onError: (msg) => {
                setUpgrading(false);
                alert(msg);
            },
        });
    };

    const handleFileChange = (e) => {
        const selected = e.target.files[0];
        if (selected && selected.name.endsWith('.csv')) {
            setFile(selected);
            setUploadResult(null);
        } else {
            alert('Please select a valid .csv file');
        }
    };

    const handleUpload = async () => {
        if (!file) return;
        setIsUploading(true);
        setUploadResult(null);

        const formData = new FormData();
        formData.append('file', file);

        try {
            const response = await api.post('/products/bulk-upload', formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            setUploadResult({ type: 'success', data: response.data });
            setFile(null);
        } catch (error) {
            console.error('Upload failed', error);
            setUploadResult({
                type: 'error',
                message: error.response?.data?.detail?.message || error.response?.data?.detail || 'Upload failed. Please check the CSV format.',
            });
        } finally {
            setIsUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const handleDownloadTemplate = async () => {
        try {
            const response = await api.get('/products/csv-template', { responseType: 'blob' });
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', 'inventory_template.csv');
            document.body.appendChild(link);
            link.click();
            link.parentNode.removeChild(link);
        } catch (error) {
            console.error('Download failed', error);
        }
    };

    const handleDownloadBackup = async () => {
        setBackingUp(true);
        try {
            const response = await api.get('/shop/backup', { responseType: 'blob' });
            const url = window.URL.createObjectURL(new Blob([response.data], { type: 'application/json' }));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `chhotashop_backup_${new Date().toISOString().split('T')[0]}.json`);
            document.body.appendChild(link);
            link.click();
            link.parentNode.removeChild(link);
        } catch (err) {
            alert(err.response?.data?.detail || 'Failed to download shop backup');
        } finally {
            setBackingUp(false);
        }
    };

    return (
        <div className="h-full flex flex-col bg-gray-50 p-6 overflow-y-auto">
            <div className="mb-5">
                <h1 className="text-2xl font-bold text-gray-800 tracking-tight">Settings, Hardware &amp; Data Backup</h1>
                <p className="text-sm text-gray-500 mt-1">Manage your store GST invoice header, UPI QR, Bluetooth printer, subscription &amp; 1-click backup</p>
            </div>

            {/* Zoho-Style Settings Navigation Tabs */}
            <div className="flex flex-wrap gap-2 border-b border-gray-200 mb-6 shrink-0">
                {[
                    { id: 'store', label: 'Store & Tax Profile', icon: <Store size={15} /> },
                    { id: 'hardware', label: 'Hardware (BT Printer & Scale)', icon: <Printer size={15} /> },
                    { id: 'subscription', label: 'Subscription & Plan', icon: <Crown size={15} /> },
                    { id: 'backup', label: 'Data Backup & Bulk CSV', icon: <Database size={15} /> },
                    { id: 'getting-started', label: 'Get Started Guide', icon: <Sparkles size={15} /> },
                ].map((t) => (
                    <button
                        key={t.id}
                        type="button"
                        onClick={() => setSettingsTab(t.id)}
                        className={`px-4 py-2.5 text-xs font-bold border-b-2 flex items-center gap-1.5 transition ${
                            settingsTab === t.id
                                ? 'border-orange-600 text-orange-600'
                                : 'border-transparent text-gray-500 hover:text-gray-800'
                        }`}
                    >
                        {t.icon} {t.label}
                    </button>
                ))}
            </div>

            {settingsTab === 'getting-started' && (
                <GettingStarted embedded={true} />
            )}

            <form onSubmit={handleSaveProfile} className={`grid grid-cols-1 lg:grid-cols-2 gap-6 max-w-6xl ${settingsTab === 'getting-started' ? 'hidden' : ''}`}>
                {/* Store Profile */}
                <div className={`bg-white p-6 rounded-xl border border-gray-200 shadow-sm space-y-4 ${settingsTab !== 'store' ? 'hidden' : ''}`}>
                    <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-orange-100 text-orange-600 rounded-lg flex items-center justify-center">
                                <Store size={20} />
                            </div>
                            <h2 className="text-lg font-bold text-gray-800">Store Profile (Invoice Header)</h2>
                        </div>
                    </div>

                    {profileMessage && (
                        <div
                            className={`p-3 rounded-lg text-xs font-bold border ${
                                profileMessage.type === 'success'
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                    : 'bg-red-50 border-red-200 text-red-700'
                            }`}
                        >
                            {profileMessage.text}
                        </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div className="sm:col-span-2">
                            <label className="block text-xs font-semibold text-gray-500 uppercase mb-1.5">Business Type / Industry Mode</label>
                            <div className="grid grid-cols-2 gap-2">
                                {BUSINESS_TYPES.map((bt) => (
                                    <button
                                        key={bt.id}
                                        type="button"
                                        onClick={() =>
                                            setProfileForm((prev) => ({
                                                ...prev,
                                                business_type: bt.id,
                                                enable_token_slip: bt.id === 'sweet_shop' ? true : prev.enable_token_slip,
                                            }))
                                        }
                                        className={`text-left p-2.5 rounded-xl border transition ${
                                            profileForm.business_type === bt.id
                                                ? 'border-orange-600 bg-orange-50 ring-1 ring-orange-200'
                                                : 'border-gray-200 bg-gray-50 hover:border-orange-300'
                                        }`}
                                    >
                                        <p className={`text-xs font-bold ${profileForm.business_type === bt.id ? 'text-orange-700' : 'text-gray-800'}`}>
                                            {bt.shortLabel}
                                        </p>
                                        <p className="text-[10px] text-gray-500 mt-0.5 leading-tight">{bt.subtitle}</p>
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div className="sm:col-span-2">
                            <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Store Name *</label>
                            <input
                                type="text"
                                required
                                value={profileForm.name}
                                onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                                className="w-full border border-gray-200 rounded-lg px-3.5 py-2 text-sm font-medium focus:ring-2 focus:ring-orange-500 outline-none"
                            />
                        </div>
                        <div className="sm:col-span-2">
                            <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Address</label>
                            <textarea
                                value={profileForm.address}
                                onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                                className="w-full border border-gray-200 rounded-lg px-3.5 py-2 text-sm h-16 resize-none focus:ring-2 focus:ring-orange-500 outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Store Phone</label>
                            <input
                                type="text"
                                value={profileForm.phone}
                                onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                                className="w-full border border-gray-200 rounded-lg px-3.5 py-2 text-sm focus:ring-2 focus:ring-orange-500 outline-none"
                            />
                        </div>
                        <PhoneVerifyWidget
                            initialPhone={profileForm.phone}
                            verifiedAt={shopProfile?.phone_verified_at}
                            onVerified={async () => {
                                await refreshShopProfile();
                                await loadDetails();
                            }}
                        />
                        <div>
                            <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">GSTIN</label>
                            <input
                                type="text"
                                value={profileForm.gstin}
                                onChange={(e) => setProfileForm({ ...profileForm, gstin: e.target.value })}
                                className="w-full border border-gray-200 rounded-lg px-3.5 py-2 text-sm uppercase focus:ring-2 focus:ring-orange-500 outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">FSSAI No</label>
                            <input
                                type="text"
                                value={profileForm.fssai}
                                onChange={(e) => setProfileForm({ ...profileForm, fssai: e.target.value })}
                                className="w-full border border-gray-200 rounded-lg px-3.5 py-2 text-sm focus:ring-2 focus:ring-orange-500 outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Default GST %</label>
                            <select
                                value={profileForm.default_gst_rate}
                                onChange={(e) => setProfileForm({ ...profileForm, default_gst_rate: parseFloat(e.target.value) })}
                                className="w-full border border-gray-200 rounded-lg px-3.5 py-2 text-sm bg-white focus:ring-2 focus:ring-orange-500 outline-none"
                            >
                                <option value="0">0% (Exempt / Nil)</option>
                                <option value="3">3% (Gold / Bullion)</option>
                                <option value="5">5% (Merit / Daily FMCG)</option>
                                <option value="18">18% (Standard)</option>
                                <option value="40">40% (Luxury / Sin)</option>
                                {![0, 3, 5, 18, 40].includes(Number(profileForm.default_gst_rate)) && profileForm.default_gst_rate !== '' && profileForm.default_gst_rate !== null && profileForm.default_gst_rate !== undefined && (
                                    <option value={profileForm.default_gst_rate}>{profileForm.default_gst_rate}% (Legacy)</option>
                                )}
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Invoice Prefix</label>
                            <input
                                type="text"
                                value={profileForm.invoice_prefix}
                                onChange={(e) => setProfileForm({ ...profileForm, invoice_prefix: e.target.value })}
                                className="w-full border border-gray-200 rounded-lg px-3.5 py-2 text-sm uppercase focus:ring-2 focus:ring-orange-500 outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Receipt Footer</label>
                            <input
                                type="text"
                                value={profileForm.receipt_footer}
                                onChange={(e) => setProfileForm({ ...profileForm, receipt_footer: e.target.value })}
                                className="w-full border border-gray-200 rounded-lg px-3.5 py-2 text-sm focus:ring-2 focus:ring-orange-500 outline-none"
                            />
                        </div>
                    </div>
                </div>

                {/* Right Column: UPI + Subscription */}
                <div className={`space-y-6 ${settingsTab === 'backup' ? 'hidden' : ''}`}>
                    <div className={`bg-white p-6 rounded-xl border border-gray-200 shadow-sm space-y-4 ${settingsTab !== 'store' ? 'hidden' : ''}`}>
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-green-100 text-green-600 rounded-lg flex items-center justify-center">
                                <CreditCard size={20} />
                            </div>
                            <h2 className="text-lg font-bold text-gray-800">Digital Payments (UPI QR)</h2>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div>
                                <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Merchant UPI ID (VPA)</label>
                                <input
                                    type="text"
                                    value={profileForm.upi_id}
                                    onChange={(e) => setProfileForm({ ...profileForm, upi_id: e.target.value })}
                                    placeholder="e.g. yourshop@okaxis"
                                    className="w-full border border-gray-200 rounded-lg px-3.5 py-2 text-sm focus:ring-2 focus:ring-orange-500 outline-none"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">UPI Merchant Name</label>
                                <input
                                    type="text"
                                    value={profileForm.upi_merchant_name}
                                    onChange={(e) => setProfileForm({ ...profileForm, upi_merchant_name: e.target.value })}
                                    className="w-full border border-gray-200 rounded-lg px-3.5 py-2 text-sm focus:ring-2 focus:ring-orange-500 outline-none"
                                />
                            </div>
                        </div>
                        <button
                            type="submit"
                            disabled={savingProfile}
                            className="w-full py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-lg font-bold text-sm flex items-center justify-center gap-2 shadow transition"
                        >
                            <Save size={16} />
                            {savingProfile ? 'Saving...' : 'Save Store & UPI Settings'}
                        </button>
                    </div>

                    {/* Multi-Location Branches & Godowns Card (Store Tab) */}
                    <div className={`bg-white p-6 rounded-xl border border-gray-200 shadow-sm space-y-4 ${settingsTab !== 'store' ? 'hidden' : ''}`}>
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 bg-blue-100 text-blue-600 rounded-lg flex items-center justify-center">
                                    <MapPin size={20} />
                                </div>
                                <div>
                                    <h2 className="text-lg font-bold text-gray-800">Store Locations &amp; Godowns</h2>
                                    <p className="text-xs text-gray-500">
                                        {billingStatus?.active_locations ?? locations.filter((l) => l.is_active).length} /{' '}
                                        {billingStatus?.max_locations ?? 'Unlimited'} active locations used
                                    </p>
                                </div>
                            </div>
                        </div>

                        {locError && (
                            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-bold text-red-700">
                                {locError}{' '}
                                <button
                                    type="button"
                                    onClick={() => setSettingsTab('subscription')}
                                    className="underline ml-1 text-orange-700"
                                >
                                    Upgrade Plan →
                                </button>
                            </div>
                        )}

                        <div className="space-y-2 max-h-60 overflow-y-auto">
                            {locations.map((loc) => (
                                <div
                                    key={loc.id}
                                    className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                                        loc.is_active ? 'bg-slate-50 border-slate-200' : 'bg-gray-100 border-gray-200 opacity-70'
                                    }`}
                                >
                                    <div className="min-w-0">
                                        <p className="font-bold text-gray-900 truncate">
                                            {loc.name}
                                            {loc.code && <span className="ml-1.5 text-[10px] px-1.5 py-0.5 bg-white border rounded font-mono">{loc.code}</span>}
                                            {loc.is_primary && <span className="ml-1.5 text-[10px] px-1.5 py-0.5 bg-orange-100 text-orange-700 rounded font-bold">Primary</span>}
                                        </p>
                                        {(loc.address || loc.phone) && (
                                            <p className="text-[11px] text-gray-500 truncate mt-0.5">
                                                {[loc.address, loc.phone].filter(Boolean).join(' • ')}
                                            </p>
                                        )}
                                    </div>
                                    {!loc.is_primary && (
                                        <div className="flex items-center gap-1.5 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => handleToggleLocation(loc)}
                                                className="p-1.5 rounded-lg border bg-white hover:bg-gray-50 text-gray-600"
                                                title={loc.is_active ? 'Deactivate' : 'Activate'}
                                            >
                                                <Power size={13} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteLocation(loc.id)}
                                                className="p-1.5 rounded-lg border bg-white hover:bg-red-50 text-red-600"
                                                title="Delete Location"
                                            >
                                                <Trash2 size={13} />
                                            </button>
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>

                        <div className="border-t pt-3 space-y-2.5">
                            <p className="text-xs font-bold text-gray-600 uppercase">Add New Branch / Godown</p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <input
                                    type="text"
                                    value={locForm.name}
                                    onChange={(e) => setLocForm({ ...locForm, name: e.target.value })}
                                    placeholder="Branch Name (e.g. City Mall Branch)"
                                    className="border border-gray-200 rounded-lg px-3 py-2 text-xs"
                                />
                                <input
                                    type="text"
                                    value={locForm.code}
                                    onChange={(e) => setLocForm({ ...locForm, code: e.target.value })}
                                    placeholder="Short Code (e.g. BR2)"
                                    className="border border-gray-200 rounded-lg px-3 py-2 text-xs uppercase"
                                />
                                <input
                                    type="text"
                                    value={locForm.address}
                                    onChange={(e) => setLocForm({ ...locForm, address: e.target.value })}
                                    placeholder="Address (Optional)"
                                    className="border border-gray-200 rounded-lg px-3 py-2 text-xs"
                                />
                                <input
                                    type="text"
                                    value={locForm.phone}
                                    onChange={(e) => setLocForm({ ...locForm, phone: e.target.value })}
                                    placeholder="Branch Phone (Optional)"
                                    className="border border-gray-200 rounded-lg px-3 py-2 text-xs"
                                />
                            </div>
                            <button
                                type="button"
                                onClick={handleAddLocation}
                                disabled={addingLoc}
                                className="w-full py-2 bg-slate-900 hover:bg-black text-white rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5"
                            >
                                <Plus size={14} /> {addingLoc ? 'Adding Location...' : 'Add Store Location'}
                            </button>
                        </div>
                    </div>

                    {/* Subscription 4-Step Wizard Card */}
                    <div className={`bg-white p-6 rounded-xl border border-orange-200 shadow-sm space-y-5 ${settingsTab !== 'subscription' ? 'hidden' : ''}`}>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 bg-amber-100 text-amber-600 rounded-lg flex items-center justify-center">
                                    <Crown size={20} />
                                </div>
                                <div>
                                    <h2 className="text-lg font-bold text-gray-800">ChhotaShop Subscription &amp; Add-Ons</h2>
                                    <p className="text-xs text-gray-500">
                                        Current Plan:{' '}
                                        <span className="font-bold uppercase text-gray-800">
                                            {billingStatus?.plan_type || 'trial'}
                                        </span>
                                        {' • '}Status:{' '}
                                        <span className="font-bold uppercase text-orange-600">
                                            {billingStatus?.effective_status || 'trialing'}
                                        </span>
                                        {billingStatus?.is_active && ` • ${billingStatus.days_remaining} days left`}
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Live Plan Usage vs Limits */}
                        {billingStatus?.plan_tier && (
                            <div className="grid grid-cols-3 gap-2 text-center text-xs">
                                <div className="rounded-lg border border-gray-200 bg-gray-50 p-2">
                                    <p className="font-bold text-gray-500 uppercase text-[10px]">Users</p>
                                    <p className="font-black text-gray-900">
                                        {billingStatus.active_users ?? '-'} / {billingStatus.max_users ?? 'Unlimited'}
                                    </p>
                                </div>
                                <div className="rounded-lg border border-gray-200 bg-gray-50 p-2">
                                    <p className="font-bold text-gray-500 uppercase text-[10px]">Open Registers</p>
                                    <p className="font-black text-gray-900">
                                        {billingStatus.active_registers ?? 0} / {billingStatus.max_registers ?? 'Unlimited'}
                                    </p>
                                </div>
                                <div className="rounded-lg border border-gray-200 bg-gray-50 p-2">
                                    <p className="font-bold text-gray-500 uppercase text-[10px]">Locations</p>
                                    <p className="font-black text-gray-900">
                                        {billingStatus.active_locations ?? 1} / {billingStatus.max_locations ?? 'Unlimited'}
                                    </p>
                                </div>
                            </div>
                        )}

                        {/* 4-Step Indicator */}
                        <div className="grid grid-cols-4 gap-1.5 bg-gray-50 p-1.5 rounded-xl border border-gray-200 text-center">
                            {[
                                { step: 1, label: '1. Plan' },
                                { step: 2, label: '2. Add-Ons' },
                                { step: 3, label: '3. Pay' },
                                { step: 4, label: '4. Done' },
                            ].map((s) => (
                                <button
                                    key={s.step}
                                    type="button"
                                    onClick={() => s.step < 4 && setWizardStep(s.step)}
                                    disabled={s.step === 4 && wizardStep !== 4}
                                    className={`py-1.5 px-2 rounded-lg text-xs font-bold transition ${
                                        wizardStep === s.step
                                            ? 'bg-orange-600 text-white shadow-xs'
                                            : wizardStep > s.step
                                            ? 'bg-emerald-50 text-emerald-700'
                                            : 'text-gray-500'
                                    }`}
                                >
                                    {s.label}
                                </button>
                            ))}
                        </div>

                        {/* Step 1: Select Plan & Cycle */}
                        {wizardStep === 1 && (
                            <div className="space-y-4">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold text-gray-600 uppercase">Billing Cycle</span>
                                    <div className="inline-flex bg-gray-100 p-0.5 rounded-lg">
                                        <button
                                            type="button"
                                            onClick={() => setBillingCycle('annual')}
                                            className={`px-3 py-1 rounded-md text-xs font-bold transition ${
                                                billingCycle === 'annual' ? 'bg-white text-orange-600 shadow-xs' : 'text-gray-600'
                                            }`}
                                        >
                                            Annual (Save 17%)
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setBillingCycle('monthly')}
                                            className={`px-3 py-1 rounded-md text-xs font-bold transition ${
                                                billingCycle === 'monthly' ? 'bg-white text-orange-600 shadow-xs' : 'text-gray-600'
                                            }`}
                                        >
                                            Monthly
                                        </button>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                    {PLANS.map((plan) => {
                                        const active = selectedPlanId === plan.id;
                                        const price = billingCycle === 'annual' ? plan.annualTotalInr : plan.monthlyInr;
                                        return (
                                            <button
                                                key={plan.id}
                                                type="button"
                                                onClick={() => setSelectedPlanId(plan.id)}
                                                className={`text-left p-3.5 rounded-xl border transition ${
                                                    active
                                                        ? 'border-orange-600 bg-orange-50 ring-2 ring-orange-200'
                                                        : 'border-gray-200 hover:border-orange-300 bg-white'
                                                }`}
                                            >
                                                <div className="flex items-center justify-between">
                                                    <span className="text-xs font-extrabold uppercase text-gray-900">{plan.name}</span>
                                                    {plan.popular && (
                                                        <span className="text-[10px] font-bold bg-orange-600 text-white px-2 py-0.5 rounded-full">
                                                            Popular
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-xl font-black text-gray-900 mt-2">
                                                    ₹{price.toLocaleString('en-IN')}
                                                    <span className="text-xs font-semibold text-gray-500">
                                                        /{billingCycle === 'annual' ? 'yr' : 'mo'}
                                                    </span>
                                                </p>
                                                <p className="text-[11px] text-gray-500 mt-1">
                                                    {plan.limits[0]} • {plan.limits[1]} • {plan.limits[2]}
                                                </p>
                                            </button>
                                        );
                                    })}
                                </div>

                                <button
                                    type="button"
                                    onClick={() => setWizardStep(2)}
                                    className="w-full py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-lg font-bold text-sm inline-flex items-center justify-center gap-2 transition"
                                >
                                    Continue to Add-Ons <ArrowRight size={16} />
                                </button>
                            </div>
                        )}

                        {/* Step 2: Modular Add-Ons */}
                        {wizardStep === 2 && (
                            <div className="space-y-4">
                                <div className="space-y-2.5">
                                    {ADDONS.map((addon) => {
                                        const qty = addons[addon.key] || 0;
                                        const unitPrice = billingCycle === 'annual' ? addon.annualInr : addon.monthlyInr;
                                        return (
                                            <div
                                                key={addon.key}
                                                className="flex items-center justify-between p-3 rounded-xl border border-gray-200 bg-gray-50"
                                            >
                                                <div>
                                                    <p className="text-sm font-bold text-gray-900">{addon.label}</p>
                                                    <p className="text-xs text-gray-500">
                                                        ₹{unitPrice.toLocaleString('en-IN')} /{addon.unit}/
                                                        {billingCycle === 'annual' ? 'yr' : 'mo'}
                                                    </p>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => adjustAddon(addon.key, -1)}
                                                        className="w-7 h-7 rounded-lg bg-white border border-gray-300 flex items-center justify-center hover:bg-gray-100"
                                                    >
                                                        <Minus size={14} />
                                                    </button>
                                                    <span className="w-6 text-center text-sm font-bold">{qty}</span>
                                                    <button
                                                        type="button"
                                                        onClick={() => adjustAddon(addon.key, 1)}
                                                        className="w-7 h-7 rounded-lg bg-white border border-gray-300 flex items-center justify-center hover:bg-gray-100"
                                                    >
                                                        <Plus size={14} />
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>

                                <div className="flex gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setWizardStep(1)}
                                        className="px-4 py-2.5 border border-gray-300 rounded-lg font-bold text-xs text-gray-700 inline-flex items-center gap-1"
                                    >
                                        <ArrowLeft size={14} /> Back
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setWizardStep(3)}
                                        className="flex-1 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-lg font-bold text-sm inline-flex items-center justify-center gap-2 transition"
                                    >
                                        Review &amp; Pay (₹{planSummary.grandTotal.toLocaleString('en-IN')}) <ArrowRight size={16} />
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* Step 3: Order Summary & Pay */}
                        {wizardStep === 3 && (
                            <div className="space-y-4">
                                <div className="bg-orange-50 border border-orange-200 rounded-xl p-4 space-y-2 text-xs">
                                    <div className="flex justify-between font-bold text-gray-900">
                                        <span>
                                            ChhotaShop {planSummary.plan.name} ({billingCycle === 'annual' ? 'Annual' : 'Monthly'})
                                        </span>
                                        <span>₹{planSummary.baseTotal.toLocaleString('en-IN')}</span>
                                    </div>
                                    {planSummary.addonBreakdown
                                        .filter((a) => a.qty > 0)
                                        .map((a) => (
                                            <div key={a.key} className="flex justify-between text-gray-600">
                                                <span>
                                                    {a.label} × {a.qty}
                                                </span>
                                                <span>₹{a.subtotal.toLocaleString('en-IN')}</span>
                                            </div>
                                        ))}
                                    <div className="border-t border-orange-200 pt-2 flex justify-between text-sm font-black text-orange-700">
                                        <span>Total Payable Now</span>
                                        <span>₹{planSummary.grandTotal.toLocaleString('en-IN')}</span>
                                    </div>
                                </div>

                                <p className="text-[11px] text-gray-500 leading-relaxed">
                                    By clicking Pay via Razorpay, you agree to ChhotaShop’s{' '}
                                    <Link to="/terms" target="_blank" className="text-orange-600 font-semibold hover:underline">
                                        Terms of Service
                                    </Link>
                                    ,{' '}
                                    <Link to="/privacy" target="_blank" className="text-orange-600 font-semibold hover:underline">
                                        Privacy Policy
                                    </Link>
                                    , and{' '}
                                    <Link to="/refund-policy" target="_blank" className="text-orange-600 font-semibold hover:underline">
                                        Refund Policy
                                    </Link>
                                    .
                                </p>

                                <div className="flex gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setWizardStep(2)}
                                        className="px-4 py-2.5 border border-gray-300 rounded-lg font-bold text-xs text-gray-700 inline-flex items-center gap-1"
                                    >
                                        <ArrowLeft size={14} /> Add-Ons
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleUpgradePlan}
                                        disabled={upgrading}
                                        className="flex-1 py-2.5 bg-gray-900 hover:bg-black text-white rounded-lg font-bold text-sm shadow transition"
                                    >
                                        {upgrading
                                            ? 'Opening Razorpay...'
                                            : `Pay ₹${planSummary.grandTotal.toLocaleString('en-IN')} via Razorpay`}
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* Step 4: Confirmation */}
                        {wizardStep === 4 && (
                            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 text-center space-y-2">
                                <CheckCircle2 size={32} className="text-emerald-600 mx-auto" />
                                <h3 className="font-extrabold text-emerald-900 text-base">
                                    Subscription Activated!
                                </h3>
                                <p className="text-xs text-emerald-800">
                                    ChhotaShop {confirmedOrderSummary?.planName} (₹
                                    {confirmedOrderSummary?.grandTotal?.toLocaleString('en-IN')}) is now active for{' '}
                                    {confirmedOrderSummary?.statusData?.days_remaining || 365} days.
                                </p>
                                <button
                                    type="button"
                                    onClick={() => setWizardStep(1)}
                                    className="mt-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold"
                                >
                                    Done
                                </button>
                            </div>
                        )}

                        {billingStatus?.payments?.length > 0 && (
                            <div className="border-t pt-3">
                                <p className="text-[11px] font-bold text-gray-400 uppercase mb-1.5">Recent License Payments</p>
                                <div className="space-y-1.5 max-h-36 overflow-y-auto text-xs">
                                    {billingStatus.payments.map((p) => (
                                        <div key={p.id} className="flex items-center justify-between gap-2 text-gray-600 bg-gray-50 px-2.5 py-1.5 rounded-lg">
                                            <span className="truncate">{p.razorpay_payment_id || p.razorpay_order_id}</span>
                                            <div className="flex items-center gap-2 shrink-0">
                                                <span className="font-bold">
                                                    ₹{(p.amount_paise / 100).toFixed(0)} ({p.status})
                                                </span>
                                                {p.status === 'paid' && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handlePrintGstInvoice(p.id)}
                                                        disabled={loadingInvoiceId === p.id}
                                                        className="px-2 py-0.5 rounded bg-orange-100 hover:bg-orange-200 text-orange-700 font-bold text-[11px] inline-flex items-center gap-1"
                                                    >
                                                        <FileText size={11} />
                                                        {loadingInvoiceId === p.id ? '...' : 'GST Invoice'}
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Hardware: Weighing Scale & Thermal Printer */}
                    <div className={`bg-white p-6 rounded-xl border border-gray-200 shadow-sm space-y-4 ${settingsTab !== 'hardware' ? 'hidden' : ''}`}>
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 bg-emerald-100 text-emerald-700 rounded-lg flex items-center justify-center">
                                    <Scale size={20} />
                                </div>
                                <div>
                                    <h2 className="text-lg font-bold text-gray-800">Weighing Scale &amp; Printer</h2>
                                    <p className="text-xs text-gray-500">Connect USB serial weight scale &amp; pick thermal roll width</p>
                                </div>
                            </div>
                            <span className="text-sm font-black font-mono text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                                {liveWeightKg.toFixed(3)} kg
                            </span>
                        </div>

                        {scaleError && (
                            <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs">
                                {scaleError}
                            </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Scale Baud Rate</label>
                                <select
                                    value={baudRate}
                                    onChange={(e) => setBaudRate(parseInt(e.target.value, 10))}
                                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                                >
                                    <option value={4800}>4800</option>
                                    <option value={9600}>9600 (Default)</option>
                                    <option value={19200}>19200</option>
                                    <option value={115200}>115200</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-gray-500 uppercase mb-1 flex items-center gap-1">
                                    <Printer size={12} /> Default Thermal Paper
                                </label>
                                <select
                                    value={defaultThermalMode}
                                    onChange={(e) => {
                                        setDefaultThermalMode(e.target.value);
                                        localStorage.setItem('chhotashop_thermal_mode', e.target.value);
                                    }}
                                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                                >
                                    <option value="thermal">80mm Standard Roll</option>
                                    <option value="thermal58">58mm Compact Bluetooth Roll</option>
                                </select>
                            </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                            {scaleConnected ? (
                                <button
                                    type="button"
                                    onClick={disconnectScale}
                                    className="px-4 py-2 bg-red-50 text-red-700 border border-red-200 rounded-lg text-xs font-bold"
                                >
                                    Disconnect USB Scale
                                </button>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => connectScale(baudRate)}
                                    disabled={!isSerialSupported}
                                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-300 text-white rounded-lg text-xs font-bold"
                                >
                                    Connect USB Scale (Web Serial)
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={tareScale}
                                className="px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-bold"
                            >
                                Tare (0)
                            </button>
                            <label className="flex items-center gap-2 text-xs font-bold text-gray-700 ml-auto cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={demoEnabled}
                                    onChange={(e) => setDemoEnabled(e.target.checked)}
                                    className="accent-emerald-600"
                                />
                                Test Mode
                            </label>
                        </div>

                        {demoEnabled && (
                            <div className="flex items-center gap-2 text-xs">
                                <span className="font-bold text-gray-600">Simulated Weight (kg):</span>
                                <input
                                    type="number"
                                    step="0.05"
                                    min="0"
                                    value={demoWeightKg}
                                    onChange={(e) => setDemoWeightKg(e.target.value)}
                                    className="w-28 border rounded px-2.5 py-1 font-bold"
                                />
                            </div>
                        )}

                        {/* Mobile Bluetooth Thermal Printer */}
                        <div className="border-t pt-4 space-y-2.5">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold uppercase text-gray-700 flex items-center gap-1.5">
                                    <Bluetooth size={14} className="text-blue-600" />
                                    Mobile Bluetooth Thermal Printer
                                </span>
                                <span
                                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                        btConnected
                                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                            : 'bg-gray-100 text-gray-500'
                                    }`}
                                >
                                    {btConnected ? `Paired: ${btPrinterName}` : 'Not Paired'}
                                </span>
                            </div>

                            {btError && (
                                <div className="p-2 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs">
                                    {btError}
                                </div>
                            )}
                            {btTestStatus && (
                                <div className="p-2 bg-blue-50 border border-blue-200 text-blue-800 rounded-lg text-xs font-bold">
                                    {btTestStatus}
                                </div>
                            )}

                            <div className="flex flex-wrap gap-2">
                                {btConnected ? (
                                    <button
                                        type="button"
                                        onClick={disconnectPrinter}
                                        className="px-4 py-2 bg-red-50 text-red-700 border border-red-200 rounded-lg text-xs font-bold"
                                    >
                                        Disconnect Printer
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={connectPrinter}
                                        disabled={!isBluetoothSupported}
                                        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white rounded-lg text-xs font-bold"
                                    >
                                        Pair Bluetooth Printer
                                    </button>
                                )}
                                <button
                                    type="button"
                                    disabled={!isBluetoothSupported || btPrinting}
                                    onClick={async () => {
                                        const paperWidth = defaultThermalMode === 'thermal58' ? '58' : '80';
                                        const ok = await printTestReceipt(profileForm, paperWidth);
                                        if (ok) {
                                            setBtTestStatus(`Test receipt sent (${paperWidth}mm)!`);
                                            setTimeout(() => setBtTestStatus(''), 3000);
                                        }
                                    }}
                                    className="px-3.5 py-2 bg-gray-100 hover:bg-gray-200 disabled:opacity-50 text-gray-800 rounded-lg text-xs font-bold"
                                >
                                    {btPrinting ? 'Sending...' : 'Test BT Print'}
                                </button>
                            </div>
                            <p className="text-[11px] text-gray-500">
                                Works directly via Chrome Web Bluetooth on BLE printers (58mm/80mm). For older Classic Bluetooth printers on Android, use the <b>RawBT (Android)</b> button on any invoice.
                            </p>
                        </div>

                        {/* Sweet Shop / Bakery Dual-Part Counter Token Slip */}
                        <div className="border-t pt-4 space-y-2.5">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold uppercase text-gray-700">
                                    Sweet Shop / Counter Token Dual Slip
                                </span>
                                <span
                                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                        profileForm.enable_token_slip
                                            ? 'bg-amber-100 text-amber-800'
                                            : 'bg-gray-100 text-gray-500'
                                    }`}
                                >
                                    {profileForm.enable_token_slip ? 'Enabled' : 'Disabled'}
                                </span>
                            </div>
                            <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={Boolean(profileForm.enable_token_slip)}
                                    onChange={(e) =>
                                        setProfileForm({ ...profileForm, enable_token_slip: e.target.checked })
                                    }
                                    className="accent-orange-600"
                                />
                                Enable Dual-Part Token Receipt (Customer Bill + Counter Delivery Stub)
                            </label>
                            <div>
                                <label className="block text-[11px] font-semibold text-gray-500 uppercase mb-1">
                                    Counter Stub Title
                                </label>
                                <input
                                    type="text"
                                    value={profileForm.token_counter_label}
                                    onChange={(e) =>
                                        setProfileForm({ ...profileForm, token_counter_label: e.target.value })
                                    }
                                    placeholder="e.g. SWEET COUNTER COPY / KITCHEN KOT"
                                    className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm uppercase"
                                />
                            </div>
                            <button
                                type="submit"
                                disabled={savingProfile}
                                className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm"
                            >
                                <Save size={14} /> {savingProfile ? 'Saving...' : 'Save Token Slip Setting'}
                            </button>
                            {profileMessage && (
                                <p
                                    className={`text-xs font-bold ${
                                        profileMessage.type === 'success' ? 'text-emerald-700' : 'text-red-600'
                                    }`}
                                >
                                    {profileMessage.text}
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            </form>

            {/* 1-Click Full Shop Data Backup Card */}
            {settingsTab === 'backup' && (
                <div className="bg-white p-6 rounded-xl border border-emerald-200 shadow-sm max-w-6xl mb-6 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <div className="w-11 h-11 bg-emerald-100 text-emerald-700 rounded-xl flex items-center justify-center">
                            <Database size={22} />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-gray-800">1-Click Full Shop Data Backup (JSON)</h2>
                            <p className="text-xs text-gray-500">
                                Download a complete offline backup of your Products, Batches, Customers, Udhaar Ledger, Vendors, Purchases, Expenses &amp; Sales Invoices.
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        disabled={backingUp}
                        onClick={handleDownloadBackup}
                        className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg font-bold text-sm flex items-center gap-2 shadow"
                    >
                        <Download size={16} />
                        {backingUp ? 'Exporting Backup...' : 'Download Full Shop Backup'}
                    </button>
                </div>
            )}

            {/* Bulk Inventory Upload (Preserved 100%) */}
            <div className={`bg-white p-6 rounded-xl border border-gray-200 shadow-sm max-w-6xl mt-2 ${settingsTab !== 'backup' ? 'hidden' : ''}`}>
                <div className="flex items-center justify-between mb-6 border-b border-gray-100 pb-4">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-blue-100 text-blue-600 rounded-lg flex items-center justify-center">
                            <UploadCloud size={20} />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-gray-800">Bulk Inventory Upload</h2>
                            <p className="text-xs text-gray-500 font-medium">Add or update thousands of products instantly via CSV</p>
                        </div>
                    </div>
                    <button
                        onClick={handleDownloadTemplate}
                        className="flex items-center gap-2 px-4 py-2 bg-gray-50 text-gray-700 border border-gray-200 rounded-lg hover:bg-gray-100 transition-colors text-sm font-semibold shadow-sm"
                    >
                        <Download size={16} />
                        Download Template
                    </button>
                </div>

                <div className="space-y-4 max-w-2xl mx-auto">
                    {uploadResult && (
                        <div
                            className={`p-4 rounded-lg border flex items-start gap-3 ${
                                uploadResult.type === 'success'
                                    ? 'bg-green-50 border-green-200 text-green-800'
                                    : 'bg-red-50 border-red-200 text-red-800'
                            }`}
                        >
                            {uploadResult.type === 'success' ? (
                                <CheckCircle2 className="mt-0.5 shrink-0" size={18} />
                            ) : (
                                <AlertCircle className="mt-0.5 shrink-0" size={18} />
                            )}
                            <div>
                                <h4 className="font-bold text-sm">
                                    {uploadResult.type === 'success'
                                        ? `Successfully processed ${uploadResult.data.success_count} items!`
                                        : 'Upload Failed'}
                                </h4>
                                {uploadResult.type === 'error' && <p className="text-xs mt-1">{uploadResult.message}</p>}
                                {uploadResult.type === 'success' && uploadResult.data.errors?.length > 0 && (
                                    <div className="mt-2 space-y-1">
                                        <p className="text-xs font-semibold text-amber-600">Warnings/Skipped rows:</p>
                                        <ul className="text-xs opacity-80 list-disc pl-4">
                                            {uploadResult.data.errors.slice(0, 5).map((err, i) => (
                                                <li key={i}>{err}</li>
                                            ))}
                                            {uploadResult.data.errors.length > 5 && (
                                                <li>...and {uploadResult.data.errors.length - 5} more</li>
                                            )}
                                        </ul>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    <div
                        className={`border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center text-center transition-colors ${
                            file
                                ? 'border-blue-400 bg-blue-50/50'
                                : 'border-gray-300 hover:border-gray-400 bg-gray-50 hover:bg-gray-100'
                        }`}
                    >
                        <input
                            type="file"
                            accept=".csv"
                            className="hidden"
                            ref={fileInputRef}
                            onChange={handleFileChange}
                        />

                        <UploadCloud size={40} className={file ? 'text-blue-500 mb-3' : 'text-gray-400 mb-3'} />

                        <h3 className="font-bold text-gray-800 mb-1">
                            {file ? file.name : 'Drag & Drop CSV file here'}
                        </h3>
                        <p className="text-xs text-gray-500 max-w-xs mx-auto">
                            Ensure your file matches the template headers. Maximum file size 5MB.
                        </p>

                        <div className="mt-6 flex gap-3">
                            <button
                                onClick={() => fileInputRef.current?.click()}
                                className="px-5 py-2.5 bg-white border border-gray-200 text-gray-700 font-semibold rounded-lg shadow-sm hover:bg-gray-50 text-sm transition-colors"
                            >
                                Browse Files
                            </button>
                            {file && (
                                <button
                                    onClick={handleUpload}
                                    disabled={isUploading}
                                    className="px-5 py-2.5 bg-blue-600 text-white font-bold rounded-lg shadow-sm shadow-blue-500/30 hover:bg-blue-700 text-sm transition-colors disabled:opacity-50 flex items-center gap-2"
                                >
                                    {isUploading ? (
                                        <>
                                            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                            Uploading...
                                        </>
                                    ) : (
                                        'Start Import'
                                    )}
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default BusinessDetails;
