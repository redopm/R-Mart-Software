import React, { useState, useEffect } from 'react';
import {
    Users, History, Plus, RefreshCw, X, CheckCircle2, Ban,
    KeyRound, Eye, EyeOff, Copy, Wand2, MessageCircle,
} from 'lucide-react';
import api from '../services/api';

const generatePassword = () => `Shop@${Math.floor(1000 + Math.random() * 9000)}`;

const formatRoleLabel = (role) => {
    if (role === 'inventory_manager') return 'Inventory Manager';
    if (role === 'admin') return 'Admin (Owner)';
    return 'Cashier (POS Only)';
};

const StaffAndLogs = () => {
    const [tab, setTab] = useState('staff'); // 'staff' | 'logs'
    const [staff, setStaff] = useState([]);
    const [logs, setLogs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isAddOpen, setIsAddOpen] = useState(false);
    const [form, setForm] = useState({ email: '', display_name: '', role: 'cashier', password: '' });
    const [showAddPassword, setShowAddPassword] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [createdCreds, setCreatedCreds] = useState(null); // { email, password, role, display_name, title }
    const [showCredsPw, setShowCredsPw] = useState(true);
    const [copiedCreds, setCopiedCreds] = useState(false);
    const [resetTarget, setResetTarget] = useState(null); // { member, password, show }
    const [logFilter, setLogFilter] = useState('');

    const fetchData = async () => {
        setLoading(true);
        try {
            const [sRes, lRes] = await Promise.all([
                api.get('/staff/'),
                api.get('/staff/activity-logs'),
            ]);
            setStaff(sRes.data || []);
            setLogs(lRes.data || []);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    const handleInvite = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            const payload = {
                email: form.email.trim(),
                display_name: form.display_name.trim() || undefined,
                role: form.role,
                password: form.password.trim(),
            };
            const res = await api.post('/staff/', payload);
            setIsAddOpen(false);
            setCreatedCreds({
                title: 'Staff Login Created',
                email: res.data?.username || payload.email,
                display_name: res.data?.display_name || payload.display_name || payload.email.split('@')[0],
                role: res.data?.role || payload.role,
                password: payload.password,
            });
            setCopiedCreds(false);
            setShowCredsPw(true);
            setForm({ email: '', display_name: '', role: 'cashier', password: '' });
            fetchData();
        } catch (err) {
            alert(err.response?.data?.detail || 'Failed to add staff');
        } finally {
            setSubmitting(false);
        }
    };

    const handleResetPassword = async (e) => {
        e.preventDefault();
        if (!resetTarget) return;
        setSubmitting(true);
        try {
            const cleanPw = resetTarget.password.trim();
            await api.post(`/staff/${resetTarget.member.id}/set-password`, { password: cleanPw });
            const member = resetTarget.member;
            setResetTarget(null);
            setCreatedCreds({
                title: 'Login Password Updated',
                email: member.username,
                display_name: member.display_name || member.username.split('@')[0],
                role: member.role,
                password: cleanPw,
            });
            setCopiedCreds(false);
            setShowCredsPw(true);
            fetchData();
        } catch (err) {
            alert(err.response?.data?.detail || 'Failed to update password');
        } finally {
            setSubmitting(false);
        }
    };

    const buildCredsText = (creds) => {
        const loginUrl = `${window.location.origin}/login`;
        return `ChhotaShop Staff Login (${formatRoleLabel(creds.role)})\nName: ${creds.display_name}\nLogin URL: ${loginUrl}\nEmail: ${creds.email}\nPassword: ${creds.password}`;
    };

    const handleCopyCreds = async () => {
        if (!createdCreds) return;
        try {
            await navigator.clipboard.writeText(buildCredsText(createdCreds));
            setCopiedCreds(true);
            setTimeout(() => setCopiedCreds(false), 2500);
        } catch {
            alert('Copy failed — please select and copy manually.');
        }
    };

    const handleWhatsAppShare = () => {
        if (!createdCreds) return;
        const text = encodeURIComponent(buildCredsText(createdCreds));
        window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer');
    };

    const toggleActive = async (member) => {
        try {
            await api.patch(`/staff/${member.id}`, { is_active: !member.is_active });
            fetchData();
        } catch (err) {
            alert(err.response?.data?.detail || 'Failed to update staff');
        }
    };

    const changeRole = async (member, nextRole) => {
        if (member.role === nextRole) return;
        try {
            await api.patch(`/staff/${member.id}`, { role: nextRole });
            fetchData();
        } catch (err) {
            alert(err.response?.data?.detail || 'Failed to change role');
        }
    };

    const filteredLogs = logs.filter((l) => {
        const q = logFilter.trim().toLowerCase();
        if (!q) return true;
        return (
            (l.action || '').toLowerCase().includes(q) ||
            (l.user_email || '').toLowerCase().includes(q) ||
            (l.details || '').toLowerCase().includes(q)
        );
    });

    return (
        <div className="h-full flex flex-col bg-gray-50 p-6 overflow-hidden">
            <div className="flex flex-wrap justify-between items-end gap-4 mb-5 shrink-0">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800 tracking-tight">Staff RBAC &amp; Audit Log</h1>
                    <p className="text-sm text-gray-500 mt-1">Manage Counter Cashiers, Inventory Managers &amp; track every bill/stock action</p>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => setIsAddOpen(true)}
                        className="flex items-center gap-2 px-5 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-lg font-bold text-sm shadow"
                    >
                        <Plus size={18} /> Add Cashier / Staff
                    </button>
                    <button onClick={fetchData} className="p-2.5 bg-white border rounded-lg text-gray-600 hover:bg-gray-100">
                        <RefreshCw size={18} />
                    </button>
                </div>
            </div>

            <div className="flex gap-2 border-b border-gray-200 mb-5 shrink-0">
                <button
                    onClick={() => setTab('staff')}
                    className={`px-5 py-2.5 text-sm font-bold border-b-2 flex items-center gap-2 ${
                        tab === 'staff' ? 'border-orange-600 text-orange-600' : 'border-transparent text-gray-500'
                    }`}
                >
                    <Users size={16} /> Staff &amp; Cashiers ({staff.length})
                </button>
                <button
                    onClick={() => setTab('logs')}
                    className={`px-5 py-2.5 text-sm font-bold border-b-2 flex items-center gap-2 ${
                        tab === 'logs' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-500'
                    }`}
                >
                    <History size={16} /> Activity Audit Log ({logs.length})
                </button>
            </div>

            {tab === 'staff' ? (
                <div className="flex-1 bg-white border border-gray-200 rounded-xl overflow-auto shadow-sm">
                    <div className="p-3.5 bg-amber-50 border-b border-amber-100 text-xs text-amber-800 font-medium">
                        <strong>How Staff Login Works (1 Shop, Separate Logins):</strong> Set Email &amp; Password while adding a Cashier or Inventory Manager. Share the credentials — they simply open <code className="bg-amber-100 px-1 rounded">/login</code> (Sign In tab) and start working immediately. Use <b>Reset Password</b> anytime if they forget it.
                    </div>
                    {loading ? (
                        <div className="p-8 text-center text-gray-400">Loading staff...</div>
                    ) : (
                        <table className="w-full text-sm">
                            <thead className="bg-gray-50 border-b text-xs font-bold text-gray-500 uppercase">
                                <tr>
                                    <th className="p-3.5 text-left">Staff Member</th>
                                    <th className="p-3.5 text-left">Email</th>
                                    <th className="p-3.5 text-left">Role</th>
                                    <th className="p-3.5 text-left">Status</th>
                                    <th className="p-3.5 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {staff.map((m) => (
                                    <tr key={m.id} className="hover:bg-gray-50">
                                        <td className="p-3.5 font-bold text-gray-800">{m.display_name || m.username.split('@')[0]}</td>
                                        <td className="p-3.5 text-gray-600">{m.username}</td>
                                        <td className="p-3.5">
                                            <span
                                                className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase ${
                                                    m.role === 'admin'
                                                        ? 'bg-purple-100 text-purple-800'
                                                        : m.role === 'inventory_manager'
                                                        ? 'bg-emerald-100 text-emerald-800'
                                                        : 'bg-blue-100 text-blue-800'
                                                }`}
                                            >
                                                {m.role === 'inventory_manager' ? 'Inventory Manager' : m.role}
                                            </span>
                                        </td>
                                        <td className="p-3.5">
                                            {m.is_active ? (
                                                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
                                                    <CheckCircle2 size={12} /> Active
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1 text-xs font-bold text-red-700 bg-red-50 px-2.5 py-1 rounded-full">
                                                    <Ban size={12} /> Disabled
                                                </span>
                                            )}
                                        </td>
                                        <td className="p-3.5 text-right whitespace-nowrap space-x-2">
                                            <button
                                                type="button"
                                                onClick={() => setResetTarget({ member: m, password: generatePassword(), show: true })}
                                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-lg text-xs font-bold"
                                                title="Set or reset login password"
                                            >
                                                <KeyRound size={12} /> Reset Password
                                            </button>
                                            <select
                                                value={m.role}
                                                onChange={(e) => changeRole(m, e.target.value)}
                                                className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 border border-gray-200 rounded-lg text-xs font-bold text-gray-700"
                                                title="Change staff role"
                                            >
                                                <option value="cashier">Cashier (POS Only)</option>
                                                <option value="inventory_manager">Inventory Manager</option>
                                                <option value="admin">Admin (Owner)</option>
                                            </select>
                                            <button
                                                onClick={() => toggleActive(m)}
                                                className={`px-3 py-1 rounded-lg text-xs font-bold ${
                                                    m.is_active
                                                        ? 'bg-red-50 text-red-600 hover:bg-red-100'
                                                        : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                                }`}
                                            >
                                                {m.is_active ? 'Disable' : 'Activate'}
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
            ) : (
                <div className="flex-1 bg-white border border-gray-200 rounded-xl overflow-hidden flex flex-col shadow-sm">
                    <div className="p-3.5 border-b bg-gray-50">
                        <input
                            type="text"
                            value={logFilter}
                            onChange={(e) => setLogFilter(e.target.value)}
                            placeholder="Filter logs by action, staff email, or details..."
                            className="w-full max-w-md px-3.5 py-2 bg-white border rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                    </div>
                    <div className="flex-1 overflow-auto">
                        {filteredLogs.length === 0 ? (
                            <div className="p-10 text-center text-gray-400 italic">No activity logs recorded yet.</div>
                        ) : (
                            <table className="w-full text-sm">
                                <thead className="bg-gray-50 border-b text-xs font-bold text-gray-500 uppercase sticky top-0">
                                    <tr>
                                        <th className="p-3 text-left">Time</th>
                                        <th className="p-3 text-left">User</th>
                                        <th className="p-3 text-left">Action</th>
                                        <th className="p-3 text-left">Details</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {filteredLogs.map((l) => (
                                        <tr key={l.id} className="hover:bg-gray-50">
                                            <td className="p-3 text-xs text-gray-500 whitespace-nowrap">
                                                {new Date(l.created_at).toLocaleString('en-IN')}
                                            </td>
                                            <td className="p-3 text-xs font-semibold text-gray-700">{l.user_email || '-'}</td>
                                            <td className="p-3">
                                                <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-xs font-bold">
                                                    {l.action}
                                                </span>
                                            </td>
                                            <td className="p-3 text-gray-700">{l.details || `${l.entity_type} #${l.entity_id}`}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                </div>
            )}

            {isAddOpen && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
                        <div className="p-5 border-b bg-orange-50 flex justify-between items-center">
                            <h2 className="text-lg font-bold text-gray-800">Add Staff / Cashier</h2>
                            <button onClick={() => setIsAddOpen(false)}><X size={20} /></button>
                        </div>
                        <form onSubmit={handleInvite} className="p-5 space-y-3.5">
                            <div>
                                <label className="text-xs font-bold text-gray-500 uppercase">Staff Email *</label>
                                <input
                                    type="email"
                                    required
                                    autoFocus
                                    value={form.email}
                                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                                    className="w-full mt-1 p-2.5 border rounded-lg text-sm"
                                    placeholder="cashier@gmail.com"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-bold text-gray-500 uppercase">Display Name</label>
                                <input
                                    type="text"
                                    value={form.display_name}
                                    onChange={(e) => setForm({ ...form, display_name: e.target.value })}
                                    className="w-full mt-1 p-2.5 border rounded-lg text-sm"
                                    placeholder="e.g. Raju Counter 1"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-bold text-gray-500 uppercase">Role</label>
                                <select
                                    value={form.role}
                                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                                    className="w-full mt-1 p-2.5 border rounded-lg text-sm"
                                >
                                    <option value="cashier">Cashier (POS Billing &amp; Khata Only)</option>
                                    <option value="inventory_manager">Inventory Manager (Stock &amp; Purchases Only)</option>
                                    <option value="admin">Admin (Full Access)</option>
                                </select>
                            </div>
                            <div>
                                <div className="flex items-center justify-between">
                                    <label className="text-xs font-bold text-gray-500 uppercase">Login Password *</label>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setForm((prev) => ({ ...prev, password: generatePassword() }));
                                            setShowAddPassword(true);
                                        }}
                                        className="text-xs font-bold text-orange-600 hover:underline inline-flex items-center gap-1"
                                    >
                                        <Wand2 size={12} /> Auto-Generate
                                    </button>
                                </div>
                                <div className="relative mt-1">
                                    <input
                                        type={showAddPassword ? 'text' : 'password'}
                                        required
                                        minLength={6}
                                        value={form.password}
                                        onChange={(e) => setForm({ ...form, password: e.target.value })}
                                        className="w-full p-2.5 pr-10 border rounded-lg text-sm"
                                        placeholder="Minimum 6 characters (e.g. Shop@1234)"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowAddPassword((s) => !s)}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                                        title={showAddPassword ? 'Hide password' : 'Show password'}
                                    >
                                        {showAddPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                    </button>
                                </div>
                            </div>
                            <div className="pt-2 flex justify-end gap-3">
                                <button type="button" onClick={() => setIsAddOpen(false)} className="px-4 py-2 border rounded-lg text-sm font-bold text-gray-600">
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="px-5 py-2 bg-orange-600 hover:bg-orange-700 disabled:bg-orange-400 text-white rounded-lg text-sm font-bold shadow"
                                >
                                    {submitting ? 'Creating...' : 'Create Staff Login'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {resetTarget && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
                        <div className="p-5 border-b bg-indigo-50 flex justify-between items-center">
                            <div>
                                <h2 className="text-lg font-bold text-gray-800">Set / Reset Staff Password</h2>
                                <p className="text-xs text-gray-500 mt-0.5">{resetTarget.member.username}</p>
                            </div>
                            <button onClick={() => setResetTarget(null)}><X size={20} /></button>
                        </div>
                        <form onSubmit={handleResetPassword} className="p-5 space-y-4">
                            <div>
                                <div className="flex items-center justify-between">
                                    <label className="text-xs font-bold text-gray-500 uppercase">New Password *</label>
                                    <button
                                        type="button"
                                        onClick={() => setResetTarget((prev) => ({ ...prev, password: generatePassword(), show: true }))}
                                        className="text-xs font-bold text-indigo-600 hover:underline inline-flex items-center gap-1"
                                    >
                                        <Wand2 size={12} /> Auto-Generate
                                    </button>
                                </div>
                                <div className="relative mt-1">
                                    <input
                                        type={resetTarget.show ? 'text' : 'password'}
                                        required
                                        minLength={6}
                                        value={resetTarget.password}
                                        onChange={(e) => setResetTarget((prev) => ({ ...prev, password: e.target.value }))}
                                        className="w-full p-2.5 pr-10 border rounded-lg text-sm"
                                        placeholder="Minimum 6 characters"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setResetTarget((prev) => ({ ...prev, show: !prev.show }))}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                                    >
                                        {resetTarget.show ? <EyeOff size={16} /> : <Eye size={16} />}
                                    </button>
                                </div>
                            </div>
                            <div className="flex justify-end gap-3">
                                <button type="button" onClick={() => setResetTarget(null)} className="px-4 py-2 border rounded-lg text-sm font-bold text-gray-600">
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white rounded-lg text-sm font-bold shadow"
                                >
                                    {submitting ? 'Updating...' : 'Save Password'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {createdCreds && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
                        <div className="p-5 border-b bg-emerald-50 flex justify-between items-center">
                            <div className="flex items-center gap-2">
                                <CheckCircle2 size={20} className="text-emerald-600" />
                                <h2 className="text-lg font-bold text-gray-800">{createdCreds.title}</h2>
                            </div>
                            <button onClick={() => setCreatedCreds(null)}><X size={20} /></button>
                        </div>
                        <div className="p-5 space-y-3 text-sm">
                            <p className="text-gray-600 text-xs">
                                Share these credentials with <b>{createdCreds.display_name}</b>. They can sign in directly at <b>{window.location.origin}/login</b>.
                            </p>
                            <div className="bg-gray-50 border border-gray-200 rounded-xl p-3.5 space-y-2 text-xs">
                                <div className="flex justify-between gap-2">
                                    <span className="text-gray-500">Login URL:</span>
                                    <span className="font-mono font-bold text-gray-800">{window.location.origin}/login</span>
                                </div>
                                <div className="flex justify-between gap-2">
                                    <span className="text-gray-500">Role:</span>
                                    <span className="font-bold text-orange-700">{formatRoleLabel(createdCreds.role)}</span>
                                </div>
                                <div className="flex justify-between gap-2">
                                    <span className="text-gray-500">Email:</span>
                                    <span className="font-mono font-bold text-gray-800">{createdCreds.email}</span>
                                </div>
                                <div className="flex justify-between items-center gap-2">
                                    <span className="text-gray-500">Password:</span>
                                    <span className="inline-flex items-center gap-1.5 font-mono font-bold text-emerald-700">
                                        {showCredsPw ? createdCreds.password : '••••••••'}
                                        <button
                                            type="button"
                                            onClick={() => setShowCredsPw((s) => !s)}
                                            className="text-gray-400 hover:text-gray-700"
                                        >
                                            {showCredsPw ? <EyeOff size={13} /> : <Eye size={13} />}
                                        </button>
                                    </span>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2.5 pt-1">
                                <button
                                    type="button"
                                    onClick={handleCopyCreds}
                                    className="flex items-center justify-center gap-1.5 py-2.5 px-3 bg-gray-900 hover:bg-black text-white rounded-xl font-bold text-xs"
                                >
                                    <Copy size={14} /> {copiedCreds ? 'Copied!' : 'Copy Details'}
                                </button>
                                <button
                                    type="button"
                                    onClick={handleWhatsAppShare}
                                    className="flex items-center justify-center gap-1.5 py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs"
                                >
                                    <MessageCircle size={14} /> WhatsApp Staff
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default StaffAndLogs;
