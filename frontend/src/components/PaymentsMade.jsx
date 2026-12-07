import React, { useState, useEffect, useRef } from 'react';
import { CreditCard, Plus, Search, Building, MoreVertical, Download, Upload, Settings, RefreshCw, LayoutGrid, List, Banknote, Calendar, ReceiptText, X } from 'lucide-react';
import api from '../services/api';

const PaymentsMade = () => {
    const [payments, setPayments] = useState([]);
    const [vendors, setVendors] = useState([]);
    const [openBills, setOpenBills] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [viewMode, setViewMode] = useState('list');
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const menuRef = useRef(null);

    const [paymentForm, setPaymentForm] = useState({
        vendor_id: '',
        bill_id: '',
        payment_mode: 'Cash',
        amount: '',
        reference_number: '',
        notes: ''
    });

    const fetchPayments = async () => {
        try {
            setLoading(true);
            const [pRes, vRes, bRes] = await Promise.all([
                api.get('/bills/payments/all'),
                api.get('/vendors/'),
                api.get('/bills/')
            ]);
            setPayments(pRes.data);
            setVendors(vRes.data);
            setOpenBills(bRes.data.filter(b => b.status === 'Open' || b.status === 'Partially Paid'));
        } catch (error) {
            console.error("Failed to fetch payments data", error);
        } finally {
            setLoading(false);
        }
    };

    const handleRecordPayment = async (e) => {
        e.preventDefault();
        try {
            if (!paymentForm.vendor_id || !paymentForm.amount) return alert("Vendor and Amount are required.");
            
            await api.post('/bills/payments/record', {
                ...paymentForm,
                bill_id: paymentForm.bill_id || null, // Optional
                amount: parseFloat(paymentForm.amount)
            });
            alert("Payment recorded successfully!");
            setIsCreateOpen(false);
            setPaymentForm({ vendor_id: '', bill_id: '', payment_mode: 'Cash', amount: '', reference_number: '', notes: '' });
            fetchPayments();
        } catch (error) {
            alert("Payment Error: " + (error.response?.data?.detail || "Unknown error"));
        }
    };

    useEffect(() => {
        fetchPayments();
        const handleClickOutside = (e) => {
            if (menuRef.current && !menuRef.current.contains(e.target)) setIsMenuOpen(false);
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const filtered = payments.filter(p => 
        (p.reference_number && p.reference_number.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (p.vendor?.display_name && p.vendor.display_name.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (p.bill?.bill_number && p.bill?.bill_number.toLowerCase().includes(searchTerm.toLowerCase()))
    );

    return (
        <div className="h-full flex flex-col bg-gray-50 p-6">
            <div className="flex justify-between items-end mb-6 shrink-0 z-20">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800 tracking-tight">Payments Made</h1>
                    <p className="text-sm text-gray-500 mt-1">Track outgoing cashflow and settlements against vendor bills</p>
                </div>
                <div className="flex items-center gap-2">
                    <button onClick={() => setIsCreateOpen(true)} className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white rounded-lg shadow font-bold text-sm hover:bg-indigo-700 transition">
                        <Plus size={18} /> Record Payment
                    </button>
                    {/* Zoho Parity Menu */}
                    <div className="relative" ref={menuRef}>
                        <button onClick={() => setIsMenuOpen(!isMenuOpen)} className="p-2.5 bg-white border border-gray-200 text-gray-600 rounded-lg shadow-sm hover:bg-gray-50 transition">
                            <MoreVertical size={20} />
                        </button>
                        {isMenuOpen && (
                            <div className="absolute right-0 mt-2 w-56 bg-white rounded-lg shadow-xl border border-gray-100 py-1 z-50 animate-in fade-in slide-in-from-top-2">
                                <button className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-indigo-50 hover:text-indigo-700 flex items-center gap-2"><Upload size={14}/> Import Payments</button>
                                <button className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-indigo-50 hover:text-indigo-700 flex items-center gap-2"><Download size={14}/> Export Payments</button>
                                <button className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-indigo-50 hover:text-indigo-700 flex items-center gap-2"><Settings size={14}/> Preferences</button>
                                <div className="h-px bg-gray-100 my-1"></div>
                                <button onClick={() => { fetchPayments(); setIsMenuOpen(false); }} className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-indigo-50 hover:text-indigo-700 flex items-center gap-2"><RefreshCw size={14}/> Refresh List</button>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <div className="bg-white p-5 rounded-xl border shadow-sm flex items-center justify-between mb-6">
                <div>
                    <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Total Outbound Cashflow</p>
                    <h3 className="text-3xl font-black text-rose-600">₹{payments.reduce((sum, p) => sum + (p.amount || 0), 0).toLocaleString()}</h3>
                </div>
                <CreditCard size={32} className="text-rose-100" />
            </div>

            {/* Toolbar */}
            <div className="bg-white p-4 border border-gray-200 rounded-t-xl flex justify-between items-center shadow-sm">
                <div className="relative w-full max-w-sm">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                    <input type="text" placeholder="Search reference, vendor, bill..." value={searchTerm} onChange={e=>setSearchTerm(e.target.value)} className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition-all" />
                </div>
                <div className="flex items-center bg-gray-100 p-1 rounded-lg">
                    <button onClick={() => setViewMode('list')} className={`p-1.5 rounded-md transition ${viewMode === 'list' ? 'bg-white shadow-sm text-indigo-600' : 'text-gray-400 hover:text-gray-600'}`}><List size={18} /></button>
                    <button onClick={() => setViewMode('grid')} className={`p-1.5 rounded-md transition ${viewMode === 'grid' ? 'bg-white shadow-sm text-indigo-600' : 'text-gray-400 hover:text-gray-600'}`}><LayoutGrid size={18} /></button>
                </div>
            </div>

            {/* Content Area */}
            <div className="flex-1 overflow-hidden flex flex-col bg-white border border-t-0 rounded-b-xl shadow-sm">
                <div className="flex-1 overflow-y-auto p-0">
                    {loading ? <div className="p-10 text-center text-gray-400">Loading Payments...</div> : 
                    
                    viewMode === 'list' ? (
                        <table className="w-full text-left border-collapse">
                            <thead className="bg-gray-50 sticky top-0 z-10">
                                <tr className="text-xs font-bold text-gray-500 uppercase tracking-wider border-b">
                                    <th className="p-4">Date</th>
                                    <th className="p-4">Payment #</th>
                                    <th className="p-4">Reference Number</th>
                                    <th className="p-4">Vendor Name</th>
                                    <th className="p-4">Bill #</th>
                                    <th className="p-4">Mode</th>
                                    <th className="p-4 text-right">Amount</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filtered.length === 0 ? (
                                    <tr><td colSpan="7" className="p-8 text-center text-gray-400 italic">No payments found.</td></tr>
                                ) : filtered.map(p => (
                                    <tr key={p.id} className="border-b border-gray-100 hover:bg-indigo-50/30 transition-colors cursor-pointer">
                                        <td className="p-4 text-sm text-gray-600">{new Date(p.payment_date).toLocaleDateString('en-GB')}</td>
                                        <td className="p-4 font-medium text-emerald-600">PAY-{p.id.toString().padStart(5, '0')}</td>
                                        <td className="p-4 text-sm text-gray-500">{p.reference_number || '-'}</td>
                                        <td className="p-4 font-bold text-gray-900">{p.vendor?.display_name || p.vendor?.name}</td>
                                        <td className="p-4 text-sm font-medium text-indigo-600 cursor-pointer hover:underline">{p.bill?.bill_number || '-'}</td>
                                        <td className="p-4 text-sm text-gray-600">{p.payment_mode}</td>
                                        <td className="p-4 text-right font-black text-rose-600">₹{p.amount?.toLocaleString()}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    ) : (
                        <div className="p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                            {filtered.length === 0 ? (
                                <div className="col-span-full py-10 text-center text-gray-400 italic">No payments found.</div>
                            ) : filtered.map(p => (
                                <div key={p.id} className="border border-gray-200 rounded-xl p-5 hover:border-indigo-300 hover:shadow-md transition-all group bg-white relative">
                                    <div className="absolute top-4 right-4"><span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800">{p.payment_mode}</span></div>
                                    <div className="mb-4 pt-1">
                                        <h3 className="font-black text-lg text-emerald-700">PAY-{p.id.toString().padStart(5, '0')}</h3>
                                        <p className="text-sm font-medium text-gray-600 mt-1 flex items-center gap-1.5"><Building size={14} className="text-gray-400"/> {p.vendor?.display_name || p.vendor?.name}</p>
                                    </div>
                                    <div className="space-y-2 mb-4 text-sm text-gray-500">
                                        <div className="flex justify-between"><span className="flex items-center gap-1.5"><Calendar size={14} className="text-gray-400"/> Date:</span><span className="font-medium text-gray-800">{new Date(p.payment_date).toLocaleDateString('en-GB')}</span></div>
                                        <div className="flex justify-between"><span className="flex items-center gap-1.5"><ReceiptText size={14} className="text-indigo-400"/> Ref:</span><span className="font-bold text-gray-800">{p.reference_number || '-'}</span></div>
                                    </div>
                                    <div className="pt-4 border-t border-gray-100 flex justify-between items-end">
                                        <div><p className="text-xs text-gray-400 font-bold uppercase">Bill #</p><p className="text-sm font-bold text-indigo-600 mt-0.5">{p.bill?.bill_number || '-'}</p></div>
                                        <div className="text-right"><p className="text-xs text-gray-400 font-bold uppercase">Amount</p><p className="text-lg font-black text-rose-600 mt-0.5">₹{p.amount?.toLocaleString()}</p></div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* RECORD PAYMENT MODAL */}
            {isCreateOpen && (
                <div className="fixed inset-0 bg-black/60 z-50 flex justify-center py-6 px-4 items-start pt-20">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl flex flex-col animate-in slide-in-from-bottom-4">
                        <div className="p-4 border-b bg-emerald-50 flex justify-between items-center shrink-0 rounded-t-xl">
                            <h2 className="text-xl font-bold flex items-center gap-2 text-emerald-900"><CreditCard className="text-emerald-600"/> Record Vendor Payment</h2>
                            <button onClick={()=>setIsCreateOpen(false)} className="text-emerald-400 hover:text-emerald-700"><X size={24}/></button>
                        </div>
                        <div className="p-6 bg-gray-50/50 space-y-5">
                            <div className="grid grid-cols-2 gap-5 bg-white p-5 border rounded-xl shadow-sm">
                                <div className="col-span-2">
                                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Select Vendor *</label>
                                    <select value={paymentForm.vendor_id} onChange={e=>setPaymentForm({...paymentForm, vendor_id: e.target.value, bill_id: ''})} className="w-full border p-2.5 rounded-lg focus:ring-emerald-500" required>
                                        <option value="">-- Choose Vendor --</option>
                                        {vendors.map(v => <option key={v.id} value={v.id}>{v.display_name || v.name}</option>)}
                                    </select>
                                </div>
                                
                                {paymentForm.vendor_id && (
                                    <div className="col-span-2">
                                        <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Apply to Open Bill (Optional)</label>
                                        <select value={paymentForm.bill_id} onChange={e=>{
                                            const bId = e.target.value;
                                            const bill = openBills.find(b => b.id === parseInt(bId));
                                            setPaymentForm({
                                                ...paymentForm, 
                                                bill_id: bId,
                                                amount: bill ? bill.balance_due : paymentForm.amount
                                            });
                                        }} className="w-full border p-2.5 rounded-lg focus:ring-emerald-500">
                                            <option value="">-- No specific bill (Advance Payment) --</option>
                                            {openBills.filter(b => b.vendor_id === parseInt(paymentForm.vendor_id)).map(b => (
                                                <option key={b.id} value={b.id}>{b.bill_number} (Due: ₹{b.balance_due})</option>
                                            ))}
                                        </select>
                                    </div>
                                )}

                                <div>
                                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Payment Amount (₹) *</label>
                                    <input type="number" step="0.01" value={paymentForm.amount} onChange={e=>setPaymentForm({...paymentForm, amount: e.target.value})} className="w-full border p-2.5 rounded-lg text-lg font-bold text-rose-600 focus:ring-emerald-500" placeholder="0.00" required/>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Payment Mode</label>
                                    <select value={paymentForm.payment_mode} onChange={e=>setPaymentForm({...paymentForm, payment_mode: e.target.value})} className="w-full border p-2.5 rounded-lg focus:ring-emerald-500">
                                        <option value="Cash">Cash</option>
                                        <option value="UPI">UPI</option>
                                        <option value="Bank Transfer">Bank Transfer</option>
                                        <option value="Credit Card">Credit Card</option>
                                        <option value="Cheque">Cheque</option>
                                    </select>
                                </div>
                                <div className="col-span-2">
                                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Reference Number</label>
                                    <input type="text" value={paymentForm.reference_number} onChange={e=>setPaymentForm({...paymentForm, reference_number: e.target.value})} className="w-full border p-2.5 rounded-lg focus:ring-emerald-500" placeholder="Txn ID, Cheque #, etc."/>
                                </div>
                            </div>
                        </div>
                        <div className="p-4 border-t bg-white flex justify-end gap-3 shrink-0 rounded-b-xl">
                            <button onClick={()=>setIsCreateOpen(false)} className="px-6 py-2.5 rounded-lg font-bold text-gray-600 border shadow-sm hover:bg-gray-50">Cancel</button>
                            <button onClick={handleRecordPayment} className="px-8 py-2.5 bg-emerald-600 text-white rounded-lg font-bold shadow-lg hover:bg-emerald-700">Submit Payment</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default PaymentsMade;
