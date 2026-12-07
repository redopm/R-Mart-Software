import React, { useState, useEffect, useRef } from 'react';
import { ReceiptText, Plus, Search, Building, MoreVertical, Download, Upload, Settings, RefreshCw, LayoutGrid, List, FileText, Banknote, Calendar, X, ShoppingCart, Star, ChevronDown, Filter } from 'lucide-react';
import api from '../services/api';

const Bills = () => {
    const [bills, setBills] = useState([]);
    const [vendors, setVendors] = useState([]);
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
        { label: 'All', key: 'All' },
        { label: 'Draft', key: 'Draft' },
        { label: 'Pending Approval', key: 'Pending Approval' },
        { label: 'Open', key: 'Open' },
        { label: 'Overdue', key: 'Overdue' },
        { label: 'Unpaid', key: 'Unpaid' },
        { label: 'Partially Paid', key: 'Partially Paid' },
        { label: 'Paid', key: 'Paid' },
        { label: 'Void', key: 'Void' },
        { label: 'Yet To Be Received', key: 'Yet To Be Received' },
        { label: 'Received', key: 'Received' },
        { label: 'MSME Vendor Bills Unpaid for 40+ Days', key: 'MSME 40+' },
    ];

    const [billForm, setBillForm] = useState({
        vendor_id: '',
        po_id: '',
        bill_date: new Date().toISOString().split('T')[0],
        due_date: '',
        items: [{ product_id: '', quantity: 1, rate: 0, amount: 0 }]
    });

    const fetchBills = async () => {
        try {
            setLoading(true);
            const [bRes, vRes, pRes] = await Promise.all([
                api.get('/bills/'),
                api.get('/vendors/'),
                api.get('/products/')
            ]);
            setBills(bRes.data);
            setVendors(vRes.data);
            setProducts(pRes.data);
        } catch (error) {
            console.error("Failed to fetch data for bills", error);
        } finally {
            setLoading(false);
        }
    };

    const handleCreateBill = async (e) => {
        e.preventDefault();
        try {
            if (!billForm.vendor_id) return alert("Select a vendor");
            if (billForm.items.some(i => !i.product_id)) return alert("Select products for all lines");

            await api.post('/bills/', {
                ...billForm,
                vendor_id: parseInt(billForm.vendor_id, 10),
                po_id: billForm.po_id ? parseInt(billForm.po_id, 10) : null,
                due_date: billForm.due_date || null,
                items: billForm.items.map((i) => ({
                    ...i,
                    product_id: parseInt(i.product_id, 10),
                    quantity: parseInt(i.quantity, 10) || 1,
                    rate: parseFloat(i.rate) || 0,
                    amount: parseFloat(i.amount) || 0,
                })),
            });
            alert("Bill recorded successfully!");
            setIsCreateOpen(false);
            setBillForm({ vendor_id: '', po_id: '', bill_date: new Date().toISOString().split('T')[0], due_date: '', items: [{ product_id: '', quantity: 1, rate: 0, amount: 0 }] });
            fetchBills();
        } catch (error) {
            alert("Bill Creation Error: " + (error.response?.data?.detail || "Unknown error"));
        }
    };

    useEffect(() => {
        fetchBills();
        const handleClickOutside = (e) => {
            if (menuRef.current && !menuRef.current.contains(e.target)) setIsMenuOpen(false);
            if (filterRef.current && !filterRef.current.contains(e.target)) setIsFilterOpen(false);
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const filtered = bills.filter(b => {
        // Text search
        const matchesSearch = (b.bill_number && b.bill_number.toLowerCase().includes(searchTerm.toLowerCase())) ||
            (b.vendor?.display_name && b.vendor.display_name.toLowerCase().includes(searchTerm.toLowerCase()));
        if (!matchesSearch) return false;

        // Status filter
        if (statusFilter === 'All') return true;
        if (statusFilter === 'Overdue') {
            return b.due_date && new Date(b.due_date) < new Date() && b.status !== 'Paid';
        }
        if (statusFilter === 'Unpaid') {
            return b.status === 'Open' || b.status === 'Partially Paid';
        }
        if (statusFilter === 'MSME 40+') {
            const daysSinceBill = b.bill_date ? Math.floor((new Date() - new Date(b.bill_date)) / (1000*60*60*24)) : 0;
            return daysSinceBill > 40 && b.status !== 'Paid' && b.vendor?.msme_registered;
        }
        return b.status === statusFilter;
    });

    const getStatusColor = (status) => {
        switch(status?.toLowerCase()) {
            case 'paid': return 'bg-emerald-100 text-emerald-800';
            case 'partially paid': return 'bg-amber-100 text-amber-800';
            case 'open': return 'bg-blue-100 text-blue-800';
            default: return 'bg-gray-100 text-gray-800';
        }
    };

    return (
        <div className="h-full flex flex-col bg-gray-50 p-6">
            {/* Header */}
            <div className="flex justify-between items-end mb-6 shrink-0 z-20">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800 tracking-tight">Bills</h1>
                    <p className="text-sm text-gray-500 mt-1">{statusFilter === 'All' ? 'Track vendor invoices and manage outstanding payables' : `Showing: ${statusFilter} bills`}</p>
                </div>
                <div className="flex items-center gap-2">
                    <button onClick={() => setIsCreateOpen(true)} className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white rounded-lg shadow font-bold text-sm hover:bg-indigo-700 transition">
                        <Plus size={18} /> New Bill
                    </button>
                    {/* Enterprise Parity Menu */}
                    <div className="relative" ref={menuRef}>
                        <button onClick={() => setIsMenuOpen(!isMenuOpen)} className="p-2.5 bg-white border border-gray-200 text-gray-600 rounded-lg shadow-sm hover:bg-gray-50 transition">
                            <MoreVertical size={20} />
                        </button>
                        {isMenuOpen && (
                            <div className="absolute right-0 mt-2 w-56 bg-white rounded-lg shadow-xl border border-gray-100 py-1 z-50 animate-in fade-in slide-in-from-top-2">
                                <button className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-indigo-50 hover:text-indigo-700 flex items-center gap-2"><Upload size={14}/> Import Bills</button>
                                <button className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-indigo-50 hover:text-indigo-700 flex items-center gap-2"><Download size={14}/> Export Bills</button>
                                <button className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-indigo-50 hover:text-indigo-700 flex items-center gap-2"><Settings size={14}/> Preferences</button>
                                <div className="h-px bg-gray-100 my-1"></div>
                                <button onClick={() => { fetchBills(); setIsMenuOpen(false); }} className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-indigo-50 hover:text-indigo-700 flex items-center gap-2"><RefreshCw size={14}/> Refresh List</button>
                                <button className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-indigo-50 hover:text-indigo-700 flex items-center gap-2"><LayoutGrid size={14}/> Reset Column Widths</button>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Quick Stats */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
                <div className="bg-white p-5 rounded-xl border shadow-sm flex items-center justify-between">
                    <div>
                        <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Open Bills</p>
                        <h3 className="text-3xl font-black text-blue-600">{bills.filter(b=>b.status==='Open').length}</h3>
                    </div>
                    <ReceiptText size={32} className="text-blue-100" />
                </div>
                <div className="bg-white p-5 rounded-xl border shadow-sm flex items-center justify-between">
                    <div>
                        <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Total Payables</p>
                        <h3 className="text-3xl font-black text-rose-600">₹{bills.reduce((sum, b) => sum + (b.balance_due || 0), 0).toLocaleString()}</h3>
                    </div>
                    <Banknote size={32} className="text-rose-100" />
                </div>
            </div>

            {/* Toolbar with Status Filter Dropdown */}
            <div className="bg-white p-4 border border-gray-200 rounded-t-xl flex justify-between items-center shadow-sm gap-4">
                {/* Status Filter Dropdown */}
                <div className="relative" ref={filterRef}>
                    <button onClick={() => setIsFilterOpen(!isFilterOpen)} 
                        className={`flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-medium transition-all ${
                            statusFilter !== 'All' 
                                ? 'bg-indigo-50 border-indigo-300 text-indigo-700' 
                                : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                        }`}>
                        <Filter size={15}/>
                        <span>{statusFilter === 'All' ? 'All Bills' : statusFilter}</span>
                        <ChevronDown size={14} className={`transition-transform ${isFilterOpen ? 'rotate-180' : ''}`}/>
                    </button>
                    {isFilterOpen && (
                        <div className="absolute left-0 mt-2 w-72 bg-white rounded-xl shadow-2xl border border-gray-100 py-2 z-50 animate-in fade-in slide-in-from-top-2 max-h-80 overflow-y-auto">
                            {STATUS_FILTERS.map(f => {
                                const count = f.key === 'All' ? bills.length :
                                    f.key === 'Overdue' ? bills.filter(b => b.due_date && new Date(b.due_date) < new Date() && b.status !== 'Paid').length :
                                    f.key === 'Unpaid' ? bills.filter(b => b.status === 'Open' || b.status === 'Partially Paid').length :
                                    f.key === 'MSME 40+' ? bills.filter(b => { const d = b.bill_date ? Math.floor((new Date() - new Date(b.bill_date))/(1000*60*60*24)) : 0; return d > 40 && b.status !== 'Paid' && b.vendor?.msme_registered; }).length :
                                    bills.filter(b => b.status === f.key).length;
                                const isActive = statusFilter === f.key;
                                return (
                                    <button key={f.key} onClick={() => { setStatusFilter(f.key); setIsFilterOpen(false); }}
                                        className={`w-full text-left px-4 py-2 text-sm flex items-center justify-between group transition-all ${
                                            isActive ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                                        }`}>
                                        <span className="flex items-center gap-2 truncate">
                                            <Star size={13} className={`shrink-0 ${isActive ? 'text-indigo-500 fill-indigo-500' : 'text-gray-300 group-hover:text-gray-400'}`}/>
                                            <span className="truncate">{f.label}</span>
                                        </span>
                                        {count > 0 && <span className={`text-xs font-bold rounded-full px-1.5 py-0.5 min-w-[20px] text-center ${isActive ? 'bg-indigo-100 text-indigo-700' : 'bg-gray-100 text-gray-500'}`}>{count}</span>}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Search */}
                <div className="relative flex-1 max-w-sm">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                    <input type="text" placeholder="Search bills, vendors..." value={searchTerm} onChange={e=>setSearchTerm(e.target.value)} className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition-all" />
                </div>
                <div className="flex items-center bg-gray-100 p-1 rounded-lg">
                    <button onClick={() => setViewMode('list')} className={`p-1.5 rounded-md transition ${viewMode === 'list' ? 'bg-white shadow-sm text-indigo-600' : 'text-gray-400 hover:text-gray-600'}`}><List size={18} /></button>
                    <button onClick={() => setViewMode('grid')} className={`p-1.5 rounded-md transition ${viewMode === 'grid' ? 'bg-white shadow-sm text-indigo-600' : 'text-gray-400 hover:text-gray-600'}`}><LayoutGrid size={18} /></button>
                </div>
            </div>

            {/* Content Area */}
            <div className="flex-1 overflow-hidden flex flex-col bg-white border border-t-0 rounded-b-xl shadow-sm">
                <div className="flex-1 overflow-y-auto p-0">
                    {loading ? <div className="p-10 text-center text-gray-400">Loading Bills...</div> : 
                    
                    viewMode === 'list' ? (
                        <table className="w-full text-left border-collapse">
                            <thead className="bg-gray-50 sticky top-0 z-10">
                                <tr className="text-xs font-bold text-gray-500 uppercase tracking-wider border-b">
                                    <th className="p-4">Date</th>
                                    <th className="p-4">Bill Number</th>
                                    <th className="p-4">Vendor Name</th>
                                    <th className="p-4">Status</th>
                                    <th className="p-4 text-right">Due Date</th>
                                    <th className="p-4 text-right">Amount</th>
                                    <th className="p-4 text-right">Balance Due</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filtered.length === 0 ? (
                                    <tr><td colSpan="7" className="p-8 text-center text-gray-400 italic">No bills found.</td></tr>
                                ) : filtered.map(b => (
                                    <tr key={b.id} className="border-b border-gray-100 hover:bg-indigo-50/30 transition-colors cursor-pointer">
                                        <td className="p-4 text-sm text-gray-600">{new Date(b.bill_date).toLocaleDateString('en-GB')}</td>
                                        <td className="p-4 font-medium text-indigo-600">{b.bill_number}</td>
                                        <td className="p-4 font-bold text-gray-900">{b.vendor?.display_name || b.vendor?.name}</td>
                                        <td className="p-4">
                                            <span className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wide ${getStatusColor(b.status)}`}>{b.status}</span>
                                        </td>
                                        <td className="p-4 text-right text-sm text-gray-500">{b.due_date ? new Date(b.due_date).toLocaleDateString('en-GB') : '-'}</td>
                                        <td className="p-4 text-right font-medium text-gray-800">₹{b.total_amount?.toLocaleString()}</td>
                                        <td className="p-4 text-right font-bold text-rose-600">₹{b.balance_due?.toLocaleString()}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    ) : (
                        <div className="p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                            {filtered.length === 0 ? (
                                <div className="col-span-full py-10 text-center text-gray-400 italic">No bills found.</div>
                            ) : filtered.map(b => (
                                <div key={b.id} className="border border-gray-200 rounded-xl p-5 hover:border-indigo-300 hover:shadow-md transition-all group bg-white relative">
                                    <div className="absolute top-4 right-4"><span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${getStatusColor(b.status)}`}>{b.status}</span></div>
                                    <div className="mb-4 pt-1">
                                        <h3 className="font-black text-lg text-indigo-900">{b.bill_number}</h3>
                                        <p className="text-sm font-medium text-gray-600 mt-1 flex items-center gap-1.5"><Building size={14} className="text-gray-400"/> {b.vendor?.display_name || b.vendor?.name}</p>
                                    </div>
                                    <div className="space-y-2 mb-4">
                                        <div className="flex justify-between text-sm"><span className="text-gray-500">Bill Date:</span><span className="font-medium text-gray-800">{new Date(b.bill_date).toLocaleDateString('en-GB')}</span></div>
                                        <div className="flex justify-between text-sm"><span className="text-gray-500">Due Date:</span><span className="font-medium text-red-600">{b.due_date ? new Date(b.due_date).toLocaleDateString('en-GB') : '-'}</span></div>
                                    </div>
                                    <div className="pt-4 border-t border-gray-100 flex justify-between items-end">
                                        <div><p className="text-xs text-gray-400 font-bold uppercase">Balance Due</p><p className="text-lg font-black text-rose-600 mt-0.5">₹{b.balance_due?.toLocaleString()}</p></div>
                                        <div className="text-right"><p className="text-xs text-gray-400 font-bold uppercase">Total</p><p className="text-sm font-bold text-gray-600 mt-0.5">₹{b.total_amount?.toLocaleString()}</p></div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* CREATE BILL MODAL */}
            {isCreateOpen && (
                <div className="fixed inset-0 bg-black/60 z-50 flex justify-center py-6 px-4">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl h-full flex flex-col animate-in slide-in-from-bottom-4">
                        <div className="p-4 border-b bg-indigo-50 flex justify-between items-center shrink-0">
                            <h2 className="text-xl font-bold flex items-center gap-2 text-indigo-900"><ReceiptText className="text-indigo-600"/> Record New Bill</h2>
                            <button onClick={()=>setIsCreateOpen(false)} className="text-indigo-400 hover:text-indigo-700"><X size={24}/></button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-6 bg-gray-50/50 space-y-6">
                            <div className="grid grid-cols-2 gap-6 bg-white p-5 border rounded-xl shadow-sm">
                                <div>
                                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Select Vendor *</label>
                                    <select value={billForm.vendor_id} onChange={e=>setBillForm({...billForm, vendor_id: e.target.value})} className="w-full border p-2.5 rounded-lg focus:ring-indigo-500">
                                        <option value="">-- Choose Vendor --</option>
                                        {vendors.map(v => <option key={v.id} value={v.id}>{v.display_name || v.name}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Bill Date</label>
                                    <input type="date" value={billForm.bill_date} onChange={e=>setBillForm({...billForm, bill_date: e.target.value})} className="w-full border p-2.5 rounded-lg"/>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Due Date</label>
                                    <input type="date" value={billForm.due_date} onChange={e=>setBillForm({...billForm, due_date: e.target.value})} className="w-full border p-2.5 rounded-lg"/>
                                </div>
                            </div>

                            <div className="bg-white border rounded-xl shadow-sm overflow-hidden">
                                <h3 className="bg-gray-100 px-4 py-3 font-bold text-sm text-gray-700 border-b">Bill Items</h3>
                                <table className="w-full text-left">
                                    <thead className="bg-gray-50 text-xs font-bold text-gray-500 uppercase">
                                        <tr><th className="p-3">Product</th><th className="p-3 w-32">Qty</th><th className="p-3 w-40">Rate (₹)</th><th className="p-3 w-32">Amount</th><th className="p-3 w-10"></th></tr>
                                    </thead>
                                    <tbody>
                                        {billForm.items.map((item, idx) => (
                                            <tr key={idx} className="border-b">
                                                <td className="p-3">
                                                    <select required value={item.product_id} onChange={e=>{
                                                        const pId = parseInt(e.target.value);
                                                        const prod = products.find(p=>p.id===pId);
                                                        const newItems = [...billForm.items];
                                                        newItems[idx].product_id = pId;
                                                        newItems[idx].rate = prod ? prod.cost_price : 0;
                                                        newItems[idx].amount = newItems[idx].quantity * newItems[idx].rate;
                                                        setBillForm({...billForm, items: newItems});
                                                    }} className="w-full border p-2 rounded">
                                                        <option value="">Select Item</option>
                                                        {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                                                    </select>
                                                </td>
                                                <td className="p-3"><input type="number" min="1" required value={item.quantity} onChange={e=>{
                                                    const newArr = [...billForm.items]; 
                                                    newArr[idx].quantity = parseInt(e.target.value||1); 
                                                    newArr[idx].amount = newArr[idx].quantity * newArr[idx].rate;
                                                    setBillForm({...billForm, items: newArr});
                                                }} className="w-full border p-2 rounded text-center font-bold"/></td>
                                                <td className="p-3"><input type="number" step="0.01" required value={item.rate} onChange={e=>{
                                                    const newArr = [...billForm.items]; 
                                                    newArr[idx].rate = parseFloat(e.target.value||0); 
                                                    newArr[idx].amount = newArr[idx].quantity * newArr[idx].rate;
                                                    setBillForm({...billForm, items: newArr});
                                                }} className="w-full border p-2 rounded text-right"/></td>
                                                <td className="p-3 text-right font-bold text-gray-700">₹{item.amount.toLocaleString()}</td>
                                                <td className="p-3 text-center"><button onClick={()=>{const newArr = billForm.items.filter((_,i)=>i!==idx); setBillForm({...billForm, items: newArr});}} className="text-red-400 hover:text-red-600"><X size={18}/></button></td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                                <div className="p-3 bg-gray-50 flex justify-between items-center">
                                    <button onClick={()=>setBillForm({...billForm, items: [...billForm.items, {product_id:'', quantity:1, rate:0, amount:0}]})} className="text-sm font-bold text-indigo-600 hover:text-indigo-800">+ Add Line Item</button>
                                    <h3 className="text-lg font-black text-gray-800">Grand Total: ₹{billForm.items.reduce((acc, it)=>acc + it.amount, 0).toLocaleString()}</h3>
                                </div>
                            </div>
                        </div>
                        <div className="p-4 border-t bg-white flex justify-end gap-3 shrink-0">
                            <button onClick={()=>setIsCreateOpen(false)} className="px-6 py-2.5 rounded-lg font-bold text-gray-600 border shadow-sm">Cancel</button>
                            <button onClick={handleCreateBill} className="px-8 py-2.5 bg-indigo-600 text-white rounded-lg font-bold shadow-lg hover:bg-indigo-700">Save as Open Bill</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Bills;
