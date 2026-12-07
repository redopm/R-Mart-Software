import React, { useState, useEffect } from 'react';
import { ClipboardList, Search, RefreshCw, CheckCircle2, Clock, Loader2, Package } from 'lucide-react';
import api from '../services/api';

const Picklists = () => {
    const [picklists, setPicklists] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [expandedId, setExpandedId] = useState(null);

    const fetchData = async () => {
        setLoading(true);
        try {
            const res = await api.get('/picklists/');
            setPicklists(res.data);
        } catch (err) { console.error(err); }
        finally { setLoading(false); }
    };

    const handleMarkPicked = async (picklistId, items) => {
        try {
            const pickData = items.map(i => ({ product_id: i.product_id, quantity_picked: i.quantity_to_pick }));
            await api.patch(`/picklists/${picklistId}/pick`, { items: pickData });
            alert("Items marked as picked!");
            fetchData();
        } catch (err) { alert("Error: " + (err.response?.data?.detail || "Unknown")); }
    };

    useEffect(() => { fetchData(); }, []);

    const filtered = picklists.filter(p =>
        (p.picklist_number?.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (p.sales_order?.so_number?.toLowerCase().includes(searchTerm.toLowerCase()))
    );

    const getStatusIcon = (s) => {
        if (s === 'Completed') return <CheckCircle2 size={16} className="text-emerald-500" />;
        if (s === 'In Progress') return <Loader2 size={16} className="text-amber-500 animate-spin" />;
        return <Clock size={16} className="text-gray-400" />;
    };

    const getStatusColor = (s) => {
        if (s === 'Completed') return 'bg-emerald-100 text-emerald-800';
        if (s === 'In Progress') return 'bg-amber-100 text-amber-800';
        return 'bg-gray-100 text-gray-600';
    };

    return (
        <div className="h-full flex flex-col bg-gray-50 p-6">
            <div className="flex justify-between items-end mb-6 shrink-0">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800 tracking-tight">Picklists</h1>
                    <p className="text-sm text-gray-500 mt-1">Godown staff picking sheets — pick, pack, and fulfill orders</p>
                </div>
                <button onClick={fetchData} className="flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-200 text-gray-600 rounded-lg shadow-sm hover:bg-gray-50 font-medium text-sm"><RefreshCw size={16}/> Refresh</button>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
                <div className="bg-white p-5 rounded-xl border shadow-sm flex items-center justify-between">
                    <div><p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Pending</p><h3 className="text-3xl font-black text-gray-600">{picklists.filter(p => p.status === 'Pending').length}</h3></div>
                    <Clock size={32} className="text-gray-200" />
                </div>
                <div className="bg-white p-5 rounded-xl border shadow-sm flex items-center justify-between">
                    <div><p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">In Progress</p><h3 className="text-3xl font-black text-amber-600">{picklists.filter(p => p.status === 'In Progress').length}</h3></div>
                    <Package size={32} className="text-amber-100" />
                </div>
                <div className="bg-white p-5 rounded-xl border shadow-sm flex items-center justify-between">
                    <div><p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Completed</p><h3 className="text-3xl font-black text-emerald-600">{picklists.filter(p => p.status === 'Completed').length}</h3></div>
                    <CheckCircle2 size={32} className="text-emerald-100" />
                </div>
            </div>
            
            {/* Toolbar */}
            <div className="bg-white p-4 border border-gray-200 rounded-t-xl shadow-sm">
                <div className="relative w-full max-w-sm">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                    <input type="text" placeholder="Search picklists, SO numbers..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none" />
                </div>
            </div>

            {/* Picklist Cards */}
            <div className="bg-white border border-t-0 border-gray-200 rounded-b-xl flex-1 overflow-auto">
                {loading ? <div className="p-8 text-center text-gray-400">Loading...</div> : filtered.length === 0 ? <div className="p-8 text-center text-gray-400 italic">No picklists found. Generate one from a confirmed Sales Order.</div> : (
                    <div className="divide-y">
                        {filtered.map(pl => (
                            <div key={pl.id} className="hover:bg-gray-50/50 transition">
                                {/* Picklist Header Row */}
                                <div className="p-4 flex items-center justify-between cursor-pointer" onClick={() => setExpandedId(expandedId === pl.id ? null : pl.id)}>
                                    <div className="flex items-center gap-4">
                                        {getStatusIcon(pl.status)}
                                        <div>
                                            <span className="font-bold text-gray-800">{pl.picklist_number}</span>
                                            <span className="text-gray-400 mx-2">→</span>
                                            <span className="text-indigo-600 font-medium">{pl.sales_order?.so_number || 'N/A'}</span>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${getStatusColor(pl.status)}`}>{pl.status}</span>
                                        <span className="text-xs text-gray-400">{new Date(pl.created_at).toLocaleDateString()}</span>
                                        {pl.status !== 'Completed' && (
                                            <button onClick={(e) => { e.stopPropagation(); handleMarkPicked(pl.id, pl.items); }}
                                                className="px-3 py-1.5 text-xs font-bold bg-emerald-50 text-emerald-700 rounded-lg hover:bg-emerald-100 transition">
                                                ✓ Mark All Picked
                                            </button>
                                        )}
                                    </div>
                                </div>
                                
                                {/* Expanded Item Details */}
                                {expandedId === pl.id && pl.items?.length > 0 && (
                                    <div className="px-4 pb-4">
                                        <table className="w-full text-sm border rounded-lg overflow-hidden">
                                            <thead><tr className="bg-gray-50 text-xs font-bold text-gray-500 uppercase">
                                                <th className="p-2 text-left">Product</th><th className="p-2">Qty to Pick</th><th className="p-2">Picked</th><th className="p-2">Bin Location</th><th className="p-2">Status</th>
                                            </tr></thead>
                                            <tbody>
                                                {pl.items.map(item => (
                                                    <tr key={item.id} className="border-t text-center">
                                                        <td className="p-2 text-left font-medium text-gray-800">{item.product?.name || `#${item.product_id}`}</td>
                                                        <td className="p-2 text-gray-600">{item.quantity_to_pick}</td>
                                                        <td className="p-2 font-bold text-gray-900">{item.quantity_picked}</td>
                                                        <td className="p-2 text-gray-500">{item.bin_location || '-'}</td>
                                                        <td className="p-2">{item.is_picked ? <span className="text-emerald-600 font-bold">✓ Picked</span> : <span className="text-amber-500">Pending</span>}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

export default Picklists;
