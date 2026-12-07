import React, { useState, useEffect } from 'react';
import { Users, Shield, History, Plus, RefreshCw, X, CheckCircle2, Ban } from 'lucide-react';
import api from '../services/api';

const StaffAndLogs = () => {
    const [tab, setTab] = useState('staff'); // 'staff' | 'logs'
    const [staff, setStaff] = useState([]);
    const [logs, setLogs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isAddOpen, setIsAddOpen] = useState(false);
    const [form, setForm] = useState({ email: '', display_name: '', role: 'cashier' });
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
        try {
            await api.post('/staff/', form);
            setIsAddOpen(false);
            setForm({ email: '', display_name: '', role: 'cashier' });
            fetchData();
        } catch (err) {
            alert(err.response?.data?.detail || 'Failed to add staff');
        }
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
                        <strong>How Staff Accounts Work (1 Shop, Multiple Logins):</strong> Add staff email here first. When they sign in/sign up with that exact email, they join your shop automatically:
                        <span className="ml-1"><b>Cashier</b> = POS Billing &amp; Khata only (Cost Price hidden); <b>Inventory Manager</b> = Stock, Barcode Intake &amp; Purchases only (No Cash Counter/Profit); <b>Admin</b> = Full Access.</span>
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
                                        <td className="p-3.5 text-right space-x-2">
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
                            <div className="pt-2 flex justify-end gap-3">
                                <button type="button" onClick={() => setIsAddOpen(false)} className="px-4 py-2 border rounded-lg text-sm font-bold text-gray-600">
                                    Cancel
                                </button>
                                <button type="submit" className="px-5 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-sm font-bold shadow">
                                    Add Staff
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default StaffAndLogs;
