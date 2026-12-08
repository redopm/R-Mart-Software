import React, { useState, useEffect, useRef, useCallback } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Navbar from './components/Navbar';
import ProductGrid from './components/ProductGrid';
import Cart from './components/Cart';
import CheckoutModal from './components/CheckoutModal';
import HeldBillsModal, { getHeldBillsCount, holdCurrentCart } from './components/HeldBillsModal';
import Login from './components/Login';
import LandingPage from './components/LandingPage';
import LegalPage from './components/LegalPage';
import Layout from './components/Layout';
import SalesHistory from './components/SalesHistory';
import Payments from './components/Payments';
import Reports from './components/Reports';
import BusinessDetails from './components/BusinessDetails';
import Inventory from './components/Inventory';
import Vendors from './components/Vendors';
import Purchases from './components/Purchases';
import Bills from './components/Bills';
import PaymentsMade from './components/PaymentsMade';
import VendorCredits from './components/VendorCredits';
import PriceLists from './components/PriceLists';
import SalesOrders from './components/SalesOrders';
import Picklists from './components/Picklists';
import Returns from './components/Returns';
import Dashboard from './components/Dashboard';
import Expenses from './components/Expenses';
import StaffAndLogs from './components/StaffAndLogs';
import CashSessions from './components/CashSessions';
import GettingStarted from './components/GettingStarted';
import RestaurantTables from './components/RestaurantTables';
import SuperAdmin from './components/SuperAdmin';
import { useCart } from './context/CartContext';
import { useAuth } from './context/AuthContext';
import { getIndustryConfig } from './utils/industryConfig';

