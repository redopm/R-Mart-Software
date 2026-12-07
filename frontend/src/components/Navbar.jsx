import React, { useState, useEffect } from 'react';
import { Store, LogOut, PauseCircle, Wifi, WifiOff, RefreshCw } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { getPendingSales, syncPendingSales } from '../utils/offlineStore';

const Navbar = ({ heldCount = 0, onOpenHeldBills }) => {
    const { saleType, setSaleType } = useCart();
    const { user, shopProfile, logout } = useAuth();
    const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
    const [pendingCount, setPendingCount] = useState(0);
    const [syncing, setSyncing] = useState(false);

    const refreshPending = async () => {
        const list = await getPendingSales();
        setPendingCount(list.length);
    };

    useEffect(() => {
        refreshPending();
        const handleOnline = () => setIsOnline(true);
        const handleOffline = () => setIsOnline(false);
        const handlePendingUpdate = (e) => {
            if (typeof e.detail?.count === 'number') setPendingCount(e.detail.count);
            else refreshPending();
        };

        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        window.addEventListener('chhotashop:pending-sync-updated', handlePendingUpdate);
        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
            window.removeEventListener('chhotashop:pending-sync-updated', handlePendingUpdate);
        };
    }, []);

    const handleManualSync = async () => {
        if (!isOnline || syncing) return;
        setSyncing(true);
        try {
            await syncPendingSales(api);
            await refreshPending();
        } finally {
            setSyncing(false);
        }
    };

    return (
        <nav className="bg-white border-b border-orange-200 px-4 md:px-6 py-2.5 flex flex-wrap justify-between items-center gap-3 shadow-sm shrink-0">
            {/* Brand & Store */}
            <div className="flex items-center gap-2 text-orange-600">
                <Store size={24} />
                <div>
                    <h1 className="text-lg font-bold tracking-tight leading-none">
                        {shopProfile?.name || 'ChhotaShop POS'}
                    </h1>
                </div>
            </div>

            {/* Pricing Toggle + Held Bills */}
            <div className="flex items-center gap-3">
                <div className="flex bg-gray-100 p-1 rounded-lg">
                    <button
                        onClick={() => setSaleType('retail')}
                        className={`px-3 py-1 rounded-md text-xs font-bold transition-colors ${
                            saleType === 'retail'
                                ? 'bg-white text-orange-600 shadow-sm border border-orange-100'
                                : 'text-gray-500 hover:text-gray-700'
                        }`}
                    >
                        Retail
                    </button>
                    <button
                        onClick={() => setSaleType('wholesale')}
                        className={`px-3 py-1 rounded-md text-xs font-bold transition-colors ${
                            saleType === 'wholesale'
                                ? 'bg-white text-orange-600 shadow-sm border border-orange-100'
                                : 'text-gray-500 hover:text-gray-700'
                        }`}
                    >
                        Wholesale (F3)
                    </button>
                </div>

                {onOpenHeldBills && (
                    <button
                        onClick={onOpenHeldBills}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-xs font-bold transition"
                    >
                        <PauseCircle size={15} />
                        Held (F6)
                        {heldCount > 0 && (
                            <span className="bg-amber-600 text-white px-1.5 py-0.2 rounded-full text-[10px]">
                                {heldCount}
                            </span>
                        )}
                    </button>
                )}
            </div>

            {/* Online/Offline Status + User */}
            <div className="flex items-center gap-3 text-gray-600">
                <div className="flex items-center gap-1.5">
                    <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border ${
                            isOnline
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                    >
                        {isOnline ? <Wifi size={12} /> : <WifiOff size={12} />}
                        {isOnline ? 'Online' : 'Offline Mode'}
                    </span>

                    {pendingCount > 0 && (
                        <button
                            onClick={handleManualSync}
                            disabled={!isOnline || syncing}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-orange-100 text-orange-800 border border-orange-200 hover:bg-orange-200 disabled:opacity-60"
                            title="Sync offline queued bills to server"
                        >
                            <RefreshCw size={12} className={syncing ? 'animate-spin' : ''} />
                            {pendingCount} Pending
                        </button>
                    )}
                </div>

                <div className="hidden sm:flex flex-col text-right">
                    <span className="text-xs font-bold text-gray-800">{user?.username || 'Admin'}</span>
                    <span className="text-[10px] text-green-600 uppercase font-bold tracking-wider">
                        {user?.role || 'admin'}
                    </span>
                </div>
                <button
                    onClick={logout}
                    className="hover:bg-red-50 hover:text-red-500 p-1.5 rounded-full transition-colors"
                    title="Logout"
                >
                    <LogOut size={19} />
                </button>
            </div>
        </nav>
    );
};

export default Navbar;
