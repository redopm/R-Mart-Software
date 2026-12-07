import React, { useState, useEffect } from 'react';
import { Store, LogOut, PauseCircle, Wifi, WifiOff, RefreshCw, Scale, X, Bluetooth } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useWeighingScale } from '../hooks/useWeighingScale';
import { useBluetoothPrinter } from '../hooks/useBluetoothPrinter';
import { getIndustryConfig } from '../utils/industryConfig';
import api from '../services/api';
import { getPendingSales, syncPendingSales } from '../utils/offlineStore';

const Navbar = ({ heldCount = 0, onOpenHeldBills }) => {
    const { saleType, setSaleType } = useCart();
    const { user, shopProfile, logout } = useAuth();
    const industry = getIndustryConfig(shopProfile?.business_type);
    const {
        isSerialSupported,
        connected,
        active,
        liveWeightKg,
        scaleError,
        connectScale,
        disconnectScale,
        tareScale,
        demoEnabled,
        setDemoEnabled,
        demoWeightKg,
        setDemoWeightKg,
    } = useWeighingScale();

    const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
    const [pendingCount, setPendingCount] = useState(0);
    const [syncing, setSyncing] = useState(false);
    const [scalePopover, setScalePopover] = useState(false);
    const {
        isBluetoothSupported,
        connected: btConnected,
        printerName: btPrinterName,
        connectPrinter,
        disconnectPrinter,
    } = useBluetoothPrinter();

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
        <nav className="bg-white border-b border-orange-200 px-4 md:px-6 py-2.5 flex flex-wrap justify-between items-center gap-3 shadow-sm shrink-0 relative">
            {/* Brand & Store */}
            <div className="flex items-center gap-2 text-orange-600">
                <Store size={24} />
                <div>
                    <h1 className="text-lg font-bold tracking-tight leading-none">
                        {shopProfile?.name || 'ChhotaShop POS'}
                    </h1>
                </div>
            </div>

            {/* Pricing Toggle + Held Bills + Scale */}
            <div className="flex flex-wrap items-center gap-2.5">
                {industry.showWholesale && (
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
                )}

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

                {/* Digital Weighing Scale Pill */}
                {industry.showWeighingScale && (
                <div className="relative">
                    <button
                        onClick={() => setScalePopover(!scalePopover)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                            active
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                        }`}
                        title="Digital Weighing Scale (USB / Test Mode)"
                    >
                        <Scale size={15} />
                        {active ? `${liveWeightKg.toFixed(3)} kg` : 'Scale'}
                    </button>

                    {scalePopover && (
                        <div className="absolute right-0 mt-2 w-72 bg-white border border-gray-200 rounded-xl shadow-2xl p-4 z-50 space-y-3 text-xs">
                            <div className="flex justify-between items-center border-b pb-2">
                                <span className="font-bold text-gray-800 flex items-center gap-1.5">
                                    <Scale size={15} className="text-orange-600" /> Digital Weighing Scale
                                </span>
                                <button onClick={() => setScalePopover(false)} className="text-gray-400 hover:text-gray-700">
                                    <X size={15} />
                                </button>
                            </div>

                            {scaleError && (
                                <div className="p-2 bg-red-50 text-red-700 rounded border border-red-200">
                                    {scaleError}
                                </div>
                            )}

                            <div className="bg-gray-50 rounded-lg p-3 text-center border">
                                <span className="text-[10px] font-bold uppercase text-gray-400 block">Live Weight Reading</span>
                                <span className="text-2xl font-black text-emerald-700 font-mono">
                                    {liveWeightKg.toFixed(3)} kg
                                </span>
                            </div>

                            <div className="flex gap-2">
                                {connected ? (
                                    <button
                                        onClick={disconnectScale}
                                        className="flex-1 py-2 bg-red-50 text-red-700 border border-red-200 rounded-lg font-bold"
                                    >
                                        Disconnect USB
                                    </button>
                                ) : (
                                    <button
                                        onClick={() => connectScale()}
                                        disabled={!isSerialSupported}
                                        className="flex-1 py-2 bg-orange-600 hover:bg-orange-700 disabled:bg-gray-300 text-white rounded-lg font-bold"
                                    >
                                        Connect USB Scale
                                    </button>
                                )}
                                <button
                                    onClick={tareScale}
                                    className="px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-bold"
                                >
                                    Tare (0)
                                </button>
                            </div>

                            <div className="border-t pt-2.5 space-y-2">
                                <label className="flex items-center justify-between font-bold text-gray-700 cursor-pointer">
                                    <span>Test / Manual Scale Mode</span>
                                    <input
                                        type="checkbox"
                                        checked={demoEnabled}
                                        onChange={(e) => setDemoEnabled(e.target.checked)}
                                        className="accent-emerald-600"
                                    />
                                </label>
                                {demoEnabled && (
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="number"
                                            step="0.05"
                                            min="0"
                                            value={demoWeightKg}
                                            onChange={(e) => setDemoWeightKg(e.target.value)}
                                            className="flex-1 border rounded px-2 py-1 font-bold"
                                        />
                                        <span className="font-bold text-gray-500">kg</span>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>
                )}

                {/* Bluetooth Thermal Printer Indicator */}
                {isBluetoothSupported && (
                    <button
                        type="button"
                        onClick={() => (btConnected ? disconnectPrinter() : connectPrinter())}
                        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition ${
                            btConnected
                                ? 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
                                : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                        }`}
                        title={btConnected ? `BT Printer Connected: ${btPrinterName} (click to disconnect)` : 'Pair Bluetooth Thermal Printer'}
                    >
                        <Bluetooth size={14} />
                        <span className="hidden md:inline">{btConnected ? btPrinterName : 'BT Printer'}</span>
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
