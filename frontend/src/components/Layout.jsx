import React, { useState, useEffect } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
    Store,
    ReceiptText,
    Banknote,
    PieChart,
    LogOut,
    Settings,
    Package,
    ShoppingCart,
    Building,
    ChevronDown,
    FileText,
    CreditCard,
    RefreshCw,
    Tags,
    ClipboardList,
    ShoppingBag,
    LayoutDashboard,
    RotateCcw,
    Crown,
    Download,
    Wallet,
    Shield,
    Plus,
    Vault,
    Camera,
    Wrench,
    CalendarClock,
    Database,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { auth } from '../firebase';
import api from '../services/api';
import { syncPendingSales } from '../utils/offlineStore';
import SubscriptionGateModal from './SubscriptionGateModal';

const Layout = () => {
    const { user, shopProfile, subscription, subscriptionBlocked, setSubscriptionBlocked } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    const isPurchasesActive = ['/vendors', '/purchases', '/bills', '/payments-made', '/vendor-credits'].includes(location.pathname);
    const isSalesWholesaleActive = ['/sales-orders', '/picklists', '/price-lists'].includes(location.pathname);
    const [openMenus, setOpenMenus] = useState({
        Purchases: isPurchasesActive,
        'Sales & Wholesale': isSalesWholesaleActive,
    });
    const [installPrompt, setInstallPrompt] = useState(null);
    const [quickOpen, setQuickOpen] = useState(false);

    // Auto-sync offline sales whenever connection is online
    useEffect(() => {
        const trySync = () => {
            if (navigator.onLine) {
                syncPendingSales(api).catch(() => {});
            }
        };
        trySync();
        window.addEventListener('online', trySync);
        return () => window.removeEventListener('online', trySync);
    }, []);

    // Capture PWA install prompt
    useEffect(() => {
        const handler = (e) => {
            e.preventDefault();
            setInstallPrompt(e);
        };
        window.addEventListener('beforeinstallprompt', handler);
        return () => window.removeEventListener('beforeinstallprompt', handler);
    }, []);

    const handleInstallApp = async () => {
        if (!installPrompt) return;
        installPrompt.prompt();
        await installPrompt.userChoice;
        setInstallPrompt(null);
    };

    const toggleMenu = (label) => {
        setOpenMenus((prev) => ({ ...prev, [label]: !prev[label] }));
    };

    const handleLogout = async () => {
        try {
            await auth.signOut();
            navigate('/login');
        } catch (error) {
            console.error('Logout failed', error);
        }
    };

    const role = user?.role || 'cashier';
    const isAdmin = role === 'admin';
    const canPos = role === 'admin' || role === 'cashier';
    const canInventory = role === 'admin' || role === 'inventory_manager';

    const roleLabel =
        role === 'admin'
            ? 'Owner / Admin'
            : role === 'inventory_manager'
            ? 'Inventory Manager'
            : 'Cashier';

    const navItems = [
        ...(isAdmin ? [{ path: '/dashboard', label: 'Home & Checklist', icon: <LayoutDashboard size={20} /> }] : []),
        ...(canPos ? [{ path: '/', label: 'POS Billing', icon: <Store size={20} /> }] : []),
        ...(canPos ? [{ path: '/sessions', label: 'Cash Register', icon: <Vault size={20} /> }] : []),
        ...(canInventory
            ? [
                  { path: '/inventory', label: 'Inventory', icon: <Package size={20} /> },
                  {
                      label: 'Purchases',
                      icon: <ShoppingCart size={20} />,
                      children: [
                          { path: '/vendors', label: 'Vendors', icon: <Building size={16} /> },
                          { path: '/purchases', label: 'Purchase Orders', icon: <FileText size={16} /> },
                          { path: '/bills', label: 'Bills', icon: <ReceiptText size={16} /> },
                          { path: '/payments-made', label: 'Payments Made', icon: <CreditCard size={16} /> },
                          { path: '/vendor-credits', label: 'Vendor Credits', icon: <RefreshCw size={16} /> },
                      ],
                  },
                  {
                      label: 'Sales & Wholesale',
                      icon: <ShoppingBag size={20} />,
                      children: [
                          { path: '/sales-orders', label: 'Sales Orders', icon: <FileText size={16} /> },
                          { path: '/picklists', label: 'Picklists', icon: <ClipboardList size={16} /> },
                          { path: '/price-lists', label: 'Price Lists', icon: <Tags size={16} /> },
                      ],
                  },
              ]
            : []),
        ...(canPos
            ? [
                  { path: '/sales', label: 'Sales History', icon: <ReceiptText size={20} /> },
                  { path: '/returns', label: 'Returns & Refunds', icon: <RotateCcw size={20} /> },
                  { path: '/payments', label: 'Payments & Udhaar', icon: <Banknote size={20} /> },
              ]
            : []),
        ...(isAdmin
            ? [
                  { path: '/expenses', label: 'Expenses & Kharcha', icon: <Wallet size={20} /> },
                  { path: '/reports', label: 'All Reports & GST', icon: <PieChart size={20} /> },
                  { path: '/staff', label: 'Staff & Audit Log', icon: <Shield size={20} /> },
                  { path: '/business', label: 'Settings & Backup', icon: <Settings size={20} /> },
              ]
            : []),
    ];

    const quickGroups = [
        ...(canInventory
            ? [
                  {
                      title: 'Inventory',
                      items: [
                          { label: '+ New Item', to: '/inventory?action=new-item', icon: <Package size={14} /> },
                          { label: '+ Scan Stock', to: '/inventory?action=scan', icon: <Camera size={14} /> },
                          { label: '+ Add Batch', to: '/inventory?action=new-batch', icon: <CalendarClock size={14} /> },
                          { label: '+ Adjustment', to: '/inventory?action=new-adjustment', icon: <Wrench size={14} /> },
                      ],
                  },
              ]
            : []),
        ...(canPos
            ? [
                  {
                      title: 'Sales & Cash',
                      items: [
                          { label: '+ New POS Bill', to: '/', icon: <Store size={14} /> },
                          { label: '+ Cash Shift', to: '/sessions', icon: <Vault size={14} /> },
                          { label: '+ Return Bill', to: '/returns', icon: <RotateCcw size={14} /> },
                          { label: '+ Collect Udhaar', to: '/payments', icon: <Banknote size={14} /> },
                      ],
                  },
              ]
            : []),
        ...(canInventory
            ? [
                  {
                      title: 'Purchases',
                      items: [
                          { label: '+ New Vendor', to: '/vendors', icon: <Building size={14} /> },
                          { label: '+ Purchase Order', to: '/purchases', icon: <FileText size={14} /> },
                          { label: '+ Vendor Bill', to: '/bills', icon: <ReceiptText size={14} /> },
                          { label: '+ Vendor Credit', to: '/vendor-credits', icon: <RefreshCw size={14} /> },
                      ],
                  },
              ]
            : []),
        ...(isAdmin
            ? [
                  {
                      title: 'Admin',
                      items: [
                          { label: '+ Record Expense', to: '/expenses', icon: <Wallet size={14} /> },
                          { label: '+ Add Staff', to: '/staff', icon: <Shield size={14} /> },
                          { label: 'Export Backup', to: '/business?tab=backup', icon: <Database size={14} /> },
                      ],
                  },
              ]
            : []),
    ];

    return (
        <div className="flex h-screen bg-gray-50 overflow-hidden text-gray-800">
            {/* Sidebar */}
            <aside className="w-64 bg-white border-r border-gray-200 shadow-sm flex flex-col shrink-0 print:hidden">
                {/* Branding + Global Quick Create (+) */}
                <div className="p-4 border-b border-orange-100 bg-orange-50/50 relative flex items-center justify-between gap-2">
                    <div className="min-w-0">
                        <h1 className="text-2xl font-black text-orange-600 tracking-tight leading-none">ChhotaShop.</h1>
                        <p className="text-[11px] font-bold text-gray-500 uppercase tracking-widest mt-1 truncate">
                            {shopProfile?.name || 'ERP Dashboard'}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => setQuickOpen((o) => !o)}
                        className="w-9 h-9 rounded-xl bg-orange-600 hover:bg-orange-700 text-white flex items-center justify-center shadow-md shadow-orange-500/20 shrink-0 transition"
                        title="Quick Create (+)"
                    >
                        <Plus size={20} />
                    </button>

                    {quickOpen && (
                        <>
                            <div className="fixed inset-0 z-40" onClick={() => setQuickOpen(false)} />
                            <div className="absolute left-4 top-16 w-72 bg-white border border-gray-200 rounded-2xl shadow-2xl z-50 p-3 space-y-3 max-h-[80vh] overflow-y-auto">
                                <div className="text-[10px] font-black uppercase tracking-widest text-gray-400 px-1">
                                    Quick Create
                                </div>
                                {quickGroups.map((grp) => (
                                    <div key={grp.title}>
                                        <p className="text-[11px] font-bold text-gray-500 uppercase px-1 mb-1">
                                            {grp.title}
                                        </p>
                                        <div className="grid grid-cols-2 gap-1">
                                            {grp.items.map((qi) => (
                                                <button
                                                    key={qi.label}
                                                    type="button"
                                                    onClick={() => {
                                                        setQuickOpen(false);
                                                        navigate(qi.to);
                                                    }}
                                                    className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-gray-700 hover:bg-orange-50 hover:text-orange-700 text-left transition"
                                                >
                                                    <span className="text-orange-500 shrink-0">{qi.icon}</span>
                                                    <span className="truncate">{qi.label}</span>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </>
                    )}
                </div>

                {/* Trial / Subscription Banner */}
                {subscription && subscription.effective_status !== 'active' && (
                    <div
                        onClick={() => isAdmin && navigate('/business')}
                        className={`mx-3 mt-3 p-2.5 rounded-xl border text-xs transition ${
                            isAdmin ? 'cursor-pointer ' : ''
                        }${
                            subscription.effective_status === 'expired'
                                ? 'bg-red-50 border-red-200 text-red-700'
                                : 'bg-amber-50 border-amber-200 text-amber-800'
                        }`}
                    >
                        <div className="font-bold flex items-center justify-between">
                            <span className="flex items-center gap-1">
                                <Crown size={13} />
                                {subscription.effective_status === 'expired'
                                    ? 'Plan Expired'
                                    : `Trial: ${subscription.days_remaining}d left`}
                            </span>
                            {isAdmin && <span className="underline">Upgrade</span>}
                        </div>
                    </div>
                )}

                {/* Navigation Links */}
                <nav className="flex-1 p-3.5 space-y-1 overflow-y-auto">
                    {navItems.map((item) =>
                        item.children ? (
                            (() => {
                                const isGroupActive = item.children.some((c) => location.pathname === c.path);
                                return (
                                    <div key={item.label} className="flex flex-col mb-1">
                                        <button
                                            onClick={() => toggleMenu(item.label)}
                                            className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl font-medium transition-all duration-200 text-sm ${
                                                isGroupActive && !openMenus[item.label]
                                                    ? 'text-orange-600 bg-orange-50'
                                                    : 'text-gray-600 hover:bg-orange-50 hover:text-orange-600'
                                            }`}
                                        >
                                            <div className="flex items-center gap-3">
                                                {item.icon}
                                                <span>{item.label}</span>
                                            </div>
                                            <ChevronDown
                                                size={16}
                                                className={`transition-transform duration-200 ${
                                                    openMenus[item.label] ? 'rotate-180' : ''
                                                }`}
                                            />
                                        </button>

                                        {openMenus[item.label] && (
                                            <div className="pl-10 pr-2 mt-1 space-y-1 overflow-hidden flex flex-col">
                                                {item.children.map((child) => (
                                                    <NavLink
                                                        key={child.path}
                                                        to={child.path}
                                                        className={({ isActive }) =>
                                                            `flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-200 ${
                                                                isActive
                                                                    ? 'bg-orange-100 text-orange-700 font-bold'
                                                                    : 'text-gray-500 hover:bg-gray-100 hover:text-gray-900'
                                                            }`
                                                        }
                                                    >
                                                        {child.icon}
                                                        <span>{child.label}</span>
                                                    </NavLink>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                );
                            })()
                        ) : (
                            <NavLink
                                key={item.path}
                                to={item.path}
                                end={item.path === '/'}
                                className={({ isActive }) =>
                                    `flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-medium text-sm transition-all duration-200 ${
                                        isActive
                                            ? 'bg-orange-600 text-white shadow-md shadow-orange-500/20'
                                            : 'text-gray-600 hover:bg-orange-50 hover:text-orange-600'
                                    }`
                                }
                            >
                                {item.icon}
                                <span>{item.label}</span>
                            </NavLink>
                        )
                    )}
                </nav>

                {/* User Profile, PWA Install & Logout */}
                <div className="p-3.5 border-t border-gray-100 bg-gray-50/50 space-y-2">
                    {installPrompt && (
                        <button
                            onClick={handleInstallApp}
                            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-orange-700 bg-orange-50 hover:bg-orange-100 rounded-lg border border-orange-200 transition"
                        >
                            <Download size={14} /> Install Offline App
                        </button>
                    )}

                    <div className="flex items-center gap-3 px-2 py-1.5">
                        <div className="w-9 h-9 rounded-full bg-orange-100 flex items-center justify-center text-orange-600 font-bold border border-orange-200 shrink-0">
                            {user?.username?.charAt(0).toUpperCase() || 'A'}
                        </div>
                        <div className="flex flex-col min-w-0">
                            <span className="text-sm font-bold text-gray-800 lowercase truncate">
                                {user?.username || 'Staff'}
                            </span>
                            <span className="text-xs text-gray-500">{roleLabel}</span>
                        </div>
                    </div>
                    <button
                        onClick={handleLogout}
                        className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition-colors border border-red-100"
                    >
                        <LogOut size={16} />
                        Logout
                    </button>
                </div>
            </aside>

            {/* Main Content Area */}
            <main className="flex-1 flex flex-col overflow-hidden relative">
                <Outlet />
            </main>

            {subscriptionBlocked && (
                <SubscriptionGateModal onClose={() => setSubscriptionBlocked(false)} />
            )}
        </div>
    );
};

export default Layout;
