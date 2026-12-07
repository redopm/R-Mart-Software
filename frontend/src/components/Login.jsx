import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Store, Lock, User, Building2, CheckCircle2, ArrowLeft, Phone } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BUSINESS_TYPES } from '../utils/industryConfig';

const GoogleGIcon = () => (
    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
        <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
        />
        <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
        />
        <path
            fill="#FBBC05"
            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
        />
        <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
        />
    </svg>
);

const Login = () => {
    const [searchParams] = useSearchParams();
    const initialMode = searchParams.get('mode') === 'signup' ? 'signup' : 'login';
    const initialType = searchParams.get('type');
    const [mode, setMode] = useState(initialMode); // 'login' | 'signup'
    const [businessType, setBusinessType] = useState(
        ['retail', 'sweet_shop', 'restaurant', 'pharmacy'].includes(initialType) ? initialType : 'retail'
    );

    useEffect(() => {
        const paramMode = searchParams.get('mode');
        if (paramMode === 'signup' || paramMode === 'login') {
            setMode(paramMode);
        }
        const paramType = searchParams.get('type');
        if (['retail', 'sweet_shop', 'restaurant', 'pharmacy'].includes(paramType)) {
            setBusinessType(paramType);
        }
    }, [searchParams]);

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [shopName, setShopName] = useState('');
    const [phone, setPhone] = useState('');
    const [agreedToTerms, setAgreedToTerms] = useState(false);
    const [error, setError] = useState('');
    const [info, setInfo] = useState('');
    const [loading, setLoading] = useState(false);

    const { login, signup, loginWithGoogle, resetPassword } = useAuth();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setInfo('');

        if (mode === 'signup') {
            if (!agreedToTerms) {
                setError('Please agree to the Terms of Service, Privacy Policy, and Refund Policy.');
                return;
            }
            const digits = phone.replace(/\D/g, '');
            if (digits.length < 10) {
                setError('Please enter a valid 10-digit Mobile / WhatsApp number.');
                return;
            }
            setLoading(true);
            const result = await signup(email, password, shopName, phone, businessType);
            if (!result.success) setError(result.error);
            setLoading(false);
        } else {
            setLoading(true);
            const result = await login(email, password);
            if (!result.success) setError(result.error);
            setLoading(false);
        }
    };

    const handleGoogle = async () => {
        setError('');
        setInfo('');
        if (mode === 'signup' && !agreedToTerms) {
            setError('Please tick "I agree to the Terms of Service, Privacy Policy, and Refund Policy" below first.');
            return;
        }
        setLoading(true);
        const result = await loginWithGoogle();
        if (!result.success) setError(result.error);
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
        <div className="min-h-screen bg-gradient-to-br from-orange-50 via-amber-50/40 to-white py-10 px-4 flex flex-col items-center justify-center">
            <div className="max-w-md w-full mb-3 flex items-center justify-between">
                <Link
                    to="/"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-800 hover:text-orange-600 bg-white px-3 py-1.5 rounded-lg border border-orange-200 shadow-xs transition"
                >
                    <ArrowLeft size={14} /> Back to Home
                </Link>
                <span className="text-[11px] font-semibold text-orange-700">pos.ikkish.in</span>
            </div>

            <div className="max-w-md w-full bg-white rounded-2xl shadow-xl overflow-hidden border border-orange-100">
                <div className="bg-gradient-to-r from-orange-500 to-orange-600 p-5 text-center">
                    <div className="mx-auto bg-white w-14 h-14 rounded-2xl flex items-center justify-center mb-2.5 shadow-sm">
                        <Store size={28} className="text-orange-600" />
                    </div>
                    <h2 className="text-xl font-extrabold text-white tracking-tight">ChhotaShop POS</h2>
                    <p className="text-orange-100 mt-0.5 text-xs font-medium">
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
                            mode === 'login' ? 'bg-white text-orange-600 border-b-2 border-orange-600' : 'text-gray-500 hover:text-gray-700'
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
                            mode === 'signup' ? 'bg-white text-orange-600 border-b-2 border-orange-600' : 'text-gray-500 hover:text-gray-700'
                        }`}
                    >
                        Create New Shop
                    </button>
                </div>

                <div className="p-6 space-y-4">
                    {error && (
                        <div className="bg-red-50 text-red-600 px-4 py-2.5 rounded-xl text-xs font-semibold text-center border border-red-100">
                            {error}
                        </div>
                    )}
                    {info && (
                        <div className="bg-emerald-50 text-emerald-700 px-4 py-2.5 rounded-xl text-xs font-semibold text-center border border-emerald-200 flex items-center justify-center gap-2">
                            <CheckCircle2 size={15} /> {info}
                        </div>
                    )}

                    {/* Google Sign-In Button */}
                    <button
                        type="button"
                        onClick={handleGoogle}
                        disabled={loading}
                        className="w-full py-2.5 px-4 bg-white hover:bg-gray-50 border border-gray-300 rounded-xl shadow-xs flex items-center justify-center gap-3 text-sm font-bold text-gray-700 transition disabled:opacity-60"
                    >
                        <GoogleGIcon />
                        <span>{mode === 'signup' ? 'Continue with Google (Instant Trial)' : 'Continue with Google'}</span>
                    </button>

                    <div className="relative flex items-center">
                        <div className="flex-grow border-t border-gray-200" />
                        <span className="shrink mx-3 text-[11px] font-bold uppercase text-gray-400">Or with Email</span>
                        <div className="flex-grow border-t border-gray-200" />
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-3.5">
                        {mode === 'signup' && (
                            <>
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1.5">Business Type (Select Your Shop) *</label>
                                    <div className="grid grid-cols-2 gap-2">
                                        {BUSINESS_TYPES.map((bt) => (
                                            <button
                                                key={bt.id}
                                                type="button"
                                                onClick={() => setBusinessType(bt.id)}
                                                className={`text-left p-2.5 rounded-xl border transition ${
                                                    businessType === bt.id
                                                        ? 'border-orange-600 bg-orange-50 ring-1 ring-orange-200'
                                                        : 'border-gray-200 bg-gray-50 hover:border-orange-300'
                                                }`}
                                            >
                                                <p className={`text-xs font-extrabold ${businessType === bt.id ? 'text-orange-700' : 'text-gray-800'}`}>
                                                    {bt.shortLabel}
                                                </p>
                                                <p className="text-[10px] text-gray-500 leading-tight mt-0.5 line-clamp-2">
                                                    {bt.subtitle}
                                                </p>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">Shop / Business Name *</label>
                                    <div className="relative">
                                        <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={17} />
                                        <input
                                            type="text"
                                            value={shopName}
                                            onChange={(e) => setShopName(e.target.value)}
                                            className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white transition-colors"
                                            placeholder="e.g. Sharma Kirana Mart"
                                            required
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">Mobile / WhatsApp Number *</label>
                                    <div className="relative">
                                        <Phone className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={17} />
                                        <input
                                            type="tel"
                                            value={phone}
                                            onChange={(e) => setPhone(e.target.value)}
                                            className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white transition-colors"
                                            placeholder="e.g. 9876543210"
                                            required
                                        />
                                    </div>
                                </div>
                            </>
                        )}

                        <div>
                            <label className="block text-xs font-bold text-gray-700 mb-1">Email Address</label>
                            <div className="relative">
                                <User className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={17} />
                                <input
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white transition-colors"
                                    placeholder="Enter your email"
                                    required
                                />
                            </div>
                        </div>

                        <div>
                            <div className="flex justify-between items-center mb-1">
                                <label className="block text-xs font-bold text-gray-700">Password</label>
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
                                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={17} />
                                <input
                                    type="password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white transition-colors"
                                    placeholder={mode === 'signup' ? 'Minimum 6 characters' : 'Enter your password'}
                                    required
                                />
                            </div>
                        </div>

                        {mode === 'signup' && (
                            <label className="flex items-start gap-2.5 text-xs text-gray-600 bg-gray-50 border border-gray-200 rounded-xl p-3 cursor-pointer select-none">
                                <input
                                    type="checkbox"
                                    checked={agreedToTerms}
                                    onChange={(e) => setAgreedToTerms(e.target.checked)}
                                    className="mt-0.5 h-4 w-4 rounded border-gray-300 text-orange-600 focus:ring-orange-500 shrink-0"
                                    required
                                />
                                <span className="leading-relaxed">
                                    I agree to the{' '}
                                    <Link to="/terms" target="_blank" className="text-orange-600 font-semibold hover:underline">
                                        Terms of Service
                                    </Link>
                                    ,{' '}
                                    <Link to="/privacy" target="_blank" className="text-orange-600 font-semibold hover:underline">
                                        Privacy Policy
                                    </Link>
                                    , and{' '}
                                    <Link to="/refund-policy" target="_blank" className="text-orange-600 font-semibold hover:underline">
                                        Refund Policy
                                    </Link>{' '}
                                    of ChhotaShop (Ikkish Tech).
                                </span>
                            </label>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full bg-orange-600 hover:bg-orange-700 text-white font-bold py-3 rounded-xl shadow-md transition-colors disabled:bg-orange-400 text-sm"
                        >
                            {loading
                                ? 'Authenticating...'
                                : mode === 'signup'
                                ? 'Create Shop & Start Free Trial'
                                : 'Login'}
                        </button>
                    </form>

                    {mode === 'login' && (
                        <>
                            <p className="text-[11px] text-center text-gray-500 leading-relaxed">
                                By signing in, you agree to ChhotaShop’s{' '}
                                <Link to="/terms" className="text-orange-600 font-semibold hover:underline">
                                    Terms of Service
                                </Link>
                                ,{' '}
                                <Link to="/privacy" className="text-orange-600 font-semibold hover:underline">
                                    Privacy Policy
                                </Link>
                                , and{' '}
                                <Link to="/refund-policy" className="text-orange-600 font-semibold hover:underline">
                                    Refund Policy
                                </Link>
                                .
                            </p>
                            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 leading-relaxed">
                                <b>Cashier / Inventory Staff?</b> Use the <b>Email &amp; Password</b> created by your Shop Admin under{' '}
                                <b>Staff RBAC</b>. (Use <i>Create New Shop</i> tab only for opening a brand new store.)
                            </div>
                        </>
                    )}
                </div>
            </div>

            <p className="mt-5 text-xs text-center text-orange-800 font-medium">
                Multi-Tenant Cloud POS • 14-Day Free Trial Included
            </p>
        </div>
    );
};

export default Login;
