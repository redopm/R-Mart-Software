import React, { useState, useEffect, useRef } from 'react';
import { RecaptchaVerifier, linkWithPhoneNumber } from 'firebase/auth';
import { ShieldCheck, Smartphone, CheckCircle2, Loader2 } from 'lucide-react';
import { auth } from '../firebase';
import api from '../services/api';

function formatE164Indian(raw) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('+')) {
        const cleaned = '+' + trimmed.slice(1).replace(/\D/g, '');
        return cleaned.length >= 11 ? cleaned : '';
    }
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length === 10) return `+91${digits}`;
    if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
    if (digits.length >= 11) return `+${digits}`;
    return '';
}

export default function PhoneVerifyWidget({ initialPhone = '', verifiedAt = null, onVerified }) {
    const [phoneInput, setPhoneInput] = useState(initialPhone || '');
    const [otpCode, setOtpCode] = useState('');
    const [confirmResult, setConfirmResult] = useState(null);
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState('');
    const [err, setErr] = useState('');
    const containerRef = useRef(null);
    const verifierRef = useRef(null);

    useEffect(() => {
        if (initialPhone && !phoneInput) {
            setPhoneInput(initialPhone);
        }
    }, [initialPhone, phoneInput]);

    useEffect(() => {
        return () => {
            if (verifierRef.current) {
                try {
                    verifierRef.current.clear();
                } catch {}
                verifierRef.current = null;
            }
        };
    }, []);

    const syncVerifiedTokenToBackend = async () => {
        if (!auth.currentUser) throw new Error('Please sign in first.');
        const freshToken = await auth.currentUser.getIdToken(true);
        const res = await api.post('/shop/verify-phone', { phone_id_token: freshToken });
        onVerified?.(res.data);
        setMsg(`Verified mobile number ${res.data.phone} via Firebase SMS OTP!`);
        setConfirmResult(null);
        setOtpCode('');
    };

    const handleSendOtp = async () => {
        setErr('');
        setMsg('');
        const e164 = formatE164Indian(phoneInput || initialPhone);
        if (!e164) {
            setErr('Enter a valid 10-digit Indian mobile number (e.g. 9876543210).');
            return;
        }
        if (!auth.currentUser) {
            setErr('Session expired. Please sign in again.');
            return;
        }

        // If Firebase user already verified this phone number previously, sync immediately
        if (auth.currentUser.phoneNumber === e164) {
            setBusy(true);
            try {
                await syncVerifiedTokenToBackend();
            } catch (e) {
                setErr(e?.response?.data?.detail || e?.message || 'Could not sync verified phone.');
            } finally {
                setBusy(false);
            }
            return;
        }

        setBusy(true);
        try {
            if (verifierRef.current) {
                try {
                    verifierRef.current.clear();
                } catch {}
                verifierRef.current = null;
            }
            const verifier = new RecaptchaVerifier(auth, containerRef.current, {
                size: 'invisible',
            });
            verifierRef.current = verifier;
            const confirmation = await linkWithPhoneNumber(auth.currentUser, e164, verifier);
            setConfirmResult(confirmation);
            setMsg(`6-digit SMS OTP sent to ${e164}.`);
        } catch (error) {
            const code = error?.code || '';
            if (code === 'auth/provider-already-linked' || code === 'auth/credential-already-in-use') {
                try {
                    if (auth.currentUser?.phoneNumber) {
                        await syncVerifiedTokenToBackend();
                        return;
                    }
                    setErr('This mobile number is already linked to another Firebase account.');
                } catch (e2) {
                    setErr(e2?.response?.data?.detail || 'Mobile already linked in Firebase.');
                }
            } else if (code === 'auth/operation-not-allowed') {
                setErr('Enable "Phone" Sign-in provider in Firebase Console -> Authentication -> Sign-in method first.');
            } else if (code === 'auth/too-many-requests') {
                setErr('Too many SMS attempts. Wait a few minutes or check Firebase SMS quota.');
            } else if (code === 'auth/invalid-phone-number') {
                setErr('Invalid phone number format. Use 10 digits or +91XXXXXXXXXX.');
            } else {
                setErr(error?.message || 'Failed to send SMS OTP.');
            }
        } finally {
            setBusy(false);
        }
    };

    const handleConfirmOtp = async () => {
        if (!confirmResult || otpCode.trim().length < 6) {
            setErr('Enter the 6-digit SMS OTP code.');
            return;
        }
        setErr('');
        setMsg('');
        setBusy(true);
        try {
            await confirmResult.confirm(otpCode.trim());
            await syncVerifiedTokenToBackend();
        } catch (error) {
            const code = error?.code || '';
            if (code === 'auth/invalid-verification-code') {
                setErr('Incorrect OTP code. Check the SMS and try again.');
            } else if (code === 'auth/code-expired') {
                setErr('OTP expired. Click "Send SMS OTP" again.');
                setConfirmResult(null);
            } else {
                setErr(error?.response?.data?.detail || error?.message || 'OTP verification failed.');
            }
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                    <Smartphone size={14} className="text-orange-600" />
                    <span>Firebase SMS Mobile Verification</span>
                </div>
                {verifiedAt ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-extrabold">
                        <CheckCircle2 size={12} /> Mobile Verified via SMS
                    </span>
                ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">
                        <ShieldCheck size={12} /> Pending SMS Verification
                    </span>
                )}
            </div>

            {err && (
                <div className="text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
                    {err}
                </div>
            )}
            {msg && (
                <div className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                    {msg}
                </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
                <input
                    type="tel"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="10-digit mobile (e.g. 9876543210)"
                    className="flex-1 min-w-[180px] border border-gray-200 bg-white rounded-lg px-3 py-1.5 text-xs font-semibold outline-none focus:ring-2 focus:ring-orange-500"
                />
                <button
                    type="button"
                    onClick={handleSendOtp}
                    disabled={busy}
                    className="px-3 py-1.5 bg-slate-900 hover:bg-black text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                    {busy && !confirmResult && <Loader2 size={12} className="animate-spin" />}
                    {verifiedAt ? 'Re-Verify Mobile' : 'Send SMS OTP'}
                </button>
            </div>

            {confirmResult && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                        placeholder="Enter 6-digit OTP"
                        className="w-40 border border-orange-300 bg-white rounded-lg px-3 py-1.5 text-xs font-mono font-bold tracking-widest outline-none focus:ring-2 focus:ring-orange-500"
                    />
                    <button
                        type="button"
                        onClick={handleConfirmOtp}
                        disabled={busy}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                        {busy && <Loader2 size={12} className="animate-spin" />}
                        Verify OTP
                    </button>
                </div>
            )}

            <div ref={containerRef} />
        </div>
    );
}