function POSDashboard() {
    const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
    const [isHeldModalOpen, setIsHeldModalOpen] = useState(false);
    const [heldCount, setHeldCount] = useState(0);
    const [posNotice, setPosNotice] = useState('');
    const [searchFlash, setSearchFlash] = useState(0);
    const searchInputRef = useRef(null);

    const { cartItems, saleType, toggleSaleType, clearCart } = useCart();
    const { shopProfile } = useAuth();
    const industry = getIndustryConfig(shopProfile?.business_type);

    const refreshHeldCount = useCallback(async () => {
        const count = await getHeldBillsCount();
        setHeldCount(count);
    }, []);

    useEffect(() => {
        refreshHeldCount();
    }, [refreshHeldCount]);

    const showPosNotice = useCallback((msg) => {
        setPosNotice(msg);
        setTimeout(() => setPosNotice(''), 2200);
    }, []);

    const focusSearchBox = useCallback(() => {
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        setSearchFlash((c) => c + 1);
    }, []);

    const handleHoldBill = useCallback(async () => {
        if (cartItems.length === 0) {
            showPosNotice('Cart empty — add items before holding');
            return;
        }
        const label = window.prompt('Enter label for Held Bill (optional):', '') ?? null;
        if (label === null) return;
        try {
            const res = await holdCurrentCart(cartItems, saleType, label.trim() || undefined);
            clearCart();
            await refreshHeldCount();
            showPosNotice(res.offline ? 'Bill held locally (Offline)' : 'Bill held! Press F6 to recall.');
            focusSearchBox();
        } catch (err) {
            alert(err.response?.data?.detail?.message || err.response?.data?.detail || 'Failed to hold bill');
        }
    }, [cartItems, saleType, clearCart, refreshHeldCount, showPosNotice, focusSearchBox]);

    const openCheckout = useCallback(() => {
        if (cartItems.length === 0) {
            showPosNotice('Cart empty hai — pehle item add karo!');
            focusSearchBox();
            return;
        }
        setIsCheckoutOpen(true);
    }, [cartItems.length, showPosNotice, focusSearchBox]);

    const handleCloseModalsAndFocus = () => {
        setIsCheckoutOpen(false);
        setIsHeldModalOpen(false);
        setTimeout(() => {
            focusSearchBox();
        }, 60);
    };

    useEffect(() => {
        const handleKeyDown = (e) => {
            const k = e.key;
            const c = e.code;

            if (k === 'F1' || k === 'F2' || c === 'F1' || c === 'F2' || (e.ctrlKey && k.toLowerCase() === 'k')) {
                e.preventDefault();
                e.stopPropagation();
                if (!isCheckoutOpen && !isHeldModalOpen) {
                    focusSearchBox();
                    showPosNotice('Search / Barcode Ready');
                }
            } else if (k === 'F3' || c === 'F3') {
                e.preventDefault();
                e.stopPropagation();
                if (!isCheckoutOpen && !isHeldModalOpen) {
                    toggleSaleType();
                    showPosNotice(`Mode switched to ${saleType === 'retail' ? 'WHOLESALE' : 'RETAIL'}`);
                }
            } else if (k === 'F4' || c === 'F4') {
                e.preventDefault();
                e.stopPropagation();
                if (!isCheckoutOpen && !isHeldModalOpen) {
                    handleHoldBill();
                }
            } else if (k === 'F6' || c === 'F6') {
                e.preventDefault();
                e.stopPropagation();
                if (!isCheckoutOpen) {
                    setIsHeldModalOpen(true);
                }
            } else if (k === 'F9' || k === 'F8' || c === 'F9' || c === 'F8' || (e.ctrlKey && k === 'Enter')) {
                if (!isHeldModalOpen && !isCheckoutOpen) {
                    e.preventDefault();
                    e.stopPropagation();
                    openCheckout();
                }
            }
        };

        // Capture phase ensures shortcut runs reliably even when inputs have focus
        window.addEventListener('keydown', handleKeyDown, true);
        return () => window.removeEventListener('keydown', handleKeyDown, true);
    }, [isCheckoutOpen, isHeldModalOpen, saleType, toggleSaleType, handleHoldBill, openCheckout, focusSearchBox, showPosNotice]);

    return (
        <div className="flex flex-col h-full bg-orange-50 overflow-hidden text-gray-800 relative">
            <Navbar heldCount={heldCount} onOpenHeldBills={() => setIsHeldModalOpen(true)} />

            {posNotice && (
                <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30 bg-gray-900 text-white text-xs font-bold px-4 py-2 rounded-full shadow-lg">
                    {posNotice}
                </div>
            )}

            <main className="flex-1 flex overflow-hidden">
                <div className="flex-1 p-3.5 overflow-y-auto">
                    <ProductGrid
                        searchInputRef={searchInputRef}
                        scannerEnabled={!isCheckoutOpen && !isHeldModalOpen}
                        searchFlash={searchFlash}
                    />
                </div>

                <div className="w-[380px] lg:w-[400px] border-l border-orange-200 bg-white flex flex-col shadow-xl">
                    <Cart
                        onCheckout={openCheckout}
                        onHoldBill={handleHoldBill}
                    />
                </div>
            </main>

            {/* Clickable Keyboard Shortcut Hint Bar */}
            <div className="bg-white border-t border-orange-200 px-4 py-1.5 text-[11px] text-gray-600 flex flex-wrap items-center gap-2 shrink-0">
                <button
                    type="button"
                    onClick={focusSearchBox}
                    className="hover:text-orange-600 flex items-center gap-1"
                >
                    <kbd className="font-bold text-gray-800 bg-gray-100 px-1.5 py-0.5 rounded border">F2</kbd> Search
                </button>
                {industry.showWholesale && (
                    <button
                        type="button"
                        onClick={toggleSaleType}
                        className="hover:text-orange-600 flex items-center gap-1"
                    >
                        <kbd className="font-bold text-gray-800 bg-gray-100 px-1.5 py-0.5 rounded border">F3</kbd> Retail/WS
                    </button>
                )}
                <button
                    type="button"
                    onClick={handleHoldBill}
                    className="hover:text-orange-600 flex items-center gap-1"
                >
                    <kbd className="font-bold text-gray-800 bg-gray-100 px-1.5 py-0.5 rounded border">F4</kbd> Hold
                </button>
                <button
                    type="button"
                    onClick={() => setIsHeldModalOpen(true)}
                    className="hover:text-orange-600 flex items-center gap-1"
                >
                    <kbd className="font-bold text-gray-800 bg-gray-100 px-1.5 py-0.5 rounded border">F6</kbd> Recall
                </button>
                <button
                    type="button"
                    onClick={openCheckout}
                    className="hover:text-orange-600 flex items-center gap-1 font-semibold"
                >
                    <kbd className="font-bold text-orange-700 bg-orange-50 border-orange-200 px-1.5 py-0.5 rounded border">F9</kbd> Checkout
                </button>
                <span className="text-gray-400">| Ctrl+K Search • Ctrl+Enter Checkout</span>
            </div>

            {isCheckoutOpen && (
                <CheckoutModal onClose={handleCloseModalsAndFocus} />
            )}

            {isHeldModalOpen && (
                <HeldBillsModal
                    onClose={handleCloseModalsAndFocus}
                    onUpdated={refreshHeldCount}
                />
            )}
        </div>
    );
}

