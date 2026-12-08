import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
    Store, Lock, User, Building2, CheckCircle2, ArrowLeft, Phone,
    Eye, EyeOff, ShoppingBag, ChefHat, Pill, UtensilsCrossed, ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BUSINESS_TYPES } from '../utils/industryConfig';

const BUSINESS_ICONS = {
    retail: ShoppingBag,
    sweet_shop: ChefHat,
    restaurant: UtensilsCrossed,
    pharmacy: Pill,
};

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
    const [showPassword, setShowPassword] = useState(false);
    const [shopName, setShopName] = useState('');
    const [phone, setPhone] = useState('');
    const [agreedToTerms, setAgreedToTerms] = useState(false);
    const [termsError, setTermsError] = useState(false);
    const [error, setError] = useState('');
    const [info, setInfo] = useState('');
    const [loading, setLoading] = useState(false);
    const [lockSeconds, setLockSeconds] = useState(() => {
        try {
            const raw = JSON.parse(localStorage.getItem('chhotashop_login_guard') || '{}');
            const rem = Math.ceil(((raw.lockedUntil || 0) - Date.now()) / 1000);
            return rem > 0 ? rem : 0;
        } catch {
            return 0;
        }
    });

    useEffect(() => {
        if (lockSeconds <= 0) return;
        const timer = setInterval(() => {
            setLockSeconds((s) => (s > 1 ? s - 1 : 0));
        }, 1000);
        return () => clearInterval(timer);
    }, [lockSeconds]);

    const { login, signup, loginWithGoogle, resetPassword } = useAuth();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setInfo('');

        if (lockSeconds > 0 && mode === 'login') {
            setError(`Too many failed login attempts. Try again in ${lockSeconds}s or click Forgot Password.`);
            return;
        }

        if (!agreedToTerms) {
            setTermsError(true);
            setError('Please agree to the Terms of Service, Privacy Policy, and Refund Policy first.');
            return;
        }

        if (mode === 'signup') {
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
            if (result.success) {
                localStorage.removeItem('chhotashop_login_guard');
                setLockSeconds(0);
            } else {
                try {
                    const prev = JSON.parse(localStorage.getItem('chhotashop_login_guard') || '{}');
                    const nextFails = (prev.fails || 0) + 1;
                    if (nextFails >= 5) {
                        const lockedUntil = Date.now() + 60000;
                        localStorage.setItem('chhotashop_login_guard', JSON.stringify({ fails: 0, lockedUntil }));
                        setLockSeconds(60);
                        setError('Too many failed login attempts. Try again in 60s or click Forgot Password.');
                    } else {
                        localStorage.setItem('chhotashop_login_guard', JSON.stringify({ fails: nextFails, lockedUntil: 0 }));
                        setError(`${result.error} (${5 - nextFails} attempts left before 60s lock)`);
                    }
                } catch {
                    setError(result.error);
                }
            }
            setLoading(false);
        }
    };

    const handleGoogle = async () => {
        setError('');
        setInfo('');
        if (!agreedToTerms) {
            setTermsError(true);
            setError('Please tick "I agree to the Terms of Service, Privacy Policy, and Refund Policy" first.');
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

    const widthClass = mode === 'signup' ? 'max-w-2xl' : 'max-w-lg';

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-orange-50/50 py-5 px-4 flex flex-col items-center justify-center">
            <div className={`${widthClass} w-full mb-3 flex items-center justify-between transition-all duration-200`}>
                <Link
                    to="/"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-white px-3 py-1.5 rounded-lg border border-slate-200 shadow-xs transition"
                >
                    <ArrowLeft size={14} /> Back to Home
                </Link>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                    <ShieldCheck size={13} className="text-emerald-600" /> pos.ikkish.in
                </span>
            </div>

            <div className={`${widthClass} w-full bg-white rounded-2xl border border-slate-200/90 shadow-xl shadow-slate-200/50 transition-all duration-200`}>
                {/* Enterprise Header + Segmented Pill Switcher */}
                <div className="rounded-t-2xl border-b border-slate-100 bg-slate-50/70 px-5 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="bg-orange-600 w-10 h-10 rounded-xl flex items-center justify-center shadow-sm shrink-0">
                            <Store size={20} className="text-white" />
                        </div>
                        <div>
                            <h2 className="text-base font-extrabold text-slate-900 tracking-tight leading-tight">ChhotaShop POS</h2>
                            <p className="text-slate-500 text-[11px] font-medium">
                                {mode === 'signup' ? '14-Day Free Trial • Setup in 30 sec' : 'Sign in to your store console'}
                            </p>
                        </div>
                    </div>

                    <div className="inline-flex p-1 rounded-xl bg-slate-200/70 border border-slate-200">
                        <button
                            type="button"
                            onClick={() => {
                                setMode('login');
                                setError('');
                                setInfo('');
                            }}
                            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                                mode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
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
                            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                                mode === 'signup' ? 'bg-orange-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                            Create New Shop
                        </button>
                    </div>
                </div>

                <div className="p-5 sm:p-6 space-y-4">
                    {lockSeconds > 0 && mode === 'login' && (
                        <div className="bg-amber-50 text-amber-800 px-4 py-2.5 rounded-xl text-xs font-bold text-center border border-amber-200">
                            Too many failed login attempts. Try again in {lockSeconds}s or click Forgot Password.
                        </div>
                    )}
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

                    <form onSubmit={handleSubmit} className="space-y-3.5">
                        {mode === 'signup' && (
                            <>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Business Type *</label>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                        {BUSINESS_TYPES.map((bt) => {
                                            const IconComp = BUSINESS_ICONS[bt.id] || Store;
                                            const active = businessType === bt.id;
                                            return (
                                                <button
                                                    key={bt.id}
                                                    type="button"
                                                    onClick={() => setBusinessType(bt.id)}
                                                    title={bt.subtitle}
                                                    className={`group relative flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-xl border text-xs font-bold transition ${
                                                        active
                                                            ? 'border-orange-600 bg-orange-50 text-orange-700 ring-1 ring-orange-200'
                                                            : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:border-orange-300 hover:bg-white'
                                                    }`}
                                                >
                                                    <IconComp size={14} className={active ? 'text-orange-600 shrink-0' : 'text-slate-500 shrink-0'} />
                                                    <span className="truncate">{bt.shortLabel}</span>
                                                    <span className="hidden sm:block pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-48 z-20 bg-slate-900 text-white text-[11px] font-medium leading-snug rounded-lg px-2.5 py-1.5 shadow-lg text-center">
                                                        {bt.subtitle}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 mb-1">Shop / Business Name *</label>
                                        <div className="relative">
                                            <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                                            <input
                                                type="text"
                                                value={shopName}
                                                onChange={(e) => setShopName(e.target.value)}
                                                className="w-full pl-9 pr-3.5 py-2 bg-slate-50/70 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white transition-colors"
                                                placeholder="e.g. Sharma Kirana Mart"
                                                required
                                            />
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 mb-1">Mobile / WhatsApp Number *</label>
                                        <div className="relative">
                                            <Phone className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                                            <input
                                                type="tel"
                                                value={phone}
                                                onChange={(e) => setPhone(e.target.value)}
                                                className="w-full pl-9 pr-3.5 py-2 bg-slate-50/70 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white transition-colors"
                                                placeholder="e.g. 9876543210"
                                                required
                                            />
                                        </div>
                                    </div>
                                </div>
                            </>
                        )}

                        <div className={mode === 'signup' ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : 'space-y-3'}>
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Email Address</label>
                                <div className="relative">
                                    <User className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                                    <input
                                        type="email"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        className="w-full pl-9 pr-3.5 py-2 bg-slate-50/70 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white transition-colors"
                                        placeholder="you@example.com"
                                        required
                                    />
                                </div>
                            </div>

                            <div>
                                <div className="flex justify-between items-center mb-1">
                                    <label className="block text-xs font-bold text-slate-700">Password</label>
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
                                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                                    <input
                                        type={showPassword ? 'text' : 'password'}
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        className="w-full pl-9 pr-9 py-2 bg-slate-50/70 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white transition-colors"
                                        placeholder={mode === 'signup' ? 'Minimum 6 characters' : 'Enter your password'}
                                        required
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword((prev) => !prev)}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                                        tabIndex={-1}
                                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                                    >
                                        {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                                    </button>
                                </div>
                            </div>
                        </div>

                        <label
                            className={`flex items-start gap-2.5 text-xs text-slate-600 border rounded-xl p-2.5 cursor-pointer select-none transition ${
                                termsError && !agreedToTerms
                                    ? 'border-red-400 bg-red-50 ring-2 ring-red-200'
                                    : agreedToTerms
                                    ? 'border-emerald-300 bg-emerald-50/60'
                                    : 'border-slate-200 bg-slate-50/70'
                            }`}
                        >
                            <input
                                type="checkbox"
                                checked={agreedToTerms}
                                onChange={(e) => {
                                    const checked = e.target.checked;
                                    setAgreedToTerms(checked);
                                    if (checked) {
                                        setTermsError(false);
                                        setError('');
                                    }
                                }}
                                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-orange-600 focus:ring-orange-500 shrink-0"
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

                        <button
                            type="submit"
                            disabled={loading || !agreedToTerms || (mode === 'login' && lockSeconds > 0)}
                            className="w-full bg-orange-600 hover:bg-orange-700 text-white font-bold py-2.5 rounded-xl shadow-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-sm"
                        >
                            {loading
                                ? 'Authenticating...'
                                : mode === 'login' && lockSeconds > 0
                                ? `Locked (${lockSeconds}s)`
                                : mode === 'signup'
                                ? 'Create Shop & Start Free Trial'
                                : 'Login'}
                        </button>
                    </form>

                    <div className="relative flex items-center">
                        <div className="flex-grow border-t border-slate-200" />
                        <span className="shrink mx-3 text-[11px] font-bold uppercase text-slate-400">Or continue with</span>
                        <div className="flex-grow border-t border-slate-200" />
                    </div>

                    {/* Google Sign-In Button */}
                    <button
                        type="button"
                        onClick={handleGoogle}
                        disabled={loading || !agreedToTerms}
                        className="w-full py-2.5 px-4 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl shadow-xs flex items-center justify-center gap-3 text-sm font-bold text-slate-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <GoogleGIcon />
                        <span>{mode === 'signup' ? 'Continue with Google (Instant Trial)' : 'Continue with Google'}</span>
                    </button>
                </div>
            </div>

            {/* Crisp Highlight Bullet Points Outside Card */}
            <ul className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-[11px] text-slate-500 font-medium text-center">
                <li>• 14-Day Free Trial (No Card Required)</li>
                <li>• GST 2.0 &amp; Offline PWA Billing</li>
                <li>• Staff Login: Use Admin-issued Email &amp; Password</li>
            </ul>
        </div>
    );
};

export default Login;
