import React, { useState, useEffect } from 'react';
import { Search, Plus, X, RefreshCw } from 'lucide-react';
import api from '../services/api';

const Returns = () => {
    const [returns, setReturns] = useState([]);
    const [products, setProducts] = useState([]);
    const [customers, setCustomers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [isCreateOpen, setIsCreateOpen] = useState(false);

    const [form, setForm] = useState({
        original_invoice_no: '',
        customer_id: '',
        reason: '',
        refund_mode: 'Cash',
        notes: '',
        items: [{ product_id: '', quantity_returned: 1, price_per_unit: 0, restock: true }],
    });

    const fetchData = async () => {
        setLoading(true);
        try {
            const [rRes, pRes, cRes] = await Promise.all([
                api.get('/returns/'),
                api.get('/products/'),
                api.get('/customers/'),
            ]);
            setReturns(rRes.data || []);
            setProducts(pRes.data || []);
            setCustomers(cRes.data || []);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async () => {
        if (form.items.some((i) => !i.product_id)) return alert('Select products for all lines');
        if (form.refund_mode === 'Store Credit' && !form.customer_id) {
            return alert('Select a Customer for Store Credit refund!');
        }
        try {
            const payload = {
                ...form,
                customer_id: form.customer_id ? parseInt(form.customer_id, 10) : null,
                original_invoice_no: form.original_invoice_no?.trim() || null,
                items: form.items.map((i) => ({
                    ...i,
                    product_id: parseInt(i.product_id, 10),
                    quantity_returned: parseFloat(i.quantity_returned) || 1,
                    price_per_unit: parseFloat(i.price_per_unit) || 0,
                })),
            };
            await api.post('/returns/', payload);
            alert(
                form.refund_mode === 'Store Credit'
                    ? 'Return processed! Store Credit added to customer wallet.'
                    : 'Return processed! Stock updated.'
            );
            setIsCreateOpen(false);
            setForm({
                original_invoice_no: '',
                customer_id: '',
                reason: '',
                refund_mode: 'Cash',
                notes: '',
                items: [{ product_id: '', quantity_returned: 1, price_per_unit: 0, restock: true }],
            });
            fetchData();
        } catch (err) {
            alert('Error: ' + (err.response?.data?.detail || 'Unknown'));
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    const updateItem = (idx, field, value) => {
        const newItems = [...form.items];
        newItems[idx] = { ...newItems[idx], [field]: value };
        if (field === 'product_id') {
            const prod = products.find((p) => String(p.id) === String(value));
            if (prod) {
                newItems[idx].price_per_unit = prod.retail_price || 0;
            }
        }
        setForm({ ...form, items: newItems });
    };

    const filtered = returns.filter(
        (r) =>
            r.return_number?.toLowerCase().includes(searchTerm.toLowerCase()) ||
            r.original_invoice_no?.toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div className="h-full flex flex-col bg-gray-50 p-6">
            <div className="flex justify-between items-end mb-6 shrink-0">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800 tracking-tight">Returns &amp; Refunds</h1>
                    <p className="text-sm text-gray-500 mt-1">Process returns, issue Store Credit, and auto-restock inventory</p>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => setIsCreateOpen(true)}
                        className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white rounded-lg shadow font-bold text-sm hover:bg-indigo-700 transition"
                    >
                        <Plus size={18} /> Process Return
                    </button>
                    <button onClick={fetchData} className="p-2.5 bg-white border text-gray-600 rounded-lg shadow-sm hover:bg-gray-50">
                        <RefreshCw size={18} />
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
                <div className="bg-white p-5 rounded-xl border shadow-sm">
                    <p className="text-xs font-bold text-gray-400 uppercase mb-1">Total Returns</p>
                    <h3 className="text-3xl font-black text-gray-600">{returns.length}</h3>
                </div>
                <div className="bg-white p-5 rounded-xl border shadow-sm">
                    <p className="text-xs font-bold text-gray-400 uppercase mb-1">Total Refunded</p>
                    <h3 className="text-3xl font-black text-red-600">
                        ₹{returns.reduce((s, r) => s + (r.refund_amount || 0), 0).toLocaleString()}
                    </h3>
                </div>
                <div className="bg-white p-5 rounded-xl border shadow-sm">
                    <p className="text-xs font-bold text-gray-400 uppercase mb-1">Items Restocked</p>
                    <h3 className="text-3xl font-black text-emerald-600">
                        {returns.reduce((s, r) => s + (r.items?.filter((i) => i.restock).reduce((a, i) => a + i.quantity_returned, 0) || 0), 0)}
                    </h3>
                </div>
            </div>

            <div className="bg-white p-4 border border-gray-200 rounded-t-xl shadow-sm">
                <div className="relative w-full max-w-sm">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                    <input
                        type="text"
                        placeholder="Search by return # or invoice..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                </div>
            </div>

            <div className="bg-white border border-t-0 border-gray-200 rounded-b-xl flex-1 overflow-auto">
                {loading ? (
                    <div className="p-8 text-center text-gray-400">Loading...</div>
                ) : filtered.length === 0 ? (
                    <div className="p-8 text-center text-gray-400 italic">No returns found.</div>
                ) : (
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="bg-gray-50 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">
                                <th className="p-3">Return #</th>
                                <th className="p-3">Invoice</th>
                                <th className="p-3">Date</th>
                                <th className="p-3">Reason</th>
                                <th className="p-3">Refund</th>
                                <th className="p-3">Mode</th>
                                <th className="p-3">Items</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filtered.map((r) => (
                                <tr key={r.id} className="border-t hover:bg-gray-50 transition">
                                    <td className="p-3 font-bold text-indigo-600">{r.return_number}</td>
                                    <td className="p-3 text-gray-600">{r.original_invoice_no || '-'}</td>
                                    <td className="p-3 text-gray-500">{new Date(r.return_date).toLocaleDateString()}</td>
                                    <td className="p-3 text-gray-600">{r.reason || '-'}</td>
                                    <td className="p-3 font-bold text-red-600">₹{r.refund_amount?.toLocaleString()}</td>
                                    <td className="p-3">
                                        <span className="px-2 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-800">{r.refund_mode}</span>
                                    </td>
                                    <td className="p-3 text-gray-500">{r.items?.length || 0} items</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>

            {isCreateOpen && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col">
                        <div className="p-5 border-b flex justify-between items-center shrink-0">
                            <h2 className="text-lg font-bold text-gray-800">Process Return</h2>
                            <button onClick={() => setIsCreateOpen(false)} className="text-gray-400 hover:text-gray-600">
                                <X size={20} />
                            </button>
                        </div>
                        <div className="p-5 space-y-4 overflow-y-auto flex-1">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <div>
                                    <label className="text-xs font-bold text-gray-500 uppercase">Original Invoice #</label>
                                    <input
                                        type="text"
                                        value={form.original_invoice_no}
                                        onChange={(e) => setForm({ ...form, original_invoice_no: e.target.value })}
                                        className="w-full mt-1 p-2.5 border rounded-lg text-sm"
                                        placeholder="INV-XXXXXXXX"
                                    />
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-gray-500 uppercase">Refund Mode</label>
                                    <select
                                        value={form.refund_mode}
                                        onChange={(e) => setForm({ ...form, refund_mode: e.target.value })}
                                        className="w-full mt-1 p-2.5 border rounded-lg text-sm"
                                    >
                                        <option>Cash</option>
                                        <option>Card</option>
                                        <option>UPI</option>
                                        <option>Store Credit</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-gray-500 uppercase">
                                        Customer {form.refund_mode === 'Store Credit' && <span className="text-red-500">*</span>}
                                    </label>
                                    <select
                                        value={form.customer_id}
                                        onChange={(e) => setForm({ ...form, customer_id: e.target.value })}
                                        className="w-full mt-1 p-2.5 border rounded-lg text-sm"
                                    >
                                        <option value="">Optional (Walk-in)</option>
                                        {customers.map((c) => (
                                            <option key={c.id} value={c.id}>
                                                {c.name} {c.phone_number ? `(${c.phone_number})` : ''}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                            <div>
                                <label className="text-xs font-bold text-gray-500 uppercase">Reason</label>
                                <input
                                    type="text"
                                    value={form.reason}
                                    onChange={(e) => setForm({ ...form, reason: e.target.value })}
                                    className="w-full mt-1 p-2.5 border rounded-lg text-sm"
                                    placeholder="Defective, Wrong item, etc."
                                />
                            </div>

                            <div className="border rounded-xl overflow-hidden">
                                <div className="bg-gray-50 p-3 text-xs font-bold text-gray-500 uppercase grid grid-cols-12 gap-2">
                                    <span className="col-span-4">Product</span>
                                    <span className="col-span-2">Qty</span>
                                    <span className="col-span-2">Price/Unit</span>
                                    <span className="col-span-2">Restock?</span>
                                    <span className="col-span-2">Refund</span>
                                </div>
                                {form.items.map((item, idx) => (
                                    <div key={idx} className="p-3 border-t grid grid-cols-12 gap-2 items-center">
                                        <select
                                            className="col-span-4 p-2 border rounded-lg text-sm"
                                            value={item.product_id}
                                            onChange={(e) => updateItem(idx, 'product_id', e.target.value)}
                                        >
                                            <option value="">Select Product</option>
                                            {products.map((p) => (
                                                <option key={p.id} value={p.id}>
                                                    {p.name}
                                                </option>
                                            ))}
                                        </select>
                                        <input
                                            type="number"
                                            step="0.001"
                                            className="col-span-2 p-2 border rounded-lg text-sm"
                                            value={item.quantity_returned}
                                            onChange={(e) => updateItem(idx, 'quantity_returned', e.target.value)}
                                            min="0.001"
                                        />
                                        <input
                                            type="number"
                                            className="col-span-2 p-2 border rounded-lg text-sm"
                                            value={item.price_per_unit}
                                            onChange={(e) => updateItem(idx, 'price_per_unit', e.target.value)}
                                            step="0.01"
                                        />
                                        <div className="col-span-2 flex items-center gap-1">
                                            <input
                                                type="checkbox"
                                                checked={item.restock}
                                                onChange={(e) => updateItem(idx, 'restock', e.target.checked)}
                                                className="w-4 h-4 accent-emerald-600"
                                            />
                                            <span className="text-xs text-gray-500">Restock</span>
                                        </div>
                                        <span className="col-span-2 text-sm font-bold text-red-600">
                                            ₹{((parseFloat(item.quantity_returned) || 0) * (parseFloat(item.price_per_unit) || 0)).toLocaleString()}
                                        </span>
                                    </div>
                                ))}
                                <div className="p-3 bg-gray-50 flex justify-between items-center">
                                    <button
                                        onClick={() =>
                                            setForm({
                                                ...form,
                                                items: [...form.items, { product_id: '', quantity_returned: 1, price_per_unit: 0, restock: true }],
                                            })
                                        }
                                        className="text-sm font-bold text-indigo-600"
                                    >
                                        + Add Item
                                    </button>
                                    <h3 className="text-lg font-black text-red-600">
                                        Total Refund: ₹
                                        {form.items
                                            .reduce((a, i) => a + (parseFloat(i.quantity_returned) || 0) * (parseFloat(i.price_per_unit) || 0), 0)
                                            .toLocaleString()}
                                    </h3>
                                </div>
                            </div>
                        </div>
                        <div className="p-4 border-t flex justify-end gap-3 shrink-0">
                            <button onClick={() => setIsCreateOpen(false)} className="px-6 py-2.5 rounded-lg font-bold text-gray-600 border shadow-sm">
                                Cancel
                            </button>
                            <button onClick={handleSubmit} className="px-8 py-2.5 bg-red-600 text-white rounded-lg font-bold shadow-lg hover:bg-red-700">
                                Process Return
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Returns;
