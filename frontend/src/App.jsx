import React, { useState, useEffect, useRef, useCallback } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Navbar from './components/Navbar';
import ProductGrid from './components/ProductGrid';
import Cart from './components/Cart';
import CheckoutModal from './components/CheckoutModal';
import HeldBillsModal, { getHeldBillsCount, holdCurrentCart } from './components/HeldBillsModal';
import Login from './components/Login';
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
import { useCart } from './context/CartContext';
import { useAuth } from './context/AuthContext';

function POSDashboard() {
    const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
    const [isHeldModalOpen, setIsHeldModalOpen] = useState(false);
    const [heldCount, setHeldCount] = useState(0);
    const [posNotice, setPosNotice] = useState('');
    const searchInputRef = useRef(null);

    const { cartItems, saleType, toggleSaleType, clearCart } = useCart();

    const refreshHeldCount = useCallback(async () => {
        const count = await getHeldBillsCount();
        setHeldCount(count);
    }, []);

    useEffect(() => {
        refreshHeldCount();
    }, [refreshHeldCount]);

    const showPosNotice = (msg) => {
        setPosNotice(msg);
        setTimeout(() => setPosNotice(''), 2200);
    };

    const handleHoldBill = useCallback(async () => {
        if (cartItems.length === 0) return;
        const label = window.prompt('Enter label for Held Bill (optional):', '') ?? null;
        if (label === null) return;
        try {
            const res = await holdCurrentCart(cartItems, saleType, label.trim() || undefined);
            clearCart();
            await refreshHeldCount();
            showPosNotice(res.offline ? 'Bill held locally (Offline)' : 'Bill held! Press F6 to recall.');
            searchInputRef.current?.focus();
        } catch (err) {
            alert(err.response?.data?.detail?.message || err.response?.data?.detail || 'Failed to hold bill');
        }
    }, [cartItems, saleType, clearCart, refreshHeldCount]);

    const handleCloseModalsAndFocus = () => {
        setIsCheckoutOpen(false);
        setIsHeldModalOpen(false);
        setTimeout(() => {
            searchInputRef.current?.focus();
            searchInputRef.current?.select();
        }, 60);
    };

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'F1' || e.key === 'F2') {
                e.preventDefault();
                if (!isCheckoutOpen && !isHeldModalOpen) {
                    searchInputRef.current?.focus();
                    searchInputRef.current?.select();
                }
            } else if (e.key === 'F3') {
                e.preventDefault();
                if (!isCheckoutOpen && !isHeldModalOpen) {
                    toggleSaleType();
                }
            } else if (e.key === 'F4') {
                e.preventDefault();
                if (!isCheckoutOpen && !isHeldModalOpen && cartItems.length > 0) {
                    handleHoldBill();
                }
            } else if (e.key === 'F6') {
                e.preventDefault();
                if (!isCheckoutOpen) {
                    setIsHeldModalOpen(true);
                }
            } else if (e.key === 'F9' || e.key === 'F8') {
                e.preventDefault();
                if (!isHeldModalOpen && !isCheckoutOpen && cartItems.length > 0) {
                    setIsCheckoutOpen(true);
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [cartItems.length, isCheckoutOpen, isHeldModalOpen, toggleSaleType, handleHoldBill]);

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
                    />
                </div>

                <div className="w-[380px] lg:w-[400px] border-l border-orange-200 bg-white flex flex-col shadow-xl">
                    <Cart
                        onCheckout={() => setIsCheckoutOpen(true)}
                        onHoldBill={handleHoldBill}
                    />
                </div>
            </main>

            {/* Super-fast Keyboard Shortcut Hint Bar */}
            <div className="bg-white border-t border-orange-200 px-4 py-1.5 text-[11px] text-gray-500 flex flex-wrap items-center gap-x-4 gap-y-1 shrink-0">
                <span><kbd className="font-bold text-gray-700 bg-gray-100 px-1.5 py-0.5 rounded border">F2</kbd> Search / Barcode</span>
                <span><kbd className="font-bold text-gray-700 bg-gray-100 px-1.5 py-0.5 rounded border">F3</kbd> Retail / Wholesale</span>
                <span><kbd className="font-bold text-gray-700 bg-gray-100 px-1.5 py-0.5 rounded border">F4</kbd> Hold Bill</span>
                <span><kbd className="font-bold text-gray-700 bg-gray-100 px-1.5 py-0.5 rounded border">F6</kbd> Recall Held</span>
                <span><kbd className="font-bold text-gray-700 bg-gray-100 px-1.5 py-0.5 rounded border">F9</kbd> Checkout</span>
                <span><kbd className="font-bold text-gray-700 bg-gray-100 px-1.5 py-0.5 rounded border">Esc</kbd> Clear / Close</span>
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

                {/* Protected Dashboard Routes */}
                <Route
                    path="/"
                    element={user ? <Layout /> : <Navigate to="/login" replace />}
                >
                    <Route index element={<POSDashboard />} />
                    <Route path="inventory" element={<Inventory />} />
                    <Route path="purchases" element={<Purchases />} />
                    <Route path="vendors" element={<Vendors />} />
                    <Route path="bills" element={<Bills />} />
                    <Route path="payments-made" element={<PaymentsMade />} />
                    <Route path="vendor-credits" element={<VendorCredits />} />
                    <Route path="price-lists" element={<PriceLists />} />
                    <Route path="sales-orders" element={<SalesOrders />} />
                    <Route path="picklists" element={<Picklists />} />
                    <Route path="sales" element={<SalesHistory />} />
                    <Route path="payments" element={<Payments />} />
                    <Route path="reports" element={<Reports />} />
                    <Route path="returns" element={<Returns />} />
                    <Route path="expenses" element={<Expenses />} />
                    <Route path="staff" element={<StaffAndLogs />} />
                    <Route path="dashboard" element={<Dashboard />} />
                    <Route path="business" element={<BusinessDetails />} />
                </Route>
            </Routes>
        </BrowserRouter>
    );
}

export default App;
