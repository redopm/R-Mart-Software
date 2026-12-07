import React, { useState, useEffect, useMemo } from 'react';
import {
    Banknote,
    UserPlus,
    Search,
    MessageCircle,
    BookOpen,
    RefreshCw,
    X,
    CheckCircle2,
    ArrowDownLeft,
    ArrowUpRight,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { cacheCustomers, getCachedCustomers } from '../utils/offlineStore';
import { buildUdhaarReminderWhatsAppUrl, buildPaymentReceiptWhatsAppUrl } from '../utils/whatsapp';

const Payments = () => {
    const { shopProfile } = useAuth();
    const [customers, setCustomers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [onlyPending, setOnlyPending] = useState(false);

    // Modals
    const [newCustModal, setNewCustModal] = useState(false);
    const [newCustForm, setNewCustForm] = useState({ name: '', phone_number: '', customer_type: 'retail' });
    const [payModalCustomer, setPayModalCustomer] = useState(null);
    const [payForm, setPayForm] = useState({ amount: '', payment_mode: 'Cash', notes: '' });
    const [paySuccessReceipt, setPaySuccessReceipt] = useState(null);
    const [ledgerModal, setLedgerModal] = useState(null);
    const [ledgerLoading, setLedgerLoading] = useState(false);

    const fetchCustomers = async () => {
        setLoading(true);
        try {
            const res = await api.get('/customers/');
            setCustomers(res.data || []);
            await cacheCustomers(res.data || []);
        } catch (err) {
            const cached = await getCachedCustomers();
            setCustomers(cached);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchCustomers();
    }, []);

    const filteredCustomers = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        return customers.filter((c) => {
            if (onlyPending && Number(c.pending_balance || 0) <= 0) return false;
            if (!q) return true;
            return (
                (c.name || '').toLowerCase().includes(q) ||
                (c.phone_number || '').toLowerCase().includes(q)
            );
        });
    }, [customers, searchTerm, onlyPending]);

    const stats = useMemo(() => {
        const totalDue = customers.reduce((sum, c) => sum + Number(c.pending_balance || 0), 0);
        const pendingCount = customers.filter((c) => Number(c.pending_balance || 0) > 0).length;
        return { totalDue, pendingCount, totalCount: customers.length };
    }, [customers]);

    const handleCreateCustomer = async (e) => {
        e.preventDefault();
        if (!newCustForm.name.trim()) return alert('Customer name is required');
        try {
            await api.post('/customers/', {
                name: newCustForm.name.trim(),
                phone_number: newCustForm.phone_number.trim() || null,
                customer_type: newCustForm.customer_type,
            });
            setNewCustModal(false);
            setNewCustForm({ name: '', phone_number: '', customer_type: 'retail' });
            fetchCustomers();
        } catch (err) {
            alert(err.response?.data?.detail || 'Failed to add customer');
        }
    };

    const openPayModal = (customer) => {
        setPayModalCustomer(customer);
        setPayForm({
            amount: String(Number(customer.pending_balance || 0).toFixed(2)),
            payment_mode: 'Cash',
            notes: '',
        });
        setPaySuccessReceipt(null);
    };

    const handleCollectPayment = async (e) => {
        e.preventDefault();
        if (!payModalCustomer) return;
        const amt = parseFloat(payForm.amount);
        if (!amt || amt <= 0) return alert('Enter a valid amount > 0');

        try {
            const res = await api.post(`/customers/${payModalCustomer.id}/pay`, {
                amount: amt,
                payment_mode: payForm.payment_mode,
                notes: payForm.notes.trim() || null,
            });
            setPaySuccessReceipt({
                customer: payModalCustomer,
                amountPaid: amt,
                remainingBalance: res.data.remaining_balance,
                paymentMode: payForm.payment_mode,
            });
            fetchCustomers();
        } catch (err) {
            alert(err.response?.data?.detail || 'Failed to record payment');
        }
    };

    const openLedger = async (customer) => {
        setLedgerLoading(true);
        setLedgerModal({ customer, entries: [] });
        try {
            const res = await api.get(`/customers/${customer.id}/ledger`);
            setLedgerModal(res.data);
        } catch (err) {
            alert(err.response?.data?.detail || 'Could not load Khata history');
        } finally {
            setLedgerLoading(false);
        }
    };

    return (
        <div className="h-full flex flex-col bg-gray-50 p-6 overflow-hidden">
            {/* Header */}
            <div className="flex flex-wrap justify-between items-end gap-4 mb-5 shrink-0">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800 tracking-tight">Payments & Udhaar Khata</h1>
                    <p className="text-sm text-gray-500 mt-1">Track customer dues, collect payments & send 1-click WhatsApp reminders</p>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => setNewCustModal(true)}
                        className="flex items-center gap-2 px-5 py-2.5 bg-orange-600 text-white rounded-lg shadow-md hover:bg-orange-700 transition font-bold text-sm"
                    >
                        <UserPlus size={18} /> New Customer
                    </button>
                    <button
                        onClick={fetchCustomers}
                        className="p-2.5 bg-white border border-gray-200 text-gray-600 rounded-lg shadow-sm hover:bg-gray-100"
                    >
                        <RefreshCw size={18} />
                    </button>
                </div>
            </div>

            {/* KPIs */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5 shrink-0">
                <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
                    <p className="text-xs font-bold text-gray-400 uppercase">Total Udhaar Pending</p>
                    <p className="text-3xl font-black text-red-600 mt-1">
                        ₹{stats.totalDue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                    </p>
                </div>
                <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
                    <p className="text-xs font-bold text-gray-400 uppercase">Customers With Dues</p>
                    <p className="text-3xl font-black text-amber-600 mt-1">{stats.pendingCount}</p>
                </div>
                <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
                    <p className="text-xs font-bold text-gray-400 uppercase">Total Customers</p>
                    <p className="text-3xl font-black text-gray-800 mt-1">{stats.totalCount}</p>
                </div>
            </div>

            {/* Search & Filter Toolbar */}
            <div className="bg-white p-3.5 border border-gray-200 rounded-t-xl flex flex-wrap justify-between items-center gap-3 shrink-0">
                <div className="relative w-full max-w-sm">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                    <input
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Search customer name or phone..."
                        className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-orange-500 outline-none"
                    />
                </div>
                <div className="flex bg-gray-100 p-1 rounded-lg">
                    <button
                        onClick={() => setOnlyPending(false)}
                        className={`px-3 py-1.5 rounded-md text-xs font-bold transition ${
                            !onlyPending ? 'bg-white text-orange-600 shadow-sm' : 'text-gray-600'
                        }`}
                    >
                        All Customers
                    </button>
                    <button
                        onClick={() => setOnlyPending(true)}
                        className={`px-3 py-1.5 rounded-md text-xs font-bold transition ${
                            onlyPending ? 'bg-white text-red-600 shadow-sm' : 'text-gray-600'
                        }`}
                    >
                        Pending Dues Only
                    </button>
                </div>
            </div>

            {/* Customer List */}
            <div className="flex-1 bg-white border border-t-0 border-gray-200 rounded-b-xl shadow-sm overflow-auto">
                {loading ? (
                    <div className="h-full flex items-center justify-center text-gray-400">Loading Khata...</div>
                ) : filteredCustomers.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center p-8">
                        <div className="w-20 h-20 rounded-full bg-orange-50 flex items-center justify-center mb-4 border border-orange-100">
                            <Banknote size={40} className="text-orange-500" />
                        </div>
                        <h3 className="text-lg font-bold text-gray-800">No Customers Found</h3>
                        <p className="text-gray-500 max-w-sm mt-2 text-sm">
                            Add a customer or make an Udhaar sale on POS Billing to track dues here automatically.
                        </p>
                    </div>
                ) : (
                    <table className="w-full text-sm">
                        <thead className="bg-gray-50 border-b border-gray-200 sticky top-0">
                            <tr className="text-left text-xs font-bold text-gray-500 uppercase tracking-wider">
                                <th className="p-3.5">Customer</th>
                                <th className="p-3.5">Phone</th>
                                <th className="p-3.5">Type</th>
                                <th className="p-3.5 text-right">Pending Udhaar</th>
                                <th className="p-3.5 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {filteredCustomers.map((c) => {
                                const due = Number(c.pending_balance || 0);
                                return (
                                    <tr key={c.id} className="hover:bg-orange-50/40 transition">
                                        <td className="p-3.5">
                                            <div className="font-bold text-gray-800">{c.name}</div>
                                            <div className="flex gap-1.5 mt-1">
                                                {Number(c.store_credit_balance || 0) > 0 && (
                                                    <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                                                        Credit: ₹{Number(c.store_credit_balance).toFixed(0)}
                                                    </span>
                                                )}
                                                {Number(c.loyalty_points || 0) > 0 && (
                                                    <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-bold">
                                                        {c.loyalty_points} pts
                                                    </span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="p-3.5 text-gray-600">{c.phone_number || '-'}</td>
                                        <td className="p-3.5">
                                            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase bg-gray-100 text-gray-700">
                                                {c.customer_type}
                                            </span>
                                        </td>
                                        <td className="p-3.5 text-right">
                                            {due > 0 ? (
                                                <span className="font-black text-red-600 text-base">₹{due.toFixed(2)}</span>
                                            ) : (
                                                <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700">
                                                    Settled
                                                </span>
                                            )}
                                        </td>
                                        <td className="p-3.5 text-right">
                                            <div className="inline-flex items-center gap-2">
                                                {due > 0 && (
                                                    <>
                                                        <button
                                                            onClick={() => openPayModal(c)}
                                                            className="px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-xs font-bold shadow-sm transition"
                                                        >
                                                            Collect ₹
                                                        </button>
                                                        <button
                                                            onClick={() =>
                                                                window.open(
                                                                    buildUdhaarReminderWhatsAppUrl(c, shopProfile),
                                                                    '_blank',
                                                                    'noopener,noreferrer'
                                                                )
                                                            }
                                                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-sm transition"
                                                            title="Send Udhaar Reminder on WhatsApp"
                                                        >
                                                            <MessageCircle size={14} /> Remind
                                                        </button>
                                                    </>
                                                )}
                                                <button
                                                    onClick={() => openLedger(c)}
                                                    className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-bold flex items-center gap-1 transition"
                                                >
                                                    <BookOpen size={14} /> Khata
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                )}
            </div>

            {/* New Customer Modal */}
            {newCustModal && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
                        <div className="p-5 border-b flex justify-between items-center bg-orange-50">
                            <h2 className="text-lg font-bold text-gray-800">Add New Customer</h2>
                            <button onClick={() => setNewCustModal(false)} className="text-gray-400 hover:text-gray-700">
                                <X size={20} />
                            </button>
                        </div>
                        <form onSubmit={handleCreateCustomer} className="p-5 space-y-4">
                            <div>
                                <label className="text-xs font-bold text-gray-500 uppercase">Customer Name *</label>
                                <input
                                    type="text"
                                    required
                                    autoFocus
                                    value={newCustForm.name}
                                    onChange={(e) => setNewCustForm({ ...newCustForm, name: e.target.value })}
                                    className="w-full mt-1 p-2.5 border rounded-lg text-sm focus:ring-2 focus:ring-orange-500 outline-none"
                                    placeholder="e.g. Ramesh Kirana / Rahul Sharma"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-bold text-gray-500 uppercase">Phone Number (for WhatsApp & Udhaar)</label>
                                <input
                                    type="text"
                                    value={newCustForm.phone_number}
                                    onChange={(e) => setNewCustForm({ ...newCustForm, phone_number: e.target.value })}
                                    className="w-full mt-1 p-2.5 border rounded-lg text-sm focus:ring-2 focus:ring-orange-500 outline-none"
                                    placeholder="10-digit mobile number"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-bold text-gray-500 uppercase">Customer Type</label>
                                <select
                                    value={newCustForm.customer_type}
                                    onChange={(e) => setNewCustForm({ ...newCustForm, customer_type: e.target.value })}
                                    className="w-full mt-1 p-2.5 border rounded-lg text-sm"
                                >
                                    <option value="retail">Retail</option>
                                    <option value="wholesale">Wholesale</option>
                                </select>
                            </div>
                            <div className="pt-2 flex justify-end gap-3">
                                <button
                                    type="button"
                                    onClick={() => setNewCustModal(false)}
                                    className="px-4 py-2 border rounded-lg text-sm font-bold text-gray-600"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="px-5 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-sm font-bold shadow"
                                >
                                    Save Customer
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Collect Payment Modal */}
            {payModalCustomer && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
                        <div className="p-5 border-b flex justify-between items-center bg-orange-50">
                            <div>
                                <h2 className="text-lg font-bold text-gray-800">Collect Udhaar Payment</h2>
                                <p className="text-xs text-gray-500">{payModalCustomer.name} ({payModalCustomer.phone_number || 'No phone'})</p>
                            </div>
                            <button onClick={() => setPayModalCustomer(null)} className="text-gray-400 hover:text-gray-700">
                                <X size={20} />
                            </button>
                        </div>

                        {paySuccessReceipt ? (
                            <div className="p-6 text-center space-y-4">
                                <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                                    <CheckCircle2 size={36} />
                                </div>
                                <div>
                                    <h3 className="text-xl font-black text-gray-800">₹{paySuccessReceipt.amountPaid.toFixed(2)} Received!</h3>
                                    <p className="text-sm text-gray-500 mt-1">
                                        Remaining Udhaar Balance: <span className="font-bold text-gray-800">₹{Number(paySuccessReceipt.remainingBalance).toFixed(2)}</span>
                                    </p>
                                </div>
                                <div className="flex gap-3 pt-2">
                                    <button
                                        onClick={() => setPayModalCustomer(null)}
                                        className="flex-1 py-2.5 border rounded-xl font-bold text-sm text-gray-600"
                                    >
                                        Close
                                    </button>
                                    <button
                                        onClick={() =>
                                            window.open(
                                                buildPaymentReceiptWhatsAppUrl(
                                                    paySuccessReceipt.customer,
                                                    paySuccessReceipt.amountPaid,
                                                    paySuccessReceipt.remainingBalance,
                                                    paySuccessReceipt.paymentMode,
                                                    shopProfile
                                                ),
                                                '_blank',
                                                'noopener,noreferrer'
                                            )
                                        }
                                        className="flex-[1.5] py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow"
                                    >
                                        <MessageCircle size={16} /> Send Receipt
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <form onSubmit={handleCollectPayment} className="p-5 space-y-4">
                                <div className="bg-red-50 border border-red-100 rounded-xl p-3 flex justify-between items-center">
                                    <span className="text-xs font-bold text-red-700 uppercase">Current Pending Due</span>
                                    <span className="text-xl font-black text-red-600">
                                        ₹{Number(payModalCustomer.pending_balance || 0).toFixed(2)}
                                    </span>
                                </div>
                                <div>
                                    <div className="flex justify-between items-center mb-1">
                                        <label className="text-xs font-bold text-gray-500 uppercase">Amount Received (₹) *</label>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setPayForm({
                                                    ...payForm,
                                                    amount: String(Number(payModalCustomer.pending_balance || 0).toFixed(2)),
                                                })
                                            }
                                            className="text-xs font-bold text-orange-600 hover:underline"
                                        >
                                            Fill Full Due
                                        </button>
                                    </div>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="0.01"
                                        required
                                        autoFocus
                                        value={payForm.amount}
                                        onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                                        className="w-full p-3 border rounded-lg text-lg font-black focus:ring-2 focus:ring-orange-500 outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-gray-500 uppercase">Payment Mode</label>
                                    <select
                                        value={payForm.payment_mode}
                                        onChange={(e) => setPayForm({ ...payForm, payment_mode: e.target.value })}
                                        className="w-full mt-1 p-2.5 border rounded-lg text-sm"
                                    >
                                        <option value="Cash">Cash</option>
                                        <option value="UPI">UPI</option>
                                        <option value="Card">Card</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-gray-500 uppercase">Notes (Optional)</label>
                                    <input
                                        type="text"
                                        value={payForm.notes}
                                        onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })}
                                        className="w-full mt-1 p-2.5 border rounded-lg text-sm"
                                        placeholder="e.g. GPay ref / partial settlement"
                                    />
                                </div>
                                <div className="pt-2 flex justify-end gap-3">
                                    <button
                                        type="button"
                                        onClick={() => setPayModalCustomer(null)}
                                        className="px-4 py-2 border rounded-lg text-sm font-bold text-gray-600"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        className="px-5 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-sm font-bold shadow"
                                    >
                                        Record Payment
                                    </button>
                                </div>
                            </form>
                        )}
                    </div>
                </div>
            )}

            {/* Khata Ledger History Modal */}
            {ledgerModal && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
                        <div className="p-5 border-b flex justify-between items-center bg-gray-50 shrink-0">
                            <div>
                                <h2 className="text-lg font-bold text-gray-800">{ledgerModal.customer?.name} — Khata Ledger</h2>
                                <p className="text-xs text-gray-500">
                                    Pending Balance:{' '}
                                    <span className="font-bold text-red-600">
                                        ₹{Number(ledgerModal.customer?.pending_balance || 0).toFixed(2)}
                                    </span>
                                </p>
                            </div>
                            <button onClick={() => setLedgerModal(null)} className="text-gray-400 hover:text-gray-700">
                                <X size={20} />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-5">
                            {ledgerLoading ? (
                                <div className="text-center py-8 text-gray-400">Loading Khata entries...</div>
                            ) : !ledgerModal.entries?.length ? (
                                <div className="text-center py-8 text-gray-400 italic">No Udhaar transactions recorded yet.</div>
                            ) : (
                                <div className="space-y-2.5">
                                    {ledgerModal.entries.map((entry, idx) => {
                                        const isSale = entry.entry_type === 'UDHAAR_SALE';
                                        return (
                                            <div
                                                key={idx}
                                                className="p-3.5 rounded-xl border border-gray-200 flex justify-between items-center bg-white"
                                            >
                                                <div className="flex items-center gap-3">
                                                    <div
                                                        className={`p-2 rounded-lg ${
                                                            isSale ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-600'
                                                        }`}
                                                    >
                                                        {isSale ? <ArrowUpRight size={18} /> : <ArrowDownLeft size={18} />}
                                                    </div>
                                                    <div>
                                                        <div className="font-bold text-gray-800 text-sm">
                                                            {isSale ? `Udhaar Bill (${entry.reference})` : `Payment Received (${entry.payment_mode})`}
                                                        </div>
                                                        <div className="text-xs text-gray-500">
                                                            {new Date(entry.created_at).toLocaleDateString('en-IN')}{' '}
                                                            {new Date(entry.created_at).toLocaleTimeString('en-IN', {
                                                                hour: '2-digit',
                                                                minute: '2-digit',
                                                            })}
                                                            {entry.notes ? ` • ${entry.notes}` : ''}
                                                        </div>
                                                    </div>
                                                </div>
                                                <div
                                                    className={`font-black text-base ${
                                                        isSale ? 'text-red-600' : 'text-emerald-600'
                                                    }`}
                                                >
                                                    {isSale ? '+' : '-'}₹{Number(entry.amount).toFixed(2)}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Payments;
