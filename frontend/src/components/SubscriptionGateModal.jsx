import React, { useState } from 'react';
import { Crown, ShieldCheck, CheckCircle2, X, AlertTriangle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { startYearlySubscriptionCheckout } from '../utils/razorpay';

const SubscriptionGateModal = ({ onClose }) => {
    const { subscription, refreshShopProfile, setSubscriptionBlocked } = useAuth();
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');

    const priceInr = subscription?.yearly_price_inr || 2999;

    const handleUpgrade = async () => {
        setLoading(true);
        setErrorMsg('');
        await startYearlySubscriptionCheckout({
            onSuccess: async () => {
                await refreshShopProfile();
                setSubscriptionBlocked(false);
                setLoading(false);
                onClose?.();
                alert('Subscription activated for 1 Year! Happy Billing!');
            },
            onError: (msg) => {
                setErrorMsg(msg);
                setLoading(false);
            },
        });
    };

    return (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-orange-200">
                <div className="bg-gradient-to-r from-orange-600 to-amber-600 text-white p-6 relative">
                    {onClose && (
                        <button
                            onClick={onClose}
                            className="absolute top-4 right-4 text-white/80 hover:text-white"
                            title="View read-only settings/history"
                        >
                            <X size={20} />
                        </button>
                    )}
                    <div className="flex items-center gap-2 text-amber-100 text-xs font-bold uppercase tracking-wider mb-1">
                        <Crown size={15} /> ChhotaShop Pro Yearly
                    </div>
                    <h2 className="text-2xl font-black">Renew Your Shop License</h2>
                    <p className="text-orange-100 text-xs mt-1">
                        Your free trial / subscription has expired. Renew to continue creating bills & managing stock.
                    </p>
                </div>

                <div className="p-6 space-y-4">
                    {errorMsg && (
                        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-start gap-2">
                            <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                            <span>{errorMsg}</span>
                        </div>
                    )}

                    <div className="bg-orange-50 border border-orange-200 rounded-xl p-4 flex items-center justify-between">
                        <div>
                            <p className="text-xs font-bold text-orange-700 uppercase">Yearly Unlimited Plan</p>
                            <p className="text-3xl font-black text-gray-900 mt-0.5">
                                ₹{priceInr.toLocaleString('en-IN')}<span className="text-sm font-semibold text-gray-500">/year</span>
                            </p>
                        </div>
                        <ShieldCheck size={36} className="text-orange-600" />
                    </div>

                    <ul className="space-y-2 text-xs text-gray-700 font-medium">
                        <li className="flex items-center gap-2">
                            <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                            Unlimited POS Bills, 80mm Thermal & A4 GST Invoices
                        </li>
                        <li className="flex items-center gap-2">
                            <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                            1-Click WhatsApp Bills & Udhaar Khata Reminders
                        </li>
                        <li className="flex items-center gap-2">
                            <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                            Offline PWA Billing + Auto Cloud Sync & Daily Backups
                        </li>
                    </ul>

                    <button
                        onClick={handleUpgrade}
                        disabled={loading}
                        className="w-full py-3.5 bg-orange-600 hover:bg-orange-700 disabled:bg-orange-300 text-white font-bold rounded-xl shadow-lg transition text-sm uppercase tracking-wide"
                    >
                        {loading ? 'Opening Razorpay...' : `Pay ₹${priceInr.toLocaleString('en-IN')} via Razorpay`}
                    </button>

                    {onClose && (
                        <button
                            onClick={onClose}
                            className="w-full py-2 text-xs font-semibold text-gray-500 hover:text-gray-800"
                        >
                            Dismiss (Read-Only Mode)
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};

export default SubscriptionGateModal;