function RoleGuard({ allowed, children }) {
    const { user } = useAuth();
    const role = user?.role || 'cashier';
    const defaultHome = role === 'inventory_manager' ? '/inventory' : '/';
    if (!allowed.includes(role)) {
        return <Navigate to={defaultHome} replace />;
    }
    return children;
}

function App() {
    const { user, loading } = useAuth();

    if (loading) {
        return <div className="h-screen flex items-center justify-center bg-orange-50 text-orange-600 font-bold">Loading...</div>;
    }

    return (
        <BrowserRouter>
            <Routes>
                <Route
                    path="/login"
                    element={!user ? <Login /> : <Navigate to="/" replace />}
                />
                <Route path="/terms" element={<LegalPage type="terms" />} />
                <Route path="/privacy" element={<LegalPage type="privacy" />} />
                <Route path="/refund-policy" element={<LegalPage type="refund" />} />

                <Route
                    path="/"
                    element={user ? <Layout /> : <LandingPage />}
                >
                    {user && (
                        <>
                            <Route index element={<RoleGuard allowed={['admin', 'cashier']}><POSDashboard /></RoleGuard>} />
                            <Route path="inventory" element={<RoleGuard allowed={['admin', 'inventory_manager']}><Inventory /></RoleGuard>} />
                            <Route path="purchases" element={<RoleGuard allowed={['admin', 'inventory_manager']}><Purchases /></RoleGuard>} />
                            <Route path="vendors" element={<RoleGuard allowed={['admin', 'inventory_manager']}><Vendors /></RoleGuard>} />
                            <Route path="bills" element={<RoleGuard allowed={['admin', 'inventory_manager']}><Bills /></RoleGuard>} />
                            <Route path="payments-made" element={<RoleGuard allowed={['admin', 'inventory_manager']}><PaymentsMade /></RoleGuard>} />
                            <Route path="vendor-credits" element={<RoleGuard allowed={['admin', 'inventory_manager']}><VendorCredits /></RoleGuard>} />
                            <Route path="price-lists" element={<RoleGuard allowed={['admin', 'inventory_manager']}><PriceLists /></RoleGuard>} />
                            <Route path="sales-orders" element={<RoleGuard allowed={['admin', 'inventory_manager']}><SalesOrders /></RoleGuard>} />
                            <Route path="picklists" element={<RoleGuard allowed={['admin', 'inventory_manager']}><Picklists /></RoleGuard>} />
                            <Route path="sales" element={<RoleGuard allowed={['admin', 'cashier']}><SalesHistory /></RoleGuard>} />
                            <Route path="tables" element={<RoleGuard allowed={['admin', 'cashier']}><RestaurantTables /></RoleGuard>} />
                            <Route path="sessions" element={<RoleGuard allowed={['admin', 'cashier']}><CashSessions /></RoleGuard>} />
                            <Route path="payments" element={<RoleGuard allowed={['admin', 'cashier']}><Payments /></RoleGuard>} />
                            <Route path="reports" element={<RoleGuard allowed={['admin']}><Reports /></RoleGuard>} />
                            <Route path="returns" element={<RoleGuard allowed={['admin', 'cashier']}><Returns /></RoleGuard>} />
                            <Route path="expenses" element={<RoleGuard allowed={['admin']}><Expenses /></RoleGuard>} />
                            <Route path="staff" element={<RoleGuard allowed={['admin']}><StaffAndLogs /></RoleGuard>} />
                            <Route path="dashboard" element={<RoleGuard allowed={['admin']}><Dashboard /></RoleGuard>} />
                            <Route path="getting-started" element={<RoleGuard allowed={['admin']}><GettingStarted /></RoleGuard>} />
                            <Route path="business" element={<RoleGuard allowed={['admin']}><BusinessDetails /></RoleGuard>} />
                            <Route path="super-admin" element={<RoleGuard allowed={['admin']}><SuperAdmin /></RoleGuard>} />
                        </>
                    )}
                </Route>

                <Route path="*" element={<Navigate to={user ? '/' : '/login'} replace />} />
            </Routes>
        </BrowserRouter>
    );
}

export default App;
