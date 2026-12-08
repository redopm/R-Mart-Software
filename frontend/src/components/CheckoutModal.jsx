import React, { useState, useEffect, useMemo } from 'react';
import api from '../services/api';
import { QRCodeSVG } from 'qrcode.react';
import { X, CreditCard, Banknote, BookUser, Smartphone, UserPlus, WifiOff, Split, Wallet } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { getIndustryConfig } from '../utils/industryConfig';
import {
    cacheCustomers,
    getCachedCustomers,
    queueOfflineSale,
    decrementCachedStock,
    getPendingSales,
} from '../utils/offlineStore';
import InvoiceViewer from './InvoiceViewer';

const CheckoutModal = ({ onClose, overrideItems = null, tableContext = null, onSettled = null }) => {
    const cartCtx = useCart();
    const { shopProfile } = useAuth();
    const industry = getIndustryConfig(shopProfile?.business_type);
    const activeItems = overrideItems || cartCtx.cartItems;
    const saleType = tableContext ? 'retail' : cartCtx.saleType;
    const clearCart = cartCtx.clearCart;
    const getItemPriceInfo = cartCtx.getItemPriceInfo;
    const cartTotal = useMemo(() => {
        if (!overrideItems) return cartCtx.cartTotal;
        return overrideItems.reduce(
            (sum, item) => sum + Number(item.retail_price || 0) * Number(item.quantity || 0),
            0
        );
    }, [overrideItems, cartCtx.cartTotal]);

    const UPIMerchantID = (shopProfile?.upi_id || '').trim();
    const UPIMerchantName =
        shopProfile?.upi_merchant_name ||
        shopProfile?.name ||
        import.meta.env.VITE_UPI_MERCHANT_NAME ||
        'CHHOTASHOP SUPERMART';

    const [paymentMode, setPaymentMode] = useState('Cash'); // Cash, UPI, Card, Udhaar, Split
    const [discount, setDiscount] = useState(0);
    const [cashTendered, setCashTendered] = useState('');
    const [splitLegs, setSplitLegs] = useState([
        { mode: 'Cash', amount: '' },
        { mode: 'UPI', amount: '' },
    ]);
    const [useStoreCredit, setUseStoreCredit] = useState(false);
    const [useLoyaltyPoints, setUseLoyaltyPoints] = useState(false);
    const [isIgst, setIsIgst] = useState(false);
    const [patientName, setPatientName] = useState('');
    const [doctorName, setDoctorName] = useState('');

    const [customers, setCustomers] = useState([]);
    const [selectedCustomerId, setSelectedCustomerId] = useState('');
    const [customerSearch, setCustomerSearch] = useState('');
    const [quickCustPhone, setQuickCustPhone] = useState('');
    const [quickCustName, setQuickCustName] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [completedSale, setCompletedSale] = useState(null);
    const [errorMsg, setErrorMsg] = useState('');

    const finalAmount = Math.max(0, cartTotal - Number(discount || 0));

    useEffect(() => {
        const loadCustomers = async () => {
            try {
                const res = await api.get('/customers/');
                setCustomers(res.data || []);
                cacheCustomers(res.data || []);
            } catch {
                const cached = await getCachedCustomers();
                setCustomers(cached);
            }
        };
        loadCustomers();
    }, []);

    const filteredCustomers = useMemo(() => {
        const q = customerSearch.trim().toLowerCase();
        if (!q) return customers.slice(0, 25);
        return customers.filter(
            (c) =>
                (c.name || '').toLowerCase().includes(q) ||
                (c.phone_number || '').toLowerCase().includes(q)
        );
    }, [customers, customerSearch]);

    const selectedCustomer = useMemo(
        () => customers.find((c) => String(c.id) === String(selectedCustomerId)) || null,
        [customers, selectedCustomerId]
    );

    const loyaltyDiscount = useMemo(() => {
        if (!useLoyaltyPoints || !selectedCustomer) return 0;
        const pts = Math.floor(Number(selectedCustomer.loyalty_points || 0));
        return Math.max(0, Math.min(Math.floor(finalAmount), pts));
    }, [useLoyaltyPoints, selectedCustomer, finalAmount]);

    const afterLoyaltyAmount = Math.max(0, finalAmount - loyaltyDiscount);

    const storeCreditUsed = useMemo(() => {
        if (!useStoreCredit || !selectedCustomer) return 0;
        return Math.min(afterLoyaltyAmount, Number(selectedCustomer.store_credit_balance || 0));
    }, [useStoreCredit, selectedCustomer, afterLoyaltyAmount]);

    const netDueAfterCredit = Math.max(0, afterLoyaltyAmount - storeCreditUsed);
    const changeToReturn =
        paymentMode === 'Cash' && Number(cashTendered || 0) > netDueAfterCredit
            ? Number(cashTendered) - netDueAfterCredit
            : 0;

    // Auto-prefill Split legs when switching to Split
    useEffect(() => {
        if (paymentMode === 'Split') {
            setSplitLegs([
                { mode: 'Cash', amount: netDueAfterCredit.toFixed(2) },
                { mode: 'UPI', amount: '0' },
            ]);
        }
    }, [paymentMode, netDueAfterCredit]);

    useEffect(() => {
        if (!quickCustPhone.trim()) return;
        const match = customers.find((c) => c.phone_number === quickCustPhone.trim());
        if (match) {
            setSelectedCustomerId(String(match.id));
        }
    }, [quickCustPhone, customers]);

    const updateSplitLeg = (idx, field, val) => {
        const next = [...splitLegs];
        next[idx] = { ...next[idx], [field]: val };
        if (idx === 0 && field === 'amount' && next.length === 2) {
            const first = Math.max(0, Math.min(netDueAfterCredit, parseFloat(val) || 0));
            next[1] = { ...next[1], amount: (netDueAfterCredit - first).toFixed(2) };
        }
        setSplitLegs(next);
    };

    const handleCheckout = async () => {
        if (isSubmitting || completedSale) return;
        setIsSubmitting(true);
        setErrorMsg('');

        try {
            let resolvedCustomer = selectedCustomer;
            let resolvedCustomerId = resolvedCustomer ? resolvedCustomer.id : null;
            let pendingCustomerPayload = null;

            const needsCustomerForUdhaar =
                paymentMode === 'Udhaar' ||
                (paymentMode === 'Split' && splitLegs.some((l) => l.mode === 'Udhaar' && Number(l.amount) > 0));

            if (needsCustomerForUdhaar && !resolvedCustomerId && !quickCustPhone.trim()) {
                setErrorMsg('Select a customer or enter 10-digit phone number for Udhaar!');
                setIsSubmitting(false);
                return;
            }

            if (paymentMode === 'Split') {
                const sumSplit = splitLegs.reduce((s, l) => s + (parseFloat(l.amount) || 0), 0);
                if (Math.abs(sumSplit - netDueAfterCredit) > 0.5) {
                    setErrorMsg(`Split amounts (₹${sumSplit.toFixed(2)}) must equal Net Payable (₹${netDueAfterCredit.toFixed(2)}).`);
                    setIsSubmitting(false);
                    return;
                }
            }

            if (!resolvedCustomerId && quickCustPhone.trim()) {
                const custPayload = {
                    name: quickCustName.trim() || `Customer ${quickCustPhone.trim().slice(-4)}`,
                    phone_number: quickCustPhone.trim(),
                    customer_type: saleType === 'wholesale' ? 'wholesale' : 'retail',
                };
                try {
                    const custRes = await api.post('/customers/', custPayload);
                    resolvedCustomer = custRes.data;
                    resolvedCustomerId = custRes.data.id;
                } catch (custErr) {
                    if (!custErr.response) {
                        pendingCustomerPayload = custPayload;
                        resolvedCustomer = {
                            id: null,
                            name: custPayload.name,
                            phone_number: custPayload.phone_number,
                            customer_type: custPayload.customer_type,
                        };
                    } else {
                        const searchRes = await api.get(`/customers/?search=${encodeURIComponent(quickCustPhone.trim())}`);
                        const match = (searchRes.data || []).find((c) => c.phone_number === quickCustPhone.trim());
                        if (match) {
                            resolvedCustomer = match;
                            resolvedCustomerId = match.id;
                        } else {
                            throw custErr;
                        }
                    }
                }
            }

            const payload = {
                customer_id: resolvedCustomerId,
                sale_type: saleType,
                discount: Number(discount || 0),
                payment_mode: paymentMode,
                cash_tendered: paymentMode === 'Cash' && Number(cashTendered) > 0 ? Number(cashTendered) : null,
                store_credit_used: storeCreditUsed,
                loyalty_points_redeemed: loyaltyDiscount,
                is_igst: isIgst,
                order_type: tableContext?.orderType || null,
                table_number: tableContext?.tableName || null,
                kot_number: tableContext?.kotNumber || null,
                doctor_name: doctorName.trim() || null,
                patient_name: patientName.trim() || null,
                split_payments:
                    paymentMode === 'Split'
                        ? splitLegs
                              .filter((l) => parseFloat(l.amount) > 0)
                              .map((l) => ({ mode: l.mode, amount: parseFloat(l.amount) }))
                        : null,
                items: activeItems.map((item) => {
                    if (overrideItems) {
                        return {
                            product_id: item.product_id,
                            quantity: item.quantity,
                            override_price: Number(item.retail_price),
                        };
                    }
                    const { price, tierName } = getItemPriceInfo(item);
                    return {
                        product_id: item.product_id,
                        quantity: item.quantity,
                        override_price: tierName === 'Custom' ? price : null,
                    };
                }),
            };

            try {
                const res = await api.post('/sales/', payload);
                if (tableContext?.tableId) {
                    try {
                        await api.post(`/tables/${tableContext.tableId}/clear?settled=true`);
                    } catch {}
                }
                setCompletedSale({
                    ...res.data,
                    customer: res.data.customer || resolvedCustomer,
                    customer_phone: resolvedCustomer?.phone_number || quickCustPhone.trim(),
                });
            } catch (err) {
                if (!err.response) {
                    const localId = `OFF-${Date.now().toString().slice(-6)}`;
                    let offlineToken = null;
                    if (shopProfile?.enable_token_slip) {
                        const tokKey = `chhotashop_offline_tok_${new Date().toISOString().split('T')[0]}`;
                        const nextTok = (parseInt(localStorage.getItem(tokKey) || '0', 10) || 0) + 1;
                        localStorage.setItem(tokKey, String(nextTok));
                        offlineToken = nextTok;
                    }
                    const offlinePreview = {
                        invoice_no: localId,
                        token_number: offlineToken,
                        order_type: payload.order_type,
                        table_number: payload.table_number,
                        kot_number: payload.kot_number,
                        doctor_name: payload.doctor_name,
                        patient_name: payload.patient_name,
                        sale_type: saleType,
                        discount: Number(discount || 0),
                        total_amount: cartTotal,
                        final_amount: afterLoyaltyAmount,
                        payment_mode: paymentMode,
                        cash_tendered: payload.cash_tendered,
                        change_returned: changeToReturn,
                        store_credit_used: storeCreditUsed,
                        loyalty_points_redeemed: loyaltyDiscount,
                        loyalty_discount: loyaltyDiscount,
                        is_igst: isIgst,
                        split_payments_json: payload.split_payments ? JSON.stringify(payload.split_payments) : null,
                        created_at: new Date().toISOString(),
                        is_offline: true,
                        customer: resolvedCustomer,
                        customer_phone: resolvedCustomer?.phone_number || quickCustPhone.trim(),
                        items: activeItems.map((item) => {
                            const { price } = overrideItems ? { price: Number(item.retail_price || 0) } : getItemPriceInfo(item);
                            return {
                                product_id: item.product_id,
                                quantity: item.quantity,
                                price_used: price,
                                product: {
                                    id: item.product_id,
                                    name: item.name,
                                    hsn_code: item.hsn_code,
                                    gst_rate: item.gst_rate ?? shopProfile?.default_gst_rate ?? 5,
                                    mrp: item.mrp,
                                    retail_price: item.retail_price,
                                },
                            };
                        }),
                    };

                    await queueOfflineSale({
                        local_id: localId,
                        created_at: offlinePreview.created_at,
                        payload,
                        pending_customer: pendingCustomerPayload,
                        receipt_preview: offlinePreview,
                    });
                    await decrementCachedStock(payload.items);
                    const pendingList = await getPendingSales();
                    window.dispatchEvent(
                        new CustomEvent('chhotashop:pending-sync-updated', { detail: { count: pendingList.length } })
                    );
                    setCompletedSale(offlinePreview);
                    return;
                }

                const detail = err.response?.data?.detail;
                const message =
                    typeof detail === 'string'
                        ? detail
                        : detail?.message || 'Checkout failed. Please verify stock and try again.';
                setErrorMsg(message);
                setIsSubmitting(false);
            }
        } catch (err) {
            setErrorMsg(err.response?.data?.detail || err.message || 'Checkout failed.');
            setIsSubmitting(false);
        }
    };

    useEffect(() => {
        if (completedSale) return;
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
                return;
            }
            if (e.key === 'F9' || (e.ctrlKey && e.key === 'Enter')) {
                e.preventDefault();
                handleCheckout();
                return;
            }
            const tag = document.activeElement?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
            if (e.key === '1') setPaymentMode('Cash');
            if (e.key === '2') setPaymentMode('UPI');
            if (e.key === '3') setPaymentMode('Card');
            if (e.key === '4') setPaymentMode('Udhaar');
            if (e.key === '5') setPaymentMode('Split');
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    });

    if (completedSale) {
        return (
            <InvoiceViewer
                sale={completedSale}
                shopProfile={shopProfile}
                onClose={() => {
                    if (!overrideItems) clearCart();
                    onSettled?.();
                    onClose();
                }}
                afterCloseLabel={tableContext ? 'Back to Tables (Esc)' : 'Next Bill (Esc)'}
            />
        );
    }

    const submitLabel = isSubmitting
        ? 'Processing...'
        : paymentMode === 'UPI'
        ? 'UPI Paid & Generate Bill (F9)'
        : paymentMode === 'Card'
        ? 'Card Paid & Generate Bill (F9)'
        : paymentMode === 'Cash'
        ? 'Accept Cash & Generate Bill (F9)'
        : paymentMode === 'Split'
        ? 'Save Split Payment & Bill (F9)'
        : 'Save Udhaar & Generate Bill (F9)';

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] overflow-hidden flex flex-col border border-orange-200">
                <div className="px-6 py-4 border-b border-orange-100 flex justify-between items-center bg-orange-50 shrink-0">
                    <div>
                        <h2 className="text-xl font-bold text-gray-800 tracking-tight">Checkout</h2>
                        <p className="text-[11px] text-gray-500">1 Cash • 2 UPI • 3 Card • 4 Udhaar • 5 Split • F9 Bill</p>
                    </div>
                    <button
                        onClick={onClose}
                        className="text-gray-400 hover:text-gray-700 bg-white rounded-full p-1 hover:bg-gray-100"
                    >
                        <X size={20} />
                    </button>
                </div>

                <div className="p-5 overflow-y-auto flex-1 space-y-4">
                    {errorMsg && (
                        <div className="bg-red-50 text-red-700 px-4 py-3 rounded-lg text-sm border border-red-200 font-medium">
                            {errorMsg}
                        </div>
                    )}

                    {typeof navigator !== 'undefined' && !navigator.onLine && (
                        <div className="bg-amber-50 text-amber-800 px-3.5 py-2 rounded-lg text-xs border border-amber-200 font-bold flex items-center gap-2">
                            <WifiOff size={15} /> Offline Mode: Bill will be saved locally &amp; auto-synced later.
                        </div>
                    )}

                    {/* Summary */}
                    <div className="bg-gray-50 rounded-xl p-4 border border-gray-100 space-y-2">
                        <div className="flex justify-between text-gray-600 text-sm">
                            <span>Subtotal ({cartItems.length} items)</span>
                            <span className="font-semibold text-gray-800">₹{cartTotal.toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between items-center text-orange-600 border-b border-gray-200 pb-2 text-sm">
                            <span>Discount (₹)</span>
                            <input
                                type="number"
                                value={discount}
                                onChange={(e) => setDiscount(e.target.value)}
                                className="w-24 text-right bg-white border border-gray-200 rounded px-2 py-1 focus:outline-none focus:border-orange-500 font-semibold"
                                min="0"
                            />
                        </div>
                        {loyaltyDiscount > 0 && (
                            <div className="flex justify-between text-purple-700 text-sm font-bold">
                                <span>Loyalty Redeemed ({loyaltyDiscount} pts)</span>
                                <span>- ₹{loyaltyDiscount.toFixed(2)}</span>
                            </div>
                        )}
                        {storeCreditUsed > 0 && (
                            <div className="flex justify-between text-emerald-700 text-sm font-bold">
                                <span>Store Credit Applied</span>
                                <span>- ₹{storeCreditUsed.toFixed(2)}</span>
                            </div>
                        )}
                        <div className="flex justify-between text-xl pt-1">
                            <span className="font-bold text-gray-800">Net Payable</span>
                            <span className="font-black text-orange-600">₹{netDueAfterCredit.toFixed(2)}</span>
                        </div>
                        <label className="flex items-center gap-2 text-xs font-semibold text-gray-600 pt-1 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={isIgst}
                                onChange={(e) => setIsIgst(e.target.checked)}
                                className="accent-indigo-600"
                            />
                            Inter-State Supply (Apply IGST instead of CGST + SGST)
                        </label>
                    </div>

                    {/* Payment Mode */}
                    <div>
                        <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Payment Mode</h3>
                        <div className="grid grid-cols-5 gap-2">
                            {[
                                { id: 'Cash', label: '1. Cash', icon: <Banknote size={19} /> },
                                { id: 'UPI', label: '2. UPI', icon: <Smartphone size={19} /> },
                                { id: 'Card', label: '3. Card', icon: <CreditCard size={19} /> },
                                { id: 'Udhaar', label: '4. Udhaar', icon: <BookUser size={19} /> },
                                { id: 'Split', label: '5. Split', icon: <Split size={19} /> },
                            ].map((m) => (
                                <button
                                    key={m.id}
                                    type="button"
                                    onClick={() => setPaymentMode(m.id)}
                                    className={`flex flex-col items-center p-2 rounded-xl border-2 transition-all ${
                                        paymentMode === m.id
                                            ? 'border-orange-500 bg-orange-50 text-orange-700'
                                            : 'border-gray-100 bg-white text-gray-500 hover:border-orange-200'
                                    }`}
                                >
                                    <div className="mb-1">{m.icon}</div>
                                    <span className="font-bold text-[11px]">{m.label}</span>
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Cash Tendered & Change Return Calculator */}
                    {paymentMode === 'Cash' && (
                        <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3.5 space-y-2.5">
                            <div className="flex justify-between items-center">
                                <label className="text-xs font-bold text-emerald-900 uppercase">Cash Received (Optional)</label>
                                <div className="flex gap-1">
                                    {[
                                        { label: 'Exact', val: netDueAfterCredit.toFixed(0) },
                                        { label: '₹100', val: '100' },
                                        { label: '₹200', val: '200' },
                                        { label: '₹500', val: '500' },
                                        { label: '₹2000', val: '2000' },
                                    ].map((q) => (
                                        <button
                                            key={q.label}
                                            type="button"
                                            onClick={() => setCashTendered(q.val)}
                                            className="px-2 py-0.5 bg-white border border-emerald-300 rounded text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                                        >
                                            {q.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <div className="flex items-center gap-3">
                                <input
                                    type="number"
                                    value={cashTendered}
                                    onChange={(e) => setCashTendered(e.target.value)}
                                    placeholder={`Enter cash ≥ ₹${netDueAfterCredit.toFixed(0)}`}
                                    className="flex-1 bg-white border border-emerald-300 rounded-lg px-3 py-2 text-sm font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                                />
                                {changeToReturn > 0 && (
                                    <div className="text-right">
                                        <span className="text-[10px] font-bold uppercase text-emerald-700 block">Return Change</span>
                                        <span className="text-lg font-black text-emerald-700">₹{changeToReturn.toFixed(2)}</span>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Split Payment Builder */}
                    {paymentMode === 'Split' && (
                        <div className="bg-indigo-50/60 border border-indigo-200 rounded-xl p-3.5 space-y-2.5">
                            <div className="flex justify-between items-center">
                                <span className="text-xs font-bold text-indigo-900 uppercase">Split Payment Breakdown</span>
                                <span className="text-xs font-bold text-indigo-700">Target: ₹{netDueAfterCredit.toFixed(2)}</span>
                            </div>
                            {splitLegs.map((leg, idx) => (
                                <div key={idx} className="flex gap-2 items-center">
                                    <select
                                        value={leg.mode}
                                        onChange={(e) => updateSplitLeg(idx, 'mode', e.target.value)}
                                        className="w-32 bg-white border border-indigo-200 rounded-lg p-2 text-xs font-bold"
                                    >
                                        <option value="Cash">Cash</option>
                                        <option value="UPI">UPI</option>
                                        <option value="Card">Card</option>
                                        <option value="Udhaar">Udhaar</option>
                                    </select>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        value={leg.amount}
                                        onChange={(e) => updateSplitLeg(idx, 'amount', e.target.value)}
                                        className="flex-1 bg-white border border-indigo-200 rounded-lg px-3 py-2 text-sm font-bold"
                                    />
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Pharmacy Patient & Doctor Info */}
                    {industry.showDoctorPatient && (
                        <div className="bg-sky-50 border border-sky-200 rounded-xl p-3.5 grid grid-cols-2 gap-2.5">
                            <div>
                                <label className="text-[11px] font-bold text-sky-800 uppercase block mb-1">Patient Name</label>
                                <input
                                    type="text"
                                    value={patientName}
                                    onChange={(e) => setPatientName(e.target.value)}
                                    placeholder="e.g. Ramesh Kumar"
                                    className="w-full text-xs bg-white border border-sky-200 rounded-lg px-2.5 py-2 outline-none focus:ring-2 focus:ring-sky-500"
                                />
                            </div>
                            <div>
                                <label className="text-[11px] font-bold text-sky-800 uppercase block mb-1">Prescribed By (Doctor)</label>
                                <input
                                    type="text"
                                    value={doctorName}
                                    onChange={(e) => setDoctorName(e.target.value)}
                                    placeholder="e.g. Dr. Verma"
                                    className="w-full text-xs bg-white border border-sky-200 rounded-lg px-2.5 py-2 outline-none focus:ring-2 focus:ring-sky-500"
                                />
                            </div>
                        </div>
                    )}

                    {/* Customer Selector */}
                    <div className="bg-gray-50 rounded-xl p-4 border border-gray-200 space-y-3">
                        <div className="flex justify-between items-center">
                            <label className="text-xs font-bold text-gray-700 uppercase">
                                Customer {paymentMode === 'Udhaar' ? <span className="text-red-500">* (Required)</span> : '(Optional)'}
                            </label>
                            {selectedCustomer && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSelectedCustomerId('');
                                        setQuickCustPhone('');
                                        setQuickCustName('');
                                        setUseStoreCredit(false);
                                        setUseLoyaltyPoints(false);
                                    }}
                                    className="text-xs font-bold text-orange-600 hover:underline"
                                >
                                    Clear Selection
                                </button>
                            )}
                        </div>

                        {customers.length > 0 && (
                            <div className="space-y-1.5">
                                <input
                                    type="text"
                                    value={customerSearch}
                                    onChange={(e) => setCustomerSearch(e.target.value)}
                                    placeholder="Filter customers by name/phone..."
                                    className="w-full text-xs bg-white border border-gray-200 rounded-lg px-3 py-2 outline-none focus:ring-1 focus:ring-orange-500"
                                />
                                <select
                                    value={selectedCustomerId}
                                    onChange={(e) => setSelectedCustomerId(e.target.value)}
                                    className="w-full text-sm bg-white border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-orange-500"
                                >
                                    <option value="">-- Walk-in / New Customer Below --</option>
                                    {filteredCustomers.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.name} {c.phone_number ? `(${c.phone_number})` : ''} — Due: ₹{Number(c.pending_balance || 0).toFixed(0)}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        {!selectedCustomerId && (
                            <div className="grid grid-cols-2 gap-2 pt-1">
                                <input
                                    type="text"
                                    value={quickCustPhone}
                                    onChange={(e) => setQuickCustPhone(e.target.value)}
                                    placeholder="Mobile (10 digits)"
                                    className="w-full text-xs bg-white border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-orange-500"
                                />
                                <div className="relative">
                                    <UserPlus size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                                    <input
                                        type="text"
                                        value={quickCustName}
                                        onChange={(e) => setQuickCustName(e.target.value)}
                                        placeholder="Customer Name"
                                        className="w-full text-xs bg-white border border-gray-300 rounded-lg pl-8 pr-3 py-2 outline-none focus:ring-2 focus:ring-orange-500"
                                    />
                                </div>
                            </div>
                        )}

                        {selectedCustomer && (
                            <div className="space-y-2">
                                <div className="flex flex-wrap gap-2 text-xs">
                                    <span className="px-2 py-1 bg-white border rounded font-semibold text-gray-700">
                                        Udhaar Due: ₹{Number(selectedCustomer.pending_balance || 0).toFixed(2)}
                                    </span>
                                    <span className="px-2 py-1 bg-purple-50 border border-purple-200 rounded font-semibold text-purple-700">
                                        Loyalty: {selectedCustomer.loyalty_points || 0} pts
                                    </span>
                                </div>
                                {Number(selectedCustomer.loyalty_points || 0) > 0 && (
                                    <label className="flex items-center justify-between bg-purple-50 border border-purple-200 rounded-lg p-2.5 text-xs font-bold text-purple-800 cursor-pointer">
                                        <span className="flex items-center gap-1.5">
                                            <input
                                                type="checkbox"
                                                checked={useLoyaltyPoints}
                                                onChange={(e) => setUseLoyaltyPoints(e.target.checked)}
                                                className="accent-purple-600"
                                            />
                                            Redeem Loyalty Points (1 pt = ₹1)
                                        </span>
                                        <span>Available: {selectedCustomer.loyalty_points} pts</span>
                                    </label>
                                )}
                                {Number(selectedCustomer.store_credit_balance || 0) > 0 && (
                                    <label className="flex items-center justify-between bg-emerald-50 border border-emerald-200 rounded-lg p-2.5 text-xs font-bold text-emerald-800 cursor-pointer">
                                        <span className="flex items-center gap-1.5">
                                            <input
                                                type="checkbox"
                                                checked={useStoreCredit}
                                                onChange={(e) => setUseStoreCredit(e.target.checked)}
                                                className="accent-emerald-600"
                                            />
                                            <Wallet size={14} /> Use Store Credit Wallet
                                        </span>
                                        <span>Available: ₹{Number(selectedCustomer.store_credit_balance).toFixed(2)}</span>
                                    </label>
                                )}
                            </div>
                        )}
                    </div>

                    {/* UPI QR Code */}
                    {paymentMode === 'UPI' && (
                        <div className="flex flex-col items-center bg-gray-50 p-4 rounded-xl border border-gray-100">
                            {UPIMerchantID ? (
                                <>
                                    <p className="text-xs font-bold text-gray-600 mb-2">Scan to Pay via Any UPI App</p>
                                    <div className="bg-white p-2.5 rounded-xl shadow-sm border border-orange-100">
                                        <QRCodeSVG
                                            value={`upi://pay?pa=${UPIMerchantID.toLowerCase()}&pn=${encodeURIComponent(UPIMerchantName)}&am=${netDueAfterCredit.toFixed(2)}&cu=INR`}
                                            size={150}
                                            level="M"
                                            fgColor="#ea580c"
                                        />
                                    </div>
                                    <p className="mt-2 text-xl font-black text-orange-600">₹{netDueAfterCredit.toFixed(2)}</p>
                                    <p className="text-xs text-gray-500">VPA: {UPIMerchantID.toLowerCase()}</p>
                                </>
                            ) : (
                                <div className="text-center space-y-1 py-2">
                                    <p className="text-xs font-bold text-amber-800">Shop UPI ID not set yet</p>
                                    <p className="text-[11px] text-amber-700 leading-relaxed">
                                        Add your own UPI VPA in Settings → Store &amp; Tax Profile to display your live UPI QR code.
                                    </p>
                                    <p className="text-base font-black text-orange-600 pt-1">
                                        UPI Due: ₹{netDueAfterCredit.toFixed(2)}
                                    </p>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                <div className="p-4 bg-white border-t border-gray-100 shrink-0">
                    <button
                        onClick={handleCheckout}
                        disabled={isSubmitting}
                        className="w-full bg-orange-600 hover:bg-orange-700 disabled:bg-orange-300 text-white font-bold py-3.5 rounded-xl shadow-lg transition-all text-base tracking-wide uppercase"
                    >
                        {submitLabel}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default CheckoutModal;
