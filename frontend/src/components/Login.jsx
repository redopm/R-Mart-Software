import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Store, Lock, User, Building2, CheckCircle2, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const Login = () => {
    const [searchParams] = useSearchParams();
    const initialMode = searchParams.get('mode') === 'signup' ? 'signup' : 'login';
    const [mode, setMode] = useState(initialMode); // 'login' | 'signup'

    useEffect(() => {
        const paramMode = searchParams.get('mode');
        if (paramMode === 'signup' || paramMode === 'login') {
            setMode(paramMode);
        }
    }, [searchParams]);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [shopName, setShopName] = useState('');
    const [error, setError] = useState('');
    const [info, setInfo] = useState('');
    const [loading, setLoading] = useState(false);

    const { login, signup, resetPassword } = useAuth();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setInfo('');
        setLoading(true);

        if (mode === 'signup') {
            const result = await signup(email, password, shopName);
            if (!result.success) setError(result.error);
        } else {
            const result = await login(email, password);
            if (!result.success) setError(result.error);
        }
        setLoading(false);
    };

    const handleForgotPassword = async () => {
        setError('');
        setInfo('');
        if (!email.trim()) {
            setError('Enter your email address first, then click Forgot Password.');
            return;
        }
        const res = await resetPassword(email.trim());
        if (res.success) {
            setInfo('Password reset link sent to your email!');
        } else {
            setError(res.error);
        }
    };

    return (
        <div className="min-h-screen bg-orange-50 flex flex-col justify-center items-center p-4">
            <div className="max-w-md w-full mb-3 flex items-center justify-between">
                <Link
                    to="/"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-800 hover:text-orange-600 bg-white/80 px-3 py-1.5 rounded-lg border border-orange-200 transition"
                >
                    <ArrowLeft size={14} /> Back to Home
                </Link>
                <span className="text-[11px] font-semibold text-orange-700">pos.ikkish.in</span>
            </div>
            <div className="max-w-md w-full bg-white rounded-2xl shadow-xl overflow-hidden border border-orange-100">
                <div className="bg-orange-500 p-6 text-center">
                    <div className="mx-auto bg-white w-16 h-16 rounded-full flex items-center justify-center mb-3 shadow-sm">
                        <Store size={32} className="text-orange-500" />
                    </div>
                    <h2 className="text-2xl font-bold text-white tracking-tight">ChhotaShop POS</h2>
                    <p className="text-orange-100 mt-1 text-sm">
                        {mode === 'signup' ? 'Start your 14-day Free Trial' : 'Sign in to start billing'}
                    </p>
                </div>

                {/* Mode Tabs */}
                <div className="grid grid-cols-2 border-b border-gray-100 bg-gray-50">
                    <button
                        type="button"
                        onClick={() => {
                            setMode('login');
                            setError('');
                            setInfo('');
                        }}
                        className={`py-3 text-sm font-bold transition ${
                            mode === 'login' ? 'bg-white text-orange-600 border-b-2 border-orange-600' : 'text-gray-500'
                        }`}
                    >
                        Sign In
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setMode('signup');
                            setError('');
                            setInfo('');
                        }}
                        className={`py-3 text-sm font-bold transition ${
                            mode === 'signup' ? 'bg-white text-orange-600 border-b-2 border-orange-600' : 'text-gray-500'
                        }`}
                    >
                        Create New Shop
                    </button>
                </div>

                <div className="p-7">
                    {error && (
                        <div className="mb-4 bg-red-50 text-red-600 px-4 py-3 rounded-lg text-sm font-medium text-center border border-red-100">
                            {error}
                        </div>
                    )}
                    {info && (
                        <div className="mb-4 bg-emerald-50 text-emerald-700 px-4 py-3 rounded-lg text-sm font-medium text-center border border-emerald-200 flex items-center justify-center gap-2">
                            <CheckCircle2 size={16} /> {info}
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="space-y-4">
                        {mode === 'signup' && (
                            <div>
                                <label className="block text-sm font-semibold text-gray-700 mb-1">Shop / Business Name *</label>
                                <div className="relative">
                                    <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                                    <input
                                        type="text"
                                        value={shopName}
                                        onChange={(e) => setShopName(e.target.value)}
                                        className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white transition-colors"
                                        placeholder="e.g. Sharma Kirana Mart"
                                        required
                                    />
                                </div>
                            </div>
                        )}

                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1">Email Address</label>
                            <div className="relative">
                                <User className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                                <input
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white transition-colors"
                                    placeholder="Enter your email"
                                    required
                                />
                            </div>
                        </div>

                        <div>
                            <div className="flex justify-between items-center mb-1">
                                <label className="block text-sm font-semibold text-gray-700">Password</label>
                                {mode === 'login' && (
                                    <button
                                        type="button"
                                        onClick={handleForgotPassword}
                                        className="text-xs font-semibold text-orange-600 hover:underline"
                                    >
                                        Forgot Password?
                                    </button>
                                )}
                            </div>
                            <div className="relative">
                                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                                <input
                                    type="password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white transition-colors"
                                    placeholder={mode === 'signup' ? 'Minimum 6 characters' : 'Enter your password'}
                                    required
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full bg-orange-600 hover:bg-orange-700 text-white font-bold py-3.5 rounded-xl shadow-md transition-colors disabled:bg-orange-400 mt-2 text-base"
                        >
                            {loading
                                ? 'Authenticating...'
                                : mode === 'signup'
                                ? 'Create Shop & Start Free Trial'
                                : 'Login'}
                        </button>
                    </form>

                    {mode === 'login' && (
                        <div className="mt-4 bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 leading-relaxed">
                            <b>Cashier / Inventory Staff?</b> Use the <b>Email &amp; Password</b> created by your Shop Admin under{' '}
                            <b>Staff RBAC</b>. (Use <i>Create New Shop</i> tab only for opening a brand new store.)
                        </div>
                    )}
                </div>
            </div>

            <p className="mt-6 text-xs text-center text-orange-800">
                Multi-Tenant Cloud POS • 14-Day Free Trial Included
            </p>
        </div>
    );
};

export default Login;
