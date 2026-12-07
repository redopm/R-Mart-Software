import React, { useState, useEffect, useRef } from 'react';
import { Tags, Plus, Search, MoreVertical, Download, Upload, Settings, RefreshCw, LayoutGrid, List, Trash2, X, DollarSign, Layers } from 'lucide-react';
import api from '../services/api';

const PriceLists = () => {
    const [tiers, setTiers] = useState([]);
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [viewMode, setViewMode] = useState('list');
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const menuRef = useRef(null);

    const [form, setForm] = useState({ product_id: '', tier_name: 'Retail', min_qty: 1, price_per_unit: 0 });

    const TIER_OPTIONS = ['Retail', 'Wholesale L1', 'Wholesale L2', 'Wholesale L3', 'Distributor', 'Custom'];

    const fetchData = async () => {
        setLoading(true);
        try {
            const [tRes, pRes] = await Promise.all([api.get('/price-lists/'), api.get('/products/')]);
            setTiers(tRes.data);
            setProducts(pRes.data);
        } catch (err) { console.error(err); }
        finally { setLoading(false); }
    };

    const handleCreate = async () => {
        if (!form.product_id) return alert("Select a product");
        if (!form.price_per_unit) return alert("Enter a price");
        try {
            await api.post('/price-lists/', { ...form, product_id: parseInt(form.product_id), min_qty: parseInt(form.min_qty), price_per_unit: parseFloat(form.price_per_unit) });
            alert("Price tier created!");
            setIsCreateOpen(false);
            setForm({ product_id: '', tier_name: 'Retail', min_qty: 1, price_per_unit: 0 });
            fetchData();
        } catch (err) { alert("Error: " + (err.response?.data?.detail || "Unknown")); }
    };

    const handleDelete = async (id) => {
        if (!window.confirm("Delete this price tier?")) return;
        try { await api.delete(`/price-lists/${id}`); fetchData(); }
        catch (err) { console.error(err); }
    };

    useEffect(() => {
        fetchData();
        const handleClickOutside = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setIsMenuOpen(false); };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const filtered = tiers.filter(t =>
        (t.tier_name?.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (t.product?.name?.toLowerCase().includes(searchTerm.toLowerCase()))
    );

    // Group by product for table view
    const grouped = {};
    filtered.forEach(t => {
        const pName = t.product?.name || `Product #${t.product_id}`;
        if (!grouped[pName]) grouped[pName] = [];
        grouped[pName].push(t);
    });

    return (
        <div className="h-full flex flex-col bg-gray-50 p-6">
            {/* Header */}
            <div className="flex justify-between items-end mb-6 shrink-0 z-20">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800 tracking-tight">Price Lists & Tiers</h1>
                    <p className="text-sm text-gray-500 mt-1">Manage multi-tier quantity-based pricing for wholesale & retail</p>
                </div>
                <div className="flex items-center gap-2">
                    <button onClick={() => setIsCreateOpen(true)} className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white rounded-lg shadow font-bold text-sm hover:bg-indigo-700 transition">
                        <Plus size={18} /> Add Price Tier
                    </button>
                    <div className="relative" ref={menuRef}>
                        <button onClick={() => setIsMenuOpen(!isMenuOpen)} className="p-2.5 bg-white border border-gray-200 text-gray-600 rounded-lg shadow-sm hover:bg-gray-50 transition"><MoreVertical size={20} /></button>
                        {isMenuOpen && (
                            <div className="absolute right-0 mt-2 w-56 bg-white rounded-lg shadow-xl border border-gray-100 py-1 z-50">
                                <button className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-indigo-50 flex items-center gap-2"><Upload size={14}/> Import</button>
                                <button className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-indigo-50 flex items-center gap-2"><Download size={14}/> Export</button>
                                <button onClick={() => { fetchData(); setIsMenuOpen(false); }} className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-indigo-50 flex items-center gap-2"><RefreshCw size={14}/> Refresh</button>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
                <div className="bg-white p-5 rounded-xl border shadow-sm flex items-center justify-between">
                    <div><p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Total Tiers</p><h3 className="text-3xl font-black text-indigo-600">{tiers.length}</h3></div>
                    <Layers size={32} className="text-indigo-100" />
                </div>
                <div className="bg-white p-5 rounded-xl border shadow-sm flex items-center justify-between">
                    <div><p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Products with Tiers</p><h3 className="text-3xl font-black text-emerald-600">{Object.keys(grouped).length}</h3></div>
                    <Tags size={32} className="text-emerald-100" />
                </div>
            </div>

            {/* Toolbar */}
            <div className="bg-white p-4 border border-gray-200 rounded-t-xl flex justify-between items-center shadow-sm">
                <div className="relative w-full max-w-sm">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                    <input type="text" placeholder="Search products, tiers..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none" />
                </div>
                <div className="flex items-center bg-gray-100 p-1 rounded-lg">
                    <button onClick={() => setViewMode('list')} className={`p-1.5 rounded-md transition ${viewMode === 'list' ? 'bg-white shadow-sm text-indigo-600' : 'text-gray-400'}`}><List size={18} /></button>
                    <button onClick={() => setViewMode('grid')} className={`p-1.5 rounded-md transition ${viewMode === 'grid' ? 'bg-white shadow-sm text-indigo-600' : 'text-gray-400'}`}><LayoutGrid size={18} /></button>
                </div>
            </div>

            {/* Table */}
            <div className="bg-white border border-t-0 border-gray-200 rounded-b-xl flex-1 overflow-auto">
                {loading ? <div className="p-8 text-center text-gray-400">Loading...</div> : filtered.length === 0 ? <div className="p-8 text-center text-gray-400 italic">No price tiers found. Add your first tier!</div> : (
                    <table className="w-full text-sm">
                        <thead><tr className="bg-gray-50 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">
                            <th className="p-3">Product</th><th className="p-3">Tier</th><th className="p-3">Min Qty</th><th className="p-3">Price/Unit</th><th className="p-3 text-right">Actions</th>
                        </tr></thead>
                        <tbody>
                            {filtered.map(t => (
                                <tr key={t.id} className="border-t hover:bg-gray-50 transition">
                                    <td className="p-3 font-medium text-gray-800">{t.product?.name || `#${t.product_id}`}</td>
                                    <td className="p-3"><span className={`px-2 py-1 rounded-full text-xs font-bold ${t.tier_name.includes('Wholesale') ? 'bg-amber-100 text-amber-800' : t.tier_name === 'Distributor' ? 'bg-purple-100 text-purple-800' : 'bg-blue-100 text-blue-800'}`}>{t.tier_name}</span></td>
                                    <td className="p-3 text-gray-600">{t.min_qty}+</td>
                                    <td className="p-3 font-bold text-gray-900">₹{t.price_per_unit.toLocaleString()}</td>
                                    <td className="p-3 text-right"><button onClick={() => handleDelete(t.id)} className="text-red-400 hover:text-red-600 transition"><Trash2 size={16} /></button></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>

            {/* Create Modal */}
            {isCreateOpen && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
                        <div className="p-5 border-b flex justify-between items-center">
                            <h2 className="text-lg font-bold text-gray-800">Add Price Tier</h2>
                            <button onClick={() => setIsCreateOpen(false)} className="text-gray-400 hover:text-gray-600"><X size={20} /></button>
                        </div>
                        <div className="p-5 space-y-4">
                            <div>
                                <label className="text-xs font-bold text-gray-500 uppercase">Product</label>
                                <select value={form.product_id} onChange={e => setForm({...form, product_id: e.target.value})} className="w-full mt-1 p-2.5 border rounded-lg text-sm">
                                    <option value="">— Select Product —</option>
                                    {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className="text-xs font-bold text-gray-500 uppercase">Tier Name</label>
                                <select value={form.tier_name} onChange={e => setForm({...form, tier_name: e.target.value})} className="w-full mt-1 p-2.5 border rounded-lg text-sm">
                                    {TIER_OPTIONS.map(t => <option key={t} value={t}>{t}</option>)}
                                </select>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="text-xs font-bold text-gray-500 uppercase">Min Quantity</label>
                                    <input type="number" value={form.min_qty} onChange={e => setForm({...form, min_qty: e.target.value})} className="w-full mt-1 p-2.5 border rounded-lg text-sm" min="1" />
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-gray-500 uppercase">Price Per Unit (₹)</label>
                                    <input type="number" value={form.price_per_unit} onChange={e => setForm({...form, price_per_unit: e.target.value})} className="w-full mt-1 p-2.5 border rounded-lg text-sm" step="0.01" />
                                </div>
                            </div>
                        </div>
                        <div className="p-4 border-t flex justify-end gap-3">
                            <button onClick={() => setIsCreateOpen(false)} className="px-5 py-2 rounded-lg font-bold text-gray-600 border shadow-sm">Cancel</button>
                            <button onClick={handleCreate} className="px-6 py-2 bg-indigo-600 text-white rounded-lg font-bold shadow-lg hover:bg-indigo-700">Create Tier</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default PriceLists;
