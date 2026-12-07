import React, { useState, useEffect, useMemo, useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Printer, FileText, Receipt, MessageCircle, X, Phone, Bluetooth, Smartphone } from 'lucide-react';
import { buildInvoiceWhatsAppUrl } from '../utils/whatsapp';
import { useBluetoothPrinter } from '../hooks/useBluetoothPrinter';

function numberToWordsINR(num) {
    const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

    const convertBelowThousand = (n) => {
        if (n === 0) return '';
        if (n < 20) return ones[n];
        if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? ' ' + ones[n % 10] : '');
        return ones[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + convertBelowThousand(n % 100) : '');
    };

    const whole = Math.floor(Math.abs(num || 0));
    if (whole === 0) return 'Zero Rupees Only';

    const crore = Math.floor(whole / 10000000);
    const lakh = Math.floor((whole % 10000000) / 100000);
    const thousand = Math.floor((whole % 100000) / 1000);
    const rest = whole % 1000;

    const parts = [];
    if (crore) parts.push(`${convertBelowThousand(crore)} Crore`);
    if (lakh) parts.push(`${convertBelowThousand(lakh)} Lakh`);
    if (thousand) parts.push(`${convertBelowThousand(thousand)} Thousand`);
    if (rest) parts.push(convertBelowThousand(rest));

    return `${parts.join(' ')} Rupees Only`;
}

