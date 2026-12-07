import React, { useState, useEffect, useRef, useCallback } from 'react';
import api from '../services/api';
import { Search, Plus, Barcode, WifiOff } from 'lucide-react';
import { useCart } from '../context/CartContext';
import useBarcodeScanner, { playBeep } from '../hooks/useBarcodeScanner';
import { cacheProducts, getCachedProducts } from '../utils/offlineStore';

const ProductGrid = ({ searchInputRef: externalRef, scannerEnabled = true }) => {
    const [products, setProducts] = useState([]);
    const [allCached, setAllCached] = useState([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [loading, setLoading] = useState(true);
    const [isOfflineData, setIsOfflineData] = useState(false);
    const [scanToast, setScanToast] = useState('');
    const internalRef = useRef(null);
    const searchInputRef = externalRef || internalRef;
    const debounceRef = useRef(null);
    const toastTimeoutRef = useRef(null);

    const { addToCart, saleType } = useCart();

    const showToast = useCallback((msg) => {
        setScanToast(msg);
        if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
        toastTimeoutRef.current = setTimeout(() => setScanToast(''), 1800);
    }, []);

    const addProductWithFeedback = useCallback(
        (product) => {
            addToCart(product);
            playBeep();
            showToast(`Added: ${product.name}`);
        },
        [addToCart, showToast]
    );

    const filterLocalProducts = useCallback((list, query) => {
        const q = (query || '').trim().toLowerCase();
        if (!q) return list;
        return list.filter(
            (p) =>
                (p.name || '').toLowerCase().includes(q) ||
                (p.barcode || '').toLowerCase().includes(q) ||
                (p.sku || '').toLowerCase().includes(q)
        );
    }, []);

    const fetchProducts = useCallback(
        async (query = '') => {
            try {
                const response = await api.get(`/products/?search=${encodeURIComponent(query)}`);
                const list = response.data || [];
                setProducts(list);
                setIsOfflineData(false);
                if (!query) {
                    setAllCached(list);
                    cacheProducts(list);
                }
            } catch (error) {
                const cached = await getCachedProducts();
                setAllCached(cached);
                setProducts(filterLocalProducts(cached, query));
                setIsOfflineData(true);
            } finally {
                setLoading(false);
            }
        },
        [filterLocalProducts]
    );

    useEffect(() => {
        fetchProducts();
        searchInputRef.current?.focus();

        const onSync = () => fetchProducts(searchQuery);
        window.addEventListener('chhotashop:pending-sync-updated', onSync);
        return () => {
            window.removeEventListener('chhotashop:pending-sync-updated', onSync);
            if (debounceRef.current) clearTimeout(debounceRef.current);
            if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
        };
    }, []);

    const handleBarcodeScan = useCallback(
        async (barcode) => {
            const clean = (barcode || '').trim();
            if (!clean) return;

            // Check local cache first for 0ms instant POS scan
            const localMatch = [...products, ...allCached].find(
                (p) => p.barcode === clean || p.sku === clean
            );
            if (localMatch) {
                addProductWithFeedback(localMatch);
                setSearchQuery('');
                return;
            }

            try {
                const res = await api.get(`/products/barcode/${encodeURIComponent(clean)}`);
                if (res.data) {
                    addProductWithFeedback(res.data);
                    setSearchQuery('');
                }
            } catch {
                showToast(`Not found: ${clean}`);
            }
        },
        [products, allCached, addProductWithFeedback, showToast]
    );

    useBarcodeScanner(handleBarcodeScan, scannerEnabled);

    const handleSearch = (e) => {
        const query = e.target.value;
        setSearchQuery(query);
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => fetchProducts(query), 220);
    };

    const handleSearchKeyDown = (e) => {
        if (e.key === 'Escape') {
            e.preventDefault();
            setSearchQuery('');
            fetchProducts('');
            searchInputRef.current?.focus();
            return;
        }
        if (e.key === 'Enter') {
            const q = searchQuery.trim();
            if (!q) return;
            e.preventDefault();

            const exact = [...products, ...allCached].find(
                (p) => p.barcode === q || p.sku === q
            );
            if (exact) {
                addProductWithFeedback(exact);
                setSearchQuery('');
                fetchProducts('');
                return;
            }
            if (products.length === 1) {
                addProductWithFeedback(products[0]);
                setSearchQuery('');
                fetchProducts('');
            }
        }
    };

    return (
        <div className="flex flex-col h-full bg-white rounded-xl shadow-sm border border-orange-100 overflow-hidden relative">
            {/* Scan Toast */}
            {scanToast && (
                <div className="absolute top-20 right-4 z-20 bg-gray-900 text-white text-xs font-bold px-3.5 py-2 rounded-lg shadow-lg animate-in fade-in">
                    {scanToast}
                </div>
            )}

            {/* Search / Barcode Bar */}
            <div className="p-3.5 border-b border-orange-100 bg-orange-50/60 flex items-center gap-3">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-orange-400" size={20} />
                    <input
                        ref={searchInputRef}
                        data-pos-search="true"
                        type="text"
                        placeholder="Scan Barcode or Search Product (F2 / F1) • Enter to Add"
                        value={searchQuery}
                        onChange={handleSearch}
                        onKeyDown={handleSearchKeyDown}
                        className="w-full pl-10 pr-10 py-3 bg-white border border-orange-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent text-gray-800 font-medium shadow-sm"
                    />
                    <Barcode className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                </div>
                {isOfflineData && (
                    <span className="px-2.5 py-1.5 bg-amber-100 text-amber-800 rounded-lg text-xs font-bold flex items-center gap-1 shrink-0">
                        <WifiOff size={14} /> Cached
                    </span>
                )}
            </div>

            {/* Product Grid */}
            <div className="flex-1 overflow-y-auto p-4">
                {loading ? (
                    <div className="flex items-center justify-center h-full text-orange-500 font-semibold">
                        Loading inventory...
                    </div>
                ) : (
                    <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 pb-16">
                        {products.map((product) => {
                            const price = saleType === 'wholesale' ? product.wholesale_price : product.retail_price;
                            const isLowStock = product.stock_qty <= (product.min_stock_alert ?? 5);

                            return (
                                <div
                                    key={product.id}
                                    onClick={() => addProductWithFeedback(product)}
                                    className="group flex flex-col justify-between p-3.5 border border-orange-100 rounded-xl hover:border-orange-400 hover:shadow-md cursor-pointer transition-all bg-white relative overflow-hidden active:scale-[0.99]"
                                >
                                    <div className="absolute top-0 right-0 p-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <div className="bg-orange-100 text-orange-600 rounded-full p-1">
                                            <Plus size={16} />
                                        </div>
                                    </div>

                                    <div>
                                        <div className="flex items-center justify-between gap-1 mb-1.5">
                                            <span className="text-[11px] font-semibold text-orange-600 bg-orange-50 px-2 py-0.5 rounded-md">
                                                {product.brand || product.unit || 'Item'}
                                            </span>
                                            {product.gst_rate !== undefined && (
                                                <span className="text-[10px] font-bold text-gray-400">
                                                    GST {product.gst_rate}%
                                                </span>
                                            )}
                                        </div>
                                        <h3 className="font-semibold text-gray-800 leading-tight mb-1 text-sm">
                                            {product.name}
                                        </h3>
                                        <p className="text-[11px] text-gray-400 mb-2 truncate">
                                            {product.barcode ? `BC: ${product.barcode}` : product.sku ? `SKU: ${product.sku}` : `#${product.id}`}
                                        </p>
                                    </div>

                                    <div className="flex justify-between items-end mt-1">
                                        <span className="text-lg font-black text-gray-900">₹{Number(price || 0).toFixed(2)}</span>
                                        <div
                                            className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                                                isLowStock ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-700'
                                            }`}
                                        >
                                            {product.stock_qty} left
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                        {products.length === 0 && (
                            <div className="col-span-full py-12 text-center text-gray-500 flex flex-col items-center">
                                <Search size={48} className="text-gray-300 mb-4" />
                                <p className="font-medium">
                                    {searchQuery
                                        ? `No products found matching "${searchQuery}"`
                                        : 'No products in inventory yet. Add items from Inventory or Bulk CSV upload.'}
                                </p>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};

export default ProductGrid;
