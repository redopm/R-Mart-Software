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
    Pin,
    PinOff,
    UtensilsCrossed,
    ShieldAlert,
    AlertTriangle,
    X,
    Mail,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { auth } from '../firebase';
import api from '../services/api';
import { syncPendingSales } from '../utils/offlineStore';
import { BUSINESS_TYPES, getIndustryConfig } from '../utils/industryConfig';
import SubscriptionGateModal from './SubscriptionGateModal';
import ProfileDrawer from './ProfileDrawer';

const Layout = () => {
    const { user, shopProfile, subscription, subscriptionBlocked, setSubscriptionBlocked, refreshShopProfile, resendVerificationEmail, reloadAuthUser } = useAuth();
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
    const [profileOpen, setProfileOpen] = useState(false);
    const [sidebarHovered, setSidebarHovered] = useState(false);
    const [sidebarPinned, setSidebarPinned] = useState(
        () => localStorage.getItem('chhotashop_sidebar_pinned') === '1'
    );
    const [phonePromptDismissed, setPhonePromptDismissed] = useState(false);
    const [onboardingShopName, setOnboardingShopName] = useState('');
    const [onboardingPhone, setOnboardingPhone] = useState('');
    const [onboardingBusinessType, setOnboardingBusinessType] = useState('retail');
    const [savingPhone, setSavingPhone] = useState(false);
    const [expiryBannerDismissed, setExpiryBannerDismissed] = useState(false);
    const [emailBannerDismissed, setEmailBannerDismissed] = useState(false);
    const [emailActionMsg, setEmailActionMsg] = useState('');
    const isExpanded = sidebarPinned || sidebarHovered || quickOpen;
    const industry = getIndustryConfig(shopProfile?.business_type);

    const togglePin = () => {
        const next = !sidebarPinned;
        setSidebarPinned(next);
        localStorage.setItem('chhotashop_sidebar_pinned', next ? '1' : '0');
    };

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
    const showPhoneModal =
        isAdmin &&
        Boolean(shopProfile) &&
        !(shopProfile.phone || '').trim() &&
        !phonePromptDismissed;

    useEffect(() => {
        if (shopProfile?.name && !onboardingShopName) {
            setOnboardingShopName(shopProfile.name);
        }
    }, [shopProfile?.name, onboardingShopName]);

    const handleSaveOnboardingPhone = async (e) => {
        e.preventDefault();
        const digits = onboardingPhone.replace(/\D/g, '');
        if (digits.length < 10) {
            alert('Please enter a valid 10-digit Mobile / WhatsApp number.');
            return;
        }
        setSavingPhone(true);
        try {
            const cleanName = onboardingShopName.trim() || shopProfile?.name || 'My ChhotaShop';
            const isSweet = onboardingBusinessType === 'sweet_shop';
            await api.put('/shop/profile', {
                ...shopProfile,
                name: cleanName,
                upi_merchant_name: shopProfile?.upi_merchant_name || cleanName,
                phone: onboardingPhone.trim(),
                business_type: onboardingBusinessType,
                enable_token_slip: isSweet ? true : Boolean(shopProfile?.enable_token_slip),
            });
            await refreshShopProfile();
            setPhonePromptDismissed(true);
        } catch (err) {
            alert(err.response?.data?.detail || 'Could not save mobile number. Please try again.');
        } finally {
            setSavingPhone(false);
        }
    };
    const canPos = role === 'admin' || role === 'cashier';
    const canInventory = role === 'admin' || role === 'inventory_manager';

    const roleLabel =
        role === 'admin'
            ? 'Owner / Admin'
            : role === 'inventory_manager'
            ? 'Inventory Manager'
            : 'Cashier';

    const navItems = [
        ...(isAdmin ? [{ path: '/dashboard', label: 'Dashboard', icon: <LayoutDashboard size={20} /> }] : []),
        ...(canPos && industry.showTables ? [{ path: '/tables', label: 'Tables & KOT', icon: <UtensilsCrossed size={20} /> }] : []),
        ...(canPos ? [{ path: '/', label: industry.labels.pos, icon: <Store size={20} /> }] : []),
        ...(canPos ? [{ path: '/sessions', label: 'Cash Register', icon: <Vault size={20} /> }] : []),
        ...(canInventory
            ? [
                  { path: '/inventory', label: industry.labels.inventory, icon: <Package size={20} /> },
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
                  ...(industry.showSalesWholesaleMenu
                      ? [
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
                  ...(shopProfile?.is_super_admin
                      ? [{ path: '/super-admin', label: 'Founder Console', icon: <ShieldAlert size={20} /> }]
                      : []),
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
                          ...(industry.showTables ? [{ label: '+ Table / KOT', to: '/tables', icon: <UtensilsCrossed size={14} /> }] : []),
                          { label: `+ New ${industry.labels.pos}`, to: '/', icon: <Store size={14} /> },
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
        <div className="flex h-screen bg-gray-50 overflow-hidden text-gray-800 relative">
            {/* Layout Spacer so hovering the sidebar never squishes or shifts POS */}
            <div
                className={`${
                    sidebarPinned ? 'w-64' : 'w-[68px]'
                } shrink-0 transition-all duration-200 print:hidden`}
            />

            {/* Zoho-Style Slim Hover-Expand Sidebar */}
            <aside
                onMouseEnter={() => setSidebarHovered(true)}
                onMouseLeave={() => setSidebarHovered(false)}
                className={`fixed left-0 top-0 bottom-0 z-30 bg-white border-r border-gray-200 flex flex-col transition-all duration-200 print:hidden ${
                    isExpanded ? 'w-64 shadow-2xl' : 'w-[68px] shadow-sm'
                }`}
            >
                {/* Branding + Global Quick Create (+) */}
                <div
                    className={`border-b border-orange-100 bg-orange-50/50 relative flex shrink-0 ${
                        isExpanded
                            ? 'p-4 flex-row items-center justify-between gap-2'
                            : 'py-3 px-2 flex-col items-center gap-2'
                    }`}
                >
                    {isExpanded ? (
                        <div className="min-w-0">
                            <h1 className="text-2xl font-black text-orange-600 tracking-tight leading-none">ChhotaShop.</h1>
                            <p className="text-[11px] font-bold text-gray-500 uppercase tracking-widest mt-1 truncate">
                                {shopProfile?.name || 'ERP Dashboard'}
                            </p>
                            <span className="inline-block mt-1 text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-orange-100 text-orange-700">
                                {industry.labels.badgeLabel}
                            </span>
                        </div>
                    ) : (
                        <div
                            className="w-9 h-9 rounded-xl bg-orange-100 text-orange-600 font-black text-lg flex items-center justify-center border border-orange-200"
                            title={shopProfile?.name || 'ChhotaShop'}
                        >
                            C.
                        </div>
                    )}

                    <div className="flex items-center gap-1 shrink-0">
                        {isExpanded && (
                            <button
                                type="button"
                                onClick={togglePin}
                                className={`p-1.5 rounded-lg border text-xs transition ${
                                    sidebarPinned
                                        ? 'bg-orange-100 border-orange-300 text-orange-700'
                                        : 'bg-white border-gray-200 text-gray-400 hover:text-gray-700'
                                }`}
                                title={sidebarPinned ? 'Unpin Sidebar (Auto-collapse on leave)' : 'Pin Sidebar Open'}
                            >
                                {sidebarPinned ? <PinOff size={15} /> : <Pin size={15} />}
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setQuickOpen((o) => !o)}
                            className="w-9 h-9 rounded-xl bg-orange-600 hover:bg-orange-700 text-white flex items-center justify-center shadow-md shadow-orange-500/20 shrink-0 transition"
                            title="Quick Create (+)"
                        >
                            <Plus size={20} />
                        </button>
                    </div>

                    {quickOpen && (
                        <>
                            <div className="fixed inset-0 z-40" onClick={() => setQuickOpen(false)} />
                            <div
                                className={`absolute top-16 w-72 bg-white border border-gray-200 rounded-2xl shadow-2xl z-50 p-3 space-y-3 max-h-[80vh] overflow-y-auto ${
                                    isExpanded ? 'left-4' : 'left-20'
                                }`}
                            >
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

                {/* Navigation Links */}
                <nav className={`flex-1 overflow-y-auto space-y-1 ${isExpanded ? 'p-3' : 'p-2'}`}>
                    {navItems.map((item) =>
                        item.children ? (
                            (() => {
                                const isGroupActive = item.children.some((c) => location.pathname === c.path);
                                return (
                                    <div key={item.label} className="flex flex-col mb-1">
                                        <button
                                            onClick={() => toggleMenu(item.label)}
                                            title={item.label}
                                            className={`flex items-center rounded-xl font-medium transition-all duration-200 text-sm ${
                                                isExpanded
                                                    ? 'justify-between px-3.5 py-2.5'
                                                    : 'justify-center px-0 py-2.5'
                                            } ${
                                                isGroupActive && (!openMenus[item.label] || !isExpanded)
                                                    ? 'text-orange-600 bg-orange-50'
                                                    : 'text-gray-600 hover:bg-orange-50 hover:text-orange-600'
                                            }`}
                                        >
                                            <div className={`flex items-center ${isExpanded ? 'gap-3' : 'justify-center'}`}>
                                                <span className="shrink-0">{item.icon}</span>
                                                {isExpanded && <span className="whitespace-nowrap">{item.label}</span>}
                                            </div>
                                            {isExpanded && (
                                                <ChevronDown
                                                    size={16}
                                                    className={`transition-transform duration-200 shrink-0 ${
                                                        openMenus[item.label] ? 'rotate-180' : ''
                                                    }`}
                                                />
                                            )}
                                        </button>

                                        {isExpanded && openMenus[item.label] && (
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
                                                        <span className="whitespace-nowrap">{child.label}</span>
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
                                title={item.label}
                                className={({ isActive }) =>
                                    `flex items-center rounded-xl font-medium text-sm transition-all duration-200 ${
                                        isExpanded
                                            ? 'justify-start px-3.5 py-2.5 gap-3'
                                            : 'justify-center px-0 py-2.5'
                                    } ${
                                        isActive
                                            ? 'bg-orange-600 text-white shadow-md shadow-orange-500/20'
                                            : 'text-gray-600 hover:bg-orange-50 hover:text-orange-600'
                                    }`
                                }
                            >
                                <span className="shrink-0">{item.icon}</span>
                                {isExpanded && <span className="whitespace-nowrap">{item.label}</span>}
                            </NavLink>
                        )
                    )}
                </nav>

                {/* User Profile, PWA Install & Logout */}
                <div className={`border-t border-gray-100 bg-gray-50/50 space-y-2 shrink-0 ${isExpanded ? 'p-3.5' : 'p-2 flex flex-col items-center'}`}>
                    {installPrompt && (
                        <button
                            onClick={handleInstallApp}
                            title="Install Offline App"
                            className={`flex items-center justify-center gap-2 text-xs font-bold text-orange-700 bg-orange-50 hover:bg-orange-100 rounded-lg border border-orange-200 transition ${
                                isExpanded ? 'w-full px-3 py-2' : 'w-10 h-10 p-0'
                            }`}
                        >
                            <Download size={15} />
                            {isExpanded && <span className="whitespace-nowrap">Install Offline App</span>}
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={() => setProfileOpen(true)}
                        className={`flex items-center rounded-xl hover:bg-orange-50 transition ${
                            isExpanded ? 'gap-3 px-2 py-1.5 w-full text-left' : 'justify-center p-1'
                        }`}
                        title="Account, Subscription & Support"
                    >
                        <div className="relative w-9 h-9 rounded-full bg-orange-100 flex items-center justify-center text-orange-600 font-bold border border-orange-200 shrink-0">
                            {user?.username?.charAt(0).toUpperCase() || 'A'}
                            {subscription && subscription.effective_status !== 'active' && (
                                <span
                                    className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white ${
                                        subscription.effective_status === 'expired' ? 'bg-red-500' : 'bg-amber-500'
                                    }`}
                                />
                            )}
                        </div>
                        {isExpanded && (
                            <div className="flex flex-col min-w-0 flex-1">
                                <span className="text-sm font-bold text-gray-800 lowercase truncate">
                                    {user?.username || 'Staff'}
                                </span>
                                <span className="text-[11px] text-gray-500 truncate">
                                    {roleLabel} • Account &amp; Plan
                                </span>
                            </div>
                        )}
                    </button>
                    <button
                        onClick={handleLogout}
                        title="Logout"
                        className={`flex items-center justify-center gap-2 text-sm font-semibold text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition-colors border border-red-100 ${
                            isExpanded ? 'w-full px-4 py-2' : 'w-10 h-10 p-0'
                        }`}
                    >
                        <LogOut size={16} />
                        {isExpanded && <span>Logout</span>}
                    </button>
                </div>
            </aside>

            {/* Main Content Area */}
            <main className="flex-1 flex flex-col overflow-hidden relative">
                {user && user.emailVerified === false && !emailBannerDismissed && (
                    <div className="print:hidden px-4 py-2 text-xs font-semibold bg-blue-50 text-blue-900 border-b border-blue-200 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <Mail size={14} className="text-blue-600 shrink-0" />
                            <span>
                                Please verify your email address (<b>{user.email}</b>) using the link sent to your inbox.
                                {emailActionMsg && <span className="ml-2 text-emerald-700 font-bold">{emailActionMsg}</span>}
                            </span>
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={async () => {
                                    const res = await resendVerificationEmail();
                                    setEmailActionMsg(res.success ? 'Verification email resent!' : res.error);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold"
                            >
                                Resend Verification Email
                            </button>
                            <button
                                type="button"
                                onClick={async () => {
                                    const ok = await reloadAuthUser();
                                    setEmailActionMsg(ok ? 'Email verified!' : 'Not verified yet — check inbox/spam.');
                                }}
                                className="px-2.5 py-1 rounded-lg bg-white border border-blue-300 hover:bg-blue-100 text-blue-800 font-bold"
                            >
                                I&apos;ve Verified (Refresh)
                            </button>
                            <button
                                type="button"
                                onClick={() => setEmailBannerDismissed(true)}
                                className="opacity-70 hover:opacity-100 p-1"
                                title="Dismiss"
                            >
                                <X size={14} />
                            </button>
                        </div>
                    </div>
                )}
                {subscription &&
                    !expiryBannerDismissed &&
                    (subscription.effective_status === 'expired' ||
                        (subscription.effective_status === 'trialing' && (subscription.days_remaining ?? 99) <= 3)) && (
                        <div
                            className={`print:hidden px-4 py-2 text-xs font-bold flex flex-wrap items-center justify-between gap-2 border-b ${
                                subscription.effective_status === 'expired'
                                    ? 'bg-red-600 text-white border-red-700'
                                    : 'bg-amber-500 text-slate-950 border-amber-600'
                            }`}
                        >
                            <div className="flex items-center gap-2">
                                <AlertTriangle size={15} className="shrink-0" />
                                <span>
                                    {subscription.effective_status === 'expired'
                                        ? 'Your ChhotaShop trial/subscription has expired — renew now to continue billing & stock updates.'
                                        : `Urgent Reminder: Only ${subscription.days_remaining} day(s) left in your ChhotaShop free trial.`}
                                </span>
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => navigate('/business?tab=subscription')}
                                    className={`px-3 py-1 rounded-lg font-extrabold shadow-xs transition ${
                                        subscription.effective_status === 'expired'
                                            ? 'bg-white text-red-700 hover:bg-red-50'
                                            : 'bg-slate-900 text-white hover:bg-black'
                                    }`}
                                >
                                    Renew / Upgrade Plan →
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setExpiryBannerDismissed(true)}
                                    className="opacity-75 hover:opacity-100 p-1"
                                    title="Dismiss reminder"
                                >
                                    <X size={14} />
                                </button>
                            </div>
                        </div>
                    )}
                <Outlet />
            </main>

            {subscriptionBlocked && (
                <SubscriptionGateModal onClose={() => setSubscriptionBlocked(false)} />
            )}

            <ProfileDrawer
                isOpen={profileOpen}
                onClose={() => setProfileOpen(false)}
                user={user}
                shopProfile={shopProfile}
                subscription={subscription}
                roleLabel={roleLabel}
                installPrompt={installPrompt}
                onInstallApp={handleInstallApp}
                onLogout={handleLogout}
            />

            {showPhoneModal && (
                <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 print:hidden">
                    <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-orange-100">
                        <div className="bg-orange-600 p-5 text-white">
                            <h3 className="text-lg font-extrabold">Complete Your 14-Day Free Trial Setup</h3>
                            <p className="text-xs text-orange-100 mt-1">
                                Add your Shop Name &amp; WhatsApp / Mobile number for receipts &amp; onboarding support.
                            </p>
                        </div>
                        <form onSubmit={handleSaveOnboardingPhone} className="p-5 space-y-3.5">
                            <div>
                                <label className="block text-xs font-bold text-gray-600 uppercase mb-1.5">Business Type</label>
                                <div className="grid grid-cols-2 gap-2">
                                    {BUSINESS_TYPES.map((bt) => (
                                        <button
                                            key={bt.id}
                                            type="button"
                                            onClick={() => setOnboardingBusinessType(bt.id)}
                                            className={`text-left p-2 rounded-xl border transition ${
                                                onboardingBusinessType === bt.id
                                                    ? 'border-orange-600 bg-orange-50'
                                                    : 'border-gray-200 bg-gray-50 hover:border-orange-300'
                                            }`}
                                        >
                                            <p className={`text-xs font-bold ${onboardingBusinessType === bt.id ? 'text-orange-700' : 'text-gray-800'}`}>
                                                {bt.shortLabel}
                                            </p>
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Shop / Business Name</label>
                                <input
                                    type="text"
                                    required
                                    value={onboardingShopName}
                                    onChange={(e) => setOnboardingShopName(e.target.value)}
                                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-orange-500 outline-none"
                                    placeholder="e.g. Sharma Kirana Mart"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Mobile / WhatsApp Number *</label>
                                <input
                                    type="tel"
                                    required
                                    autoFocus
                                    value={onboardingPhone}
                                    onChange={(e) => setOnboardingPhone(e.target.value)}
                                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-orange-500 outline-none"
                                    placeholder="e.g. 9876543210"
                                />
                            </div>
                            <div className="pt-2 flex justify-end gap-2.5">
                                <button
                                    type="button"
                                    onClick={() => setPhonePromptDismissed(true)}
                                    className="px-4 py-2 text-xs font-bold text-gray-500 hover:text-gray-800"
                                >
                                    Later
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingPhone}
                                    className="px-5 py-2.5 bg-orange-600 hover:bg-orange-700 disabled:bg-orange-400 text-white rounded-xl text-sm font-bold shadow"
                                >
                                    {savingPhone ? 'Saving...' : 'Save & Start Billing'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Layout;
