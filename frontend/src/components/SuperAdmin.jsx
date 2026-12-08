import React, { useState, useEffect, useCallback } from 'react';
import {
    ShieldAlert, Users, Crown, Clock, TrendingUp, Download,
    Phone, MessageCircle, Search, CalendarPlus, CheckCircle2, X, Store,
    Mail, Server, Database, FileText,
} from 'lucide-react';
import api from '../services/api';

const FILTERS = [
    { id: 'all', label: 'All Shops' },
    { id: 'reminders_due', label: 'Reminders Due (3d/1d/Exp)' },
    { id: 'followup_due', label: 'Follow-Up Calls' },
    { id: 'expiring', label: 'Expiring ≤ 3d' },
    { id: 'expired', label: 'Expired Leads' },
    { id: 'trialing', label: 'In Trial' },
    { id: 'active', label: 'Paid Active' },
];

const LEAD_STATUS_OPTIONS = [
    { value: 'new', label: 'New Signup' },
    { value: 'called', label: 'Called' },
    { value: 'demo_scheduled', label: 'Demo Scheduled' },
    { value: 'price_objection', label: 'Price Objection' },
    { value: 'feature_missing', label: 'Feature Missing' },
    { value: 'not_interested', label: 'Not Interested' },
    { value: 'converted', label: 'Converted Paid' },
];

