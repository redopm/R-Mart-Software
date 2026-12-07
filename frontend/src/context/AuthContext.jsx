import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { auth } from '../firebase';
import {
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    sendPasswordResetEmail,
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

    const signup = async (email, password, shopName) => {
        try {
            await createUserWithEmailAndPassword(auth, email, password);
            if (shopName && shopName.trim()) {
                try {
                    const prof = await api.get('/shop/profile');
                    await api.put('/shop/profile', {
                        ...prof.data,
                        name: shopName.trim(),
                        upi_merchant_name: shopName.trim(),
                    });
                    await refreshShopProfile();
                } catch {}
            }
            return { success: true };
        } catch (error) {
            let msg = 'Registration failed.';
            if (error.code === 'auth/email-already-in-use') msg = 'This email is already registered. Please Sign In.';
            if (error.code === 'auth/weak-password') msg = 'Password must be at least 6 characters.';
            if (error.code === 'auth/invalid-email') msg = 'Invalid email format.';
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
                resetPassword,
                logout,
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
