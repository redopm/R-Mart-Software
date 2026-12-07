import React, { useMemo } from 'react';
import { Trash2, Plus, Minus, ShoppingCart, Tag, PauseCircle, Scale } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useWeighingScale } from '../hooks/useWeighingScale';

const WEIGHABLE_UNITS = new Set(['kg', 'gram', 'ltr']);

const Cart = ({ onCheckout, onHoldBill }) => {
    const {
        cartItems,
        removeFromCart,
        updateQuantity,
        setItemQuantity,
        clearCart,
        cartTotal,
        saleType,
        toggleSaleType,
        getItemPriceInfo,
    } = useCart();
    const { active: scaleActive, liveWeightKg } = useWeighingScale();
    const { shopProfile } = useAuth();
    const defaultGstRate = Number(shopProfile?.default_gst_rate ?? 5);

    const gstSummary = useMemo(() => {
        const slabMap = {};
        let totalTax = 0;
        for (const item of cartItems) {
            const { price } = getItemPriceInfo(item);
            const rate = Number(item.gst_rate ?? defaultGstRate);
            const lineTotal = price * Number(item.quantity || 0);
            const taxable = rate > 0 ? lineTotal / (1 + rate / 100) : lineTotal;
            const tax = lineTotal - taxable;
            totalTax += tax;
            const key = rate.toFixed(1).replace(/\.0$/, '');
            slabMap[key] = (slabMap[key] || 0) + tax;
        }
        return {
            totalTax,
            slabs: Object.entries(slabMap).sort((a, b) => Number(a[0]) - Number(b[0])),
        };
    }, [cartItems, getItemPriceInfo, defaultGstRate]);

    if (cartItems.length === 0) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center text-orange-200 p-8 h-full bg-white">
                <ShoppingCart size={64} className="mb-4 text-orange-100" />
                <p className="text-xl font-medium text-orange-400">Cart is empty</p>
                <p className="text-sm text-orange-300 mt-2 text-center">
                    Scan items or press <kbd className="px-1.5 py-0.5 bg-orange-50 border border-orange-200 rounded text-xs font-bold text-orange-600">F2</kbd> to search products.
                </p>
            </div>
        );
    }

    return (
        <div className="flex flex-col h-full">
            {/* Header */}
            <div className="p-3.5 border-b border-orange-100 bg-orange-50 flex justify-between items-center shrink-0">
                <h2 className="text-base font-bold text-gray-800 flex items-center gap-2">
                    <ShoppingCart size={18} className="text-orange-500" />
                    Current Bill
                    <span className="bg-orange-600 text-white text-xs px-2 py-0.5 rounded-full">
                        {cartItems.length}
                    </span>
                </h2>
                <div className="flex items-center gap-1.5">
                    {onHoldBill && (
                        <button
                            onClick={onHoldBill}
                            className="text-amber-700 hover:bg-amber-100 bg-amber-50 border border-amber-200 text-xs font-bold px-2.5 py-1 rounded-md flex items-center gap-1 transition-colors"
                            title="Hold current bill (F4)"
                        >
                            <PauseCircle size={14} /> Hold (F4)
                        </button>
                    )}
                    <button
                        onClick={clearCart}
                        className="text-red-500 hover:text-red-700 text-xs font-bold transition-colors hover:bg-red-50 px-2 py-1 rounded-md"
                    >
                        Clear
                    </button>
                </div>
            </div>

            {/* Wholesale/Retail Toggle Engine */}
            <div className="bg-white border-b border-orange-100 p-3 shrink-0 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold text-gray-700">
                    <Tag size={15} className={saleType === 'wholesale' ? 'text-indigo-500' : 'text-orange-500'} />
                    Billing Mode: <span className="uppercase">{saleType}</span>
                </div>
                <div
                    onClick={toggleSaleType}
                    className={`relative w-12 h-6 rounded-full cursor-pointer transition-colors duration-300 ${
                        saleType === 'wholesale' ? 'bg-indigo-500' : 'bg-orange-500'
                    }`}
                    title="Toggle Retail / Wholesale (F3)"
                >
                    <div
                        className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-transform duration-300 shadow-sm ${
                            saleType === 'wholesale' ? 'left-7' : 'left-1'
                        }`}
                    ></div>
                </div>
            </div>

            {/* Items List */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
                {cartItems.map((item) => {
                    const { price, tierName } = getItemPriceInfo(item);
                    const itemTotal = price * item.quantity;
                    const unit = (item.unit || 'pcs').toLowerCase();
                    const isWeighable = WEIGHABLE_UNITS.has(unit);
                    const itemGstRate = Number(item.gst_rate ?? defaultGstRate);

                    return (
                        <div
                            key={item.product_id}
                            className="flex flex-col p-3 border border-orange-100 rounded-lg hover:border-orange-300 transition-colors bg-white shadow-sm"
                        >
                            <div className="flex justify-between items-start mb-1.5">
                                <div className="max-w-[78%]">
                                    <h4 className="font-semibold text-gray-800 leading-tight text-sm">
                                        {item.name}
                                    </h4>
                                    {tierName && (
                                        <span className="inline-block mt-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700">
                                            Tier: {tierName}
                                        </span>
                                    )}
                                </div>
                                <button
                                    onClick={() => removeFromCart(item.product_id)}
                                    className="text-gray-400 hover:text-red-500 p-1 rounded-md hover:bg-red-50 transition-colors"
                                >
                                    <Trash2 size={15} />
                                </button>
                            </div>

                            <div className="flex justify-between items-center mt-1">
                                <div className="flex items-center gap-1 bg-gray-50 rounded-md border border-gray-200 p-0.5">
                                    <button
                                        onClick={() => updateQuantity(item.product_id, isWeighable && unit === 'kg' ? -0.25 : -1)}
                                        className="p-1 hover:bg-white rounded hover:shadow-sm text-gray-600 transition-all font-bold"
                                    >
                                        <Minus size={14} />
                                    </button>
                                    <input
                                        type="number"
                                        step="any"
                                        min="0.001"
                                        value={item.quantity}
                                        onChange={(e) => setItemQuantity(item.product_id, e.target.value)}
                                        className="w-14 text-center font-bold text-sm bg-transparent outline-none"
                                    />
                                    <button
                                        onClick={() => updateQuantity(item.product_id, isWeighable && unit === 'kg' ? 0.25 : 1)}
                                        className="p-1 hover:bg-white rounded hover:shadow-sm text-gray-600 transition-all font-bold"
                                    >
                                        <Plus size={14} />
                                    </button>
                                </div>
                                <div className="text-right">
                                    <div className="text-xs text-gray-500 mb-0.5 flex items-center justify-end gap-1.5">
                                        <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-gray-100 text-gray-600">
                                            GST {itemGstRate}%
                                        </span>
                                        <span>{item.quantity} {unit} × ₹{price.toFixed(2)}</span>
                                    </div>
                                    <div className="font-bold text-gray-900 leading-none">₹{itemTotal.toFixed(2)}</div>
                                </div>
                            </div>

                            {/* Quick Loose Weight Chips for kg/ltr/gram items */}
                            {isWeighable && (
                                <div className="flex flex-wrap gap-1 mt-2 pt-2 border-t border-gray-100">
                                    {unit === 'kg' || unit === 'ltr' ? (
                                        <>
                                            {[
                                                { label: '250g', val: 0.25 },
                                                { label: '500g', val: 0.5 },
                                                { label: '1kg', val: 1 },
                                                { label: '2kg', val: 2 },
                                            ].map((chip) => (
                                                <button
                                                    key={chip.label}
                                                    type="button"
                                                    onClick={() => setItemQuantity(item.product_id, chip.val)}
                                                    className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                                        Number(item.quantity) === chip.val
                                                            ? 'bg-orange-600 text-white border-orange-600'
                                                            : 'bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100'
                                                    }`}
                                                >
                                                    {chip.label}
                                                </button>
                                            ))}
                                        </>
                                    ) : null}
                                    {scaleActive && liveWeightKg > 0 && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setItemQuantity(
                                                    item.product_id,
                                                    unit === 'gram' ? Math.round(liveWeightKg * 1000) : liveWeightKg
                                                )
                                            }
                                            className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-600 text-white flex items-center gap-1 hover:bg-emerald-700"
                                        >
                                            <Scale size={10} /> Use {liveWeightKg.toFixed(3)}kg
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            {/* Summary & Checkout Button */}
            <div className="p-4 border-t border-orange-200 bg-orange-50 shrink-0">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-1 text-[11px] text-gray-600">
                    <span className="font-semibold">Incl. GST: ₹{gstSummary.totalTax.toFixed(2)}</span>
                    <div className="flex flex-wrap gap-1">
                        {gstSummary.slabs.map(([rateLabel, taxAmt]) => (
                            <span
                                key={rateLabel}
                                className="px-1.5 py-0.5 rounded bg-white border border-orange-200 text-gray-700 font-bold text-[10px]"
                            >
                                {rateLabel}%: ₹{taxAmt.toFixed(2)}
                            </span>
                        ))}
                    </div>
                </div>
                <div className="flex justify-between items-center mb-3">
                    <span className="text-gray-600 font-medium">Grand Total</span>
                    <span className="text-3xl font-extrabold text-orange-600">₹{cartTotal.toFixed(2)}</span>
                </div>

                <button
                    onClick={onCheckout}
                    className="w-full bg-orange-600 hover:bg-orange-700 text-white font-bold py-3.5 rounded-xl shadow-[0_4px_12px_rgba(234,88,12,0.3)] transition-all flex justify-center items-center gap-2 text-base uppercase tracking-wider"
                >
                    Checkout (F9)
                </button>
            </div>
        </div>
    );
};

export default Cart;
