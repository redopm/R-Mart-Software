import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Crown, CheckCircle2, X, AlertTriangle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { startSubscriptionCheckout } from '../utils/razorpay';
import { PLANS, calculatePlanTotal } from '../utils/plans';

const SubscriptionGateModal = ({ onClose }) => {
    const { refreshShopProfile, setSubscriptionBlocked } = useAuth();
    const [selectedPlan, setSelectedPlan] = useState('professional');
    const [billingCycle, setBillingCycle] = useState('annual');
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');

    const summary = calculatePlanTotal(selectedPlan, billingCycle);

    const handleUpgrade = async () => {
        setLoading(true);
        setErrorMsg('');
        await startSubscriptionCheckout({
            planPayload: {
                plan_id: selectedPlan,
                billing_cycle: billingCycle,
                extra_users: 0,
                extra_registers: 0,
                extra_locations: 0,
            },
            onSuccess: async () => {
                await refreshShopProfile();
                setSubscriptionBlocked(false);
                setLoading(false);
                onClose?.();
                alert(`${summary.plan.name} subscription activated! Happy Billing!`);
            },
            onError: (msg) => {
                setErrorMsg(msg);
                setLoading(false);
            },
        });
    };

    return (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-orange-200 max-h-[92vh] flex flex-col">
                <div className="bg-gradient-to-r from-orange-600 to-amber-600 text-white p-5 relative shrink-0">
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
                        <Crown size={15} /> ChhotaShop Subscription
                    </div>
                    <h2 className="text-xl font-black">Renew Your Shop License</h2>
                    <p className="text-orange-100 text-xs mt-1">
                        Your free trial or subscription has expired. Pick a plan to resume billing &amp; stock management.
                    </p>
                </div>

                <div className="p-5 space-y-4 overflow-y-auto">
                    {errorMsg && (
                        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-start gap-2">
                            <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                            <span>{errorMsg}</span>
                        </div>
                    )}

                    {/* Cycle Switcher */}
                    <div className="flex items-center justify-between bg-gray-50 p-2 rounded-xl border border-gray-200">
                        <span className="text-xs font-bold text-gray-600 pl-2">Billing Cycle</span>
                        <div className="inline-flex bg-white border border-gray-200 rounded-lg p-0.5">
                            <button
                                type="button"
                                onClick={() => setBillingCycle('annual')}
                                className={`px-3 py-1 text-xs font-bold rounded-md transition ${
                                    billingCycle === 'annual' ? 'bg-orange-600 text-white' : 'text-gray-600'
                                }`}
                            >
                                Annual (Save 17%)
                            </button>
                            <button
                                type="button"
                                onClick={() => setBillingCycle('monthly')}
                                className={`px-3 py-1 text-xs font-bold rounded-md transition ${
                                    billingCycle === 'monthly' ? 'bg-orange-600 text-white' : 'text-gray-600'
                                }`}
                            >
                                Monthly
                            </button>
                        </div>
                    </div>

                    {/* 3-Tier Plan Cards */}
                    <div className="grid grid-cols-3 gap-2">
                        {PLANS.map((plan) => {
                            const active = selectedPlan === plan.id;
                            const price = billingCycle === 'annual' ? plan.annualTotalInr : plan.monthlyInr;
                            return (
                                <button
                                    key={plan.id}
                                    type="button"
                                    onClick={() => setSelectedPlan(plan.id)}
                                    className={`text-left p-3 rounded-xl border transition relative ${
                                        active
                                            ? 'border-orange-600 bg-orange-50 ring-2 ring-orange-200'
                                            : 'border-gray-200 hover:border-orange-300 bg-white'
                                    }`}
                                >
                                    {plan.popular && (
                                        <span className="block text-[9px] font-black uppercase text-orange-600 mb-0.5">
                                            Popular
                                        </span>
                                    )}
                                    <p className="text-xs font-extrabold text-gray-900">{plan.name}</p>
                                    <p className="text-sm font-black text-orange-600 mt-1">
                                        ₹{price.toLocaleString('en-IN')}
                                        <span className="text-[10px] font-semibold text-gray-500">
                                            /{billingCycle === 'annual' ? 'yr' : 'mo'}
                                        </span>
                                    </p>
                                    <p className="text-[10px] text-gray-500 mt-1 leading-tight">
                                        {plan.limits[0]} • {plan.limits[1]}
                                    </p>
                                </button>
                            );
                        })}
                    </div>

                    <ul className="space-y-1.5 text-xs text-gray-700 font-medium bg-gray-50 p-3 rounded-xl border border-gray-100">
                        {summary.plan.features.slice(0, 4).map((feat) => (
                            <li key={feat} className="flex items-center gap-2">
                                <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                                <span>{feat}</span>
                            </li>
                        ))}
                    </ul>

                    <button
                        onClick={handleUpgrade}
                        disabled={loading}
                        className="w-full py-3.5 bg-orange-600 hover:bg-orange-700 disabled:bg-orange-300 text-white font-bold rounded-xl shadow-lg transition text-sm uppercase tracking-wide"
                    >
                        {loading
                            ? 'Opening Razorpay...'
                            : `Pay ₹${summary.grandTotal.toLocaleString('en-IN')} (${summary.plan.name}) via Razorpay`}
                    </button>

                    <p className="text-[11px] text-center text-gray-500">
                        By upgrading, you agree to our{' '}
                        <Link to="/terms" target="_blank" className="text-orange-600 font-semibold hover:underline">
                            Terms
                        </Link>
                        ,{' '}
                        <Link to="/privacy" target="_blank" className="text-orange-600 font-semibold hover:underline">
                            Privacy Policy
                        </Link>{' '}
                        &amp;{' '}
                        <Link to="/refund-policy" target="_blank" className="text-orange-600 font-semibold hover:underline">
                            Refund Policy
                        </Link>
                        .
                    </p>

                    {onClose && (
                        <button
                            onClick={onClose}
                            className="w-full py-1.5 text-xs font-semibold text-gray-500 hover:text-gray-800"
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
