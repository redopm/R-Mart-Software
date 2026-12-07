import React, { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { ShoppingCart, Plus, Search, Truck, CheckCircle2, FileText, ArrowDownToLine, X, MoreVertical, Download, Upload, Settings, RefreshCw, LayoutGrid, List, AlertTriangle } from 'lucide-react';
import api from '../services/api';

const Purchases = () => {
    const [purchases, setPurchases] = useState([]);
    const [vendors, setVendors] = useState([]);
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [viewMode, setViewMode] = useState('list');
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const menuRef = useRef(null);
    
    // Modals
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [isReceiveOpen, setIsReceiveOpen] = useState(false);
    const [activePo, setActivePo] = useState(null);

    // Form data
    const [poForm, setPoForm] = useState({
        vendor_id: '',
        expected_date: '',
        notes: '',
        items: [{ product_id: '', quantity_ordered: 1, unit_cost: 0 }]
    });

    const [receiveForm, setReceiveForm] = useState({ items: [] });

    const fetchAll = async () => {
        setLoading(true);
        try {
            const [poRes, venRes, prodRes] = await Promise.all([
                api.get('/purchases/'),
                api.get('/vendors/'),
                api.get('/products/')
            ]);
            setPurchases(poRes.data);
            setVendors(venRes.data);
            setProducts(prodRes.data);
        } catch (error) {
            console.error("Fetch errors", error);
        } finally {
            setLoading(false);
        }
    };

    const location = useLocation();
    const handleAutoLowStockPO = async () => {
        try {
            const res = await api.get('/purchases/low-stock-suggestions');
            const suggestions = res.data || [];
            if (!suggestions.length) {
                alert('All items are currently well-stocked! No low-stock reorder needed.');
                return;
            }
            const firstVendor = suggestions.find((s) => s.preferred_vendor_id)?.preferred_vendor_id || vendors[0]?.id || '';
            setPoForm({
                vendor_id: String(firstVendor),
                expected_date: '',
                notes: 'Auto-generated from Low Stock Alert',
                items: suggestions.map((s) => ({
                    product_id: String(s.product_id),
                    quantity_ordered: s.suggested_qty,
                    unit_cost: s.unit_cost,
                })),
            });
            setIsCreateOpen(true);
        } catch (err) {
            alert(err.response?.data?.detail || 'Failed to load low-stock suggestions');
        }
    };

    useEffect(() => {
        fetchAll();
        if (new URLSearchParams(location.search).get('autoLowStock') === '1') {
            handleAutoLowStockPO();
        }
        const handleClickOutside = (e) => {
            if (menuRef.current && !menuRef.current.contains(e.target)) setIsMenuOpen(false);
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const filtered = purchases.filter(po => 
        (po.po_number && po.po_number.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (po.vendor?.name && po.vendor.name.toLowerCase().includes(searchTerm.toLowerCase()))
    );

    const handleCreatePO = async (e) => {
        e.preventDefault();
        try {
            if (!poForm.vendor_id) return alert("Select a vendor");
            if (poForm.items.some(i => !i.product_id)) return alert("Select products for all lines");

            await api.post('/purchases/', {
                ...poForm,
                vendor_id: parseInt(poForm.vendor_id, 10),
                expected_date: poForm.expected_date || null,
                items: poForm.items.map((i) => ({
                    product_id: parseInt(i.product_id, 10),
                    quantity_ordered: parseInt(i.quantity_ordered, 10) || 1,
                    unit_cost: parseFloat(i.unit_cost) || 0,
                })),
            });
            alert("Purchase Order generated!");
            setIsCreateOpen(false);
            setPoForm({ vendor_id: '', expected_date: '', notes: '', items: [{ product_id: '', quantity_ordered: 1, unit_cost: 0 }] });
            fetchAll();
        } catch (error) {
            alert("PO Creation Error: " + (error.response?.data?.detail || "Unknown error"));
        }
    };

    const handleReceiveSubmit = async (e) => {
        e.preventDefault();
        try {
            await api.post(`/purchases/${activePo.id}/receive`, receiveForm);
            alert("Goods Received! Inventory stock has been automatically updated.");
            setIsReceiveOpen(false);
            setActivePo(null);
            fetchAll();
        } catch (error) {
            alert("Receive Error: " + (error.response?.data?.detail || "Unknown error"));
        }
    };

    const openReceiveModal = (po) => {
        setActivePo(po);
        setReceiveForm({
            items: po.items.map(item => ({
                product_id: item.product_id,
                // Default the input to the remaining quantity
                quantity_received: item.quantity_ordered - item.quantity_received
            }))
        });
        setIsReceiveOpen(true);
    };

    return (
        <div className="h-full flex flex-col bg-gray-50 p-6">
            <div className="flex justify-between items-end mb-6 shrink-0 z-20">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800 tracking-tight">Purchase Orders</h1>
                    <p className="text-sm text-gray-500 mt-1">Order stock from vendors and receive physical inventory</p>
                </div>
                <div className="flex items-center gap-2">
                    <button onClick={handleAutoLowStockPO} className="flex items-center gap-2 px-4 py-2.5 bg-amber-50 border border-amber-300 text-amber-800 rounded-lg shadow-sm font-bold text-sm hover:bg-amber-100 transition">
                        <AlertTriangle size={16} /> Auto-PO Low Stock
                    </button>
                    <button onClick={() => setIsCreateOpen(true)} className="flex items-center gap-2 px-5 py-2.5 bg-teal-600 text-white rounded-lg shadow font-bold text-sm hover:bg-teal-700 transition">
                        <Plus size={18} /> New Purchase Order
                    </button>
                    {/* Zoho Parity Menu */}
                    <div className="relative" ref={menuRef}>
                        <button onClick={() => setIsMenuOpen(!isMenuOpen)} className="p-2.5 bg-white border border-gray-200 text-gray-600 rounded-lg shadow-sm hover:bg-gray-50 transition">
                            <MoreVertical size={20} />
                        </button>
                        {isMenuOpen && (
                            <div className="absolute right-0 mt-2 w-56 bg-white rounded-lg shadow-xl border border-gray-100 py-1 z-50 animate-in fade-in slide-in-from-top-2">
                                <button className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-teal-50 hover:text-teal-700 flex items-center gap-2"><Upload size={14}/> Import POs</button>
                                <button className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-teal-50 hover:text-teal-700 flex items-center gap-2"><Download size={14}/> Export POs</button>
                                <button className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-teal-50 hover:text-teal-700 flex items-center gap-2"><Settings size={14}/> Preferences</button>
                                <div className="h-px bg-gray-100 my-1"></div>
                                <button onClick={() => { fetchAll(); setIsMenuOpen(false); }} className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-teal-50 hover:text-teal-700 flex items-center gap-2"><RefreshCw size={14}/> Refresh List</button>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-6">
                <div className="col-span-1 bg-white p-5 rounded-xl border border-gray-100 shadow-sm">
                    <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Total POs</p>
                    <h3 className="text-3xl font-black text-gray-800">{purchases.length}</h3>
                </div>
                <div className="col-span-1 bg-white p-5 rounded-xl border border-gray-100 shadow-sm border-l-4 border-l-yellow-400">
                    <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Awaiting Delivery</p>
                    <h3 className="text-3xl font-black text-gray-800">{purchases.filter(p=>p.status==='Sent').length}</h3>
                </div>
            </div>

            {/* Toolbar */}
            <div className="bg-white p-4 border border-gray-200 rounded-t-xl flex justify-between items-center shadow-sm">
                <div className="relative w-full max-w-sm">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                    <input type="text" placeholder="Search POs or Vendors..." value={searchTerm} onChange={e=>setSearchTerm(e.target.value)} className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-teal-500 outline-none transition-all" />
                </div>
                <div className="flex items-center bg-gray-100 p-1 rounded-lg">
                    <button onClick={() => setViewMode('list')} className={`p-1.5 rounded-md transition ${viewMode === 'list' ? 'bg-white shadow-sm text-teal-600' : 'text-gray-400 hover:text-gray-600'}`}><List size={18} /></button>
                    <button onClick={() => setViewMode('grid')} className={`p-1.5 rounded-md transition ${viewMode === 'grid' ? 'bg-white shadow-sm text-teal-600' : 'text-gray-400 hover:text-gray-600'}`}><LayoutGrid size={18} /></button>
                </div>
            </div>

            <div className="flex-1 overflow-hidden flex flex-col bg-white border border-t-0 rounded-b-xl shadow-sm">
                <div className="flex-1 overflow-y-auto p-0">
                    {loading ? <div className="p-10 text-center text-gray-400">Loading Orders...</div> : 
                    
                    viewMode === 'list' ? (
                        <table className="w-full text-left border-collapse">
                            <thead className="bg-gray-50 sticky top-0 z-10">
                                <tr className="text-xs font-bold text-gray-500 uppercase tracking-wider border-b">
                                    <th className="p-4">PO Number & Date</th>
                                    <th className="p-4">Vendor</th>
                                    <th className="p-4">Amount</th>
                                    <th className="p-4">Status</th>
                                    <th className="p-4 text-right">Fulfillment</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filtered.length === 0 ? (
                                    <tr><td colSpan="5" className="p-8 text-center text-gray-400 italic">No purchase orders found.</td></tr>
                                ) : filtered.map(po => (
                                    <tr key={po.id} className="border-b border-gray-100 hover:bg-teal-50/30 transition-colors">
                                        <td className="p-4">
                                            <p className="font-bold text-gray-800">{po.po_number}</p>
                                            <p className="text-xs text-gray-500">{new Date(po.order_date).toLocaleDateString()}</p>
                                        </td>
                                        <td className="p-4 font-medium text-gray-700">{po.vendor?.name || 'Unknown'}</td>
                                        <td className="p-4 font-bold text-gray-800">₹{po.total_amount.toLocaleString()}</td>
                                        <td className="p-4">
                                            <span className={`px-2 py-1 rounded text-xs font-bold ${
                                                po.status === 'Sent' ? 'bg-yellow-100 text-yellow-700' :
                                                po.status === 'Received' ? 'bg-green-100 text-green-700' :
                                                'bg-blue-100 text-blue-700'
                                            }`}>
                                                {po.status}
                                            </span>
                                        </td>
                                        <td className="p-4 text-right">
                                            {po.status === 'Sent' || po.status === 'Partially Received' ? (
                                                <button onClick={()=>openReceiveModal(po)} className="flex items-center justify-end w-full gap-1.5 text-teal-600 hover:text-teal-800 font-bold text-sm bg-teal-50 px-3 py-1.5 rounded transition">
                                                    <ArrowDownToLine size={16}/> Receive Goods
                                                </button>
                                            ) : (
                                                <span className="text-sm text-gray-400 flex items-center justify-end gap-1"><CheckCircle2 size={16}/> Completed</span>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    ) : (
                        <div className="p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {filtered.length === 0 ? (
                                <div className="col-span-full py-10 text-center text-gray-400 italic">No purchase orders found.</div>
                            ) : filtered.map(po => (
                                <div key={po.id} className="border border-gray-200 rounded-xl p-5 hover:border-teal-300 hover:shadow-md transition-all group bg-white relative">
                                    <div className="absolute top-4 right-4">
                                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                                            po.status === 'Sent' ? 'bg-yellow-100 text-yellow-700' :
                                            po.status === 'Received' ? 'bg-green-100 text-green-700' :
                                            'bg-blue-100 text-blue-700'
                                        }`}>{po.status}</span>
                                    </div>
                                    <div className="mb-4 pt-1">
                                        <h3 className="font-black text-lg text-teal-900">{po.po_number}</h3>
                                        <p className="text-sm font-medium text-gray-600 mt-1">{po.vendor?.name || 'Unknown'}</p>
                                    </div>
                                    <div className="flex justify-between items-center text-sm text-gray-500 mb-4">
                                        <span>Date: {new Date(po.order_date).toLocaleDateString()}</span>
                                        <span className="font-bold text-gray-800">₹{po.total_amount?.toLocaleString()}</span>
                                    </div>
                                    <div className="pt-4 border-t border-gray-100">
                                        {po.status === 'Sent' || po.status === 'Partially Received' ? (
                                            <button onClick={()=>openReceiveModal(po)} className="flex items-center justify-center w-full gap-2 text-teal-600 hover:text-teal-800 font-bold text-sm bg-teal-50 hover:bg-teal-100 px-4 py-2 rounded-lg transition">
                                                <ArrowDownToLine size={16}/> Receive Goods
                                            </button>
                                        ) : (
                                            <div className="flex items-center justify-center w-full gap-2 text-emerald-600 font-bold text-sm bg-emerald-50 px-4 py-2 rounded-lg">
                                                <CheckCircle2 size={16}/> Completed
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* CREATE PO MODAL */}
            {isCreateOpen && (
                <div className="fixed inset-0 bg-black/60 z-50 flex justify-center py-6 px-4">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl h-full flex flex-col animate-in slide-in-from-bottom-4">
                        <div className="p-4 border-b bg-teal-50 flex justify-between items-center shrink-0">
                            <h2 className="text-xl font-bold flex items-center gap-2 text-teal-900"><ShoppingCart className="text-teal-600"/> Generate Purchase Order</h2>
                            <button onClick={()=>setIsCreateOpen(false)} className="text-teal-400 hover:text-teal-700"><X size={24}/></button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-6 bg-gray-50/50 space-y-6">
                            <div className="grid grid-cols-2 gap-6 bg-white p-5 border rounded-xl shadow-sm">
                                <div>
                                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Select Vendor *</label>
                                    <select value={poForm.vendor_id} onChange={e=>setPoForm({...poForm, vendor_id: e.target.value})} className="w-full border p-2.5 rounded-lg focus:ring-teal-500">
                                        <option value="">-- Choose Vendor --</option>
                                        {vendors.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
                                    </select>
                                </div>
                                <div><label className="block text-xs font-bold text-gray-500 uppercase mb-1">Expected Delivery Date</label><input type="date" value={poForm.expected_date} onChange={e=>setPoForm({...poForm, expected_date: e.target.value})} className="w-full border p-2.5 rounded-lg"/></div>
                            </div>

                            <div className="bg-white border rounded-xl shadow-sm overflow-hidden">
                                <h3 className="bg-gray-100 px-4 py-3 font-bold text-sm text-gray-700 border-b">Ordered Items</h3>
                                <table className="w-full text-left">
                                    <thead className="bg-gray-50 text-xs font-bold text-gray-500 uppercase">
                                        <tr><th className="p-3">Product</th><th className="p-3 w-32">Qty</th><th className="p-3 w-40">Unit Cost (₹)</th><th className="p-3 w-32">Total</th><th className="p-3 w-10"></th></tr>
                                    </thead>
                                    <tbody>
                                        {poForm.items.map((item, idx) => (
                                            <tr key={idx} className="border-b">
                                                <td className="p-3">
                                                    <select required value={item.product_id} onChange={e=>{
                                                        const pId = parseInt(e.target.value);
                                                        const prod = products.find(p=>p.id===pId);
                                                        const newArr = [...poForm.items];
                                                        newArr[idx].product_id = pId;
                                                        newArr[idx].unit_cost = prod ? prod.cost_price : 0;
                                                        setPoForm({...poForm, items: newArr});
                                                    }} className="w-full border p-2 rounded">
                                                        <option value="">Select Item</option>
                                                        {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                                                    </select>
                                                </td>
                                                <td className="p-3"><input type="number" min="1" required value={item.quantity_ordered} onChange={e=>{const newArr = [...poForm.items]; newArr[idx].quantity_ordered = parseInt(e.target.value||1); setPoForm({...poForm, items: newArr});}} className="w-full border p-2 rounded text-center font-bold"/></td>
                                                <td className="p-3"><input type="number" step="0.01" required value={item.unit_cost} onChange={e=>{const newArr = [...poForm.items]; newArr[idx].unit_cost = parseFloat(e.target.value||0); setPoForm({...poForm, items: newArr});}} className="w-full border p-2 rounded text-right"/></td>
                                                <td className="p-3 text-right font-bold text-gray-700">₹{(item.quantity_ordered * item.unit_cost).toLocaleString()}</td>
                                                <td className="p-3 text-center"><button onClick={()=>{const newArr = poForm.items.filter((_,i)=>i!==idx); setPoForm({...poForm, items: newArr});}} className="text-red-400 hover:text-red-600"><X size={18}/></button></td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                                <div className="p-3 bg-gray-50 flex justify-between items-center">
                                    <button onClick={()=>setPoForm({...poForm, items: [...poForm.items, {product_id:'', quantity_ordered:1, unit_cost:0}]})} className="text-sm font-bold text-teal-600 hover:text-teal-800">+ Add Line Item</button>
                                    <h3 className="text-lg font-black text-gray-800">Grand Total: ₹{poForm.items.reduce((acc, it)=>acc + (it.quantity_ordered*it.unit_cost), 0).toLocaleString()}</h3>
                                </div>
                            </div>
                        </div>
                        <div className="p-4 border-t bg-white flex justify-end gap-3 shrink-0">
                            <button onClick={()=>setIsCreateOpen(false)} className="px-6 py-2.5 rounded-lg font-bold text-gray-600 border shadow-sm">Cancel</button>
                            <button onClick={handleCreatePO} className="px-8 py-2.5 bg-teal-600 text-white rounded-lg font-bold shadow-lg hover:bg-teal-700">Send Purchase Order</button>
                        </div>
                    </div>
                </div>
            )}

            {/* RECEIVE GOODS MODAL */}
            {isReceiveOpen && activePo && (
                <div className="fixed inset-0 bg-black/60 z-50 flex justify-center items-center py-6 px-4">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden animate-in zoom-in-95">
                        <div className="p-5 border-b bg-teal-600 flex justify-between items-center text-white">
                            <div>
                                <h2 className="text-xl font-bold flex items-center gap-2"><ArrowDownToLine /> Receive Goods</h2>
                                <p className="text-teal-100 text-sm mt-0.5">PO Number: {activePo.po_number}</p>
                            </div>
                            <button onClick={()=>setIsReceiveOpen(false)} className="text-teal-200 hover:text-white"><X size={24}/></button>
                        </div>
                        <div className="p-6">
                            <div className="mb-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg text-sm text-yellow-800 font-bold flex items-start gap-3">
                                <Truck className="shrink-0 mt-0.5" size={18}/>
                                <p>Entering quantity here will automatically generate an Inventory Adjustment and physically increase your stock.</p>
                            </div>
                            <form id="receiveForm" onSubmit={handleReceiveSubmit}>
                                <div className="border border-gray-200 rounded-lg overflow-hidden">
                                    <table className="w-full text-left">
                                        <thead className="bg-gray-100 text-xs font-bold text-gray-600 uppercase border-b">
                                            <tr><th className="p-3">Product Name</th><th className="p-3 text-center">Ordered</th><th className="p-3 text-center">Rcvd So Far</th><th className="p-3 text-center bg-teal-50 w-32">New Units Arrived</th></tr>
                                        </thead>
                                        <tbody>
                                            {receiveForm.items.map((item, idx) => {
                                                const ogItem = activePo.items.find(i=>i.product_id === item.product_id);
                                                return (
                                                    <tr key={idx} className="border-b">
                                                        <td className="p-3 font-bold text-gray-800">{ogItem?.product?.name}</td>
                                                        <td className="p-3 text-center font-medium text-gray-500">{ogItem?.quantity_ordered}</td>
                                                        <td className="p-3 text-center font-medium text-gray-500">{ogItem?.quantity_received}</td>
                                                        <td className="p-3 bg-teal-50/30">
                                                            <input type="number" min="0" max={ogItem?.quantity_ordered - ogItem?.quantity_received} required value={item.quantity_received} onChange={e=>{
                                                                const newArr = [...receiveForm.items];
                                                                newArr[idx].quantity_received = parseInt(e.target.value||0);
                                                                setReceiveForm({...receiveForm, items: newArr});
                                                            }} className="w-full border p-2 rounded text-center font-bold focus:ring-2 focus:ring-teal-500"/>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </form>
                        </div>
                        <div className="p-4 border-t bg-gray-50 flex justify-end gap-3">
                            <button onClick={()=>setIsReceiveOpen(false)} className="px-5 py-2.5 rounded-lg font-bold text-gray-600 hover:bg-gray-200">Cancel</button>
                            <button type="submit" form="receiveForm" className="px-6 py-2.5 bg-teal-600 text-white rounded-lg shadow-lg font-bold hover:bg-teal-700">Receive into Stock</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Purchases;