export default function SuperAdmin() {
    const [overview, setOverview] = useState(null);
    const [systemHealth, setSystemHealth] = useState(null);
    const [shops, setShops] = useState([]);
    const [remindingId, setRemindingId] = useState(null);
    const [statusFilter, setStatusFilter] = useState('all');
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    // Extend / Grant Modal state
    const [extendTarget, setExtendTarget] = useState(null);
    const [extendDays, setExtendDays] = useState('14');
    const [extendPlan, setExtendPlan] = useState('');
    const [extendNote, setExtendNote] = useState('');
    const [savingExtend, setSavingExtend] = useState(false);

    // Follow-Up CRM Modal ("Kyu Nahi Kharida")
    const [crmTarget, setCrmTarget] = useState(null);
    const [crmStatus, setCrmStatus] = useState('called');
    const [crmReason, setCrmReason] = useState('');
    const [crmNextDate, setCrmNextDate] = useState('');
    const [savingCrm, setSavingCrm] = useState(false);

    const loadData = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [ovRes, shRes, hlRes] = await Promise.allSettled([
                api.get('/super-admin/overview'),
                api.get('/super-admin/shops', { params: { status: statusFilter, search } }),
                api.get('/super-admin/system-health'),
            ]);
            if (ovRes.status === 'fulfilled') setOverview(ovRes.value.data);
            if (shRes.status === 'fulfilled') setShops(shRes.value.data || []);
            if (hlRes.status === 'fulfilled') setSystemHealth(hlRes.value.data);
            if (ovRes.status === 'rejected' && shRes.status === 'rejected') {
                setError(ovRes.reason?.response?.data?.detail || 'Super-Admin access denied or failed to load.');
            }
        } catch (err) {
            setError(err.response?.data?.detail || 'Super-Admin access denied or failed to load.');
        } finally {
            setLoading(false);
        }
    }, [statusFilter, search]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const handleExportCsv = async () => {
        try {
            const res = await api.get('/super-admin/leads.csv', { responseType: 'blob' });
            const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `chhotashop-leads-${new Date().toISOString().split('T')[0]}.csv`);
            document.body.appendChild(link);
            link.click();
            link.parentNode.removeChild(link);
        } catch (err) {
            alert(err.response?.data?.detail || 'CSV export failed');
        }
    };

    const handleExtendSubmit = async (e) => {
        e.preventDefault();
        if (!extendTarget) return;
        setSavingExtend(true);
        try {
            await api.post(`/super-admin/shops/${extendTarget.id}/extend`, {
                days: parseInt(extendDays, 10) || 14,
                plan_type: extendPlan || null,
                note: extendNote.trim() || null,
            });
            setExtendTarget(null);
            await loadData();
        } catch (err) {
            alert(err.response?.data?.detail || 'Failed to update subscription');
        } finally {
            setSavingExtend(false);
        }
    };

    const handleSendReminder = async (shop) => {
        setRemindingId(shop.id);
        try {
            const res = await api.post(`/super-admin/shops/${shop.id}/send-reminder`);
            if (res.data?.sent) {
                alert(`Expiry reminder email sent to ${res.data.email || shop.name}!`);
            } else {
                alert(
                    `Logged reminder for ${shop.owner_email || shop.name} (SMTP status: ${res.data?.reason || 'not configured'}). You can message them directly via WhatsApp/Call buttons.`
                );
            }
        } catch (err) {
            alert(err.response?.data?.detail || 'Reminder failed');
        } finally {
            setRemindingId(null);
        }
    };

    const handleCrmSubmit = async (e) => {
        e.preventDefault();
        if (!crmTarget) return;
        setSavingCrm(true);
        try {
            await api.patch(`/super-admin/shops/${crmTarget.id}/lead`, {
                lead_status: crmStatus,
                followup_reason: crmReason.trim() || null,
                next_followup_date: crmNextDate || null,
                mark_contacted: true,
            });
            setCrmTarget(null);
            await loadData();
        } catch (err) {
            alert(err.response?.data?.detail || 'Failed to save follow-up note');
        } finally {
            setSavingCrm(false);
        }
    };

    const formatWaLink = (shop) => {
        const digits = String(shop.phone || '').replace(/\D/g, '');
        if (!digits) return null;
        const num = digits.length === 10 ? `91${digits}` : digits;
        let text = `Namaste! Main Ikkish ChhotaShop POS (pos.ikkish.in) se bol raha hu. Aapki dukan "${shop.name}" ke setup ya plan me koi help chahiye ho to batayein.`;
        if (shop.reminder_stage_due === 'expired') {
            text = `Namaste! Aapki "${shop.name}" ka ChhotaShop free trial expire ho gaya hai. Kya aapko plan upgrade ya setup me koi dikkat aa rahi hai? Humein batayein taaki hum help kar sakein (pos.ikkish.in/business?tab=subscription).`;
        } else if (shop.reminder_stage_due === '1d') {
            text = `Reminder: Aapki "${shop.name}" ka ChhotaShop free trial aakhri 1 din me khatam hone wala hai! Bina rukawat billing chalu rakhne ke liye aaj hi upgrade karein: https://pos.ikkish.in/business?tab=subscription`;
        } else if (shop.reminder_stage_due === '3d') {
            text = `Reminder: Aapki "${shop.name}" ke ChhotaShop trial me sirf ${shop.days_remaining} din bache hain. Standard Plan ₹249/mo se shuru hota hai — koi sawal ho to reply karein.`;
        }
        return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
    };

    return (
        <div className="h-full overflow-y-auto bg-slate-50 p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-orange-100 text-orange-700 mb-1">
                        <ShieldAlert size={13} /> Founder Control Center
                    </div>
                    <h1 className="text-2xl font-black text-slate-900 tracking-tight">
                        ChhotaShop SaaS Platform Overview &amp; Leads
                    </h1>
                    <p className="text-xs text-slate-500 mt-0.5">
                        Track every signed-up store, MRR/revenue, follow-up phone numbers, legal audit consent, and trial extensions.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={handleExportCsv}
                    className="px-4 py-2.5 bg-slate-900 hover:bg-black text-white rounded-xl font-bold text-xs inline-flex items-center gap-2 shadow-sm transition"
                >
                    <Download size={15} /> Export Leads CSV
                </button>
            </div>

            {error && (
                <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm font-bold">
                    {error}
                </div>
            )}

            {/* System, Webhook & Backup Health Bar */}
            {systemHealth && (
                <div className="bg-white px-4 py-3 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
                    <div className="flex items-center gap-2 font-bold text-slate-700">
                        <Database size={14} className="text-emerald-600" />
                        DB Integrity:{' '}
                        <span className={systemHealth.db_integrity === 'ok' ? 'text-emerald-700 uppercase' : 'text-red-600 uppercase'}>
                            {systemHealth.db_integrity}
                        </span>
                    </div>
                    <div className="flex items-center gap-2 font-bold text-slate-700">
                        <Server size={14} className="text-blue-600" />
                        Backups ({systemHealth.backup_count}):{' '}
                        <span className="text-slate-900">
                            {systemHealth.latest_backup
                                ? `${systemHealth.latest_backup.filename} (${systemHealth.latest_backup.size_kb} KB)`
                                : 'Local / Not Mounted'}
                        </span>
                    </div>
                    <div className="flex items-center gap-2 font-bold text-slate-700">
                        <CheckCircle2
                            size={14}
                            className={systemHealth.razorpay_webhook_configured ? 'text-emerald-600' : 'text-amber-500'}
                        />
                        Razorpay Webhook:{' '}
                        <span className={systemHealth.razorpay_webhook_configured ? 'text-emerald-700' : 'text-amber-600'}>
                            {systemHealth.razorpay_webhook_configured ? 'Configured' : 'Missing Secret'}
                        </span>
                    </div>
                    <div className="flex items-center gap-2 font-bold text-slate-700">
                        <Mail size={14} className={systemHealth.smtp_configured ? 'text-emerald-600' : 'text-slate-400'} />
                        Email SMTP:{' '}
                        <span className={systemHealth.smtp_configured ? 'text-emerald-700' : 'text-slate-500'}>
                            {systemHealth.smtp_configured ? 'Ready' : 'Optional (Set SMTP_* in .env)'}
                        </span>
                    </div>
                </div>
            )}

            {/* KPI Cards */}
            {overview && (
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
                    <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
                        <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase">
                            <span>Total Shops</span>
                            <Store size={16} className="text-slate-400" />
                        </div>
                        <p className="text-2xl font-black text-slate-900 mt-1">{overview.total_shops}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">{overview.total_bills_platform} bills platform-wide</p>
                    </div>
                    <div className="bg-white p-4 rounded-2xl border border-emerald-200 shadow-xs">
                        <div className="flex items-center justify-between text-xs font-bold text-emerald-700 uppercase">
                            <span>Paid Active</span>
                            <Crown size={16} className="text-emerald-600" />
                        </div>
                        <p className="text-2xl font-black text-emerald-700 mt-1">{overview.paid_subscribers}</p>
                        <p className="text-[11px] text-emerald-600 mt-0.5">Active subscriptions</p>
                    </div>
                    <div className="bg-white p-4 rounded-2xl border border-blue-200 shadow-xs">
                        <div className="flex items-center justify-between text-xs font-bold text-blue-700 uppercase">
                            <span>Active Trials</span>
                            <Users size={16} className="text-blue-600" />
                        </div>
                        <p className="text-2xl font-black text-blue-700 mt-1">{overview.active_trials}</p>
                        <p className="text-[11px] text-amber-600 font-semibold mt-0.5">
                            {overview.expiring_soon_3d} expiring in ≤ 3 days
                        </p>
                    </div>
                    <div className="bg-white p-4 rounded-2xl border border-red-200 shadow-xs">
                        <div className="flex items-center justify-between text-xs font-bold text-red-700 uppercase">
                            <span>Expired Leads</span>
                            <Clock size={16} className="text-red-500" />
                        </div>
                        <p className="text-2xl font-black text-red-700 mt-1">{overview.expired_leads}</p>
                        <p className="text-[11px] text-red-500 mt-0.5">Ready for follow-up call</p>
                    </div>
                    <div className="bg-[#090F1E] text-white p-4 rounded-2xl shadow-md">
                        <div className="flex items-center justify-between text-xs font-bold text-amber-300 uppercase">
                            <span>Platform Revenue</span>
                            <TrendingUp size={16} className="text-amber-300" />
                        </div>
                        <p className="text-2xl font-black mt-1">
                            ₹{Number(overview.total_revenue_inr || 0).toLocaleString('en-IN')}
                        </p>
                        <p className="text-[11px] text-slate-300 mt-0.5">Verified Razorpay collections</p>
                    </div>
                </div>
            )}

            {/* Filters & Search */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                    {FILTERS.map((f) => (
                        <button
                            key={f.id}
                            type="button"
                            onClick={() => setStatusFilter(f.id)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                                statusFilter === f.id
                                    ? 'bg-orange-600 text-white shadow-xs'
                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                        >
                            {f.label}
                        </button>
                    ))}
                </div>
                <div className="relative w-full sm:w-72">
                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search shop name, email, phone..."
                        className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:ring-2 focus:ring-orange-500 outline-none"
                    />
                </div>
            </div>

            {/* Tenant Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                {loading ? (
                    <div className="p-10 text-center text-sm text-slate-400">Loading platform tenants...</div>
                ) : shops.length === 0 ? (
                    <div className="p-10 text-center text-sm text-slate-400">No shops match the current filter.</div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left">
                            <thead className="bg-slate-50 border-b text-[11px] font-bold uppercase text-slate-500">
                                <tr>
                                    <th className="p-3.5">Shop &amp; Owner</th>
                                    <th className="p-3.5">Industry</th>
                                    <th className="p-3.5">Plan &amp; Status</th>
                                    <th className="p-3.5 text-center">Usage</th>
                                    <th className="p-3.5 text-right">Paid</th>
                                    <th className="p-3.5 text-center">Legal</th>
                                    <th className="p-3.5 text-right">Follow-Up Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {shops.map((s) => {
                                    const waUrl = formatWaLink(s);
                                    const statusBadge =
                                        s.effective_status === 'active'
                                            ? 'bg-emerald-100 text-emerald-800'
                                            : s.effective_status === 'trialing'
                                            ? 'bg-blue-100 text-blue-800'
                                            : 'bg-red-100 text-red-700';
                                    return (
                                        <tr key={s.id} className="hover:bg-slate-50/70">
                                            <td className="p-3.5">
                                                <p className="font-extrabold text-slate-900">
                                                    #{s.id} {s.name}
                                                </p>
                                                <p className="text-slate-500">{s.owner_email || '—'}</p>
                                                {s.phone && (
                                                    <p className="text-orange-700 font-bold mt-0.5 flex items-center gap-1.5">
                                                        <span>{s.phone}</span>
                                                        {s.phone_verified_at && (
                                                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[9px] font-extrabold uppercase">
                                                                SMS Verified
                                                            </span>
                                                        )}
                                                    </p>
                                                )}
                                                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold uppercase">
                                                        {(s.lead_status || 'new').replace('_', ' ')}
                                                    </span>
                                                    {s.next_followup_at && (
                                                        <span className="text-[10px] text-indigo-600 font-semibold">
                                                            Next: {s.next_followup_at}
                                                        </span>
                                                    )}
                                                </div>
                                                {s.followup_reason && (
                                                    <p className="text-[11px] text-amber-800 bg-amber-50 px-2 py-1 rounded mt-1 border border-amber-200 max-w-xs">
                                                        Note: {s.followup_reason}
                                                    </p>
                                                )}
                                            </td>
                                            <td className="p-3.5 capitalize font-semibold text-slate-700">
                                                {(s.business_type || 'retail').replace('_', ' ')}
                                            </td>
                                            <td className="p-3.5">
                                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${statusBadge}`}>
                                                    {s.effective_status} ({s.days_remaining}d)
                                                </span>
                                                <p className="text-[11px] text-slate-500 font-semibold mt-1 uppercase">
                                                    {s.plan_type}
                                                </p>
                                            </td>
                                            <td className="p-3.5 text-center text-slate-600">
                                                <div>{s.active_users} users</div>
                                                <div className="text-[10px] text-slate-400">{s.total_sales_count} bills</div>
                                            </td>
                                            <td className="p-3.5 text-right font-black text-slate-900">
                                                ₹{Number(s.total_paid_inr || 0).toLocaleString('en-IN')}
                                            </td>
                                            <td className="p-3.5 text-center">
                                                {s.terms_accepted_at ? (
                                                    <span
                                                        className="inline-flex items-center gap-1 text-emerald-700 font-bold"
                                                        title={`Accepted ${s.terms_accepted_at}`}
                                                    >
                                                        <CheckCircle2 size={13} /> v{s.terms_version || '2026-12'}
                                                    </span>
                                                ) : (
                                                    <span className="text-slate-400">—</span>
                                                )}
                                            </td>
                                            <td className="p-3.5 text-right">
                                                <div className="inline-flex items-center gap-1.5">
                                                    {s.phone && (
                                                        <a
                                                            href={`tel:${s.phone}`}
                                                            className="p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
                                                            title="Call Store Owner"
                                                        >
                                                            <Phone size={13} />
                                                        </a>
                                                    )}
                                                    {waUrl && (
                                                        <a
                                                            href={waUrl}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="p-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                                            title="WhatsApp Follow-up"
                                                        >
                                                            <MessageCircle size={13} />
                                                        </a>
                                                    )}
                                                    <button
                                                        type="button"
                                                        onClick={() => handleSendReminder(s)}
                                                        disabled={remindingId === s.id}
                                                        className="p-1.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 disabled:opacity-50"
                                                        title="Send Expiry Email Reminder / Log Follow-Up"
                                                    >
                                                        <Mail size={13} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setCrmTarget(s);
                                                            setCrmStatus(s.lead_status || 'called');
                                                            setCrmReason(s.followup_reason || '');
                                                            setCrmNextDate(s.next_followup_at || '');
                                                        }}
                                                        className="px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold inline-flex items-center gap-1 border border-slate-200"
                                                        title="Log Call / Why Not Bought Reason"
                                                    >
                                                        <FileText size={12} /> CRM
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setExtendTarget(s);
                                                            setExtendDays('14');
                                                            setExtendPlan('');
                                                            setExtendNote('');
                                                        }}
                                                        className="px-2.5 py-1.5 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-700 font-bold inline-flex items-center gap-1 border border-orange-200"
                                                    >
                                                        <CalendarPlus size={12} /> +Extend
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Extend / Grant Plan Modal */}
            {extendTarget && (
                <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
                        <div className="p-4 border-b bg-orange-50 flex items-center justify-between">
                            <h3 className="font-bold text-slate-900">
                                Extend / Grant Plan — {extendTarget.name}
                            </h3>
                            <button type="button" onClick={() => setExtendTarget(null)}>
                                <X size={18} />
                            </button>
                        </div>
                        <form onSubmit={handleExtendSubmit} className="p-5 space-y-3.5 text-sm">
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">
                                    Days to Extend (1–365) *
                                </label>
                                <input
                                    type="number"
                                    min="1"
                                    max="365"
                                    required
                                    value={extendDays}
                                    onChange={(e) => setExtendDays(e.target.value)}
                                    className="w-full border border-slate-200 rounded-lg px-3 py-2 font-bold"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">
                                    Override Plan Tier (Optional)
                                </label>
                                <select
                                    value={extendPlan}
                                    onChange={(e) => setExtendPlan(e.target.value)}
                                    className="w-full border border-slate-200 rounded-lg px-3 py-2 bg-white"
                                >
                                    <option value="">Keep Current ({extendTarget.plan_type})</option>
                                    <option value="trial">Trial (Full Preview)</option>
                                    <option value="standard_annual">Standard Plan</option>
                                    <option value="professional_annual">Professional Plan</option>
                                    <option value="premium_annual">Premium Plan</option>
                                    <option value="lifetime">Lifetime Partner</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">
                                    Internal Note (Optional)
                                </label>
                                <input
                                    type="text"
                                    value={extendNote}
                                    onChange={(e) => setExtendNote(e.target.value)}
                                    placeholder="e.g. Offline UPI verified / Call follow-up demo"
                                    className="w-full border border-slate-200 rounded-lg px-3 py-2"
                                />
                            </div>
                            <div className="flex justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setExtendTarget(null)}
                                    className="px-4 py-2 border rounded-lg text-xs font-bold text-slate-600"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingExtend}
                                    className="px-5 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-xs font-bold shadow"
                                >
                                    {savingExtend ? 'Saving...' : 'Apply Extension'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Follow-Up CRM Modal ("Kyu Nahi Kharida") */}
            {crmTarget && (
                <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
                        <div className="p-4 border-b bg-slate-50 flex items-center justify-between">
                            <h3 className="font-bold text-slate-900">
                                Follow-Up CRM — {crmTarget.name}
                            </h3>
                            <button type="button" onClick={() => setCrmTarget(null)}>
                                <X size={18} />
                            </button>
                        </div>
                        <form onSubmit={handleCrmSubmit} className="p-5 space-y-3.5 text-sm">
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">
                                    Lead Stage
                                </label>
                                <select
                                    value={crmStatus}
                                    onChange={(e) => setCrmStatus(e.target.value)}
                                    className="w-full border border-slate-200 rounded-lg px-3 py-2 bg-white font-semibold"
                                >
                                    {LEAD_STATUS_OPTIONS.map((opt) => (
                                        <option key={opt.value} value={opt.value}>
                                            {opt.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">
                                    Why Not Bought / Call Notes
                                </label>
                                <textarea
                                    rows="3"
                                    value={crmReason}
                                    onChange={(e) => setCrmReason(e.target.value)}
                                    placeholder="e.g. Wants printer setup demo / Asked for monthly discount"
                                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm resize-none"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">
                                    Next Follow-Up Date (Optional)
                                </label>
                                <input
                                    type="date"
                                    value={crmNextDate}
                                    onChange={(e) => setCrmNextDate(e.target.value)}
                                    className="w-full border border-slate-200 rounded-lg px-3 py-2"
                                />
                            </div>
                            <div className="flex justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setCrmTarget(null)}
                                    className="px-4 py-2 border rounded-lg text-xs font-bold text-slate-600"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingCrm}
                                    className="px-5 py-2 bg-slate-900 hover:bg-black text-white rounded-lg text-xs font-bold shadow"
                                >
                                    {savingCrm ? 'Saving...' : 'Save CRM Note'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
