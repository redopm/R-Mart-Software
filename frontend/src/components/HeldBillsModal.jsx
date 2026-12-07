import React, { useState, useEffect } from 'react';
import { PauseCircle, PlayCircle, Trash2, X, Clock } from 'lucide-react';
import api from '../services/api';
import { useCart } from '../context/CartContext';

const LOCAL_HELD_KEY = 'chhotashop_local_held_bills_v1';

export async function getHeldBillsCount() {
    let count = 0;
    try {
        const local = JSON.parse(localStorage.getItem(LOCAL_HELD_KEY) || '[]');
        count += local.length;
    } catch {}
    try {
        const res = await api.get('/held-bills/');
        count += (res.data || []).length;
    } catch {}
    return count;
}

export async function holdCurrentCart(cartItems, saleType, label) {
    const payload = {
        label: label || `Customer @ ${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`,
        sale_type: saleType,
        items: cartItems.map((i) => ({ product_id: i.product_id, quantity: i.quantity })),
    };

    try {
        await api.post('/held-bills/', payload);
        return { offline: false };
    } catch (err) {
        if (!err.response) {
            const local = JSON.parse(localStorage.getItem(LOCAL_HELD_KEY) || '[]');
            local.unshift({
                id: `local-${Date.now()}`,
                is_local: true,
                label: payload.label,
                sale_type: saleType,
                created_at: new Date().toISOString(),
                items: cartItems.map((i) => ({ product_id: i.product_id, quantity: i.quantity, product: i })),
            });
            localStorage.setItem(LOCAL_HELD_KEY, JSON.stringify(local));
            return { offline: true };
        }
        throw err;
    }
}

const HeldBillsModal = ({ onClose, onUpdated }) => {
    const [bills, setBills] = useState([]);
    const [loading, setLoading] = useState(true);
    const { setCartFromHeldBill } = useCart();

    const loadBills = async () => {
        setLoading(true);
        const local = JSON.parse(localStorage.getItem(LOCAL_HELD_KEY) || '[]');
        try {
            const res = await api.get('/held-bills/');
            setBills([...local, ...(res.data || [])]);
        } catch {
            setBills(local);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadBills();
        const onEsc = (e) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onEsc);
        return () => window.removeEventListener('keydown', onEsc);
    }, [onClose]);

    const handleRecall = async (bill) => {
        setCartFromHeldBill(bill.items, bill.sale_type);
        await handleDelete(bill, false);
        onUpdated?.();
        onClose();
    };

    const handleDelete = async (bill, refresh = true) => {
        if (bill.is_local) {
            const local = JSON.parse(localStorage.getItem(LOCAL_HELD_KEY) || '[]').filter((b) => b.id !== bill.id);
            localStorage.setItem(LOCAL_HELD_KEY, JSON.stringify(local));
        } else {
            try {
                await api.delete(`/held-bills/${bill.id}`);
            } catch {}
        }
        onUpdated?.();
        if (refresh) loadBills();
    };

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden">
                <div className="p-5 border-b bg-orange-50 flex justify-between items-center shrink-0">
                    <div className="flex items-center gap-2">
                        <PauseCircle size={22} className="text-orange-600" />
                        <h2 className="text-lg font-bold text-gray-800">Held Bills (Recall)</h2>
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-700">
                        <X size={20} />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                    {loading ? (
                        <div className="text-center py-8 text-gray-400">Loading held bills...</div>
                    ) : bills.length === 0 ? (
                        <div className="text-center py-10 text-gray-400">
                            No held bills right now. Press <kbd className="px-1.5 py-0.5 bg-gray-100 rounded border text-xs">F4</kbd> on a cart to hold a bill.
                        </div>
                    ) : (
                        bills.map((bill) => (
                            <div
                                key={bill.id}
                                className="p-4 border border-gray-200 rounded-xl flex justify-between items-center hover:border-orange-300 transition bg-white"
                            >
                                <div>
                                    <div className="font-bold text-gray-800 flex items-center gap-2">
                                        {bill.label || `Held #${bill.id}`}
                                        <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-orange-100 text-orange-700 font-bold">
                                            {bill.sale_type}
                                        </span>
                                    </div>
                                    <div className="text-xs text-gray-500 mt-1 flex items-center gap-2">
                                        <Clock size={12} />
                                        {new Date(bill.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                                        <span>• {bill.items?.length || 0} items</span>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button
                                        onClick={() => handleRecall(bill)}
                                        className="px-3.5 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-sm"
                                    >
                                        <PlayCircle size={14} /> Recall
                                    </button>
                                    <button
                                        onClick={() => handleDelete(bill)}
                                        className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition"
                                        title="Discard held bill"
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>
        </div>
    );
};

export default HeldBillsModal;
