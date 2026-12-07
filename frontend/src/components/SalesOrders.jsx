import React, { useState, useEffect, useRef } from 'react';
import { ShoppingBag, Plus, Search, MoreVertical, Download, Upload, RefreshCw, LayoutGrid, List, X, Truck, ClipboardList, ChevronDown, Filter, Star, Package, CheckCircle2, Printer } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

const SalesOrders = () => {
    const { shopProfile } = useAuth();
    const [orders, setOrders] = useState([]);
    const [challanOrder, setChallanOrder] = useState(null);
    const [customers, setCustomers] = useState([]);
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [viewMode, setViewMode] = useState('list');
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [statusFilter, setStatusFilter] = useState('All');
    const [isFilterOpen, setIsFilterOpen] = useState(false);
    const menuRef = useRef(null);
    const filterRef = useRef(null);

    const STATUS_FILTERS = [
        { label: 'All', key: 'All' }, { label: 'Draft', key: 'Draft' }, { label: 'Confirmed', key: 'Confirmed' },
        { label: 'Packed', key: 'Packed' }, { label: 'Shipped', key: 'Shipped' }, { label: 'Delivered', key: 'Delivered' },
        { label: 'Cancelled', key: 'Cancelled' }
    ];

    const [soForm, setSoForm] = useState({
        customer_id: '', shipment_date: '', delivery_method: '', discount_percent: 0, notes: '',
        items: [{ product_id: '', quantity_ordered: 1, unit_price: 0, amount: 0 }]
    });

    const fetchData = async () => {
        setLoading(true);
        try {
            const [oRes, cRes, pRes] = await Promise.all([api.get('/sales-orders/'), api.get('/customers/'), api.get('/products/')]);
            setOrders(oRes.data); setCustomers(cRes.data); setProducts(pRes.data);
        } catch (err) { console.error(err); }
        finally { setLoading(false); }
    };

    const handleCreate = async (e) => {
        e.preventDefault();
        if (soForm.items.some(i => !i.product_id)) return alert("Select products for all lines");
        try {
            await api.post('/sales-orders/', {
                ...soForm,
                customer_id: soForm.customer_id ? parseInt(soForm.customer_id, 10) : null,
                shipment_date: soForm.shipment_date || null,
                discount_percent: parseFloat(soForm.discount_percent) || 0,
            });
            alert("Sales Order created!");
            setIsCreateOpen(false);
            setSoForm({ customer_id: '', shipment_date: '', delivery_method: '', discount_percent: 0, notes: '', items: [{ product_id: '', quantity_ordered: 1, unit_price: 0, amount: 0 }] });
            fetchData();
        } catch(err) { alert("Error: " + (err.response?.data?.detail || "Unknown")); }
    };

    const updateStatus = async (id, newStatus) => {
        try {
            await api.patch(`/sales-orders/${id}/status`, { status: newStatus });
            fetchData();
        } catch(err) { alert("Error: " + (err.response?.data?.detail || "Unknown")); }
    };

    const generatePicklist = async (id) => {
        try {
            await api.post(`/sales-orders/${id}/generate-picklist`);
            alert("Picklist generated! Go to Picklists tab to view.");
            fetchData();
        } catch(err) { alert("Error: " + (err.response?.data?.detail || "Unknown")); }
    };

    useEffect(() => {
        fetchData();
        const handleClickOutside = (e) => {
            if (menuRef.current && !menuRef.current.contains(e.target)) setIsMenuOpen(false);
            if (filterRef.current && !filterRef.current.contains(e.target)) setIsFilterOpen(false);
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const updateLineItem = (index, field, value) => {
        const newItems = [...soForm.items];
        newItems[index] = { ...newItems[index], [field]: value };
        if (field === 'quantity_ordered' || field === 'unit_price') {
            newItems[index].amount = (parseFloat(newItems[index].quantity_ordered) || 0) * (parseFloat(newItems[index].unit_price) || 0);
        }
        setSoForm({ ...soForm, items: newItems });
    };

    const filtered = orders.filter(o => {
        const matchesSearch = (o.so_number?.toLowerCase().includes(searchTerm.toLowerCase())) ||
            (o.customer?.name?.toLowerCase().includes(searchTerm.toLowerCase()));
        if (!matchesSearch) return false;
        if (statusFilter === 'All') return true;
        return o.status === statusFilter;
    });

    const getStatusColor = (s) => {
        const map = { 'Draft': 'bg-gray-100 text-gray-700', 'Confirmed': 'bg-blue-100 text-blue-800', 'Packed': 'bg-amber-100 text-amber-800', 'Shipped': 'bg-purple-100 text-purple-800', 'Delivered': 'bg-emerald-100 text-emerald-800', 'Cancelled': 'bg-red-100 text-red-800' };
        return map[s] || 'bg-gray-100 text-gray-700';
    };

    const getNextActions = (status) => {
        const map = { 'Draft': [{ label: 'Confirm', next: 'Confirmed' }], 'Confirmed': [{ label: 'Mark Packed', next: 'Packed' }, { label: 'Generate Picklist', action: 'picklist' }], 'Packed': [{ label: 'Ship', next: 'Shipped' }], 'Shipped': [{ label: 'Delivered', next: 'Delivered' }] };
        return map[status] || [];
    };

    return (
        <div className="h-full flex flex-col bg-gray-50 p-6">
            <div className="flex justify-between items-end mb-6 shrink-0 z-20">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800 tracking-tight">Sales Orders</h1>
                    <p className="text-sm text-gray-500 mt-1">{statusFilter === 'All' ? 'B2B wholesale order tracking and fulfillment' : `Showing: ${statusFilter} orders`}</p>
                </div>
                <div className="flex items-center gap-2">
                    <button onClick={() => setIsCreateOpen(true)} className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white rounded-lg shadow font-bold text-sm hover:bg-indigo-700 transition"><Plus size={18} /> New Sales Order</button>
                    <div className="relative" ref={menuRef}>
                        <button onClick={() => setIsMenuOpen(!isMenuOpen)} className="p-2.5 bg-white border border-gray-200 text-gray-600 rounded-lg shadow-sm hover:bg-gray-50 transition"><MoreVertical size={20} /></button>
                        {isMenuOpen && (
                            <div className="absolute right-0 mt-2 w-56 bg-white rounded-lg shadow-xl border py-1 z-50">
                                <button className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-indigo-50 flex items-center gap-2"><Upload size={14}/> Import</button>
                                <button className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-indigo-50 flex items-center gap-2"><Download size={14}/> Export</button>
                                <button onClick={() => { fetchData(); setIsMenuOpen(false); }} className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-indigo-50 flex items-center gap-2"><RefreshCw size={14}/> Refresh</button>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
                {[{ label: 'Draft', color: 'gray' }, { label: 'Confirmed', color: 'blue' }, { label: 'Shipped', color: 'purple' }, { label: 'Delivered', color: 'emerald' }].map(s => (
                    <div key={s.label} className="bg-white p-4 rounded-xl border shadow-sm flex items-center justify-between">
                        <div><p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">{s.label}</p><h3 className={`text-2xl font-black text-${s.color}-600`}>{orders.filter(o => o.status === s.label).length}</h3></div>
                        <Package size={28} className={`text-${s.color}-100`} />
                    </div>
                ))}
            </div>

            {/* Toolbar */}
            <div className="bg-white p-4 border border-gray-200 rounded-t-xl flex justify-between items-center shadow-sm gap-4">
                <div className="relative" ref={filterRef}>
                    <button onClick={() => setIsFilterOpen(!isFilterOpen)} className={`flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-medium transition-all ${statusFilter !== 'All' ? 'bg-indigo-50 border-indigo-300 text-indigo-700' : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
                        <Filter size={15}/><span>{statusFilter === 'All' ? 'All Orders' : statusFilter}</span><ChevronDown size={14} className={`transition-transform ${isFilterOpen ? 'rotate-180' : ''}`}/>
                    </button>
                    {isFilterOpen && (
                        <div className="absolute left-0 mt-2 w-56 bg-white rounded-xl shadow-2xl border py-2 z-50 max-h-80 overflow-y-auto">
                            {STATUS_FILTERS.map(f => {
                                const count = f.key === 'All' ? orders.length : orders.filter(o => o.status === f.key).length;
                                const isActive = statusFilter === f.key;
                                return (<button key={f.key} onClick={() => { setStatusFilter(f.key); setIsFilterOpen(false); }}
                                    className={`w-full text-left px-4 py-2 text-sm flex items-center justify-between ${isActive ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-gray-600 hover:bg-gray-50'}`}>
                                    <span className="flex items-center gap-2"><Star size={13} className={isActive ? 'text-indigo-500 fill-indigo-500' : 'text-gray-300'}/>{f.label}</span>
                                    {count > 0 && <span className={`text-xs font-bold rounded-full px-1.5 py-0.5 ${isActive ? 'bg-indigo-100 text-indigo-700' : 'bg-gray-100 text-gray-500'}`}>{count}</span>}
                                </button>);
                            })}
                        </div>
                    )}
                </div>
                <div className="relative flex-1 max-w-sm">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                    <input type="text" placeholder="Search orders..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none" />
                </div>
                <div className="flex items-center bg-gray-100 p-1 rounded-lg">
                    <button onClick={() => setViewMode('list')} className={`p-1.5 rounded-md transition ${viewMode === 'list' ? 'bg-white shadow-sm text-indigo-600' : 'text-gray-400'}`}><List size={18} /></button>
                    <button onClick={() => setViewMode('grid')} className={`p-1.5 rounded-md transition ${viewMode === 'grid' ? 'bg-white shadow-sm text-indigo-600' : 'text-gray-400'}`}><LayoutGrid size={18} /></button>
                </div>
            </div>

            {/* Table */}
            <div className="bg-white border border-t-0 border-gray-200 rounded-b-xl flex-1 overflow-auto">
                {loading ? <div className="p-8 text-center text-gray-400">Loading...</div> : filtered.length === 0 ? <div className="p-8 text-center text-gray-400 italic">No sales orders found.</div> : (
                    <table className="w-full text-sm">
                        <thead><tr className="bg-gray-50 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">
                            <th className="p-3">SO #</th><th className="p-3">Customer</th><th className="p-3">Status</th><th className="p-3">Date</th><th className="p-3">Total</th><th className="p-3">Delivery</th><th className="p-3 text-right">Actions</th>
                        </tr></thead>
                        <tbody>
                            {filtered.map(o => (
                                <tr key={o.id} className="border-t hover:bg-gray-50 transition">
                                    <td className="p-3 font-bold text-indigo-600">{o.so_number}</td>
                                    <td className="p-3 text-gray-800">{o.customer?.name || 'Walk-in'}</td>
                                    <td className="p-3"><span className={`px-2 py-1 rounded-full text-xs font-bold ${getStatusColor(o.status)}`}>{o.status}</span></td>
                                    <td className="p-3 text-gray-500">{new Date(o.order_date).toLocaleDateString()}</td>
                                    <td className="p-3 font-bold text-gray-900">₹{o.total_amount?.toLocaleString()}</td>
                                    <td className="p-3 text-gray-500">{o.delivery_method || '-'}</td>
                                    <td className="p-3 text-right flex justify-end gap-1">
                                        <button
                                            onClick={() => setChallanOrder(o)}
                                            className="px-2.5 py-1 text-xs font-bold bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 flex items-center gap-1"
                                            title="Print Delivery Challan"
                                        >
                                            <Printer size={12} /> Challan
                                        </button>
                                        {getNextActions(o.status).map((action, i) => (
                                            <button key={i} onClick={() => action.action === 'picklist' ? generatePicklist(o.id) : updateStatus(o.id, action.next)}
                                                className="px-2.5 py-1 text-xs font-bold bg-indigo-50 text-indigo-700 rounded-lg hover:bg-indigo-100 transition">{action.label}</button>
                                        ))}
                                        {o.status === 'Draft' && <button onClick={() => updateStatus(o.id, 'Cancelled')} className="px-2.5 py-1 text-xs font-bold bg-red-50 text-red-600 rounded-lg hover:bg-red-100">Cancel</button>}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>

            {/* Create Modal */}
            {isCreateOpen && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col">
                        <div className="p-5 border-b flex justify-between items-center shrink-0">
                            <h2 className="text-lg font-bold text-gray-800">New Sales Order</h2>
                            <button onClick={() => setIsCreateOpen(false)} className="text-gray-400 hover:text-gray-600"><X size={20} /></button>
                        </div>
                        <div className="p-5 space-y-4 overflow-y-auto flex-1">
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="text-xs font-bold text-gray-500 uppercase">Customer</label>
                                    <select value={soForm.customer_id} onChange={e => setSoForm({...soForm, customer_id: e.target.value})} className="w-full mt-1 p-2.5 border rounded-lg text-sm">
                                        <option value="">Walk-in Customer</option>
                                        {customers.map(c => <option key={c.id} value={c.id}>{c.name} ({c.phone_number})</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-gray-500 uppercase">Delivery Method</label>
                                    <select value={soForm.delivery_method} onChange={e => setSoForm({...soForm, delivery_method: e.target.value})} className="w-full mt-1 p-2.5 border rounded-lg text-sm">
                                        <option value="">Select</option><option>Courier</option><option>Self Pickup</option><option>Delivery Van</option>
                                    </select>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div><label className="text-xs font-bold text-gray-500 uppercase">Shipment Date</label><input type="date" value={soForm.shipment_date} onChange={e => setSoForm({...soForm, shipment_date: e.target.value})} className="w-full mt-1 p-2.5 border rounded-lg text-sm" /></div>
                                <div><label className="text-xs font-bold text-gray-500 uppercase">Discount %</label><input type="number" value={soForm.discount_percent} onChange={e => setSoForm({...soForm, discount_percent: e.target.value})} className="w-full mt-1 p-2.5 border rounded-lg text-sm" /></div>
                            </div>
                            {/* Line Items */}
                            <div className="border rounded-xl overflow-hidden">
                                <div className="bg-gray-50 p-3 text-xs font-bold text-gray-500 uppercase grid grid-cols-12 gap-2">
                                    <span className="col-span-5">Product</span><span className="col-span-2">Qty</span><span className="col-span-2">Price</span><span className="col-span-2">Amount</span><span className="col-span-1"></span>
                                </div>
                                {soForm.items.map((item, idx) => (
                                    <div key={idx} className="p-3 border-t grid grid-cols-12 gap-2 items-center">
                                        <select className="col-span-5 p-2 border rounded-lg text-sm" value={item.product_id} onChange={e => updateLineItem(idx, 'product_id', parseInt(e.target.value))}>
                                            <option value="">Select Product</option>
                                            {products.map(p => <option key={p.id} value={p.id}>{p.name} (Stock: {p.stock_qty})</option>)}
                                        </select>
                                        <input type="number" className="col-span-2 p-2 border rounded-lg text-sm" value={item.quantity_ordered} onChange={e => updateLineItem(idx, 'quantity_ordered', parseInt(e.target.value) || 0)} min="1" />
                                        <input type="number" className="col-span-2 p-2 border rounded-lg text-sm" value={item.unit_price} onChange={e => updateLineItem(idx, 'unit_price', parseFloat(e.target.value) || 0)} step="0.01" />
                                        <span className="col-span-2 text-sm font-bold text-gray-800">₹{item.amount.toLocaleString()}</span>
                                        <button onClick={() => setSoForm({...soForm, items: soForm.items.filter((_, i) => i !== idx)})} className="col-span-1 text-red-400 hover:text-red-600" disabled={soForm.items.length === 1}><X size={16}/></button>
                                    </div>
                                ))}
                                <div className="p-3 bg-gray-50 flex justify-between items-center">
                                    <button onClick={() => setSoForm({...soForm, items: [...soForm.items, { product_id: '', quantity_ordered: 1, unit_price: 0, amount: 0 }]})} className="text-sm font-bold text-indigo-600">+ Add Line Item</button>
                                    <h3 className="text-lg font-black text-gray-800">Total: ₹{soForm.items.reduce((a, i) => a + i.amount, 0).toLocaleString()}</h3>
                                </div>
                            </div>
                            <div><label className="text-xs font-bold text-gray-500 uppercase">Notes</label><textarea value={soForm.notes} onChange={e => setSoForm({...soForm, notes: e.target.value})} className="w-full mt-1 p-2.5 border rounded-lg text-sm" rows={2} /></div>
                        </div>
                        <div className="p-4 border-t flex justify-end gap-3 shrink-0">
                            <button onClick={() => setIsCreateOpen(false)} className="px-6 py-2.5 rounded-lg font-bold text-gray-600 border shadow-sm">Cancel</button>
                            <button onClick={handleCreate} className="px-8 py-2.5 bg-indigo-600 text-white rounded-lg font-bold shadow-lg hover:bg-indigo-700">Create Draft SO</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Delivery Challan Print Modal */}
            {challanOrder && (
                <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 print:static print:bg-white print:p-0">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden print:shadow-none print:max-h-none">
                        <div className="p-4 border-b bg-gray-50 flex justify-between items-center print:hidden">
                            <h2 className="text-lg font-bold text-gray-800">Delivery Challan — {challanOrder.so_number}</h2>
                            <button onClick={() => setChallanOrder(null)}><X size={20} /></button>
                        </div>
                        <div id="printable-invoice-area" className="p-6 overflow-y-auto flex-1 text-xs text-gray-900">
                            <div className="border-2 border-gray-800 rounded-lg overflow-hidden">
                                <div className="bg-gray-100 p-4 border-b-2 border-gray-800 flex justify-between">
                                    <div>
                                        <h1 className="text-xl font-black uppercase">{shopProfile?.name || 'CHHOTASHOP'}</h1>
                                        {shopProfile?.address && <p className="text-gray-600 mt-1">{shopProfile.address}</p>}
                                        {shopProfile?.gstin && <p className="font-semibold mt-1">GSTIN: {shopProfile.gstin}</p>}
                                    </div>
                                    <div className="text-right">
                                        <div className="bg-gray-900 text-white px-3 py-1 font-black rounded inline-block">DELIVERY CHALLAN</div>
                                        <p className="mt-2 font-bold">Challan / SO: {challanOrder.so_number}</p>
                                        <p>Date: {new Date(challanOrder.order_date).toLocaleDateString('en-IN')}</p>
                                        <p>Dispatch: {challanOrder.delivery_method || 'Standard'}</p>
                                    </div>
                                </div>
                                <div className="p-4 border-b border-gray-300">
                                    <p className="text-[10px] font-bold uppercase text-gray-500">Deliver To</p>
                                    <p className="text-sm font-bold">{challanOrder.customer?.name || 'Walk-in / Wholesale Buyer'}</p>
                                    {challanOrder.customer?.phone_number && <p>Phone: {challanOrder.customer.phone_number}</p>}
                                </div>
                                <table className="w-full border-collapse">
                                    <thead>
                                        <tr className="bg-gray-100 border-b border-gray-800 text-left font-bold uppercase">
                                            <th className="p-2 border-r w-10">#</th>
                                            <th className="p-2 border-r">Product</th>
                                            <th className="p-2 border-r w-24 text-center">Ordered Qty</th>
                                            <th className="p-2 w-24 text-center">Packed Qty</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {(challanOrder.items || []).map((it, idx) => (
                                            <tr key={idx} className="border-b">
                                                <td className="p-2 border-r">{idx + 1}</td>
                                                <td className="p-2 border-r font-semibold">{it.product?.name || `Product #${it.product_id}`}</td>
                                                <td className="p-2 border-r text-center font-bold">{it.quantity_ordered}</td>
                                                <td className="p-2 text-center">{it.quantity_packed || it.quantity_ordered}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                                <div className="p-5 flex justify-between items-end pt-10">
                                    <div className="border-t border-gray-400 pt-1 px-4 text-gray-600">Receiver&apos;s Signature</div>
                                    <div className="border-t border-gray-400 pt-1 px-4 text-gray-600">Authorized Signatory</div>
                                </div>
                            </div>
                        </div>
                        <div className="p-4 border-t bg-gray-50 flex justify-end gap-3 print:hidden">
                            <button onClick={() => setChallanOrder(null)} className="px-5 py-2 border rounded-lg text-sm font-bold text-gray-600">Close</button>
                            <button
                                onClick={() => {
                                    document.body.dataset.printMode = 'a4';
                                    const cleanup = () => {
                                        delete document.body.dataset.printMode;
                                        window.removeEventListener('afterprint', cleanup);
                                    };
                                    window.addEventListener('afterprint', cleanup);
                                    window.print();
                                }}
                                className="px-6 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-bold flex items-center gap-2 shadow"
                            >
                                <Printer size={16} /> Print Challan
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default SalesOrders;
