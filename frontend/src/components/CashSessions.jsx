import React, { useState, useEffect, useMemo } from 'react';
import {
    Vault,
    PlayCircle,
    StopCircle,
    RefreshCw,
    Printer,
    CheckCircle2,
    AlertTriangle,
    Banknote,
    X,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

const DENOMINATIONS = [
    { value: 500, label: '₹500' },
    { value: 200, label: '₹200' },
    { value: 100, label: '₹100' },
    { value: 50, label: '₹50' },
    { value: 20, label: '₹20' },
    { value: 10, label: '₹10' },
    { value: 5, label: '₹5 / Coins' },
];

const CashSessions = () => {
    const { shopProfile } = useAuth();
    const [activeSession, setActiveSession] = useState(null);
    const [sessions, setSessions] = useState([]);
    const [loading, setLoading] = useState(true);

    const [isOpenModal, setIsOpenModal] = useState(false);
    const [openingBalance, setOpeningBalance] = useState('0');
    const [registerName, setRegisterName] = useState('Register 1');
    const [openingBusy, setOpeningBusy] = useState(false);

    const [isCloseModal, setIsCloseModal] = useState(false);
    const [closingBalance, setClosingBalance] = useState('0');
    const [closeNotes, setCloseNotes] = useState('');
    const [useDenomCalc, setUseDenomCalc] = useState(false);
    const [denoms, setDenoms] = useState({ 500: '', 200: '', 100: '', 50: '', 20: '', 10: '', 5: '' });
    const [closingBusy, setClosingBusy] = useState(false);

    const [zReportSession, setZReportSession] = useState(null);

    const fetchSessions = async () => {
        setLoading(true);
        try {
            const [listRes, activeRes] = await Promise.all([
                api.get('/cash-sessions/'),
                api.get('/cash-sessions/active').catch(() => ({ data: null })),
            ]);
            setSessions(listRes.data || []);
            setActiveSession(activeRes.data || null);
        } catch (err) {
            console.error('Failed to load cash sessions', err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchSessions();
    }, []);

    const denomTotal = useMemo(() => {
        return DENOMINATIONS.reduce((sum, d) => {
            const cnt = parseFloat(denoms[d.value] || 0);
            return sum + (Number.isFinite(cnt) && cnt > 0 ? cnt * d.value : 0);
        }, 0);
    }, [denoms]);

    useEffect(() => {
        if (useDenomCalc) {
            setClosingBalance(String(denomTotal));
        }
    }, [useDenomCalc, denomTotal]);

    const handleOpenSession = async (e) => {
        e.preventDefault();
        setOpeningBusy(true);
        try {
            await api.post('/cash-sessions/open', {
                opening_balance: parseFloat(openingBalance) || 0,
                register_name: registerName.trim() || 'Register 1',
            });
            setIsOpenModal(false);
            setOpeningBalance('0');
            await fetchSessions();
        } catch (err) {
            alert(err.response?.data?.detail || 'Could not open cash session');
        } finally {
            setOpeningBusy(false);
        }
    };

    const openSessions = useMemo(
        () => sessions.filter((s) => s.status === 'Open'),
        [sessions]
    );

    const openCloseDrawer = (targetSession = activeSession) => {
        const chosen = targetSession || activeSession;
        if (!chosen) return;
        setActiveSession(chosen);
        setClosingBalance(String(chosen.expected_cash ?? 0));
        setCloseNotes('');
        setUseDenomCalc(false);
        setDenoms({ 500: '', 200: '', 100: '', 50: '', 20: '', 10: '', 5: '' });
        setIsCloseModal(true);
    };

    const handleCloseSession = async (e) => {
        e.preventDefault();
        if (!activeSession) return;
        setClosingBusy(true);
        try {
            const res = await api.patch(`/cash-sessions/${activeSession.id}/close`, {
                closing_balance: parseFloat(closingBalance) || 0,
                notes: closeNotes.trim() || null,
            });
            setIsCloseModal(false);
            setZReportSession(res.data);
            await fetchSessions();
        } catch (err) {
            alert(err.response?.data?.detail || 'Could not close cash session');
        } finally {
            setClosingBusy(false);
        }
    };

    const expectedCash = Number(activeSession?.expected_cash || 0);
    const countedCash = parseFloat(closingBalance || 0) || 0;
    const liveVariance = expectedCash - countedCash; // positive = short, negative = excess

    return (
        <div className="h-full overflow-y-auto bg-gray-50 p-6 space-y-6">
            {/* Header */}
            <div className="flex flex-wrap justify-between items-end gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800 tracking-tight flex items-center gap-2">
                        <Vault className="text-orange-600" size={24} /> POS Cash Register &amp; Shifts
                    </h1>
                    <p className="text-sm text-gray-500 mt-1">
                        Track opening cash, live Cash/UPI/Udhaar shift totals, denomination counts &amp; Z-Reports
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => {
                            const nextNum = openSessions.length + 1;
                            setRegisterName(`Register ${nextNum}`);
                            setIsOpenModal(true);
                        }}
                        className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-sm flex items-center gap-2 shadow"
                    >
                        <PlayCircle size={17} /> Open Register Shift
                    </button>
                    {activeSession && (
                        <button
                            onClick={() => openCloseDrawer(activeSession)}
                            className="px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-lg font-bold text-sm flex items-center gap-2 shadow"
                        >
                            <StopCircle size={17} /> Close Shift
                        </button>
                    )}
                    <button
                        onClick={fetchSessions}
                        className="p-2.5 bg-white border border-gray-200 rounded-lg text-gray-600 hover:bg-gray-100 shadow-sm"
                        title="Refresh"
                    >
                        <RefreshCw size={18} />
                    </button>
                </div>
            </div>

            {/* Active Session Banner */}
            {loading ? (
                <div className="bg-white rounded-xl border p-10 text-center text-gray-400">Loading cash register...</div>
            ) : activeSession ? (
                <div className="bg-gradient-to-r from-emerald-600 to-teal-700 text-white rounded-2xl p-6 shadow-lg space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-xs font-bold uppercase tracking-wider">
                                ● {activeSession.register_name || 'Register 1'} • Shift #{activeSession.id} Open
                            </span>
                            <p className="text-xs text-emerald-100 mt-1">
                                Opened at: {new Date(activeSession.opened_at).toLocaleString('en-IN')}
                                {openSessions.length > 1 && ` • ${openSessions.length} Registers Open`}
                            </p>
                        </div>
                        <button
                            onClick={() => openCloseDrawer(activeSession)}
                            className="px-4 py-2 bg-white text-emerald-800 hover:bg-emerald-50 rounded-lg text-xs font-black shadow"
                        >
                            Close Shift &amp; Print Z-Report
                        </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                        <div className="bg-white/10 rounded-xl p-3.5">
                            <p className="text-[11px] text-emerald-100 uppercase font-bold">Opening Float</p>
                            <p className="text-xl font-black mt-0.5">₹{Number(activeSession.opening_balance || 0).toFixed(2)}</p>
                        </div>
                        <div className="bg-white/10 rounded-xl p-3.5">
                            <p className="text-[11px] text-emerald-100 uppercase font-bold">Cash Sales</p>
                            <p className="text-xl font-black mt-0.5">₹{Number(activeSession.cash_sales_total || 0).toFixed(2)}</p>
                        </div>
                        <div className="bg-white/10 rounded-xl p-3.5">
                            <p className="text-[11px] text-emerald-100 uppercase font-bold">UPI / Card Sales</p>
                            <p className="text-xl font-black mt-0.5">₹{Number(activeSession.upi_sales_total || 0).toFixed(2)}</p>
                        </div>
                        <div className="bg-white/10 rounded-xl p-3.5">
                            <p className="text-[11px] text-emerald-100 uppercase font-bold">Udhaar Credit</p>
                            <p className="text-xl font-black mt-0.5">₹{Number(activeSession.udhaar_total || 0).toFixed(2)}</p>
                        </div>
                        <div className="bg-white/20 border border-white/30 rounded-xl p-3.5">
                            <p className="text-[11px] text-white uppercase font-bold">Expected in Drawer</p>
                            <p className="text-2xl font-black mt-0.5">₹{expectedCash.toFixed(2)}</p>
                        </div>
                    </div>
                </div>
            ) : (
                <div className="bg-white border-2 border-dashed border-orange-200 rounded-2xl p-8 text-center space-y-3">
                    <div className="w-12 h-12 bg-orange-100 text-orange-600 rounded-full flex items-center justify-center mx-auto">
                        <Banknote size={24} />
                    </div>
                    <h2 className="text-lg font-bold text-gray-800">No Active Cash Shift</h2>
                    <p className="text-sm text-gray-500 max-w-md mx-auto">
                        Open your counter register with today&apos;s starting cash float so ChhotaShop automatically reconciles your drawer at closing time.
                    </p>
                    <button
                        onClick={() => setIsOpenModal(true)}
                        className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-sm shadow"
                    >
                        Open Cash Register Now
                    </button>
                </div>
            )}

            {/* Open Registers Summary Strip (when >1 register open) */}
            {openSessions.length > 1 && (
                <div className="bg-white rounded-xl border border-emerald-200 p-4 flex flex-wrap gap-2 items-center justify-between">
                    <span className="text-xs font-extrabold uppercase text-emerald-800">
                        Active Concurrent Registers ({openSessions.length})
                    </span>
                    <div className="flex flex-wrap gap-2">
                        {openSessions.map((os) => (
                            <div key={os.id} className="inline-flex items-center gap-2 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5 text-xs">
                                <span className="font-bold text-emerald-900">{os.register_name || `Register #${os.id}`}</span>
                                <span className="text-emerald-700">₹{Number(os.opening_balance || 0).toFixed(0)}</span>
                                <button
                                    type="button"
                                    onClick={() => openCloseDrawer(os)}
                                    className="text-red-600 font-bold hover:underline ml-1"
                                >
                                    Close
                                </button>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Shift History Table */}
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="p-4 border-b bg-gray-50 flex justify-between items-center">
                    <h3 className="font-bold text-gray-800">Shift History ({sessions.length})</h3>
                </div>
                {sessions.length === 0 ? (
                    <div className="p-8 text-center text-gray-400 text-sm italic">No register shifts recorded yet.</div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                            <thead className="bg-gray-50 border-b text-xs font-bold text-gray-500 uppercase">
                                <tr>
                                    <th className="p-3.5">Shift #</th>
                                    <th className="p-3.5">Opened / Closed</th>
                                    <th className="p-3.5 text-right">Opening</th>
                                    <th className="p-3.5 text-right">Cash Sales</th>
                                    <th className="p-3.5 text-right">UPI / Card</th>
                                    <th className="p-3.5 text-right">Udhaar</th>
                                    <th className="p-3.5 text-right">Expected</th>
                                    <th className="p-3.5 text-right">Closing</th>
                                    <th className="p-3.5 text-right">Variance</th>
                                    <th className="p-3.5 text-right">Z-Report</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {sessions.map((s) => {
                                    const diff = Number(s.difference || 0);
                                    const isClosed = s.status === 'Closed';
                                    return (
                                        <tr key={s.id} className="hover:bg-gray-50">
                                            <td className="p-3.5 font-bold">
                                                #{s.id}
                                                <span className="ml-1.5 px-2 py-0.5 rounded bg-orange-50 text-orange-700 text-[10px] font-bold">
                                                    {s.register_name || 'Register 1'}
                                                </span>
                                                <span
                                                    className={`ml-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                                        isClosed
                                                            ? 'bg-gray-100 text-gray-600'
                                                            : 'bg-emerald-100 text-emerald-700'
                                                    }`}
                                                >
                                                    {s.status}
                                                </span>
                                            </td>
                                            <td className="p-3.5 text-xs text-gray-600">
                                                <div>In: {new Date(s.opened_at).toLocaleString('en-IN')}</div>
                                                {s.closed_at && (
                                                    <div className="text-gray-400">
                                                        Out: {new Date(s.closed_at).toLocaleString('en-IN')}
                                                    </div>
                                                )}
                                                {s.notes && <div className="text-indigo-600 italic mt-0.5">{s.notes}</div>}
                                            </td>
                                            <td className="p-3.5 text-right">₹{Number(s.opening_balance || 0).toFixed(2)}</td>
                                            <td className="p-3.5 text-right font-semibold">₹{Number(s.cash_sales_total || 0).toFixed(2)}</td>
                                            <td className="p-3.5 text-right">₹{Number(s.upi_sales_total || 0).toFixed(2)}</td>
                                            <td className="p-3.5 text-right">₹{Number(s.udhaar_total || 0).toFixed(2)}</td>
                                            <td className="p-3.5 text-right font-bold">₹{Number(s.expected_cash || 0).toFixed(2)}</td>
                                            <td className="p-3.5 text-right font-bold">
                                                {s.closing_balance !== null && s.closing_balance !== undefined
                                                    ? `₹${Number(s.closing_balance).toFixed(2)}`
                                                    : '-'}
                                            </td>
                                            <td className="p-3.5 text-right">
                                                {!isClosed ? (
                                                    <span className="text-xs text-gray-400">Active</span>
                                                ) : Math.abs(diff) < 0.01 ? (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700">
                                                        <CheckCircle2 size={12} /> Matched
                                                    </span>
                                                ) : diff > 0 ? (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-red-50 text-red-700">
                                                        <AlertTriangle size={12} /> Short ₹{diff.toFixed(2)}
                                                    </span>
                                                ) : (
                                                    <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-700">
                                                        Excess ₹{Math.abs(diff).toFixed(2)}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="p-3.5 text-right">
                                                <button
                                                    onClick={() => setZReportSession(s)}
                                                    className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-md text-xs font-bold inline-flex items-center gap-1"
                                                >
                                                    <Printer size={13} /> Z-Report
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Open Register Modal */}
            {isOpenModal && (
                <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden">
                        <div className="p-5 border-b bg-emerald-50 flex justify-between items-center">
                            <h2 className="text-lg font-bold text-gray-800">Open Cash Register</h2>
                            <button onClick={() => setIsOpenModal(false)}><X size={18} /></button>
                        </div>
                        <form onSubmit={handleOpenSession} className="p-5 space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">
                                    Register / Counter Name
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={registerName}
                                    onChange={(e) => setRegisterName(e.target.value)}
                                    placeholder="e.g. Register 1, Counter 2"
                                    className="w-full border border-gray-200 rounded-lg px-3.5 py-2 text-sm font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">
                                    Opening Cash Float in Drawer (₹)
                                </label>
                                <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    required
                                    autoFocus
                                    value={openingBalance}
                                    onChange={(e) => setOpeningBalance(e.target.value)}
                                    className="w-full border-2 border-emerald-200 rounded-lg px-3.5 py-2.5 text-xl font-black outline-none focus:ring-2 focus:ring-emerald-500"
                                />
                            </div>
                            <div className="flex justify-end gap-2">
                                <button type="button" onClick={() => setIsOpenModal(false)} className="px-4 py-2 border rounded-lg text-sm font-bold text-gray-600">
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={openingBusy}
                                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-bold shadow"
                                >
                                    {openingBusy ? 'Opening...' : 'Start Shift'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Close Register Modal with Denomination Calculator */}
            {isCloseModal && activeSession && (
                <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden">
                        <div className="p-5 border-b bg-red-50 flex justify-between items-center shrink-0">
                            <h2 className="text-lg font-bold text-gray-800">Close Shift #{activeSession.id}</h2>
                            <button onClick={() => setIsCloseModal(false)}><X size={18} /></button>
                        </div>
                        <form onSubmit={handleCloseSession} className="p-5 space-y-4 overflow-y-auto">
                            <div className="bg-gray-50 border rounded-xl p-3.5 space-y-1 text-xs">
                                <div className="flex justify-between">
                                    <span className="text-gray-500">Opening Balance + Cash Sales</span>
                                    <span className="font-bold">
                                        ₹{Number(activeSession.opening_balance || 0).toFixed(2)} + ₹
                                        {Number(activeSession.cash_sales_total || 0).toFixed(2)}
                                    </span>
                                </div>
                                <div className="flex justify-between text-sm font-black text-gray-900 pt-1 border-t">
                                    <span>Expected Cash in Drawer</span>
                                    <span>₹{expectedCash.toFixed(2)}</span>
                                </div>
                            </div>

                            <label className="flex items-center gap-2 text-xs font-bold text-indigo-700 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={useDenomCalc}
                                    onChange={(e) => setUseDenomCalc(e.target.checked)}
                                    className="accent-indigo-600"
                                />
                                Count using Indian Note Denominations (₹500 / ₹200 / ₹100...)
                            </label>

                            {useDenomCalc && (
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 bg-indigo-50/60 p-3 rounded-xl border border-indigo-100">
                                    {DENOMINATIONS.map((d) => (
                                        <div key={d.value} className="flex items-center gap-1.5 text-xs">
                                            <span className="font-bold text-gray-700 w-16">{d.label} ×</span>
                                            <input
                                                type="number"
                                                min="0"
                                                value={denoms[d.value]}
                                                onChange={(e) => setDenoms({ ...denoms, [d.value]: e.target.value })}
                                                placeholder="0"
                                                className="w-full border bg-white rounded px-2 py-1 font-bold text-right"
                                            />
                                        </div>
                                    ))}
                                </div>
                            )}

                            <div>
                                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">
                                    Actual Counted Cash (₹) *
                                </label>
                                <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    required
                                    value={closingBalance}
                                    onChange={(e) => {
                                        setUseDenomCalc(false);
                                        setClosingBalance(e.target.value);
                                    }}
                                    className="w-full border-2 border-gray-300 rounded-lg px-3.5 py-2.5 text-xl font-black outline-none focus:ring-2 focus:ring-red-500"
                                />
                                <p
                                    className={`text-xs font-bold mt-1 ${
                                        Math.abs(liveVariance) < 0.01
                                            ? 'text-emerald-700'
                                            : liveVariance > 0
                                            ? 'text-red-600'
                                            : 'text-blue-700'
                                    }`}
                                >
                                    {Math.abs(liveVariance) < 0.01
                                        ? '✓ Drawer Matched Exactly'
                                        : liveVariance > 0
                                        ? `⚠ Cash Short by ₹${liveVariance.toFixed(2)}`
                                        : `+ Cash Excess by ₹${Math.abs(liveVariance).toFixed(2)}`}
                                </p>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Shift Notes</label>
                                <input
                                    type="text"
                                    value={closeNotes}
                                    onChange={(e) => setCloseNotes(e.target.value)}
                                    placeholder="Optional handover remarks..."
                                    className="w-full border rounded-lg px-3 py-2 text-sm"
                                />
                            </div>

                            <div className="flex justify-end gap-2 pt-2">
                                <button type="button" onClick={() => setIsCloseModal(false)} className="px-4 py-2 border rounded-lg text-sm font-bold text-gray-600">
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={closingBusy}
                                    className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-bold shadow"
                                >
                                    {closingBusy ? 'Closing...' : 'Close Shift & Generate Z-Report'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Printable Z-Report Modal */}
            {zReportSession && (
                <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 print:static print:bg-white print:p-0">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden print:shadow-none print:rounded-none">
                        <div className="p-4 border-b flex justify-between items-center bg-gray-50 print:hidden">
                            <h3 className="font-bold text-gray-800">Shift Z-Report</h3>
                            <button onClick={() => setZReportSession(null)}><X size={18} /></button>
                        </div>
                        <div className="p-6 font-mono text-xs text-gray-900 space-y-2">
                            <div className="text-center border-b border-dashed border-gray-400 pb-2">
                                <h2 className="font-black text-base uppercase">{shopProfile?.name || 'CHHOTASHOP'}</h2>
                                <p className="font-bold">CASH REGISTER Z-REPORT</p>
                                <p>Shift #{zReportSession.id} • {zReportSession.status}</p>
                            </div>
                            <div className="space-y-1 border-b border-dashed border-gray-400 pb-2">
                                <div className="flex justify-between">
                                    <span>Opened</span>
                                    <span>{new Date(zReportSession.opened_at).toLocaleString('en-IN')}</span>
                                </div>
                                {zReportSession.closed_at && (
                                    <div className="flex justify-between">
                                        <span>Closed</span>
                                        <span>{new Date(zReportSession.closed_at).toLocaleString('en-IN')}</span>
                                    </div>
                                )}
                            </div>
                            <div className="space-y-1 border-b border-dashed border-gray-400 pb-2">
                                <div className="flex justify-between"><span>Opening Cash</span><span>₹{Number(zReportSession.opening_balance || 0).toFixed(2)}</span></div>
                                <div className="flex justify-between"><span>Cash Sales</span><span>₹{Number(zReportSession.cash_sales_total || 0).toFixed(2)}</span></div>
                                <div className="flex justify-between"><span>UPI / Card Sales</span><span>₹{Number(zReportSession.upi_sales_total || 0).toFixed(2)}</span></div>
                                <div className="flex justify-between"><span>Udhaar Sales</span><span>₹{Number(zReportSession.udhaar_total || 0).toFixed(2)}</span></div>
                            </div>
                            <div className="space-y-1 font-bold">
                                <div className="flex justify-between"><span>Expected Drawer</span><span>₹{Number(zReportSession.expected_cash || 0).toFixed(2)}</span></div>
                                <div className="flex justify-between">
                                    <span>Counted Closing</span>
                                    <span>
                                        {zReportSession.closing_balance !== null && zReportSession.closing_balance !== undefined
                                            ? `₹${Number(zReportSession.closing_balance).toFixed(2)}`
                                            : '-'}
                                    </span>
                                </div>
                                <div className="flex justify-between">
                                    <span>Difference</span>
                                    <span>₹{Number(zReportSession.difference || 0).toFixed(2)}</span>
                                </div>
                            </div>
                            {zReportSession.notes && (
                                <p className="pt-2 border-t border-dashed border-gray-400">Note: {zReportSession.notes}</p>
                            )}
                        </div>
                        <div className="p-4 border-t bg-gray-50 flex gap-2 print:hidden">
                            <button onClick={() => setZReportSession(null)} className="flex-1 py-2 border rounded-lg text-xs font-bold text-gray-700">
                                Close
                            </button>
                            <button
                                onClick={() => window.print()}
                                className="flex-1 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1"
                            >
                                <Printer size={14} /> Print Z-Report
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default CashSessions;
