import React, { createContext, useContext, useState, useMemo, useEffect, useCallback } from 'react';
import api from '../services/api';
import { useAuth } from './AuthContext';

const CartContext = createContext();

export const useCart = () => useContext(CartContext);

const CART_STORAGE_KEY = 'chhotashop_active_cart_v1';

function roundQty(val) {
    const n = Number(val);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.round(n * 1000) / 1000;
}

export function resolveItemUnitPrice(item, saleType, priceLists = []) {
    if (item.override_price !== undefined && item.override_price !== null && item.override_price !== '') {
        return { price: Number(item.override_price), tierName: 'Custom' };
    }
    const matching = (priceLists || [])
        .filter((t) => Number(t.product_id) === Number(item.product_id) && Number(t.min_qty) <= Number(item.quantity || 1))
        .sort((a, b) => Number(b.min_qty) - Number(a.min_qty));

    if (matching.length > 0) {
        return { price: Number(matching[0].price_per_unit), tierName: matching[0].tier_name };
    }

    const basePrice = saleType === 'wholesale' ? item.wholesale_price : item.retail_price;
    return { price: Number(basePrice || 0), tierName: null };
}

export const CartProvider = ({ children }) => {
    const { user } = useAuth();
    const [cartItems, setCartItems] = useState(() => {
        try {
            const raw = localStorage.getItem(CART_STORAGE_KEY);
            return raw ? JSON.parse(raw) : [];
        } catch {
            return [];
        }
    });
    const [saleType, setSaleType] = useState('retail');
    const [priceLists, setPriceLists] = useState([]);

    const refreshPriceLists = useCallback(async () => {
        if (!user) return;
        try {
            const res = await api.get('/price-lists/');
            setPriceLists(res.data || []);
        } catch {}
    }, [user]);

    useEffect(() => {
        refreshPriceLists();
    }, [refreshPriceLists]);

    useEffect(() => {
        try {
            localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cartItems));
        } catch {}
    }, [cartItems]);

    const addToCart = (product, qty = 1) => {
        if (!product || !product.id) return;
        const addQty = roundQty(qty) || 1;
        setCartItems((prev) => {
            const existing = prev.find((item) => item.product_id === product.id);
            if (existing) {
                return prev.map((item) =>
                    item.product_id === product.id
                        ? { ...item, quantity: roundQty(item.quantity + addQty) }
                        : item
                );
            }
            return [...prev, { ...product, product_id: product.id, quantity: addQty }];
        });
    };

    const removeFromCart = (productId) => {
        setCartItems((prev) => prev.filter((item) => item.product_id !== productId));
    };

    const updateQuantity = (productId, delta) => {
        setCartItems((prev) =>
            prev.map((item) => {
                if (item.product_id === productId) {
                    const newQty = roundQty(item.quantity + delta);
                    return newQty > 0 ? { ...item, quantity: newQty } : item;
                }
                return item;
            })
        );
    };

    const setItemQuantity = (productId, exactQty) => {
        const parsed = roundQty(exactQty);
        if (parsed <= 0) return;
        setCartItems((prev) =>
            prev.map((item) => (item.product_id === productId ? { ...item, quantity: parsed } : item))
        );
    };

    const setItemOverridePrice = (productId, price) => {
        setCartItems((prev) =>
            prev.map((item) => (item.product_id === productId ? { ...item, override_price: price } : item))
        );
    };

    const clearCart = () => setCartItems([]);

    const setCartFromHeldBill = (items, heldSaleType = 'retail') => {
        setSaleType(heldSaleType === 'wholesale' ? 'wholesale' : 'retail');
        const normalized = (items || []).map((it) => {
            const prod = it.product || it;
            return {
                ...prod,
                id: prod.id || it.product_id,
                product_id: it.product_id || prod.id,
                quantity: roundQty(it.quantity) || 1,
            };
        });
        setCartItems(normalized);
    };

    const toggleSaleType = () => {
        setSaleType((prev) => (prev === 'retail' ? 'wholesale' : 'retail'));
    };

    const getItemPriceInfo = useCallback(
        (item) => resolveItemUnitPrice(item, saleType, priceLists),
        [saleType, priceLists]
    );

    const cartTotal = useMemo(() => {
        return cartItems.reduce((total, item) => {
            const { price } = resolveItemUnitPrice(item, saleType, priceLists);
            return total + price * item.quantity;
        }, 0);
    }, [cartItems, saleType, priceLists]);

    return (
        <CartContext.Provider
            value={{
                cartItems,
                saleType,
                setSaleType,
                toggleSaleType,
                addToCart,
                removeFromCart,
                updateQuantity,
                setItemQuantity,
                setItemOverridePrice,
                clearCart,
                setCartFromHeldBill,
                getItemPriceInfo,
                priceLists,
                refreshPriceLists,
                cartTotal,
            }}
        >
            {children}
        </CartContext.Provider>
    );
};
