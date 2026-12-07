import React, { useState, useEffect, useMemo } from 'react';
import { Wallet, Plus, Trash2, Search, RefreshCw, X } from 'lucide-react';
import api from '../services/api';

const CATEGORIES = ['Rent', 'Electricity', 'Staff Salary', 'Tea & Snacks', 'Transport / Freight', 'Packaging', 'Maintenance', 'Other'];

const Expenses = () => {
    const [expenses, setExpenses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [categoryFilter, setCategoryFilter] = useState('All');
    const [isAddOpen, setIsAddOpen] = useState(false);

    const [form, setForm] = useState({
        category: 'Electricity',
        amount: '',
        payment_mode: 'Cash',
        expense_date: new Date().toISOString().split('T')[0],
        description: '',
        reference_no: '',
    });

    const fetchExpenses = async () => {
        setLoading(true);
        try {
            const res = await api.get('/expenses/');
            setExpenses(res.data || []);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchExpenses();
    }, []);

    const filtered = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        return expenses.filter((e) => {
            if (categoryFilter !== 'All' && e.category !== categoryFilter) return false;
            if (!q) return true;
            return (
                (e.category || '').toLowerCase().includes(q) ||
                (e.description || '').toLowerCase().includes(q) ||
                (e.reference_no || '').toLowerCase().includes(q)
            );
        });
    }, [expenses, searchTerm, categoryFilter]);

    const totals = useMemo(() => {
        const total = filtered.reduce((s, e) => s + Number(e.amount || 0), 0);
        const cash = filtered.filter((e) => e.payment_mode === 'Cash').reduce((s, e) => s + Number(e.amount || 0), 0);
        const bank = total - cash;
        return { total, cash, bank };
    }, [filtered]);

    const handleCreate = async (e) => {
        e.preventDefault();
        try {
            await api.post('/expenses/', {
                ...form,
                amount: parseFloat(form.amount),
            });
            setIsAddOpen(false);
            setForm({
                category: 'Electricity',
                amount: '',
                payment_mode: 'Cash',
                expense_date: new Date().toISOString().split('T')[0],
                description: '',
                reference_no: '',
            });
            fetchExpenses();
        } catch (err) {
            alert(err.response?.data?.detail || 'Failed to save expense');
        }
    };

    const handleDelete = async (id) => {
        if (!window.confirm('Delete this expense entry?')) return;
        try {
            await api.delete(`/expenses/${id}`);
            fetchExpenses();
        } catch (err) {
            alert(err.response?.data?.detail || 'Failed to delete expense');
        }
    };

    return (
        <div className="h-full flex flex-col bg-gray-50 p-6 overflow-hidden">
            <div className="flex flex-wrap justify-between items-end gap-4 mb-5 shrink-0">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800 tracking-tight">Expenses &amp; Petty Cash</h1>
                    <p className="text-sm text-gray-500 mt-1">Record shop expenses — automatically deducted in Net Profit reports</p>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => setIsAddOpen(true)}
                        className="flex items-center gap-2 px-5 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-lg font-bold text-sm shadow"
                    >
                        <Plus size={18} /> Add Expense
                    </button>
                    <button onClick={fetchExpenses} className="p-2.5 bg-white border rounded-lg text-gray-600 hover:bg-gray-100">
                        <RefreshCw size={18} />
                    </button>
                </div>
            </div>

            {/* KPIs */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5 shrink-0">
                <div className="bg-white p-4 rounded-xl border shadow-sm">
                    <p className="text-xs font-bold text-gray-400 uppercase">Total Expenses ({filtered.length})</p>
                    <h3 className="text-3xl font-black text-red-600 mt-1">₹{totals.total.toLocaleString('en-IN')}</h3>
                </div>
                <div className="bg-white p-4 rounded-xl border shadow-sm">
                    <p className="text-xs font-bold text-gray-400 uppercase">Paid From Cash Drawer</p>
                    <h3 className="text-3xl font-black text-amber-600 mt-1">₹{totals.cash.toLocaleString('en-IN')}</h3>
                </div>
                <div className="bg-white p-4 rounded-xl border shadow-sm">
                    <p className="text-xs font-bold text-gray-400 uppercase">Paid Via UPI / Bank</p>
                    <h3 className="text-3xl font-black text-blue-600 mt-1">₹{totals.bank.toLocaleString('en-IN')}</h3>
                </div>
            </div>

            {/* Toolbar */}
            <div className="bg-white p-3.5 border border-gray-200 rounded-t-xl flex flex-wrap justify-between items-center gap-3 shrink-0">
                <div className="relative w-full max-w-sm">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                    <input
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Search description, category, ref..."
                        className="w-full pl-10 pr-4 py-2 border rounded-lg text-sm outline-none focus:ring-2 focus:ring-orange-500"
                    />
                </div>
                <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="border rounded-lg px-3 py-2 text-sm font-semibold text-gray-700"
                >
                    <option value="All">All Categories</option>
                    {CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                    ))}
                </select>
            </div>

            {/* Table */}
            <div className="flex-1 bg-white border border-t-0 border-gray-200 rounded-b-xl overflow-auto">
                {loading ? (
                    <div className="p-10 text-center text-gray-400">Loading expenses...</div>
                ) : filtered.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center p-8 text-center">
                        <Wallet size={42} className="text-orange-400 mb-3" />
                        <p className="font-bold text-gray-700">No Expenses Recorded</p>
                        <p className="text-xs text-gray-400 mt-1">Track daily shop kharcha to see accurate Net Profit.</p>
                    </div>
                ) : (
                    <table className="w-full text-sm">
                        <thead className="bg-gray-50 border-b text-xs font-bold text-gray-500 uppercase">
                            <tr>
                                <th className="p-3.5 text-left">Date</th>
                                <th className="p-3.5 text-left">Category</th>
                                <th className="p-3.5 text-left">Description</th>
                                <th className="p-3.5 text-left">Mode</th>
                                <th className="p-3.5 text-right">Amount</th>
                                <th className="p-3.5 text-right">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {filtered.map((e) => (
                                <tr key={e.id} className="hover:bg-orange-50/30">
                                    <td className="p-3.5 text-gray-600">{e.expense_date}</td>
                                    <td className="p-3.5">
                                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-gray-100 text-gray-800">
                                            {e.category}
                                        </span>
                                    </td>
                                    <td className="p-3.5 text-gray-700">
                                        {e.description || '-'}
                                        {e.reference_no && <span className="text-xs text-gray-400 ml-2">({e.reference_no})</span>}
                                    </td>
                                    <td className="p-3.5 text-xs font-bold text-gray-600">{e.payment_mode}</td>
                                    <td className="p-3.5 text-right font-black text-red-600">₹{Number(e.amount).toFixed(2)}</td>
                                    <td className="p-3.5 text-right">
                                        <button onClick={() => handleDelete(e.id)} className="text-red-500 hover:bg-red-50 p-1.5 rounded">
                                            <Trash2 size={15} />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>

            {isAddOpen && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
                        <div className="p-5 border-b bg-orange-50 flex justify-between items-center">
                            <h2 className="text-lg font-bold text-gray-800">Record Shop Expense</h2>
                            <button onClick={() => setIsAddOpen(false)}><X size={20} /></button>
                        </div>
                        <form onSubmit={handleCreate} className="p-5 space-y-3.5">
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="text-xs font-bold text-gray-500 uppercase">Category</label>
                                    <select
                                        value={form.category}
                                        onChange={(e) => setForm({ ...form, category: e.target.value })}
                                        className="w-full mt-1 p-2.5 border rounded-lg text-sm"
                                    >
                                        {CATEGORIES.map((c) => (
                                            <option key={c} value={c}>{c}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-gray-500 uppercase">Payment Mode</label>
                                    <select
                                        value={form.payment_mode}
                                        onChange={(e) => setForm({ ...form, payment_mode: e.target.value })}
                                        className="w-full mt-1 p-2.5 border rounded-lg text-sm"
                                    >
                                        <option value="Cash">Cash</option>
                                        <option value="UPI">UPI</option>
                                        <option value="Bank">Bank / Card</option>
                                    </select>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="text-xs font-bold text-gray-500 uppercase">Amount (₹) *</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="1"
                                        required
                                        autoFocus
                                        value={form.amount}
                                        onChange={(e) => setForm({ ...form, amount: e.target.value })}
                                        className="w-full mt-1 p-2.5 border rounded-lg text-sm font-bold"
                                    />
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-gray-500 uppercase">Date</label>
                                    <input
                                        type="date"
                                        required
                                        value={form.expense_date}
                                        onChange={(e) => setForm({ ...form, expense_date: e.target.value })}
                                        className="w-full mt-1 p-2.5 border rounded-lg text-sm"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="text-xs font-bold text-gray-500 uppercase">Description</label>
                                <input
                                    type="text"
                                    value={form.description}
                                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                                    className="w-full mt-1 p-2.5 border rounded-lg text-sm"
                                    placeholder="e.g. Monthly shop electricity bill"
                                />
                            </div>
                            <div className="pt-2 flex justify-end gap-3">
                                <button type="button" onClick={() => setIsAddOpen(false)} className="px-4 py-2 border rounded-lg text-sm font-bold text-gray-600">
                                    Cancel
                                </button>
                                <button type="submit" className="px-5 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-sm font-bold shadow">
                                    Save Expense
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Expenses;
