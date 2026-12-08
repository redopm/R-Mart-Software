import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { auth, googleProvider } from '../firebase';
import {
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    signInWithPopup,
    sendPasswordResetEmail,
    sendEmailVerification,
    signOut as firebaseSignOut,
    onAuthStateChanged,
} from 'firebase/auth';
import api from '../services/api';
import { cacheShopProfile, getCachedShopProfile } from '../utils/offlineStore';

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [shopProfile, setShopProfile] = useState(null);
    const [subscriptionBlocked, setSubscriptionBlocked] = useState(false);
    const [loading, setLoading] = useState(true);

    const refreshShopProfile = useCallback(async () => {
        if (!auth.currentUser) return null;
        try {
            const res = await api.get('/shop/profile');
            setShopProfile(res.data);
            await cacheShopProfile(res.data);
            if (res.data?.is_active) {
                setSubscriptionBlocked(false);
            }
            if (res.data?.user_role) {
                setUser((prev) => (prev ? { ...prev, role: res.data.user_role } : prev));
            }
            return res.data;
        } catch (err) {
            const cached = await getCachedShopProfile();
            if (cached) {
                setShopProfile(cached);
                if (cached.user_role) {
                    setUser((prev) => (prev ? { ...prev, role: cached.user_role } : prev));
                }
                return cached;
            }
            return null;
        }
    }, []);

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
            if (currentUser) {
                setUser({
                    uid: currentUser.uid,
                    email: currentUser.email,
                    username: currentUser.email.split('@')[0],
                    role: 'cashier',
                    emailVerified: Boolean(currentUser.emailVerified),
                });
                await refreshShopProfile();
            } else {
                setUser(null);
                setShopProfile(null);
                setSubscriptionBlocked(false);
            }
            setLoading(false);
        });

        return () => unsubscribe();
    }, [refreshShopProfile]);

    useEffect(() => {
        const onSubRequired = () => setSubscriptionBlocked(true);
        window.addEventListener('chhotashop:subscription-required', onSubRequired);
        return () => window.removeEventListener('chhotashop:subscription-required', onSubRequired);
    }, []);

    const login = async (email, password) => {
        try {
            await signInWithEmailAndPassword(auth, email, password);
            return { success: true };
        } catch (error) {
            let msg = 'Invalid email or password.';
            if (error.code === 'auth/user-not-found') msg = 'No user found with this email.';
            if (error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential')
                msg = 'Incorrect email or password.';
            if (error.code === 'auth/invalid-email') msg = 'Invalid email format.';
            if (error.code === 'auth/network-request-failed') msg = 'Network error. Check connection.';
            return { success: false, error: msg };
        }
    };

    const signup = async (email, password, shopName, phone, businessType = 'retail') => {
        try {
            const cred = await createUserWithEmailAndPassword(auth, email, password);
            sendEmailVerification(cred.user).catch(() => {});
            const cleanType = ['retail', 'sweet_shop', 'restaurant', 'pharmacy'].includes(businessType)
                ? businessType
                : 'retail';
            try {
                await api.post('/shop/accept-terms', { terms_version: '2026-12' }).catch(() => {});
                const prof = await api.get('/shop/profile');
                const cleanName = shopName?.trim() || prof.data?.name || 'My ChhotaShop';
                const isSweet = cleanType === 'sweet_shop';
                await api.put('/shop/profile', {
                    ...prof.data,
                    name: cleanName,
                    upi_merchant_name: cleanName,
                    phone: phone?.trim() || prof.data?.phone || '',
                    business_type: cleanType,
                    enable_token_slip: isSweet ? true : Boolean(prof.data?.enable_token_slip),
                    token_counter_label: isSweet
                        ? 'SWEET COUNTER DELIVERY'
                        : prof.data?.token_counter_label || 'COUNTER / DELIVERY COPY',
                });
                await refreshShopProfile();
            } catch {}
            return { success: true };
        } catch (error) {
            let msg = 'Registration failed.';
            if (error.code === 'auth/email-already-in-use') msg = 'This email is already registered. Please Sign In.';
            if (error.code === 'auth/weak-password') msg = 'Password must be at least 6 characters.';
            if (error.code === 'auth/invalid-email') msg = 'Invalid email format.';
            return { success: false, error: msg };
        }
    };

    const loginWithGoogle = async () => {
        try {
            await signInWithPopup(auth, googleProvider);
            await api.post('/shop/accept-terms', { terms_version: '2026-12' }).catch(() => {});
            await refreshShopProfile();
            return { success: true };
        } catch (error) {
            let msg = 'Google sign-in failed.';
            if (error.code === 'auth/popup-closed-by-user') msg = 'Google sign-in popup was closed.';
            if (error.code === 'auth/popup-blocked') msg = 'Popup blocked by browser. Please allow popups and try again.';
            if (error.code === 'auth/operation-not-allowed') msg = 'Google Sign-In is not enabled in Firebase Console yet.';
            if (error.code === 'auth/unauthorized-domain') msg = 'This domain is not authorized in Firebase Auth settings.';
            return { success: false, error: msg };
        }
    };

    const resetPassword = async (email) => {
        try {
            await sendPasswordResetEmail(auth, email);
            return { success: true };
        } catch (error) {
            return { success: false, error: error.message || 'Could not send reset email.' };
        }
    };

    const logout = async () => {
        await firebaseSignOut(auth);
    };

    const resendVerificationEmail = async () => {
        if (!auth.currentUser) return { success: false, error: 'Not signed in.' };
        try {
            await sendEmailVerification(auth.currentUser);
            return { success: true };
        } catch (error) {
            return { success: false, error: error?.message || 'Could not send verification email.' };
        }
    };

    const reloadAuthUser = async () => {
        if (!auth.currentUser) return false;
        try {
            await auth.currentUser.reload();
            await auth.currentUser.getIdToken(true);
            const verified = Boolean(auth.currentUser.emailVerified);
            setUser((prev) => (prev ? { ...prev, emailVerified: verified } : prev));
            return verified;
        } catch {
            return false;
        }
    };

    const subscription = shopProfile
        ? {
              plan_type: shopProfile.plan_type,
              subscription_status: shopProfile.subscription_status,
              effective_status: shopProfile.effective_status,
              is_active: shopProfile.is_active,
              days_remaining: shopProfile.days_remaining,
              trial_ends_at: shopProfile.trial_ends_at,
              subscription_ends_at: shopProfile.subscription_ends_at,
              yearly_price_inr: shopProfile.yearly_price_inr || 2999,
              razorpay_configured: shopProfile.razorpay_configured,
          }
        : null;

    return (
        <AuthContext.Provider
            value={{
                user,
                loading,
                login,
                signup,
                loginWithGoogle,
                resetPassword,
                logout,
                resendVerificationEmail,
                reloadAuthUser,
                shopProfile,
                subscription,
                refreshShopProfile,
                subscriptionBlocked,
                setSubscriptionBlocked,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
};
