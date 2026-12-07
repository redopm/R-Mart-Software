import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { TrendingUp, DollarSign, ShoppingCart, Users, Package, AlertTriangle, RefreshCw, ArrowUpRight, ArrowDownRight, CheckCircle2, Circle, Sparkles, ChevronRight } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

const Dashboard = () => {
    const navigate = useNavigate();
    const { user, shopProfile } = useAuth();
    const [stats, setStats] = useState(null);
    const [recentSales, setRecentSales] = useState([]);
    const [lowStock, setLowStock] = useState([]);
    const [cashSession, setCashSession] = useState(null);
    const [onboarding, setOnboarding] = useState(null);
    const [hideChecklist, setHideChecklist] = useState(() => localStorage.getItem('chhotashop_hide_checklist') === '1');
    const [loading, setLoading] = useState(true);
    const [sessionModal, setSessionModal] = useState(false);
    const [closeModal, setCloseModal] = useState(false);
    const [openingBalance, setOpeningBalance] = useState(0);
    const [closingBalance, setClosingBalance] = useState(0);

    const fetchDashboard = async () => {
        setLoading(true);
        try {
            const [salesRes, prodRes] = await Promise.all([
                api.get('/sales/?limit=10'),
                api.get('/products/')
            ]);

            const sales = salesRes.data || [];
            const products = prodRes.data || [];

            // Calculate stats
            const today = new Date().toDateString();
            const todaySales = sales.filter(s => new Date(s.created_at).toDateString() === today);
            const todayRevenue = todaySales.reduce((a, s) => a + (s.final_amount || 0), 0);
            const cashSales = todaySales.filter(s => s.payment_mode === 'Cash').reduce((a, s) => a + (s.final_amount || 0), 0);
            const cardSales = todaySales.filter(s => s.payment_mode === 'Card').reduce((a, s) => a + (s.final_amount || 0), 0);
            const upiSales = todaySales.filter(s => s.payment_mode === 'UPI').reduce((a, s) => a + (s.final_amount || 0), 0);
            const udhaarSales = todaySales.filter(s => s.payment_mode === 'Udhaar').reduce((a, s) => a + (s.final_amount || 0), 0);

            setStats({
                todayOrders: todaySales.length,
                todayRevenue,
                cashSales,
                cardSales,
                upiSales,
                udhaarSales,
                totalProducts: products.length,
                totalSales: sales.length
            });

            setRecentSales(sales.slice(0, 8));
            setLowStock(products.filter(p => p.stock_qty <= p.min_stock_alert).slice(0, 10));

            // Check active cash session & onboarding status
            try {
                const sessionRes = await api.get('/cash-sessions/active');
                setCashSession(sessionRes.data);
            } catch { setCashSession(null); }

            try {
                const obRes = await api.get('/shop/onboarding-status');
                setOnboarding(obRes.data);
            } catch { setOnboarding(null); }

        } catch (err) { console.error(err); }
        finally { setLoading(false); }
    };

    const openSession = async () => {
        try {
            await api.post('/cash-sessions/open', { opening_balance: parseFloat(openingBalance) || 0 });
            alert("Cash session opened!");
            setSessionModal(false);
            fetchDashboard();
        } catch (err) { alert("Error: " + (err.response?.data?.detail || "Unknown")); }
    };

    const closeSession = async () => {
        if (!cashSession) return;
        try {
            await api.patch(`/cash-sessions/${cashSession.id}/close`, { closing_balance: parseFloat(closingBalance) || 0 });
            setCloseModal(false);
            alert("Session closed!");
            fetchDashboard();
        } catch (err) { alert("Error: " + (err.response?.data?.detail || "Unknown")); }
    };

    useEffect(() => { fetchDashboard(); }, []);

    const toggleChecklist = (hidden) => {
        setHideChecklist(hidden);
        localStorage.setItem('chhotashop_hide_checklist', hidden ? '1' : '0');
    };

    if (loading) return <div className="h-full flex items-center justify-center text-gray-400">Loading Dashboard...</div>;

    return (
        <div className="h-full overflow-y-auto bg-gray-50 p-6">
            {/* Getting Started Onboarding Checklist */}
            {onboarding && (
                hideChecklist ? (
                    <div className="mb-4 flex justify-end">
                        <button
                            onClick={() => toggleChecklist(false)}
                            className="px-3 py-1.5 bg-white border border-orange-200 text-orange-700 rounded-lg text-xs font-bold shadow-sm hover:bg-orange-50 flex items-center gap-1.5"
                        >
                            <Sparkles size={14} /> Show Setup Checklist ({onboarding.completed_count}/{onboarding.total_steps})
                        </button>
                    </div>
                ) : (
                    <div className="bg-white border border-orange-200 rounded-2xl p-5 mb-6 shadow-sm">
                        <div className="flex flex-wrap justify-between items-start gap-3 mb-4">
                            <div>
                                <div className="flex items-center gap-2">
                                    <Sparkles size={18} className="text-orange-600" />
                                    <h2 className="text-lg font-bold text-gray-900">
                                        Welcome, {shopProfile?.name || user?.username || 'Owner'}!
                                    </h2>
                                    <span className="px-2.5 py-0.5 rounded-full bg-orange-100 text-orange-800 text-xs font-bold">
                                        {onboarding.completed_count}/{onboarding.total_steps} Steps Completed
                                    </span>
                                </div>
                                <p className="text-xs text-gray-500 mt-1">
                                    Follow this quick setup checklist to get your store running cleanly in minutes
                                </p>
                            </div>
                            <button
                                onClick={() => toggleChecklist(true)}
                                className="text-xs font-bold text-gray-400 hover:text-gray-700"
                            >
                                Minimize Checklist
                            </button>
                        </div>

                        <div className="w-full h-2 bg-orange-100 rounded-full overflow-hidden mb-4">
                            <div
                                style={{ width: `${onboarding.progress_pct}%` }}
                                className="h-full bg-gradient-to-r from-orange-500 to-emerald-500 transition-all duration-300"
                            />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                            {(onboarding.steps || []).map((step) => (
                                <button
                                    key={step.id}
                                    type="button"
                                    onClick={() => navigate(step.route)}
                                    className={`text-left p-3.5 rounded-xl border transition flex items-start gap-3 ${
                                        step.completed
                                            ? 'bg-emerald-50/50 border-emerald-200 hover:bg-emerald-50'
                                            : 'bg-gray-50/60 border-gray-200 hover:border-orange-300 hover:bg-orange-50/40'
                                    }`}
                                >
                                    {step.completed ? (
                                        <CheckCircle2 size={18} className="text-emerald-600 shrink-0 mt-0.5" />
                                    ) : (
                                        <Circle size={18} className="text-orange-400 shrink-0 mt-0.5" />
                                    )}
                                    <div className="flex-1 min-w-0">
                                        <p className={`text-xs font-bold ${step.completed ? 'text-emerald-900 line-through' : 'text-gray-800'}`}>
                                            {step.title}
                                        </p>
                                        <p className="text-[11px] text-gray-500 mt-0.5 leading-snug">{step.description}</p>
                                        {!step.completed && (
                                            <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-orange-600 mt-1.5">
                                                {step.cta} <ChevronRight size={12} />
                                            </span>
                                        )}
                                    </div>
                                </button>
                            ))}
                        </div>
                    </div>
                )
            )}

            {/* Header */}
            <div className="flex justify-between items-center mb-6">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800 tracking-tight">Dashboard</h1>
                    <p className="text-sm text-gray-500 mt-1">Real-time overview of your store performance</p>
                </div>
                <div className="flex items-center gap-2">
                    {cashSession ? (
                        <div className="flex items-center gap-2">
                            <span className="px-3 py-1.5 bg-emerald-100 text-emerald-800 text-xs font-bold rounded-full animate-pulse">● Session Active</span>
                            <button onClick={() => { setClosingBalance(cashSession.expected_cash || 0); setCloseModal(true); }} className="px-4 py-2 bg-red-50 text-red-600 rounded-lg font-bold text-sm hover:bg-red-100 border border-red-200">Close Session</button>
                        </div>
                    ) : (
                        <button onClick={() => setSessionModal(true)} className="px-5 py-2.5 bg-emerald-600 text-white rounded-lg font-bold text-sm shadow hover:bg-emerald-700">Open Cash Session</button>
                    )}
                    <button onClick={fetchDashboard} className="p-2.5 bg-white border text-gray-600 rounded-lg shadow-sm hover:bg-gray-50"><RefreshCw size={18}/></button>
                </div>
            </div>

            {/* Cash Session Banner */}
            {cashSession && (
                <div className="bg-gradient-to-r from-emerald-500 to-teal-600 text-white rounded-2xl p-5 mb-6 flex justify-between items-center shadow-lg">
                    <div>
                        <p className="text-emerald-100 text-xs font-bold uppercase tracking-wider">Active Cash Session</p>
                        <p className="text-2xl font-black mt-1">Opening: ₹{cashSession.opening_balance?.toLocaleString()}</p>
                    </div>
                    <div className="grid grid-cols-3 gap-6 text-center">
                        <div><p className="text-emerald-100 text-xs font-bold">Cash Sales</p><p className="text-xl font-black">₹{cashSession.cash_sales_total?.toLocaleString()}</p></div>
                        <div><p className="text-emerald-100 text-xs font-bold">UPI Sales</p><p className="text-xl font-black">₹{cashSession.upi_sales_total?.toLocaleString()}</p></div>
                        <div><p className="text-emerald-100 text-xs font-bold">Expected Cash</p><p className="text-xl font-black">₹{cashSession.expected_cash?.toLocaleString()}</p></div>
                    </div>
                    <button onClick={() => { setClosingBalance(cashSession.expected_cash || 0); setCloseModal(true); }} className="px-5 py-2.5 bg-white/20 backdrop-blur text-white rounded-lg font-bold text-sm hover:bg-white/30 border border-white/30">Close & Count</button>
                </div>
            )}

            {/* Stat Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                <div className="bg-white p-5 rounded-xl border shadow-sm">
                    <div className="flex items-center justify-between mb-3">
                        <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Today's Revenue</p>
                        <div className="p-2 bg-emerald-100 rounded-lg"><TrendingUp size={18} className="text-emerald-600"/></div>
                    </div>
                    <h3 className="text-3xl font-black text-gray-800">₹{stats?.todayRevenue?.toLocaleString() || 0}</h3>
                    <p className="text-xs text-emerald-600 font-bold mt-1 flex items-center gap-1"><ArrowUpRight size={12}/> {stats?.todayOrders || 0} orders today</p>
                </div>
                <div className="bg-white p-5 rounded-xl border shadow-sm">
                    <div className="flex items-center justify-between mb-3">
                        <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Cash Sales</p>
                        <div className="p-2 bg-blue-100 rounded-lg"><DollarSign size={18} className="text-blue-600"/></div>
                    </div>
                    <h3 className="text-3xl font-black text-gray-800">₹{stats?.cashSales?.toLocaleString() || 0}</h3>
                    <p className="text-xs text-blue-600 font-bold mt-1">Card: ₹{stats?.cardSales?.toLocaleString() || 0} | UPI: ₹{stats?.upiSales?.toLocaleString() || 0}</p>
                </div>
                <div className="bg-white p-5 rounded-xl border shadow-sm">
                    <div className="flex items-center justify-between mb-3">
                        <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Udhaar (Credit)</p>
                        <div className="p-2 bg-amber-100 rounded-lg"><Users size={18} className="text-amber-600"/></div>
                    </div>
                    <h3 className="text-3xl font-black text-red-600">₹{stats?.udhaarSales?.toLocaleString() || 0}</h3>
                    <p className="text-xs text-amber-600 font-bold mt-1 flex items-center gap-1"><ArrowDownRight size={12}/> Outstanding today</p>
                </div>
                <div className="bg-white p-5 rounded-xl border shadow-sm">
                    <div className="flex items-center justify-between mb-3">
                        <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Low Stock Alerts</p>
                        <div className="p-2 bg-red-100 rounded-lg"><AlertTriangle size={18} className="text-red-600"/></div>
                    </div>
                    <h3 className="text-3xl font-black text-gray-800">{lowStock.length}</h3>
                    <p className="text-xs text-red-600 font-bold mt-1">Items below threshold</p>
                </div>
            </div>

            {/* Two Column Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Recent Sales */}
                <div className="bg-white rounded-xl border shadow-sm">
                    <div className="p-4 border-b flex justify-between items-center">
                        <h3 className="font-bold text-gray-800 flex items-center gap-2"><ShoppingCart size={18} className="text-indigo-500"/> Recent Sales</h3>
                    </div>
                    <div className="divide-y max-h-80 overflow-y-auto">
                        {recentSales.length === 0 ? <p className="p-4 text-gray-400 text-sm italic">No sales found</p> : 
                        recentSales.map(s => (
                            <div key={s.id} className="p-3 flex justify-between items-center hover:bg-gray-50">
                                <div>
                                    <span className="font-bold text-sm text-gray-800">{s.invoice_no}</span>
                                    <span className="text-xs text-gray-400 ml-2">{new Date(s.created_at).toLocaleTimeString()}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${s.payment_mode === 'Cash' ? 'bg-emerald-100 text-emerald-800' : s.payment_mode === 'Card' ? 'bg-purple-100 text-purple-800' : s.payment_mode === 'UPI' ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'}`}>{s.payment_mode}</span>
                                    <span className="font-black text-gray-800">₹{s.final_amount?.toLocaleString()}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Low Stock Alerts */}
                <div className="bg-white rounded-xl border shadow-sm">
                    <div className="p-4 border-b flex justify-between items-center">
                        <h3 className="font-bold text-gray-800 flex items-center gap-2"><AlertTriangle size={18} className="text-red-500"/> Low Stock Alerts</h3>
                        {lowStock.length > 0 && (
                            <button
                                onClick={() => navigate('/purchases?autoLowStock=1')}
                                className="px-3 py-1 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-lg text-xs font-bold transition"
                            >
                                + Create Auto PO
                            </button>
                        )}
                    </div>
                    <div className="divide-y max-h-80 overflow-y-auto">
                        {lowStock.length === 0 ? <p className="p-4 text-gray-400 text-sm italic">All items are well-stocked! 🎉</p> :
                        lowStock.map(p => (
                            <div key={p.id} className="p-3 flex justify-between items-center hover:bg-gray-50">
                                <div>
                                    <span className="font-bold text-sm text-gray-800">{p.name}</span>
                                    <span className="text-xs text-gray-400 ml-2">Min: {p.min_stock_alert}</span>
                                </div>
                                <span className={`font-black text-lg ${p.stock_qty === 0 ? 'text-red-600' : 'text-amber-600'}`}>{p.stock_qty} left</span>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* Open Session Modal */}
            {sessionModal && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm">
                        <div className="p-5 border-b"><h2 className="text-lg font-bold text-gray-800">Open Cash Session</h2></div>
                        <div className="p-5">
                            <label className="text-xs font-bold text-gray-500 uppercase">Opening Cash Balance (₹)</label>
                            <input type="number" value={openingBalance} onChange={e => setOpeningBalance(e.target.value)} className="w-full mt-1 p-3 border rounded-lg text-lg font-bold" placeholder="0" autoFocus />
                        </div>
                        <div className="p-4 border-t flex justify-end gap-3">
                            <button onClick={() => setSessionModal(false)} className="px-5 py-2 rounded-lg font-bold text-gray-600 border">Cancel</button>
                            <button onClick={openSession} className="px-6 py-2 bg-emerald-600 text-white rounded-lg font-bold shadow-lg hover:bg-emerald-700">Start Session</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Close Session Modal */}
            {closeModal && cashSession && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm">
                        <div className="p-5 border-b"><h2 className="text-lg font-bold text-gray-800">Close Cash Register</h2></div>
                        <div className="p-5 space-y-3">
                            <div className="p-3 bg-gray-50 rounded-lg text-xs text-gray-600 flex justify-between">
                                <span>Expected Cash in Drawer:</span>
                                <span className="font-bold text-gray-900">₹{cashSession.expected_cash?.toLocaleString()}</span>
                            </div>
                            <div>
                                <label className="text-xs font-bold text-gray-500 uppercase">Actual Closing Cash (₹)</label>
                                <input type="number" value={closingBalance} onChange={e => setClosingBalance(e.target.value)} className="w-full mt-1 p-3 border rounded-lg text-lg font-bold" placeholder="0" autoFocus />
                            </div>
                        </div>
                        <div className="p-4 border-t flex justify-end gap-3">
                            <button onClick={() => setCloseModal(false)} className="px-5 py-2 rounded-lg font-bold text-gray-600 border">Cancel</button>
                            <button onClick={closeSession} className="px-6 py-2 bg-red-600 text-white rounded-lg font-bold shadow-lg hover:bg-red-700">Close Session</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Dashboard;
