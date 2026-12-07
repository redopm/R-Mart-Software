import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
    X,
    Crown,
    Mail,
    MessageCircle,
    Phone,
    LogOut,
    Sparkles,
    Settings,
    Database,
    Shield,
    Smartphone,
    Download,
    ChevronRight,
    Clock,
} from 'lucide-react';

const ProfileDrawer = ({
    isOpen,
    onClose,
    user,
    shopProfile,
    subscription,
    roleLabel,
    installPrompt,
    onInstallApp,
    onLogout,
}) => {
    const navigate = useNavigate();

    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    const supportEmail = import.meta.env.VITE_SUPPORT_EMAIL || 'ikkishprep@gmail.com';
    const supportWhatsapp = (import.meta.env.VITE_SUPPORT_WHATSAPP || '919588038150').replace(/\D/g, '');
    const supportPhone = import.meta.env.VITE_SUPPORT_PHONE || '+91 95880 38150';
    const isAdmin = (user?.role || 'cashier') === 'admin';
    const appOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://pos.ikkish.in';

    const goTo = (path) => {
        onClose();
        navigate(path);
    };

    const status = subscription?.effective_status || 'trialing';
    const daysLeft = subscription?.days_remaining ?? 14;

    return (
        <div className="fixed inset-0 z-50 flex justify-end print:hidden">
            {/* Backdrop */}
            <div className="fixed inset-0 bg-black/45 backdrop-blur-[1px]" onClick={onClose} />

            {/* Right Slide-Over Panel */}
            <aside className="relative z-10 w-full max-w-md bg-white h-full shadow-2xl flex flex-col overflow-hidden border-l border-gray-200">
                {/* Profile Header */}
                <div className="p-5 bg-gradient-to-r from-orange-50 to-amber-50 border-b border-orange-100 flex items-start justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-12 h-12 rounded-2xl bg-orange-600 text-white font-black text-xl flex items-center justify-center shadow-md shadow-orange-500/20 shrink-0">
                            {user?.username?.charAt(0).toUpperCase() || 'A'}
                        </div>
                        <div className="min-w-0">
                            <h2 className="font-bold text-gray-900 text-base truncate">
                                {shopProfile?.name || 'ChhotaShop Store'}
                            </h2>
                            <p className="text-xs text-gray-600 truncate">
                                {user?.email || user?.username || 'owner@chhotashop.in'}
                            </p>
                            <div className="flex items-center gap-2 mt-1.5">
                                <span className="px-2 py-0.5 rounded-full bg-white border border-orange-200 text-orange-700 text-[10px] font-bold uppercase">
                                    {roleLabel}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => {
                                        onClose();
                                        onLogout();
                                    }}
                                    className="text-xs font-bold text-red-600 hover:underline inline-flex items-center gap-1"
                                >
                                    <LogOut size={12} /> Sign Out
                                </button>
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-full text-gray-400 hover:text-gray-700 hover:bg-white transition"
                        title="Close (Esc)"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Scrollable Body */}
                <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-gray-50/40">
                    {/* Subscription Card */}
                    <div
                        className={`rounded-2xl p-4 border shadow-sm space-y-3 ${
                            status === 'expired'
                                ? 'bg-red-50 border-red-200'
                                : status === 'active'
                                ? 'bg-emerald-50 border-emerald-200'
                                : 'bg-gradient-to-br from-amber-50 to-orange-50 border-amber-200'
                        }`}
                    >
                        <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-xl bg-white border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
                                    <Crown size={18} />
                                </div>
                                <div>
                                    <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                                        Subscription
                                    </p>
                                    <p className="text-sm font-black text-gray-900">
                                        {status === 'active'
                                            ? 'ChhotaShop Yearly Pro Active'
                                            : status === 'expired'
                                            ? 'Trial / Plan Expired'
                                            : "You're on our Pro Trial"}
                                    </p>
                                </div>
                            </div>
                        </div>
                        <p className="text-xs text-gray-700 font-medium">
                            {status === 'active'
                                ? `Active plan • ${daysLeft} days remaining`
                                : status === 'expired'
                                ? 'Renew yearly license (₹2,999/yr) to continue billing & stock writes.'
                                : `Premium Trial expires in ${daysLeft} days • Upgrade anytime for ₹2,999/yr`}
                        </p>
                        {isAdmin && (
                            <button
                                type="button"
                                onClick={() => goTo('/business?tab=subscription')}
                                className="w-full py-2 bg-gray-900 hover:bg-black text-white rounded-lg text-xs font-bold transition shadow-sm"
                            >
                                {status === 'active' ? 'Manage Subscription' : 'Upgrade to Yearly Pro'}
                            </button>
                        )}
                    </div>

                    {/* Get in Touch */}
                    <div className="bg-white rounded-2xl p-4 border border-gray-200 shadow-sm space-y-2.5">
                        <div>
                            <h3 className="text-xs font-black uppercase tracking-wider text-gray-500">
                                Get in Touch
                            </h3>
                            <p className="text-xs text-gray-500 mt-0.5">Have questions or need setup help? Ask away!</p>
                        </div>
                        <div className="space-y-1.5 text-xs">
                            <a
                                href={`mailto:${supportEmail}?subject=${encodeURIComponent(`ChhotaShop Help - ${shopProfile?.name || 'Store'}`)}`}
                                className="flex items-center justify-between p-2.5 rounded-xl bg-gray-50 hover:bg-orange-50 text-gray-800 font-semibold transition"
                            >
                                <span className="flex items-center gap-2">
                                    <Mail size={15} className="text-orange-600" /> Email: {supportEmail}
                                </span>
                                <ChevronRight size={14} className="text-gray-400" />
                            </a>
                            <a
                                href={`https://wa.me/${supportWhatsapp}?text=${encodeURIComponent(`Hi ChhotaShop Team, I need help with my store (${shopProfile?.name || ''}).`)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-50/70 hover:bg-emerald-100 text-emerald-900 font-semibold transition"
                            >
                                <span className="flex items-center gap-2">
                                    <MessageCircle size={15} className="text-emerald-600" /> WhatsApp &amp; Feedback
                                </span>
                                <ChevronRight size={14} className="text-emerald-600" />
                            </a>
                            <a
                                href={`tel:${supportPhone.replace(/\s+/g, '')}`}
                                className="flex items-center justify-between p-2.5 rounded-xl bg-gray-50 hover:bg-blue-50 text-gray-800 font-semibold transition"
                            >
                                <span className="flex items-center gap-2">
                                    <Phone size={15} className="text-blue-600" /> Call: {supportPhone}
                                </span>
                                <span className="text-[10px] text-gray-500 flex items-center gap-1">
                                    <Clock size={11} /> 9AM–7PM
                                </span>
                            </a>
                        </div>
                    </div>

                    {/* Explore & Quick Links */}
                    {isAdmin && (
                        <div className="bg-white rounded-2xl p-4 border border-gray-200 shadow-sm space-y-2">
                            <h3 className="text-xs font-black uppercase tracking-wider text-gray-500">
                                Explore More
                            </h3>
                            <div className="grid grid-cols-2 gap-2 text-xs font-bold">
                                <button
                                    type="button"
                                    onClick={() => goTo('/getting-started')}
                                    className="p-2.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-800 flex items-center gap-2 text-left transition"
                                >
                                    <Sparkles size={15} className="shrink-0" /> Setup Checklist
                                </button>
                                <button
                                    type="button"
                                    onClick={() => goTo('/business')}
                                    className="p-2.5 rounded-xl bg-gray-50 hover:bg-gray-100 text-gray-800 flex items-center gap-2 text-left transition"
                                >
                                    <Settings size={15} className="shrink-0 text-gray-600" /> Business &amp; Tax
                                </button>
                                <button
                                    type="button"
                                    onClick={() => goTo('/business?tab=backup')}
                                    className="p-2.5 rounded-xl bg-gray-50 hover:bg-gray-100 text-gray-800 flex items-center gap-2 text-left transition"
                                >
                                    <Database size={15} className="shrink-0 text-emerald-600" /> Data Backup
                                </button>
                                <button
                                    type="button"
                                    onClick={() => goTo('/staff')}
                                    className="p-2.5 rounded-xl bg-gray-50 hover:bg-gray-100 text-gray-800 flex items-center gap-2 text-left transition"
                                >
                                    <Shield size={15} className="shrink-0 text-indigo-600" /> Users &amp; Roles
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Start Selling on Mobile (QR + PWA) */}
                    <div className="bg-white rounded-2xl p-4 border border-indigo-100 shadow-sm flex items-center gap-4">
                        <div className="p-2 bg-white border border-gray-200 rounded-xl shrink-0">
                            <QRCodeSVG value={appOrigin} size={84} level="L" />
                        </div>
                        <div className="flex-1 min-w-0 space-y-1.5">
                            <h3 className="text-xs font-black text-gray-900 flex items-center gap-1.5">
                                <Smartphone size={14} className="text-indigo-600" /> Mobile POS &amp; BT Print
                            </h3>
                            <p className="text-[11px] text-gray-500 leading-snug">
                                Scan this QR code on your Android phone to use Camera Barcode Scan &amp; Bluetooth Thermal Printing.
                            </p>
                            {installPrompt && (
                                <button
                                    type="button"
                                    onClick={onInstallApp}
                                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
                                >
                                    <Download size={12} /> Install Offline App
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </aside>
        </div>
    );
};

export default ProfileDrawer;