const InvoiceViewer = ({ sale, shopProfile, onClose, afterCloseLabel = 'Done / Next Bill (Esc)' }) => {
    const [viewMode, setViewMode] = useState(() => localStorage.getItem('chhotashop_thermal_mode') || 'thermal'); // 'thermal58' | 'thermal' | 'a4'
    const [includeTokenSlip, setIncludeTokenSlip] = useState(
        () => Boolean(shopProfile?.enable_token_slip || sale?.token_number)
    );
    const [whatsappPhone, setWhatsappPhone] = useState(
        sale?.customer?.phone_number || sale?.customer_phone || ''
    );
    const [btMessage, setBtMessage] = useState('');
    const phoneInputRef = useRef(null);
    const {
        isBluetoothSupported,
        connected: btConnected,
        printerName: btPrinterName,
        printing: btPrinting,
        printerError: btError,
        printInvoiceBluetooth,
        printViaRawBt,
    } = useBluetoothPrinter();

    const store = {
        name: shopProfile?.name || import.meta.env.VITE_STORE_NAME || 'CHHOTASHOP SUPERMART',
        cin: shopProfile?.cin || import.meta.env.VITE_STORE_CIN || '',
        gstin: shopProfile?.gstin || import.meta.env.VITE_STORE_GSTIN || '',
        fssai: shopProfile?.fssai || import.meta.env.VITE_STORE_FSSAI || '',
        address: shopProfile?.address || import.meta.env.VITE_STORE_ADDRESS || '',
        phone: shopProfile?.phone || import.meta.env.VITE_STORE_PHONE || '',
        upiId: shopProfile?.upi_id || import.meta.env.VITE_UPI_ID || '',
        defaultGstRate: Number(shopProfile?.default_gst_rate ?? 5),
        footer: shopProfile?.receipt_footer || '*** THANK YOU VISIT AGAIN ***',
        tokenCounterLabel: shopProfile?.token_counter_label || 'COUNTER / DELIVERY COPY',
    };

    const tokenStr = sale?.token_number
        ? String(sale.token_number).padStart(2, '0')
        : String(sale?.invoice_no || '01').slice(-2);

    const computed = useMemo(() => {
        const rawItems = sale?.items || [];
        const discount = Number(sale?.discount || 0);
        const grossTotal = Number(
            sale?.total_amount ||
                rawItems.reduce(
                    (acc, it) => acc + Number(it.price_used ?? it.price ?? 0) * Number(it.quantity || 1),
                    0
                )
        );
        const finalAmount = Number(sale?.final_amount ?? Math.max(0, grossTotal - discount));
        const discountFactor = grossTotal > 0 ? Math.max(0, finalAmount / grossTotal) : 1;

        let totalQty = 0;
        let totalMrp = 0;
        const slabMap = {};

        const normalizedItems = rawItems.map((it) => {
            const name = it.product?.name || it.name || `Item #${it.product_id}`;
            const hsn = it.product?.hsn_code || it.hsn_code || '-';
            const gstRate = Number(it.product?.gst_rate ?? it.gst_rate ?? store.defaultGstRate);
            const qty = Number(it.quantity || 1);
            const unit = it.product?.unit || it.unit || 'pcs';
            const rate = Number(it.price_used ?? it.price ?? 0);
            const mrp = Number(it.product?.mrp || it.mrp || it.product?.retail_price || rate);
            const lineGross = rate * qty;
            const lineNet = lineGross * discountFactor;
            const taxable = gstRate > 0 ? lineNet / (1 + gstRate / 100) : lineNet;
            const taxAmt = lineNet - taxable;
            const cgst = taxAmt / 2;
            const sgst = taxAmt / 2;

            totalQty += qty;
            totalMrp += mrp * qty;

            const slabKey = gstRate.toFixed(1);
            if (!slabMap[slabKey]) {
                slabMap[slabKey] = { rate: gstRate, taxable: 0, cgst: 0, sgst: 0, total: 0 };
            }
            slabMap[slabKey].taxable += taxable;
            slabMap[slabKey].cgst += cgst;
            slabMap[slabKey].sgst += sgst;
            slabMap[slabKey].total += lineNet;

            return {
                name,
                hsn,
                gstRate,
                qty,
                unit,
                rate,
                lineGross,
                taxable,
                cgst,
                sgst,
                lineNet,
            };
        });

        const totalTaxable = Object.values(slabMap).reduce((s, x) => s + x.taxable, 0);
        const totalCgst = Object.values(slabMap).reduce((s, x) => s + x.cgst, 0);
        const totalSgst = Object.values(slabMap).reduce((s, x) => s + x.sgst, 0);
        const totalSavings = Math.max(0, totalMrp - finalAmount);

        return {
            items: normalizedItems,
            slabs: Object.values(slabMap).sort((a, b) => a.rate - b.rate),
            grossTotal,
            discount,
            finalAmount,
            totalQty,
            totalTaxable,
            totalCgst,
            totalSgst,
            totalSavings,
        };
    }, [sale, store.defaultGstRate]);

    const triggerPrint = (mode) => {
        setViewMode(mode);
        setTimeout(() => {
            document.body.dataset.printMode = mode;
            const cleanup = () => {
                delete document.body.dataset.printMode;
                window.removeEventListener('afterprint', cleanup);
            };
            window.addEventListener('afterprint', cleanup);
            window.print();
        }, 80);
    };

    const handleWhatsAppShare = () => {
        const url = buildInvoiceWhatsAppUrl(sale, shopProfile, whatsappPhone);
        window.open(url, '_blank', 'noopener,noreferrer');
    };

    useEffect(() => {
        const handleKey = (e) => {
            const tag = document.activeElement?.tagName;
            if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
                return;
            }
            if (tag === 'INPUT' || tag === 'TEXTAREA') return;
            if (e.key === 'p' || e.key === 'P') {
                e.preventDefault();
                triggerPrint(viewMode);
            } else if (e.key === 'w' || e.key === 'W') {
                e.preventDefault();
                handleWhatsAppShare();
            }
        };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    });

    const splitLegs = useMemo(() => {
        if (!sale?.split_payments_json) return [];
        try {
            return JSON.parse(sale.split_payments_json);
        } catch {
            return [];
        }
    }, [sale]);

    const billDate = sale?.created_at ? new Date(sale.created_at) : new Date();
    const formattedDate = billDate.toLocaleDateString('en-IN');
    const formattedTime = billDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

    return (
        <div className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center z-50 p-2 md:p-4 overflow-y-auto print:static print:bg-white print:p-0">
            <div
                className={`bg-white rounded-2xl shadow-2xl w-full flex flex-col my-auto max-h-[94vh] print:shadow-none print:rounded-none print:max-h-none ${
                    viewMode === 'a4' ? 'max-w-4xl' : 'max-w-[440px]'
                }`}
            >
                {/* Top Mode Switcher Bar */}
                <div className="px-4 py-3 bg-gray-50 border-b border-gray-200 flex items-center justify-between gap-2 rounded-t-2xl print:hidden shrink-0">
                    <div className="flex bg-gray-200 p-1 rounded-lg">
                        <button
                            onClick={() => setViewMode('thermal58')}
                            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-bold transition ${
                                viewMode === 'thermal58'
                                    ? 'bg-white text-orange-600 shadow-sm'
                                    : 'text-gray-600 hover:text-gray-900'
                            }`}
                        >
                            <Receipt size={13} /> 58mm
                        </button>
                        <button
                            onClick={() => setViewMode('thermal')}
                            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-bold transition ${
                                viewMode === 'thermal'
                                    ? 'bg-white text-orange-600 shadow-sm'
                                    : 'text-gray-600 hover:text-gray-900'
                            }`}
                        >
                            <Receipt size={13} /> 80mm Thermal
                        </button>
                        <button
                            onClick={() => setViewMode('a4')}
                            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-bold transition ${
                                viewMode === 'a4'
                                    ? 'bg-white text-orange-600 shadow-sm'
                                    : 'text-gray-600 hover:text-gray-900'
                            }`}
                        >
                            <FileText size={13} /> A4 GST
                        </button>
                    </div>
                    {viewMode !== 'a4' && (
                        <button
                            type="button"
                            onClick={() => setIncludeTokenSlip((v) => !v)}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition ${
                                includeTokenSlip
                                    ? 'bg-amber-100 text-amber-900 border-amber-300'
                                    : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-100'
                            }`}
                            title="Sweet Shop / Bakery Dual-Part Counter Token Slip"
                        >
                            Token Slip: {includeTokenSlip ? 'ON' : 'OFF'}
                        </button>
                    )}
                    <button
                        onClick={onClose}
                        className="p-1.5 rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-200 transition"
                        title="Close (Esc)"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Printable Invoice Area */}
                <div id="printable-invoice-area" className="overflow-y-auto flex-1 bg-white">
                    {viewMode === 'thermal' || viewMode === 'thermal58' ? (
                        <div className={`p-4 text-center bg-white font-mono text-gray-900 tracking-tight leading-snug mx-auto ${viewMode === 'thermal58' ? 'text-[10px] max-w-[260px]' : 'text-xs max-w-[380px]'}`}>
                            <h2 className="text-lg font-bold uppercase mb-1">{store.name}</h2>
                            {(store.cin || store.gstin || store.fssai) && (
                                <p className="mb-1.5 uppercase text-[11px] opacity-90">
                                    {store.cin && <>CIN : {store.cin}<br /></>}
                                    {store.gstin && <>GSTIN : {store.gstin}<br /></>}
                                    {store.fssai && <>FSSAI : {store.fssai}</>}
                                </p>
                            )}
                            {(store.address || store.phone) && (
                                <p className="uppercase border-t border-b border-dashed border-gray-400 py-1.5 mb-2 text-[11px]">
                                    {store.address && <>{store.address}<br /></>}
                                    {store.phone && <>Phone : {store.phone}</>}
                                </p>
                            )}

                            <h3 className="text-sm font-bold mb-2">
                                {store.gstin ? 'TAX INVOICE' : 'RETAIL RECEIPT'}
                                {sale?.is_offline && ' [OFFLINE]'}
                            </h3>
                            {includeTokenSlip && (
                                <div className="mb-2 py-1 px-2 border-2 border-gray-800 rounded font-black text-sm tracking-wider">
                                    TOKEN #{tokenStr} • CUSTOMER COPY
                                </div>
                            )}

                            <div className="text-left flex flex-wrap justify-between border-b border-dashed border-gray-400 pb-2 mb-2 text-[11px]">
                                <span className="w-1/2 font-bold">Bill: {sale?.invoice_no}</span>
                                <span className="w-1/2 text-right">{formattedDate} {formattedTime}</span>
                                <span className="w-1/2 mt-1">Type: {(sale?.sale_type || 'retail').toUpperCase()}</span>
                                <span className="w-1/2 text-right mt-1">Mode: {sale?.payment_mode}</span>
                                {(sale?.table_number || sale?.order_type) && (
                                    <span className="w-full mt-1 font-bold text-orange-800">
                                        {sale?.table_number ? `Table: ${sale.table_number}` : 'Order'}
                                        {sale?.order_type ? ` (${String(sale.order_type).replace('_', ' ').toUpperCase()})` : ''}
                                        {sale?.kot_number ? ` • KOT #${sale.kot_number}` : ''}
                                    </span>
                                )}
                                {(sale?.patient_name || sale?.doctor_name) && (
                                    <span className="w-full mt-1 font-semibold text-sky-900">
                                        {sale?.patient_name ? `Patient: ${sale.patient_name}` : ''}
                                        {sale?.patient_name && sale?.doctor_name ? ' | ' : ''}
                                        {sale?.doctor_name ? `Doctor: ${sale.doctor_name}` : ''}
                                    </span>
                                )}
                                {(sale?.customer?.name || whatsappPhone) && (
                                    <span className="w-full mt-1">
                                        Cust: {sale?.customer?.name || 'Customer'} {whatsappPhone ? `(${whatsappPhone})` : ''}
                                    </span>
                                )}
                            </div>

                            <div className="flex text-left font-bold border-b border-dashed border-gray-400 mb-1.5 pb-1 text-[11px]">
                                <span className="flex-1">Item</span>
                                <span className="w-10 text-center">Qty</span>
                                <span className="w-14 text-right">Rate</span>
                                <span className="w-16 text-right">Amt</span>
                            </div>

                            <div className="text-left space-y-1.5 mb-2 pb-2 border-b border-gray-400">
                                {computed.items.map((item, idx) => (
                                    <div key={idx} className="flex flex-col">
                                        <div className="flex w-full uppercase font-medium">
                                            <span className="flex-1 break-words pr-1">{item.name}</span>
                                            <span className="w-10 text-center">{item.qty}</span>
                                            <span className="w-14 text-right">{item.rate.toFixed(2)}</span>
                                            <span className="w-16 text-right font-bold">{item.lineGross.toFixed(2)}</span>
                                        </div>
                                        <div className="text-[10px] opacity-75">
                                            {item.hsn !== '-' ? `HSN:${item.hsn} | ` : ''}GST {item.gstRate}%
                                        </div>
                                    </div>
                                ))}
                            </div>

                            <div className="space-y-1 border-b-2 border-dashed border-gray-500 pb-2 mb-2 text-xs">
                                <div className="flex justify-between">
                                    <span>Items: {computed.items.length} | Qty: {computed.totalQty}</span>
                                    <span>Sub: ₹{computed.grossTotal.toFixed(2)}</span>
                                </div>
                                {computed.discount > 0 && (
                                    <div className="flex justify-between text-gray-700">
                                        <span>Discount</span>
                                        <span>- ₹{computed.discount.toFixed(2)}</span>
                                    </div>
                                )}
                                {Number(sale?.loyalty_discount || 0) > 0 && (
                                    <div className="flex justify-between text-purple-700 text-[11px]">
                                        <span>Loyalty Points ({sale.loyalty_points_redeemed || 0} pts)</span>
                                        <span>- ₹{Number(sale.loyalty_discount).toFixed(2)}</span>
                                    </div>
                                )}
                                <div className="flex justify-between font-bold text-base pt-1">
                                    <span>GRAND TOTAL</span>
                                    <span>₹{computed.finalAmount.toFixed(2)}</span>
                                </div>
                                {Number(sale?.store_credit_used || 0) > 0 && (
                                    <div className="flex justify-between text-[11px]">
                                        <span>Store Credit Used</span>
                                        <span>- ₹{Number(sale.store_credit_used).toFixed(2)}</span>
                                    </div>
                                )}
                                {splitLegs.length > 0 && (
                                    <div className="text-[11px] pt-1 border-t border-dashed border-gray-300">
                                        {splitLegs.map((l, idx) => (
                                            <div key={idx} className="flex justify-between">
                                                <span>Split ({l.mode})</span>
                                                <span>₹{Number(l.amount).toFixed(2)}</span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                                {Number(sale?.cash_tendered || 0) > 0 && (
                                    <div className="text-[11px] pt-1 border-t border-dashed border-gray-300">
                                        <div className="flex justify-between">
                                            <span>Cash Given</span>
                                            <span>₹{Number(sale.cash_tendered).toFixed(2)}</span>
                                        </div>
                                        <div className="flex justify-between font-bold">
                                            <span>Change Returned</span>
                                            <span>₹{Number(sale.change_returned || 0).toFixed(2)}</span>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {computed.slabs.length > 0 && (
                                <div className="w-full text-left text-[10px] mb-2 border-b border-gray-400 pb-2">
                                    <div className="text-center font-bold mb-1">
                                        {sale?.is_igst ? 'IGST Breakup (Inclusive)' : 'GST Breakup (Inclusive)'}
                                    </div>
                                    <div className="flex font-bold border-b border-dashed border-gray-300 pb-0.5 mb-0.5">
                                        <span className="w-12">GST%</span>
                                        <span className="flex-1 text-right">Taxable</span>
                                        {sale?.is_igst ? (
                                            <span className="w-16 text-right">IGST</span>
                                        ) : (
                                            <>
                                                <span className="w-14 text-right">CGST</span>
                                                <span className="w-14 text-right">SGST</span>
                                            </>
                                        )}
                                    </div>
                                    {computed.slabs.map((slab, i) => (
                                        <div key={i} className="flex">
                                            <span className="w-12">{slab.rate.toFixed(1)}%</span>
                                            <span className="flex-1 text-right">{slab.taxable.toFixed(2)}</span>
                                            {sale?.is_igst ? (
                                                <span className="w-16 text-right">{(slab.cgst + slab.sgst).toFixed(2)}</span>
                                            ) : (
                                                <>
                                                    <span className="w-14 text-right">{slab.cgst.toFixed(2)}</span>
                                                    <span className="w-14 text-right">{slab.sgst.toFixed(2)}</span>
                                                </>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}

                            {computed.totalSavings > 0 && (
                                <div className="font-bold text-xs bg-gray-100 p-1.5 mb-3 rounded border border-gray-300">
                                    ** Saved ₹{computed.totalSavings.toFixed(2)} on MRP **
                                </div>
                            )}

                            <div className="flex justify-center mb-2">
                                <QRCodeSVG
                                    value={
                                        store.upiId && sale?.payment_mode === 'Udhaar'
                                            ? `upi://pay?pa=${store.upiId}&pn=${encodeURIComponent(store.name)}&am=${computed.finalAmount.toFixed(2)}&cu=INR`
                                            : JSON.stringify({
                                                  store: store.name,
                                                  inv: sale?.invoice_no,
                                                  amt: computed.finalAmount.toFixed(2),
                                                  mode: sale?.payment_mode,
                                              })
                                    }
                                    size={88}
                                    level="L"
                                />
                            </div>

                            <p className="border-t border-dashed border-gray-400 pt-2 mt-2 font-bold text-xs">
                                {store.footer}
                            </p>

                            {includeTokenSlip && (
                                <div className="mt-4 pt-3 border-t-2 border-dashed border-gray-700 text-left">
                                    <div className="text-center text-[10px] font-bold tracking-widest opacity-70 mb-2">
                                        ✂ - - - TEAR HERE / CUT - - -
                                    </div>
                                    <div className="text-center border-b border-dashed border-gray-400 pb-2 mb-2">
                                        <p className="text-[11px] font-bold uppercase">{store.tokenCounterLabel}</p>
                                        <div className="text-2xl font-black tracking-wider mt-0.5">
                                            TOKEN #{tokenStr}
                                        </div>
                                        <p className="text-[10px] opacity-80">
                                            Bill: {sale?.invoice_no} • {formattedTime} • {sale?.payment_mode}
                                        </p>
                                    </div>
                                    <div className="flex font-bold border-b border-dashed border-gray-400 pb-1 mb-1 text-[11px]">
                                        <span className="flex-1">Item</span>
                                        <span className="w-16 text-right">Qty</span>
                                    </div>
                                    <div className="space-y-1 mb-2 pb-2 border-b border-dashed border-gray-400 text-[11px] font-bold">
                                        {computed.items.map((item, idx) => (
                                            <div key={idx} className="flex justify-between uppercase">
                                                <span className="flex-1 pr-2 break-words">{item.name}</span>
                                                <span className="w-16 text-right shrink-0">
                                                    {item.qty} {item.unit}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                    <p className="text-center text-[10px] font-bold">
                                        Items: {computed.items.length} • Retain Counter Stub
                                    </p>
                                </div>
                            )}
                        </div>
                    ) : (
                        /* A4 GST TAX INVOICE */
                        <div className="p-8 bg-white text-gray-900 text-xs">
                            <div className="border-2 border-gray-800 rounded-lg overflow-hidden">
                                {/* Header */}
                                <div className="bg-gray-100 border-b-2 border-gray-800 p-4 flex justify-between items-start">
                                    <div>
                                        <h1 className="text-2xl font-black uppercase tracking-tight text-gray-900">{store.name}</h1>
                                        {store.address && <p className="text-gray-700 mt-1 max-w-md">{store.address}</p>}
                                        <div className="flex flex-wrap gap-4 mt-2 text-[11px] font-semibold text-gray-700">
                                            {store.phone && <span>Phone: {store.phone}</span>}
                                            {store.gstin && <span>GSTIN: {store.gstin}</span>}
                                            {store.fssai && <span>FSSAI: {store.fssai}</span>}
                                            {store.cin && <span>CIN: {store.cin}</span>}
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <div className="inline-block bg-gray-900 text-white px-3 py-1 font-black text-sm tracking-widest uppercase rounded">
                                            TAX INVOICE
                                        </div>
                                        <p className="mt-2 font-bold text-sm">{sale?.invoice_no}</p>
                                        <p className="text-gray-600">Date: {formattedDate} {formattedTime}</p>
                                        <p className="text-gray-600 uppercase">Mode: {sale?.payment_mode} ({sale?.sale_type})</p>
                                    </div>
                                </div>

                                {/* Bill To */}
                                <div className="p-4 border-b border-gray-300 flex justify-between bg-white">
                                    <div>
                                        <p className="text-[10px] font-bold uppercase text-gray-500">Billed To</p>
                                        <p className="text-sm font-bold text-gray-900">
                                            {sale?.customer?.name || 'Walk-in Customer'}
                                        </p>
                                        {(sale?.customer?.phone_number || whatsappPhone) && (
                                            <p className="text-gray-600">Phone: {sale?.customer?.phone_number || whatsappPhone}</p>
                                        )}
                                        {(sale?.patient_name || sale?.doctor_name) && (
                                            <p className="text-sky-800 font-semibold mt-0.5">
                                                {sale?.patient_name ? `Patient: ${sale.patient_name}` : ''}
                                                {sale?.patient_name && sale?.doctor_name ? ' • ' : ''}
                                                {sale?.doctor_name ? `Prescribed By: ${sale.doctor_name}` : ''}
                                            </p>
                                        )}
                                        {(sale?.table_number || sale?.kot_number) && (
                                            <p className="text-orange-700 font-semibold mt-0.5">
                                                {sale?.table_number ? `Table: ${sale.table_number}` : ''}
                                                {sale?.order_type ? ` (${String(sale.order_type).replace('_', ' ').toUpperCase()})` : ''}
                                                {sale?.kot_number ? ` • KOT #${sale.kot_number}` : ''}
                                            </p>
                                        )}
                                    </div>
                                    {sale?.customer && (
                                        <div className="text-right">
                                            <p className="text-[10px] font-bold uppercase text-gray-500">Customer Type</p>
                                            <p className="font-bold uppercase">{sale.customer.customer_type || 'retail'}</p>
                                        </div>
                                    )}
                                </div>

                                {/* Items Table */}
                                <table className="w-full border-collapse">
                                    <thead>
                                        <tr className="bg-gray-100 border-b border-gray-800 text-left text-[11px] font-bold uppercase">
                                            <th className="p-2 border-r border-gray-300 w-8">#</th>
                                            <th className="p-2 border-r border-gray-300">Item Description</th>
                                            <th className="p-2 border-r border-gray-300 w-16">HSN</th>
                                            <th className="p-2 border-r border-gray-300 w-12 text-center">Qty</th>
                                            <th className="p-2 border-r border-gray-300 w-20 text-right">Rate</th>
                                            <th className="p-2 border-r border-gray-300 w-20 text-right">Taxable</th>
                                            {sale?.is_igst ? (
                                                <th className="p-2 border-r border-gray-300 w-24 text-right">IGST</th>
                                            ) : (
                                                <>
                                                    <th className="p-2 border-r border-gray-300 w-16 text-right">CGST</th>
                                                    <th className="p-2 border-r border-gray-300 w-16 text-right">SGST</th>
                                                </>
                                            )}
                                            <th className="p-2 w-24 text-right">Total</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {computed.items.map((item, idx) => (
                                            <tr key={idx} className="border-b border-gray-200">
                                                <td className="p-2 border-r border-gray-200">{idx + 1}</td>
                                                <td className="p-2 border-r border-gray-200 font-semibold">{item.name}</td>
                                                <td className="p-2 border-r border-gray-200 text-gray-600">{item.hsn}</td>
                                                <td className="p-2 border-r border-gray-200 text-center">{item.qty}</td>
                                                <td className="p-2 border-r border-gray-200 text-right">₹{item.rate.toFixed(2)}</td>
                                                <td className="p-2 border-r border-gray-200 text-right">₹{item.taxable.toFixed(2)}</td>
                                                {sale?.is_igst ? (
                                                    <td className="p-2 border-r border-gray-200 text-right">
                                                        ₹{(item.cgst + item.sgst).toFixed(2)}
                                                        <div className="text-[9px] text-gray-500">{item.gstRate.toFixed(1)}%</div>
                                                    </td>
                                                ) : (
                                                    <>
                                                        <td className="p-2 border-r border-gray-200 text-right">
                                                            ₹{item.cgst.toFixed(2)}
                                                            <div className="text-[9px] text-gray-500">{(item.gstRate / 2).toFixed(1)}%</div>
                                                        </td>
                                                        <td className="p-2 border-r border-gray-200 text-right">
                                                            ₹{item.sgst.toFixed(2)}
                                                            <div className="text-[9px] text-gray-500">{(item.gstRate / 2).toFixed(1)}%</div>
                                                        </td>
                                                    </>
                                                )}
                                                <td className="p-2 text-right font-bold">₹{item.lineNet.toFixed(2)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>

                                {/* Bottom Totals + QR */}
                                <div className="grid grid-cols-12 border-t-2 border-gray-800">
                                    <div className="col-span-7 p-4 border-r border-gray-300 flex flex-col justify-between">
                                        <div>
                                            <p className="text-[10px] font-bold uppercase text-gray-500">Amount in Words</p>
                                            <p className="font-bold text-gray-900 mt-0.5">{numberToWordsINR(computed.finalAmount)}</p>
                                        </div>
                                        {store.upiId && (
                                            <div className="flex items-center gap-3 mt-4 pt-3 border-t border-gray-200">
                                                <QRCodeSVG
                                                    value={`upi://pay?pa=${store.upiId}&pn=${encodeURIComponent(store.name)}&am=${computed.finalAmount.toFixed(2)}&cu=INR`}
                                                    size={64}
                                                />
                                                <div className="text-[11px]">
                                                    <p className="font-bold">Scan & Pay via UPI</p>
                                                    <p className="text-gray-600">{store.upiId}</p>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                    <div className="col-span-5 p-4 space-y-1.5 bg-gray-50">
                                        <div className="flex justify-between">
                                            <span>Taxable Value</span>
                                            <span>₹{computed.totalTaxable.toFixed(2)}</span>
                                        </div>
                                        {sale?.is_igst ? (
                                            <div className="flex justify-between">
                                                <span>Total IGST</span>
                                                <span>₹{(computed.totalCgst + computed.totalSgst).toFixed(2)}</span>
                                            </div>
                                        ) : (
                                            <>
                                                <div className="flex justify-between">
                                                    <span>Total CGST</span>
                                                    <span>₹{computed.totalCgst.toFixed(2)}</span>
                                                </div>
                                                <div className="flex justify-between">
                                                    <span>Total SGST</span>
                                                    <span>₹{computed.totalSgst.toFixed(2)}</span>
                                                </div>
                                            </>
                                        )}
                                        {computed.discount > 0 && (
                                            <div className="flex justify-between text-emerald-700 font-semibold">
                                                <span>Discount</span>
                                                <span>- ₹{computed.discount.toFixed(2)}</span>
                                            </div>
                                        )}
                                        <div className="flex justify-between text-base font-black border-t border-gray-800 pt-2 mt-2">
                                            <span>Grand Total</span>
                                            <span>₹{computed.finalAmount.toFixed(2)}</span>
                                        </div>
                                        <div className="pt-6 text-right text-[11px] text-gray-600">
                                            For <span className="font-bold text-gray-900">{store.name}</span>
                                            <div className="mt-6 border-t border-gray-400 inline-block pt-1 px-4">Authorized Signatory</div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* Action Footer */}
                <div className="p-4 bg-gray-50 border-t border-gray-200 space-y-3 rounded-b-2xl print:hidden shrink-0">
                    <div className="flex items-center gap-2">
                        <div className="relative flex-1">
                            <Phone size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                            <input
                                ref={phoneInputRef}
                                type="text"
                                value={whatsappPhone}
                                onChange={(e) => setWhatsappPhone(e.target.value)}
                                placeholder="Customer WhatsApp (10-digit mobile)"
                                className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            />
                        </div>
                        <button
                            onClick={handleWhatsAppShare}
                            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 shadow-sm transition shrink-0"
                            title="Share bill on WhatsApp (W)"
                        >
                            <MessageCircle size={15} /> WhatsApp (W)
                        </button>
                    </div>

                    {/* Mobile Bluetooth ESC/POS Printing */}
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            disabled={btPrinting || !isBluetoothSupported}
                            onClick={async () => {
                                const paperWidth = viewMode === 'thermal58' ? '58' : '80';
                                const ok = await printInvoiceBluetooth(sale, shopProfile, paperWidth, includeTokenSlip);
                                if (ok) {
                                    setBtMessage(`Printed on ${btPrinterName || 'Bluetooth Printer'} (${paperWidth}mm)`);
                                    setTimeout(() => setBtMessage(''), 3000);
                                }
                            }}
                            className="flex-1 min-w-[140px] px-3 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 shadow-sm transition"
                            title="Direct BLE ESC/POS Thermal Print (Android / Desktop Chrome)"
                        >
                            <Bluetooth size={14} />
                            {btPrinting
                                ? 'Printing BLE...'
                                : btConnected
                                ? `BT Print (${viewMode === 'thermal58' ? '58mm' : '80mm'})`
                                : `Pair & BT Print (${viewMode === 'thermal58' ? '58mm' : '80mm'})`}
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                const paperWidth = viewMode === 'thermal58' ? '58' : '80';
                                printViaRawBt(sale, shopProfile, paperWidth, includeTokenSlip);
                            }}
                            className="px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 shadow-sm transition"
                            title="Classic Bluetooth / RawBT Android App Print"
                        >
                            <Smartphone size={14} /> RawBT (Android)
                        </button>
                    </div>

                    {(btMessage || btError) && (
                        <div
                            className={`text-[11px] font-bold px-3 py-1.5 rounded-lg border ${
                                btError
                                    ? 'bg-red-50 text-red-700 border-red-200'
                                    : 'bg-blue-50 text-blue-800 border-blue-200'
                            }`}
                        >
                            {btError || btMessage}
                        </div>
                    )}

                    <div className="grid grid-cols-4 gap-2">
                        <button
                            onClick={onClose}
                            className="px-2 py-2.5 bg-white border border-gray-300 text-gray-700 text-xs font-bold rounded-lg hover:bg-gray-100 transition"
                        >
                            {afterCloseLabel}
                        </button>
                        <button
                            onClick={() => triggerPrint('thermal58')}
                            className="px-2 py-2.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg flex items-center justify-center gap-1 shadow-sm transition"
                        >
                            <Printer size={14} /> 58mm
                        </button>
                        <button
                            onClick={() => triggerPrint('thermal')}
                            className="px-2 py-2.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-lg flex items-center justify-center gap-1 shadow-sm transition"
                        >
                            <Printer size={14} /> 80mm (P)
                        </button>
                        <button
                            onClick={() => triggerPrint('a4')}
                            className="px-2 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg flex items-center justify-center gap-1 shadow-sm transition"
                        >
                            <FileText size={14} /> A4 GST
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default InvoiceViewer;
