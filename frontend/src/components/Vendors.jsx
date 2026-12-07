import React, { useState, useEffect, useRef } from 'react';
import { Users, Plus, Search, MapPin, Phone, Mail, Building, FileText, Activity, CreditCard, ExternalLink, Hash, MoreVertical, Download, Upload, Settings, RefreshCw, LayoutGrid, List } from 'lucide-react';
import api from '../services/api';

const Vendors = () => {
    const [vendors, setVendors] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [viewMode, setViewMode] = useState('list'); // 'list' or 'grid'
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const menuRef = useRef(null);
    
    // Modal states
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingVendorId, setEditingVendorId] = useState(null);
    const emptyVendorForm = {
        salutation: '', first_name: '', last_name: '', company_name: '', display_name: '',
        email: '', phone_work: '', phone_mobile: '',
        pan: '', gst_number: '', msme_registered: false,
        currency: 'INR', payment_terms: '', tds_applicable: false,
        website_url: '', address: '', remarks: ''
    };
    const [formData, setFormData] = useState(emptyVendorForm);

    const fetchVendors = async () => {
        try {
            const res = await api.get('/vendors/');
            setVendors(res.data);
        } catch (error) {
            console.error("Failed to fetch vendors", error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchVendors();
        
        // Handle click outside for dropdown
        const handleClickOutside = (event) => {
            if (menuRef.current && !menuRef.current.contains(event.target)) {
                setIsMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const openEditVendor = (v) => {
        setEditingVendorId(v.id);
        setFormData({
            salutation: v.salutation || '',
            first_name: v.first_name || '',
            last_name: v.last_name || '',
            company_name: v.company_name || '',
            display_name: v.display_name || v.name || '',
            email: v.email || '',
            phone_work: v.phone_work || '',
            phone_mobile: v.phone_mobile || v.phone_number || '',
            pan: v.pan || '',
            gst_number: v.gst_number || '',
            msme_registered: Boolean(v.msme_registered),
            currency: v.currency || 'INR',
            payment_terms: v.payment_terms || '',
            tds_applicable: Boolean(v.tds_applicable),
            website_url: v.website_url || '',
            address: v.address || '',
            remarks: v.remarks || '',
        });
        setIsModalOpen(true);
    };

    const handleDeleteVendor = async (v) => {
        if (!window.confirm(`Delete vendor "${v.display_name || v.name}"?`)) return;
        try {
            await api.delete(`/vendors/${v.id}`);
            fetchVendors();
        } catch (err) {
            alert(err.response?.data?.detail || 'Cannot delete vendor');
        }
    };

    const handleSave = async (e) => {
        e.preventDefault();
        try {
            const payload = {
                ...formData,
                name: formData.display_name || formData.company_name || formData.first_name,
                phone_number: formData.phone_mobile || formData.phone_work
            };
            if (editingVendorId) {
                await api.put(`/vendors/${editingVendorId}`, payload);
                alert("Vendor updated successfully!");
            } else {
                await api.post('/vendors/', payload);
                alert("Vendor added successfully!");
            }
            setIsModalOpen(false);
            setEditingVendorId(null);
            setFormData(emptyVendorForm);
            fetchVendors();
        } catch (error) {
            alert("Error saving vendor: " + (error.response?.data?.detail || "Unknown error"));
        }
    };

    const filtered = vendors.filter(v => 
        (v.display_name && v.display_name.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (v.company_name && v.company_name.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (v.phone_mobile && v.phone_mobile.includes(searchTerm)) ||
        (v.gst_number && v.gst_number.toLowerCase().includes(searchTerm.toLowerCase()))
    );

    return (
        <div className="h-full flex flex-col bg-gray-50 p-6">
            {/* Header */}
            <div className="flex justify-between items-end mb-6 shrink-0 z-20">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800 tracking-tight">Vendor CRM</h1>
                    <p className="text-sm text-gray-500 mt-1">Manage suppliers, distributors, and bulk purchasers</p>
                </div>
                <div className="flex items-center gap-2">
                    <button onClick={() => { setEditingVendorId(null); setFormData(emptyVendorForm); setIsModalOpen(true); }} className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white rounded-lg shadow font-bold text-sm hover:bg-indigo-700 transition">
                        <Plus size={18} /> New Vendor
                    </button>
                    
                    {/* Zoho Parity Menu */}
                    <div className="relative" ref={menuRef}>
                        <button onClick={() => setIsMenuOpen(!isMenuOpen)} className="p-2.5 bg-white border border-gray-200 text-gray-600 rounded-lg shadow-sm hover:bg-gray-50 transition">
                            <MoreVertical size={20} />
                        </button>
                        {isMenuOpen && (
                            <div className="absolute right-0 mt-2 w-56 bg-white rounded-lg shadow-xl border border-gray-100 py-1 z-50 animate-in fade-in slide-in-from-top-2">
                                <button className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-indigo-50 hover:text-indigo-700 flex items-center gap-2"><Upload size={14}/> Import Vendors</button>
                                <button className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-indigo-50 hover:text-indigo-700 flex items-center gap-2"><Download size={14}/> Export Vendors</button>
                                <button className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-indigo-50 hover:text-indigo-700 flex items-center gap-2"><Settings size={14}/> Preferences</button>
                                <div className="h-px bg-gray-100 my-1"></div>
                                <button onClick={() => { fetchVendors(); setIsMenuOpen(false); }} className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-indigo-50 hover:text-indigo-700 flex items-center gap-2"><RefreshCw size={14}/> Refresh List</button>
                                <button className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-indigo-50 hover:text-indigo-700 flex items-center gap-2"><LayoutGrid size={14}/> Reset Column Widths</button>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Quick Stats */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-6">
                <div className="bg-white p-5 rounded-xl border shadow-sm flex items-center justify-between">
                    <div>
                        <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Total Vendors</p>
                        <h3 className="text-3xl font-black text-gray-800">{vendors.length}</h3>
                    </div>
                    <Building size={32} className="text-indigo-100" />
                </div>
                <div className="bg-white p-5 rounded-xl border shadow-sm flex items-center justify-between">
                    <div>
                        <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">MSME Registered</p>
                        <h3 className="text-3xl font-black text-emerald-600">{vendors.filter(v=>v.msme_registered).length}</h3>
                    </div>
                    <Activity size={32} className="text-emerald-100" />
                </div>
            </div>

            {/* Toolbar */}
            <div className="bg-white p-4 border border-gray-200 rounded-t-xl flex justify-between items-center shadow-sm">
                <div className="relative w-full max-w-sm">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                    <input type="text" placeholder="Search by name, GSTIN, mobile..." value={searchTerm} onChange={e=>setSearchTerm(e.target.value)} className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition-all" />
                </div>
                <div className="flex items-center bg-gray-100 p-1 rounded-lg">
                    <button onClick={() => setViewMode('list')} className={`p-1.5 rounded-md transition ${viewMode === 'list' ? 'bg-white shadow-sm text-indigo-600' : 'text-gray-400 hover:text-gray-600'}`}>
                        <List size={18} />
                    </button>
                    <button onClick={() => setViewMode('grid')} className={`p-1.5 rounded-md transition ${viewMode === 'grid' ? 'bg-white shadow-sm text-indigo-600' : 'text-gray-400 hover:text-gray-600'}`}>
                        <LayoutGrid size={18} />
                    </button>
                </div>
            </div>

            {/* Content Area */}
            <div className="flex-1 overflow-hidden flex flex-col bg-white border border-t-0 rounded-b-xl shadow-sm">
                <div className="flex-1 overflow-y-auto p-0">
                    {loading ? <div className="p-10 text-center text-gray-400">Loading Vendors...</div> : 
                    
                    viewMode === 'list' ? (
                        <table className="w-full text-left border-collapse">
                            <thead className="bg-gray-50 sticky top-0 z-10">
                                <tr className="text-xs font-bold text-gray-500 uppercase tracking-wider border-b">
                                    <th className="p-4">Vendor details</th>
                                    <th className="p-4">Contact Person</th>
                                    <th className="p-4">Financial Reg.</th>
                                    <th className="p-4 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filtered.length === 0 ? (
                                    <tr><td colSpan="4" className="p-8 text-center text-gray-400 italic">No vendors found.</td></tr>
                                ) : filtered.map(v => (
                                    <tr key={v.id} className="border-b border-gray-100 hover:bg-indigo-50/30 transition-colors">
                                        <td className="p-4">
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-lg shrink-0">
                                                    {(v.display_name||v.name)?.charAt(0).toUpperCase()}
                                                </div>
                                                <div>
                                                    <p className="font-bold text-indigo-900 text-md">{v.display_name || v.name}</p>
                                                    <p className="text-xs font-medium text-gray-500">{v.company_name}</p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="p-4">
                                            <div className="flex flex-col gap-1 text-sm text-gray-600">
                                                {v.first_name && <span className="font-semibold text-gray-800">{v.first_name} {v.last_name}</span>}
                                                {(v.phone_mobile || v.phone_number) && <span className="flex items-center gap-1.5"><Phone size={14} className="text-gray-400"/> {v.phone_mobile || v.phone_number}</span>}
                                                {v.email && <span className="flex items-center gap-1.5"><Mail size={14} className="text-gray-400"/> {v.email}</span>}
                                            </div>
                                        </td>
                                        <td className="p-4">
                                            <div className="flex flex-col gap-1.5 text-xs text-gray-600">
                                                {v.gst_number && <span className="flex items-center gap-1 font-bold text-gray-700"><FileText size={12} className="text-indigo-400"/> GST: {v.gst_number}</span>}
                                                {v.pan && <span className="flex items-center gap-1 font-bold text-gray-700"><CreditCard size={12} className="text-indigo-400"/> PAN: {v.pan}</span>}
                                                {v.msme_registered && <span className="w-max bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-bold">MSME Verified</span>}
                                            </div>
                                        </td>
                                        <td className="p-4 text-right space-x-2">
                                            <button onClick={() => openEditVendor(v)} className="text-indigo-600 hover:text-indigo-800 font-bold text-sm px-3 py-1.5 rounded hover:bg-indigo-50 transition-colors">Edit</button>
                                            <button onClick={() => handleDeleteVendor(v)} className="text-red-500 hover:text-red-700 font-bold text-sm px-2 py-1.5 rounded hover:bg-red-50 transition-colors">Delete</button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    ) : (
                        <div className="p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {filtered.length === 0 ? (
                                <div className="col-span-full py-10 text-center text-gray-400 italic">No vendors found.</div>
                            ) : filtered.map(v => (
                                <div key={v.id} className="border border-gray-200 rounded-xl p-5 hover:border-indigo-300 hover:shadow-md transition-all group bg-white">
                                    <div className="flex items-start justify-between mb-4">
                                        <div className="flex items-center gap-3">
                                            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-indigo-100 to-blue-50 text-indigo-700 flex items-center justify-center font-bold text-xl shadow-sm border border-indigo-100">
                                                {(v.display_name||v.name)?.charAt(0).toUpperCase()}
                                            </div>
                                            <div>
                                                <h3 className="font-bold text-gray-900 group-hover:text-indigo-600 transition-colors">{v.display_name || v.name}</h3>
                                                <p className="text-xs text-gray-500 line-clamp-1">{v.company_name}</p>
                                            </div>
                                        </div>
                                        <button className="text-gray-400 hover:text-indigo-600"><MoreVertical size={18}/></button>
                                    </div>
                                    <div className="space-y-2 mb-4">
                                        {(v.phone_mobile || v.phone_number) && <div className="flex items-center gap-2 text-sm text-gray-600"><Phone size={14} className="text-gray-400"/> {v.phone_mobile || v.phone_number}</div>}
                                        {v.email && <div className="flex items-center gap-2 text-sm text-gray-600"><Mail size={14} className="text-gray-400"/> <span className="truncate">{v.email}</span></div>}
                                        {v.gst_number && <div className="flex items-center gap-2 text-sm text-gray-600"><FileText size={14} className="text-indigo-400"/> <span className="font-mono font-medium">{v.gst_number}</span></div>}
                                    </div>
                                    <div className="flex items-center justify-between pt-4 border-t border-gray-100">
                                        <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full">{v.currency}</span>
                                        {v.msme_registered && <span className="text-[10px] uppercase tracking-wider font-bold text-blue-600 bg-blue-50 px-2 py-1 rounded">MSME</span>}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* Zoho-Parity Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl h-[90vh] flex flex-col animate-in zoom-in-95">
                        <div className="p-5 border-b bg-indigo-50 flex justify-between items-center shrink-0">
                            <h2 className="text-xl font-bold text-indigo-900 flex items-center gap-2"><Building className="text-indigo-600"/> {editingVendorId ? 'Edit Vendor' : 'Create New Vendor'}</h2>
                            <button onClick={()=>setIsModalOpen(false)} className="text-indigo-300 hover:text-indigo-700 font-bold">✕ ESC</button>
                        </div>
                        
                        <div className="flex-1 overflow-y-auto p-6 bg-gray-50/50">
                            <form id="vendorForm" onSubmit={handleSave} className="space-y-8">
                                
                                {/* Primary Contact */}
                                <div>
                                    <h3 className="text-sm font-black text-gray-800 uppercase tracking-widest border-b pb-2 mb-4">Primary Contact</h3>
                                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
                                        <div className="col-span-1">
                                            <label className="block text-xs font-bold text-gray-500 mb-1">Salutation</label>
                                            <select value={formData.salutation} onChange={e=>setFormData({...formData, salutation: e.target.value})} className="w-full border p-2.5 rounded-lg focus:ring-2 focus:ring-indigo-500">
                                                <option value="">None</option><option value="Mr.">Mr.</option><option value="Mrs.">Mrs.</option><option value="Ms.">Ms.</option><option value="Dr.">Dr.</option>
                                            </select>
                                        </div>
                                        <div className="col-span-1 md:col-span-1">
                                            <label className="block text-xs font-bold text-gray-500 mb-1">First Name</label>
                                            <input type="text" value={formData.first_name} onChange={e=>setFormData({...formData, first_name: e.target.value})} className="w-full border p-2.5 rounded-lg" />
                                        </div>
                                        <div className="col-span-2">
                                            <label className="block text-xs font-bold text-gray-500 mb-1">Last Name</label>
                                            <input type="text" value={formData.last_name} onChange={e=>setFormData({...formData, last_name: e.target.value})} className="w-full border p-2.5 rounded-lg" />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-bold text-gray-500 mb-1">Company Name</label>
                                            <input type="text" value={formData.company_name} onChange={e=>setFormData({...formData, company_name: e.target.value})} className="w-full border p-2.5 rounded-lg" />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-red-500 mb-1">Vendor Display Name *</label>
                                            <input type="text" required value={formData.display_name} onChange={e=>setFormData({...formData, display_name: e.target.value})} className="w-full border p-2.5 rounded-lg border-indigo-200 bg-indigo-50/30" />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-gray-500 mb-1">Email Address</label>
                                            <input type="email" value={formData.email} onChange={e=>setFormData({...formData, email: e.target.value})} className="w-full border p-2.5 rounded-lg" />
                                        </div>
                                        <div className="flex gap-4">
                                            <div className="flex-1">
                                                <label className="block text-xs font-bold text-gray-500 mb-1">Work Phone</label>
                                                <input type="text" value={formData.phone_work} onChange={e=>setFormData({...formData, phone_work: e.target.value})} className="w-full border p-2.5 rounded-lg" />
                                            </div>
                                            <div className="flex-1">
                                                <label className="block text-xs font-bold text-gray-500 mb-1">Mobile</label>
                                                <input type="text" value={formData.phone_mobile} onChange={e=>setFormData({...formData, phone_mobile: e.target.value})} className="w-full border p-2.5 rounded-lg" />
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Financial Details */}
                                <div>
                                    <h3 className="text-sm font-black text-gray-800 uppercase tracking-widest border-b pb-2 mb-4">Financial & Tax Details</h3>
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                                        <div><label className="block text-xs font-bold text-gray-500 mb-1">PAN Number</label><input type="text" style={{textTransform:'uppercase'}} value={formData.pan} onChange={e=>setFormData({...formData, pan: e.target.value.toUpperCase()})} className="w-full border p-2.5 rounded-lg font-mono font-bold text-gray-700" /></div>
                                        <div><label className="block text-xs font-bold text-gray-500 mb-1">GSTIN</label><input type="text" style={{textTransform:'uppercase'}} value={formData.gst_number} onChange={e=>setFormData({...formData, gst_number: e.target.value.toUpperCase()})} className="w-full border p-2.5 rounded-lg font-mono font-bold text-gray-700" /></div>
                                        <div className="flex items-center pt-6">
                                            <label className="flex items-center gap-2 cursor-pointer font-bold text-emerald-700">
                                                <input type="checkbox" checked={formData.msme_registered} onChange={e=>setFormData({...formData, msme_registered: e.target.checked})} className="w-5 h-5 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500" />
                                                This vendor is MSME registered
                                            </label>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                        <div>
                                            <label className="block text-xs font-bold text-gray-500 mb-1">Currency</label>
                                            <select value={formData.currency} onChange={e=>setFormData({...formData, currency: e.target.value})} className="w-full border p-2.5 rounded-lg"><option value="INR">INR - Indian Rupee</option><option value="USD">USD - US Dollar</option></select>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-gray-500 mb-1">Payment Terms</label>
                                            <select value={formData.payment_terms} onChange={e=>setFormData({...formData, payment_terms: e.target.value})} className="w-full border p-2.5 rounded-lg"><option value="">Due on Receipt</option><option value="Net 15">Net 15</option><option value="Net 30">Net 30</option><option value="Net 60">Net 60</option></select>
                                        </div>
                                        <div className="flex items-center pt-6">
                                            <label className="flex items-center gap-2 cursor-pointer font-bold text-gray-700">
                                                <input type="checkbox" checked={formData.tds_applicable} onChange={e=>setFormData({...formData, tds_applicable: e.target.checked})} className="w-5 h-5 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500" />
                                                Enable TDS for this vendor
                                            </label>
                                        </div>
                                    </div>
                                </div>

                                {/* Address & Other */}
                                <div>
                                    <h3 className="text-sm font-black text-gray-800 uppercase tracking-widest border-b pb-2 mb-4">Other Details</h3>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div><label className="block text-xs font-bold text-gray-500 mb-1">Website URL</label><input type="url" placeholder="https://..." value={formData.website_url} onChange={e=>setFormData({...formData, website_url: e.target.value})} className="w-full border p-2.5 rounded-lg" /></div>
                                        <div className="col-span-2"><label className="block text-xs font-bold text-gray-500 mb-1">Billing Address</label><textarea rows="3" value={formData.address} onChange={e=>setFormData({...formData, address: e.target.value})} className="w-full border p-2.5 rounded-lg"></textarea></div>
                                        <div className="col-span-2"><label className="block text-xs font-bold text-gray-500 mb-1">Internal Remarks</label><input type="text" value={formData.remarks} onChange={e=>setFormData({...formData, remarks: e.target.value})} className="w-full border p-2.5 rounded-lg bg-yellow-50/50" /></div>
                                    </div>
                                </div>

                            </form>
                        </div>
                        <div className="p-4 border-t bg-white flex justify-end gap-3 shrink-0">
                            <button onClick={()=>setIsModalOpen(false)} className="px-5 py-2.5 rounded-lg font-bold text-gray-600 border shadow-sm hover:bg-gray-50">Cancel</button>
                            <button type="submit" form="vendorForm" className="px-8 py-2.5 bg-indigo-600 text-white rounded-lg font-bold shadow-lg hover:bg-indigo-700">Save Vendor</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Vendors;
