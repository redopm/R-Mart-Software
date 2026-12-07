import React, { useState, useEffect, useMemo } from 'react';
import { ReceiptText, Search, Printer, MessageCircle, RefreshCw, WifiOff, Clock } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { getPendingSales } from '../utils/offlineStore';
import { buildInvoiceWhatsAppUrl } from '../utils/whatsapp';
import InvoiceViewer from './InvoiceViewer';

const SalesHistory = () => {
    const { shopProfile } = useAuth();
    const [sales, setSales] = useState([]);
    const [pendingSales, setPendingSales] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [modeFilter, setModeFilter] = useState('All');
    const [selectedSale, setSelectedSale] = useState(null);

    const fetchSales = async () => {
        setLoading(true);
        try {
            const offline = await getPendingSales();
            setPendingSales(offline);
            const res = await api.get('/sales/?limit=200');
            setSales(res.data || []);
        } catch (err) {
            console.warn('Could not load online sales:', err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchSales();
        const onSync = () => fetchSales();
        window.addEventListener('chhotashop:pending-sync-updated', onSync);
        return () => window.removeEventListener('chhotashop:pending-sync-updated', onSync);
    }, []);

    const combinedSales = useMemo(() => {
        const offlineFormatted = (pendingSales || []).map((p) => ({
            ...p.receipt_preview,
            id: p.local_id,
            is_offline: true,
        }));
        return [...offlineFormatted, ...sales];
    }, [pendingSales, sales]);

    const filteredSales = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        return combinedSales.filter((s) => {
            if (modeFilter !== 'All' && s.payment_mode !== modeFilter) return false;
            if (!q) return true;
            return (
                (s.invoice_no || '').toLowerCase().includes(q) ||
                (s.customer?.name || '').toLowerCase().includes(q) ||
                (s.customer?.phone_number || s.customer_phone || '').toLowerCase().includes(q)
            );
        });
    }, [combinedSales, searchTerm, modeFilter]);

    const summary = useMemo(() => {
        return filteredSales.reduce(
            (acc, s) => {
                const amt = Number(s.final_amount || 0);
                acc.total += amt;
                if (s.payment_mode === 'Cash') acc.cash += amt;
                else if (s.payment_mode === 'UPI' || s.payment_mode === 'Card') acc.digital += amt;
                else if (s.payment_mode === 'Udhaar') acc.udhaar += amt;
                return acc;
            },
            { total: 0, cash: 0, digital: 0, udhaar: 0 }
        );
    }, [filteredSales]);

    return (
        <div className="h-full flex flex-col bg-gray-50 p-6 overflow-hidden">
            <div className="flex flex-wrap justify-between items-end gap-4 mb-5 shrink-0">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800 tracking-tight">Sales History</h1>
                    <p className="text-sm text-gray-500 mt-1">Reprint 80mm thermal / A4 GST bills & share on WhatsApp</p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                        <input
                            type="text"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder="Search Invoice #, Customer..."
                            className="pl-10 pr-4 py-2 bg-white border border-gray-200 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-orange-500 text-sm w-64"
                        />
                    </div>
                    <div className="flex bg-white border border-gray-200 rounded-lg p-1 shadow-sm">
                        {['All', 'Cash', 'UPI', 'Card', 'Udhaar'].map((mode) => (
                            <button
                                key={mode}
                                onClick={() => setModeFilter(mode)}
                                className={`px-3 py-1 rounded-md text-xs font-bold transition ${
                                    modeFilter === mode ? 'bg-orange-600 text-white' : 'text-gray-600 hover:bg-gray-100'
                                }`}
                            >
                                {mode}
                            </button>
                        ))}
                    </div>
                    <button
                        onClick={fetchSales}
                        className="p-2 bg-white border border-gray-200 rounded-lg shadow-sm text-gray-600 hover:bg-gray-100"
                        title="Refresh"
                    >
                        <RefreshCw size={18} />
                    </button>
                </div>
            </div>

            {/* Summary KPI Strip */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-5 shrink-0">
                <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
                    <p className="text-xs font-bold text-gray-400 uppercase">Total Bills ({filteredSales.length})</p>
                    <p className="text-2xl font-black text-gray-800 mt-1">₹{summary.total.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</p>
                </div>
                <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
                    <p className="text-xs font-bold text-gray-400 uppercase">Cash</p>
                    <p className="text-2xl font-black text-emerald-600 mt-1">₹{summary.cash.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</p>
                </div>
                <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
                    <p className="text-xs font-bold text-gray-400 uppercase">UPI / Card</p>
                    <p className="text-2xl font-black text-blue-600 mt-1">₹{summary.digital.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</p>
                </div>
                <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
                    <p className="text-xs font-bold text-gray-400 uppercase">Udhaar</p>
                    <p className="text-2xl font-black text-amber-600 mt-1">₹{summary.udhaar.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</p>
                </div>
            </div>

            {/* Sales Table */}
            <div className="flex-1 bg-white border border-gray-200 rounded-xl shadow-sm overflow-auto">
                {loading ? (
                    <div className="h-full flex items-center justify-center text-gray-400">Loading invoices...</div>
                ) : filteredSales.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center p-8">
                        <div className="w-20 h-20 rounded-full bg-orange-50 flex items-center justify-center mb-4 border border-orange-100">
                            <ReceiptText size={40} className="text-orange-500" />
                        </div>
                        <h3 className="text-lg font-bold text-gray-800">No Matching Invoices</h3>
                        <p className="text-gray-500 max-w-sm mt-2 text-sm">
                            Process bills from POS Billing or clear your search filter to view past invoices.
                        </p>
                    </div>
                ) : (
                    <table className="w-full text-sm">
                        <thead className="bg-gray-50 border-b border-gray-200 sticky top-0">
                            <tr className="text-left text-xs font-bold text-gray-500 uppercase tracking-wider">
                                <th className="p-3.5">Invoice #</th>
                                <th className="p-3.5">Date & Time</th>
                                <th className="p-3.5">Customer</th>
                                <th className="p-3.5">Items</th>
                                <th className="p-3.5">Mode</th>
                                <th className="p-3.5 text-right">Amount</th>
                                <th className="p-3.5 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {filteredSales.map((s) => (
                                <tr key={s.id} className="hover:bg-orange-50/40 transition">
                                    <td className="p-3.5 font-bold text-gray-800">
                                        <div className="flex items-center gap-2">
                                            <span>{s.invoice_no}</span>
                                            {s.is_offline && (
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                                                    <WifiOff size={10} /> Pending Sync
                                                </span>
                                            )}
                                        </div>
                                    </td>
                                    <td className="p-3.5 text-gray-500 text-xs">
                                        <div className="flex items-center gap-1">
                                            <Clock size={12} />
                                            {new Date(s.created_at).toLocaleDateString('en-IN')}{' '}
                                            {new Date(s.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                                        </div>
                                    </td>
                                    <td className="p-3.5">
                                        {s.customer ? (
                                            <div>
                                                <div className="font-semibold text-gray-800">{s.customer.name}</div>
                                                {s.customer.phone_number && <div className="text-xs text-gray-500">{s.customer.phone_number}</div>}
                                            </div>
                                        ) : (
                                            <span className="text-gray-400 text-xs">Walk-in</span>
                                        )}
                                    </td>
                                    <td className="p-3.5 text-gray-600">{s.items?.length || 0} items</td>
                                    <td className="p-3.5">
                                        <span
                                            className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                                                s.payment_mode === 'Cash'
                                                    ? 'bg-emerald-100 text-emerald-800'
                                                    : s.payment_mode === 'UPI'
                                                    ? 'bg-blue-100 text-blue-800'
                                                    : s.payment_mode === 'Card'
                                                    ? 'bg-purple-100 text-purple-800'
                                                    : 'bg-amber-100 text-amber-800'
                                            }`}
                                        >
                                            {s.payment_mode}
                                        </span>
                                    </td>
                                    <td className="p-3.5 text-right font-black text-gray-900">
                                        ₹{Number(s.final_amount || 0).toFixed(2)}
                                    </td>
                                    <td className="p-3.5 text-right">
                                        <div className="inline-flex items-center gap-2">
                                            <button
                                                onClick={() => setSelectedSale(s)}
                                                className="px-3 py-1.5 bg-orange-50 text-orange-700 hover:bg-orange-100 rounded-lg text-xs font-bold flex items-center gap-1 border border-orange-200 transition"
                                            >
                                                <Printer size={14} /> 80mm / A4
                                            </button>
                                            <button
                                                onClick={() =>
                                                    window.open(
                                                        buildInvoiceWhatsAppUrl(s, shopProfile),
                                                        '_blank',
                                                        'noopener,noreferrer'
                                                    )
                                                }
                                                className="px-3 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-lg text-xs font-bold flex items-center gap-1 border border-emerald-200 transition"
                                            >
                                                <MessageCircle size={14} /> WhatsApp
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>

            {selectedSale && (
                <InvoiceViewer
                    sale={selectedSale}
                    shopProfile={shopProfile}
                    onClose={() => setSelectedSale(null)}
                    afterCloseLabel="Close (Esc)"
                />
            )}
        </div>
    );
};

export default SalesHistory;
