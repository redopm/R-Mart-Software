import React, { useState, useEffect, useRef } from 'react';
import { RefreshCw, Plus, Search, Building, MoreVertical, Download, Upload, Settings, LayoutGrid, List, RotateCcw, Box, X, ShieldAlert } from 'lucide-react';
import api from '../services/api';

const VendorCredits = () => {
    const [credits, setCredits] = useState([]);
    const [vendors, setVendors] = useState([]);
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [viewMode, setViewMode] = useState('list');
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const menuRef = useRef(null);

    const [creditForm, setCreditForm] = useState({
        vendor_id: '',
        credit_note_number: `CN-${Date.now().toString().slice(-6)}`,
        credit_date: new Date().toISOString().split('T')[0],
        subject: '',
        items: [{ product_id: '', quantity: 1, rate: 0, amount: 0 }]
    });

    const fetchCredits = async () => {
        try {
            setLoading(true);
            const [cRes, vRes, pRes] = await Promise.all([
                api.get('/vendor-credits/'),
                api.get('/vendors/'),
                api.get('/products/')
            ]);
            setCredits(cRes.data);
            setVendors(vRes.data);
            setProducts(pRes.data);
        } catch (error) {
            console.error("Failed to fetch vendor credits data", error);
        } finally {
            setLoading(false);
        }
    };

    const handleCreateCredit = async (e) => {
        e.preventDefault();
        try {
            if (!creditForm.vendor_id) return alert("Select a vendor");
            if (creditForm.items.some(i => !i.product_id)) return alert("Select products for all lines");

            await api.post('/vendor-credits/', creditForm);
            alert("Vendor Credit Note recorded successfully!");
            setIsCreateOpen(false);
            setCreditForm({ vendor_id: '', credit_note_number: `CN-${Date.now().toString().slice(-6)}`, credit_date: new Date().toISOString().split('T')[0], subject: '', items: [{ product_id: '', quantity: 1, rate: 0, amount: 0 }] });
            fetchCredits();
        } catch (error) {
            alert("Vendor Credit Error: " + (error.response?.data?.detail || "Unknown error"));
        }
    };

    useEffect(() => {
        fetchCredits();
        const handleClickOutside = (e) => {
            if (menuRef.current && !menuRef.current.contains(e.target)) setIsMenuOpen(false);
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const filtered = credits.filter(c => 
        (c.credit_note_number && c.credit_note_number.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (c.vendor?.display_name && c.vendor.display_name.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (c.subject && c.subject.toLowerCase().includes(searchTerm.toLowerCase()))
    );

    const getStatusColor = (status) => {
        switch(status?.toLowerCase()) {
            case 'closed': return 'bg-gray-100 text-gray-800';
            case 'open': return 'bg-blue-100 text-blue-800';
            default: return 'bg-orange-100 text-orange-800';
        }
    };

    return (
        <div className="h-full flex flex-col bg-gray-50 p-6">
            <div className="flex justify-between items-end mb-6 shrink-0 z-20">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800 tracking-tight">Vendor Credits</h1>
                    <p className="text-sm text-gray-500 mt-1">Manage vendor refunds, return credits, and account anomalies</p>
                </div>
                <div className="flex items-center gap-2">
                    <button onClick={() => setIsCreateOpen(true)} className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white rounded-lg shadow font-bold text-sm hover:bg-indigo-700 transition">
                        <Plus size={18} /> New Vendor Credit
                    </button>
                    {/* Zoho Parity Menu */}
                    <div className="relative" ref={menuRef}>
                        <button onClick={() => setIsMenuOpen(!isMenuOpen)} className="p-2.5 bg-white border border-gray-200 text-gray-600 rounded-lg shadow-sm hover:bg-gray-50 transition">
                            <MoreVertical size={20} />
                        </button>
                        {isMenuOpen && (
                            <div className="absolute right-0 mt-2 w-56 bg-white rounded-lg shadow-xl border border-gray-100 py-1 z-50 animate-in fade-in slide-in-from-top-2">
                                <button className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-indigo-50 hover:text-indigo-700 flex items-center gap-2"><Upload size={14}/> Import Credits</button>
                                <button className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-indigo-50 hover:text-indigo-700 flex items-center gap-2"><Download size={14}/> Export Credits</button>
                                <button className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-indigo-50 hover:text-indigo-700 flex items-center gap-2"><Settings size={14}/> Preferences</button>
                                <div className="h-px bg-gray-100 my-1"></div>
                                <button onClick={() => { fetchCredits(); setIsMenuOpen(false); }} className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-indigo-50 hover:text-indigo-700 flex items-center gap-2"><RefreshCw size={14}/> Refresh List</button>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                <div className="bg-white p-5 rounded-xl border shadow-sm flex items-center justify-between">
                    <div>
                        <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Open Credits (Receivables)</p>
                        <h3 className="text-3xl font-black text-indigo-600">₹{credits.filter(c=>c.status==='Open').reduce((sum, c) => sum + (c.balance_available || 0), 0).toLocaleString()}</h3>
                    </div>
                    <RotateCcw size={32} className="text-indigo-100" />
                </div>
            </div>

            <div className="bg-white p-4 border border-gray-200 rounded-t-xl flex justify-between items-center shadow-sm">
                <div className="relative w-full max-w-sm">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                    <input type="text" placeholder="Search by credit note, vendor, subject..." value={searchTerm} onChange={e=>setSearchTerm(e.target.value)} className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition-all" />
                </div>
                <div className="flex items-center bg-gray-100 p-1 rounded-lg">
                    <button onClick={() => setViewMode('list')} className={`p-1.5 rounded-md transition ${viewMode === 'list' ? 'bg-white shadow-sm text-indigo-600' : 'text-gray-400 hover:text-gray-600'}`}><List size={18} /></button>
                    <button onClick={() => setViewMode('grid')} className={`p-1.5 rounded-md transition ${viewMode === 'grid' ? 'bg-white shadow-sm text-indigo-600' : 'text-gray-400 hover:text-gray-600'}`}><LayoutGrid size={18} /></button>
                </div>
            </div>

            <div className="flex-1 overflow-hidden flex flex-col bg-white border border-t-0 rounded-b-xl shadow-sm">
                <div className="flex-1 overflow-y-auto p-0">
                    {loading ? <div className="p-10 text-center text-gray-400">Loading Vendor Credits...</div> : 
                    
                    viewMode === 'list' ? (
                        <table className="w-full text-left border-collapse">
                            <thead className="bg-gray-50 sticky top-0 z-10">
                                <tr className="text-xs font-bold text-gray-500 uppercase tracking-wider border-b">
                                    <th className="p-4">Date</th>
                                    <th className="p-4">Credit Note #</th>
                                    <th className="p-4">Vendor Name</th>
                                    <th className="p-4">Status</th>
                                    <th className="p-4 text-right">Amount</th>
                                    <th className="p-4 text-right">Balance Info</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filtered.length === 0 ? (
                                    <tr><td colSpan="6" className="p-8 text-center text-gray-400 italic">No vendor credits found.</td></tr>
                                ) : filtered.map(c => (
                                    <tr key={c.id} className="border-b border-gray-100 hover:bg-indigo-50/30 transition-colors cursor-pointer">
                                        <td className="p-4 text-sm text-gray-600">{new Date(c.credit_date).toLocaleDateString('en-GB')}</td>
                                        <td className="p-4 font-black text-indigo-700">{c.credit_note_number}</td>
                                        <td className="p-4 font-bold text-gray-900">{c.vendor?.display_name || c.vendor?.name}</td>
                                        <td className="p-4">
                                            <span className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wide ${getStatusColor(c.status)}`}>{c.status}</span>
                                        </td>
                                        <td className="p-4 text-right font-bold text-gray-800">₹{c.total_amount?.toLocaleString()}</td>
                                        <td className="p-4 text-right font-black text-indigo-600">₹{c.balance_available?.toLocaleString()}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    ) : (
                        <div className="p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                            {filtered.length === 0 ? (
                                <div className="col-span-full py-10 text-center text-gray-400 italic">No vendor credits found.</div>
                            ) : filtered.map(c => (
                                <div key={c.id} className="border border-gray-200 rounded-xl p-5 hover:border-indigo-300 hover:shadow-md transition-all group bg-white relative">
                                    <div className="absolute top-4 right-4"><span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${getStatusColor(c.status)}`}>{c.status}</span></div>
                                    <div className="mb-4 pt-1">
                                        <h3 className="font-black text-lg text-indigo-900">{c.credit_note_number}</h3>
                                        <p className="text-sm font-medium text-gray-600 mt-1 flex items-center gap-1.5"><Building size={14} className="text-gray-400"/> {c.vendor?.display_name || c.vendor?.name}</p>
                                    </div>
                                    <div className="space-y-2 mb-4 text-sm text-gray-500">
                                        <div className="flex justify-between"><span className="text-gray-500">Subject:</span><span className="font-medium text-gray-800 line-clamp-1">{c.subject || '-'}</span></div>
                                        <div className="flex justify-between"><span className="text-gray-500">Date:</span><span className="font-medium text-gray-800">{new Date(c.credit_date).toLocaleDateString('en-GB')}</span></div>
                                    </div>
                                    <div className="pt-4 border-t border-gray-100 flex justify-between items-end">
                                        <div><p className="text-xs text-gray-400 font-bold uppercase">Available</p><p className="text-lg font-black text-indigo-600 mt-0.5">₹{c.balance_available?.toLocaleString()}</p></div>
                                        <div className="text-right"><p className="text-xs text-gray-400 font-bold uppercase">Total</p><p className="text-sm font-bold text-gray-600 mt-0.5">₹{c.total_amount?.toLocaleString()}</p></div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* CREATE VENDOR CREDIT MODAL */}
            {isCreateOpen && (
                <div className="fixed inset-0 bg-black/60 z-50 flex justify-center py-6 px-4 items-start pt-10">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col animate-in slide-in-from-bottom-4">
                        <div className="p-4 border-b bg-indigo-50 flex justify-between items-center shrink-0 rounded-t-xl">
                            <h2 className="text-xl font-bold flex items-center gap-2 text-indigo-900"><ShieldAlert className="text-indigo-600"/> Create Vendor Credit Note</h2>
                            <button onClick={()=>setIsCreateOpen(false)} className="text-indigo-400 hover:text-indigo-700"><X size={24}/></button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-6 bg-gray-50/50 space-y-6">
                            <div className="grid grid-cols-2 gap-6 bg-white p-5 border rounded-xl shadow-sm">
                                <div>
                                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Select Vendor *</label>
                                    <select value={creditForm.vendor_id} onChange={e=>setCreditForm({...creditForm, vendor_id: e.target.value})} className="w-full border p-2.5 rounded-lg focus:ring-indigo-500">
                                        <option value="">-- Choose Vendor --</option>
                                        {vendors.map(v => <option key={v.id} value={v.id}>{v.display_name || v.name}</option>)}
                                    </select>
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Credit Note #</label>
                                        <input type="text" value={creditForm.credit_note_number} onChange={e=>setCreditForm({...creditForm, credit_note_number: e.target.value})} className="w-full border p-2.5 rounded-lg bg-gray-50" readOnly/>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Date</label>
                                        <input type="date" value={creditForm.credit_date} onChange={e=>setCreditForm({...creditForm, credit_date: e.target.value})} className="w-full border p-2.5 rounded-lg"/>
                                    </div>
                                </div>
                                <div className="col-span-2">
                                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Subject (Reason for Credit)</label>
                                    <input type="text" value={creditForm.subject} onChange={e=>setCreditForm({...creditForm, subject: e.target.value})} className="w-full border p-2.5 rounded-lg focus:ring-indigo-500" placeholder="e.g. Return of Damaged Goods, Volume Rebate..."/>
                                </div>
                            </div>

                            <div className="bg-white border rounded-xl shadow-sm overflow-hidden">
                                <h3 className="bg-gray-100 px-4 py-3 font-bold text-sm text-gray-700 border-b">Credit Note Items</h3>
                                <table className="w-full text-left">
                                    <thead className="bg-gray-50 text-xs font-bold text-gray-500 uppercase">
                                        <tr><th className="p-3">Product</th><th className="p-3 w-32">Qty</th><th className="p-3 w-40">Rate (₹)</th><th className="p-3 w-32">Amount</th><th className="p-3 w-10"></th></tr>
                                    </thead>
                                    <tbody>
                                        {creditForm.items.map((item, idx) => (
                                            <tr key={idx} className="border-b">
                                                <td className="p-3">
                                                    <select required value={item.product_id} onChange={e=>{
                                                        const pId = parseInt(e.target.value);
                                                        const prod = products.find(p=>p.id===pId);
                                                        const newItems = [...creditForm.items];
                                                        newItems[idx].product_id = pId;
                                                        newItems[idx].rate = prod ? prod.cost_price : 0;
                                                        newItems[idx].amount = newItems[idx].quantity * newItems[idx].rate;
                                                        setCreditForm({...creditForm, items: newItems});
                                                    }} className="w-full border p-2 rounded focus:ring-1 focus:ring-indigo-500">
                                                        <option value="">Select Item</option>
                                                        {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                                                    </select>
                                                </td>
                                                <td className="p-3"><input type="number" min="1" required value={item.quantity} onChange={e=>{
                                                    const newArr = [...creditForm.items]; 
                                                    newArr[idx].quantity = parseInt(e.target.value||1); 
                                                    newArr[idx].amount = newArr[idx].quantity * newArr[idx].rate;
                                                    setCreditForm({...creditForm, items: newArr});
                                                }} className="w-full border p-2 rounded text-center font-bold focus:ring-1 focus:ring-indigo-500"/></td>
                                                <td className="p-3"><input type="number" step="0.01" required value={item.rate} onChange={e=>{
                                                    const newArr = [...creditForm.items]; 
                                                    newArr[idx].rate = parseFloat(e.target.value||0); 
                                                    newArr[idx].amount = newArr[idx].quantity * newArr[idx].rate;
                                                    setCreditForm({...creditForm, items: newArr});
                                                }} className="w-full border p-2 rounded text-right focus:ring-1 focus:ring-indigo-500"/></td>
                                                <td className="p-3 text-right font-bold text-gray-700">₹{item.amount.toLocaleString()}</td>
                                                <td className="p-3 text-center"><button onClick={()=>{const newArr = creditForm.items.filter((_,i)=>i!==idx); setCreditForm({...creditForm, items: newArr});}} className="text-red-400 hover:text-red-600"><X size={18}/></button></td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                                <div className="p-3 bg-gray-50 flex justify-between items-center">
                                    <button onClick={()=>setCreditForm({...creditForm, items: [...creditForm.items, {product_id:'', quantity:1, rate:0, amount:0}]})} className="text-sm font-bold text-indigo-600 hover:text-indigo-800">+ Add Line Item</button>
                                    <h3 className="text-lg font-black text-gray-800">Total Credit: ₹{creditForm.items.reduce((acc, it)=>acc + it.amount, 0).toLocaleString()}</h3>
                                </div>
                            </div>
                        </div>
                        <div className="p-4 border-t bg-white flex justify-end gap-3 shrink-0 rounded-b-xl">
                            <button onClick={()=>setIsCreateOpen(false)} className="px-6 py-2.5 rounded-lg font-bold text-gray-600 border shadow-sm hover:bg-gray-50">Cancel</button>
                            <button onClick={handleCreateCredit} className="px-8 py-2.5 bg-indigo-600 text-white rounded-lg font-bold shadow-lg hover:bg-indigo-700">Save Credit Note</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default VendorCredits;
