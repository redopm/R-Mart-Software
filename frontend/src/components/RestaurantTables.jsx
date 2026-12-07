import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
    UtensilsCrossed, Plus, Trash2, RefreshCw, Printer, Bluetooth,
    Smartphone, CheckCircle2, Clock, X, Search, Minus, ChefHat,
    CreditCard, Ban,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useBluetoothPrinter } from '../hooks/useBluetoothPrinter';
import CheckoutModal from './CheckoutModal';

const FoodTypeDot = ({ foodType }) => {
    if (!foodType) return null;
    const isNonVeg = foodType === 'non_veg';
    const isEgg = foodType === 'egg';
    const borderClass = isNonVeg ? 'border-red-600' : isEgg ? 'border-amber-500' : 'border-emerald-600';
    const dotClass = isNonVeg ? 'bg-red-600' : isEgg ? 'bg-amber-500' : 'bg-emerald-600';
    return (
        <span className={`inline-flex items-center justify-center w-3.5 h-3.5 border ${borderClass} rounded-xs shrink-0`} title={foodType}>
            <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
        </span>
    );
};

const RestaurantTables = () => {
    const { user, shopProfile } = useAuth();
    const isAdmin = (user?.role || 'cashier') === 'admin';
    const {
        connected: btConnected,
        printing: btPrinting,
        connectPrinter,
        printKotBluetooth,
        printKotRawBt,
    } = useBluetoothPrinter();

    const [tables, setTables] = useState([]);
    const [menuItems, setMenuItems] = useState([]);
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(true);
    const [areaFilter, setAreaFilter] = useState('All');

    // Add Table Modal
    const [isAddTableOpen, setIsAddTableOpen] = useState(false);
    const [newTableForm, setNewTableForm] = useState({ name: '', area: 'Main Hall', capacity: 4 });

    // Selected Table Order Console
    const [activeTable, setActiveTable] = useState(null);
    const [draftItems, setDraftItems] = useState([]);
    const [orderType, setOrderType] = useState('dine_in');
    const [guestName, setGuestName] = useState('');
    const [menuSearch, setMenuSearch] = useState('');
    const [foodFilter, setFoodFilter] = useState('all'); // 'all' | 'veg' | 'non_veg' | 'egg'
    const [catFilter, setCatFilter] = useState('all');
    const [savingOrder, setSavingOrder] = useState(false);

    // KOT Print Preview Modal
    const [kotPreview, setKotPreview] = useState(null);
    const [kotStatusMsg, setKotStatusMsg] = useState('');

    // Final Bill Checkout Modal
    const [checkoutContext, setCheckoutContext] = useState(null);

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            const [tRes, pRes, cRes] = await Promise.all([
                api.get('/tables/'),
                api.get('/products/?limit=250'),
                api.get('/categories/'),
            ]);
            setTables(tRes.data || []);
            setMenuItems(pRes.data || []);
            setCategories(cRes.data || []);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const areas = useMemo(() => {
        const uniq = Array.from(new Set(tables.map((t) => t.area || 'Main Hall')));
        return ['All', ...uniq];
    }, [tables]);

    const filteredTables = useMemo(
        () => (areaFilter === 'All' ? tables : tables.filter((t) => (t.area || 'Main Hall') === areaFilter)),
        [tables, areaFilter]
    );

    const stats = useMemo(() => {
        const occupied = tables.filter((t) => t.status === 'occupied').length;
        const available = tables.length - occupied;
        const runningValue = tables.reduce((sum, t) => sum + Number(t.running_total || 0), 0);
        return { occupied, available, runningValue };
    }, [tables]);

    const openTableConsole = (table) => {
        setActiveTable(table);
        setDraftItems(
            (table.active_items || []).map((it) => ({
                ...it,
                note: it.note || '',
                sent_to_kitchen_qty: Number(it.sent_to_kitchen_qty || 0),
            }))
        );
        setOrderType(table.order_type || 'dine_in');
        setGuestName(table.guest_name || '');
        setMenuSearch('');
        setFoodFilter('all');
        setCatFilter('all');
    };

    const filteredMenu = useMemo(() => {
        const q = menuSearch.trim().toLowerCase();
        return menuItems.filter((item) => {
            if (catFilter !== 'all' && String(item.category_id) !== String(catFilter)) return false;
            if (foodFilter !== 'all' && (item.food_type || 'veg') !== foodFilter) return false;
            if (!q) return true;
            return (
                (item.name || '').toLowerCase().includes(q) ||
                (item.sku || '').toLowerCase().includes(q)
            );
        });
    }, [menuItems, menuSearch, foodFilter, catFilter]);

    const addMenuItemToDraft = (prod) => {
        setDraftItems((prev) => {
            const idx = prev.findIndex((x) => x.product_id === prod.id);
            if (idx >= 0) {
                const updated = [...prev];
                updated[idx] = { ...updated[idx], quantity: Number(updated[idx].quantity) + 1 };
                return updated;
            }
            return [
                ...prev,
                {
                    product_id: prod.id,
                    name: prod.name,
                    quantity: 1,
                    unit: prod.unit || 'pcs',
                    price: Number(prod.retail_price || 0),
                    gst_rate: Number(prod.gst_rate ?? shopProfile?.default_gst_rate ?? 5),
                    hsn_code: prod.hsn_code,
                    mrp: prod.mrp,
                    note: '',
                    sent_to_kitchen_qty: 0,
                },
            ];
        });
    };

    const adjustDraftQty = (productId, delta) => {
        setDraftItems((prev) =>
            prev
                .map((it) =>
                    it.product_id === productId ? { ...it, quantity: Math.max(0, Number(it.quantity) + delta) } : it
                )
                .filter((it) => it.quantity > 0)
        );
    };

    const updateDraftNote = (productId, note) => {
        setDraftItems((prev) =>
            prev.map((it) => (it.product_id === productId ? { ...it, note } : it))
        );
    };

    const draftTotal = useMemo(
        () => draftItems.reduce((sum, it) => sum + Number(it.quantity || 0) * Number(it.price || 0), 0),
        [draftItems]
    );

    const unsentCount = useMemo(
        () => draftItems.filter((it) => Number(it.quantity) - Number(it.sent_to_kitchen_qty || 0) > 0.0001).length,
        [draftItems]
    );

    const saveDraftOrder = async (silent = false) => {
        if (!activeTable) return null;
        setSavingOrder(true);
        try {
            const res = await api.put(`/tables/${activeTable.id}/order`, {
                order_type: orderType,
                guest_name: guestName.trim() || null,
                items: draftItems.map((it) => ({
                    product_id: it.product_id,
                    name: it.name,
                    quantity: it.quantity,
                    unit: it.unit,
                    price: it.price,
                    gst_rate: it.gst_rate,
                    note: it.note || null,
                    sent_to_kitchen_qty: it.sent_to_kitchen_qty || 0,
                })),
            });
            setActiveTable(res.data);
            setDraftItems(
                (res.data.active_items || []).map((it) => ({
                    ...it,
                    note: it.note || '',
                    sent_to_kitchen_qty: Number(it.sent_to_kitchen_qty || 0),
                }))
            );
            setTables((prev) => prev.map((t) => (t.id === res.data.id ? res.data : t)));
            if (!silent) {
                setKotStatusMsg('Table order saved!');
                setTimeout(() => setKotStatusMsg(''), 2000);
            }
            return res.data;
        } catch (err) {
            alert(err.response?.data?.detail || 'Failed to save table order');
            return null;
        } finally {
            setSavingOrder(false);
        }
    };

    const handleSaveAndPrintKot = async (reprintAll = false) => {
        const saved = await saveDraftOrder(true);
        if (!saved) return;
        setSavingOrder(true);
        try {
            const kotRes = await api.post(`/tables/${saved.id}/kot`, { reprint_all: reprintAll });
            setKotPreview(kotRes.data);
            await fetchData();
            // Update activeTable & draftItems with synced sent_to_kitchen_qty
            setDraftItems((prev) => prev.map((it) => ({ ...it, sent_to_kitchen_qty: it.quantity })));
        } catch (err) {
            alert(err.response?.data?.detail || 'Could not issue KOT.');
        } finally {
            setSavingOrder(false);
        }
    };

    const handleSettleBill = async () => {
        if (draftItems.length === 0) {
            alert('Add items to this table before settling the bill.');
            return;
        }
        const saved = await saveDraftOrder(true);
        if (!saved) return;

        const latestKotNum =
            saved.kot_history?.length > 0
                ? saved.kot_history[saved.kot_history.length - 1].kot_number
                : null;

        const overrideItems = draftItems.map((it) => {
            const prod = menuItems.find((m) => m.id === it.product_id) || {};
            return {
                product_id: it.product_id,
                name: it.name,
                quantity: Number(it.quantity),
                unit: it.unit || prod.unit || 'pcs',
                retail_price: Number(it.price),
                wholesale_price: Number(it.price),
                hsn_code: prod.hsn_code || it.hsn_code || '',
                gst_rate: Number(prod.gst_rate ?? it.gst_rate ?? shopProfile?.default_gst_rate ?? 5),
                mrp: prod.mrp ?? it.mrp ?? null,
            };
        });

        setCheckoutContext({
            overrideItems,
            tableContext: {
                tableId: saved.id,
                tableName: saved.name,
                orderType: saved.order_type || orderType,
                kotNumber: latestKotNum,
            },
        });
    };

    const handleClearTable = async () => {
        if (!activeTable) return;
        if (!window.confirm(`Clear / Cancel all items on ${activeTable.name}?`)) return;
        try {
            await api.post(`/tables/${activeTable.id}/clear?settled=false`);
            setActiveTable(null);
            fetchData();
        } catch (err) {
            alert(err.response?.data?.detail || 'Failed to clear table');
        }
    };

    const handleCreateTable = async (e) => {
        e.preventDefault();
        try {
            await api.post('/tables/', newTableForm);
            setIsAddTableOpen(false);
            setNewTableForm({ name: '', area: 'Main Hall', capacity: 4 });
            fetchData();
        } catch (err) {
            alert(err.response?.data?.detail || 'Failed to add table');
        }
    };

    const handleDeleteTable = async (e, table) => {
        e.stopPropagation();
        if (!window.confirm(`Delete table "${table.name}"?`)) return;
        try {
            await api.delete(`/tables/${table.id}`);
            fetchData();
        } catch (err) {
            alert(err.response?.data?.detail || 'Failed to delete table');
        }
    };

    const handleKotBtPrint = async () => {
        if (!kotPreview) return;
        if (!btConnected) {
            const ok = await connectPrinter();
            if (!ok) return;
        }
        const printed = await printKotBluetooth(kotPreview, shopProfile, '58');
        if (printed) {
            setKotStatusMsg('KOT sent to Bluetooth Printer!');
        }
    };

    return (
        <div className="h-full flex flex-col bg-gray-50 p-5 sm:p-6 overflow-hidden">
            {/* Header & KPI Strip */}
            <div className="flex flex-wrap items-end justify-between gap-4 mb-5 shrink-0">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2.5">
                        <UtensilsCrossed className="text-orange-600" size={24} />
                        Tables &amp; Kitchen KOT
                    </h1>
                    <p className="text-sm text-gray-500 mt-0.5">
                        Manage Dine-In tables, print Bluetooth Kitchen Order Tickets (KOT), and settle GST bills.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-xl px-3 py-1.5 text-xs font-bold">
                        <span className="text-emerald-600">{stats.available} Free</span>
                        <span className="text-gray-300">|</span>
                        <span className="text-orange-600">{stats.occupied} Occupied</span>
                        <span className="text-gray-300">|</span>
                        <span className="text-gray-800">Running: ₹{stats.runningValue.toFixed(0)}</span>
                    </div>
                    {isAdmin && (
                        <button
                            type="button"
                            onClick={() => setIsAddTableOpen(true)}
                            className="flex items-center gap-1.5 px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-xl font-bold text-sm shadow-sm"
                        >
                            <Plus size={16} /> Add Table
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={fetchData}
                        className="p-2 bg-white border border-gray-200 rounded-xl text-gray-600 hover:bg-gray-100"
                        title="Refresh Tables"
                    >
                        <RefreshCw size={18} />
                    </button>
                </div>
            </div>

            {/* Area Filter Tabs */}
            <div className="flex gap-2 mb-4 overflow-x-auto pb-1 shrink-0">
                {areas.map((a) => (
                    <button
                        key={a}
                        type="button"
                        onClick={() => setAreaFilter(a)}
                        className={`px-4 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap transition ${
                            areaFilter === a
                                ? 'bg-gray-900 text-white border-gray-900'
                                : 'bg-white text-gray-600 border-gray-200 hover:border-orange-300'
                        }`}
                    >
                        {a}
                    </button>
                ))}
            </div>

            {/* Table Grid */}
            <div className="flex-1 overflow-y-auto">
                {loading ? (
                    <div className="py-16 text-center text-gray-400 font-medium">Loading tables...</div>
                ) : filteredTables.length === 0 ? (
                    <div className="bg-white border border-dashed border-gray-300 rounded-2xl p-10 text-center text-gray-500">
                        <p className="font-bold">No tables configured yet.</p>
                        {isAdmin && (
                            <button
                                type="button"
                                onClick={() => setIsAddTableOpen(true)}
                                className="mt-3 px-4 py-2 bg-orange-600 text-white rounded-lg text-xs font-bold"
                            >
                                + Add Your First Table (T1)
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 pb-6">
                        {filteredTables.map((t) => {
                            const isOcc = t.status === 'occupied';
                            return (
                                <div
                                    key={t.id}
                                    onClick={() => openTableConsole(t)}
                                    className={`cursor-pointer rounded-2xl border-2 p-4 transition shadow-xs hover:shadow-md flex flex-col justify-between min-h-[152px] relative ${
                                        isOcc
                                            ? 'bg-orange-50/70 border-orange-400'
                                            : 'bg-white border-emerald-200 hover:border-emerald-400'
                                    }`}
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
                                                {t.area || 'Main Hall'} • {t.capacity} Seats
                                            </span>
                                            <h3 className="text-xl font-black text-gray-900 mt-0.5">{t.name}</h3>
                                        </div>
                                        <span
                                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                                                isOcc
                                                    ? 'bg-orange-600 text-white'
                                                    : 'bg-emerald-100 text-emerald-700'
                                            }`}
                                        >
                                            {isOcc ? 'Occupied' : 'Free'}
                                        </span>
                                    </div>

                                    {isOcc ? (
                                        <div className="mt-3 space-y-1.5">
                                            <div className="flex items-baseline justify-between">
                                                <span className="text-xs text-gray-600">
                                                    {t.active_items?.length || 0} items
                                                </span>
                                                <span className="text-lg font-black text-gray-900">
                                                    ₹{Number(t.running_total || 0).toFixed(0)}
                                                </span>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                                                <span className="px-1.5 py-0.5 rounded bg-white border border-orange-200 text-orange-700">
                                                    KOTs: {t.kot_history?.length || 0}
                                                </span>
                                                {t.pending_kot_count > 0 && (
                                                    <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700">
                                                        {t.pending_kot_count} Unsent
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="mt-4 flex items-center justify-between text-xs text-gray-400">
                                            <span className="inline-flex items-center gap-1">
                                                <Clock size={12} /> Tap to take order
                                            </span>
                                            {isAdmin && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => handleDeleteTable(e, t)}
                                                    className="p-1 text-gray-300 hover:text-red-500"
                                                    title="Delete Table"
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Active Table Split-Screen Order & KOT Console */}
            {activeTable && (
                <div className="fixed inset-0 z-40 bg-black/55 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-6xl h-[92vh] overflow-hidden flex flex-col border border-gray-200">
                        {/* Modal Top Bar */}
                        <div className="px-5 py-3.5 bg-gray-900 text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
                            <div className="flex items-center gap-3">
                                <span className="px-3 py-1 rounded-lg bg-orange-600 font-black text-sm">
                                    {activeTable.name}
                                </span>
                                <div>
                                    <p className="font-bold text-sm">
                                        {activeTable.area} • {draftItems.length} Dish Lines
                                    </p>
                                    <p className="text-[11px] text-gray-400">
                                        KOTs Issued: {activeTable.kot_history?.length || 0}
                                        {unsentCount > 0 && ` • ${unsentCount} pending for kitchen`}
                                    </p>
                                </div>
                            </div>

                            <div className="flex items-center gap-2">
                                {kotStatusMsg && (
                                    <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-500 text-white">
                                        {kotStatusMsg}
                                    </span>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setActiveTable(null)}
                                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
                                >
                                    <X size={20} />
                                </button>
                            </div>
                        </div>

                        {/* Split Body */}
                        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
                            {/* Left: Menu Selector */}
                            <div className="lg:col-span-7 flex flex-col bg-gray-50 border-b lg:border-b-0 lg:border-r border-gray-200 overflow-hidden">
                                <div className="p-3 bg-white border-b border-gray-200 space-y-2.5 shrink-0">
                                    <div className="flex flex-wrap gap-2">
                                        <div className="relative flex-1 min-w-[180px]">
                                            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                                            <input
                                                type="text"
                                                value={menuSearch}
                                                onChange={(e) => setMenuSearch(e.target.value)}
                                                placeholder="Search dishes / menu items..."
                                                className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-orange-500"
                                            />
                                        </div>
                                        <div className="flex gap-1 bg-gray-100 p-1 rounded-xl text-xs font-bold">
                                            {[
                                                { id: 'all', label: 'All' },
                                                { id: 'veg', label: 'Veg' },
                                                { id: 'non_veg', label: 'Non-Veg' },
                                                { id: 'egg', label: 'Egg' },
                                            ].map((f) => (
                                                <button
                                                    key={f.id}
                                                    type="button"
                                                    onClick={() => setFoodFilter(f.id)}
                                                    className={`px-2.5 py-1 rounded-lg transition ${
                                                        foodFilter === f.id ? 'bg-white text-orange-600 shadow-xs' : 'text-gray-600'
                                                    }`}
                                                >
                                                    {f.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                    <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                                        <button
                                            type="button"
                                            onClick={() => setCatFilter('all')}
                                            className={`px-3 py-1 rounded-full text-xs font-bold border whitespace-nowrap ${
                                                catFilter === 'all' ? 'bg-orange-600 text-white border-orange-600' : 'bg-white text-gray-600 border-gray-200'
                                            }`}
                                        >
                                            All Categories
                                        </button>
                                        {categories.map((c) => (
                                            <button
                                                key={c.id}
                                                type="button"
                                                onClick={() => setCatFilter(String(c.id))}
                                                className={`px-3 py-1 rounded-full text-xs font-bold border whitespace-nowrap ${
                                                    String(catFilter) === String(c.id)
                                                        ? 'bg-orange-600 text-white border-orange-600'
                                                        : 'bg-white text-gray-600 border-gray-200'
                                                }`}
                                            >
                                                {c.name}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="flex-1 overflow-y-auto p-3 grid grid-cols-2 sm:grid-cols-3 gap-2.5 content-start">
                                    {filteredMenu.map((item) => (
                                        <button
                                            key={item.id}
                                            type="button"
                                            onClick={() => addMenuItemToDraft(item)}
                                            className="text-left bg-white border border-gray-200 hover:border-orange-500 rounded-xl p-3 shadow-xs transition flex flex-col justify-between"
                                        >
                                            <div className="flex items-start justify-between gap-1.5">
                                                <span className="font-bold text-xs sm:text-sm text-gray-800 line-clamp-2">{item.name}</span>
                                                <FoodTypeDot foodType={item.food_type || 'veg'} />
                                            </div>
                                            <div className="mt-2 flex items-center justify-between">
                                                <span className="font-black text-sm text-orange-700">₹{Number(item.retail_price || 0).toFixed(0)}</span>
                                                <span className="text-[10px] font-bold text-gray-400">GST {item.gst_rate ?? 5}%</span>
                                            </div>
                                        </button>
                                    ))}
                                    {filteredMenu.length === 0 && (
                                        <div className="col-span-full py-10 text-center text-gray-400 text-sm">
                                            No dishes match filter. Add dishes in <b>Menu Items</b>.
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Right: Running Order & KOT Actions */}
                            <div className="lg:col-span-5 flex flex-col bg-white overflow-hidden">
                                <div className="p-3 border-b border-gray-200 bg-orange-50/40 flex flex-wrap gap-2 items-center justify-between shrink-0">
                                    <div className="flex gap-1 bg-white border border-gray-200 p-1 rounded-xl text-xs font-bold">
                                        {[
                                            { id: 'dine_in', label: 'Dine-In' },
                                            { id: 'takeaway', label: 'Takeaway' },
                                            { id: 'delivery', label: 'Delivery' },
                                        ].map((ot) => (
                                            <button
                                                key={ot.id}
                                                type="button"
                                                onClick={() => setOrderType(ot.id)}
                                                className={`px-2.5 py-1 rounded-lg transition ${
                                                    orderType === ot.id ? 'bg-orange-600 text-white' : 'text-gray-600'
                                                }`}
                                            >
                                                {ot.label}
                                            </button>
                                        ))}
                                    </div>
                                    <input
                                        type="text"
                                        value={guestName}
                                        onChange={(e) => setGuestName(e.target.value)}
                                        placeholder="Guest / Waiter (opt.)"
                                        className="px-3 py-1.5 bg-white border border-gray-200 rounded-xl text-xs outline-none focus:ring-1 focus:ring-orange-500 flex-1 min-w-[130px]"
                                    />
                                </div>

                                <div className="flex-1 overflow-y-auto divide-y divide-gray-100 p-3">
                                    {draftItems.length === 0 ? (
                                        <div className="h-full flex flex-col items-center justify-center text-gray-400 text-sm py-8">
                                            <ChefHat size={32} className="mb-2 opacity-50" />
                                            <p>Tap dishes on the left to start table order</p>
                                        </div>
                                    ) : (
                                        draftItems.map((it) => {
                                            const unsent = Number(it.quantity) - Number(it.sent_to_kitchen_qty || 0);
                                            return (
                                                <div key={it.product_id} className="py-2.5 space-y-1.5">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <div className="min-w-0 flex-1">
                                                            <div className="flex items-center gap-1.5">
                                                                <p className="font-bold text-sm text-gray-800 truncate">{it.name}</p>
                                                                {unsent > 0.0001 ? (
                                                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 shrink-0">
                                                                        +{Number.isInteger(unsent) ? unsent : unsent.toFixed(1)} New
                                                                    </span>
                                                                ) : (
                                                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 shrink-0">
                                                                        Sent
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <p className="text-xs text-gray-500">₹{Number(it.price).toFixed(2)} each</p>
                                                        </div>
                                                        <div className="flex items-center gap-1.5 shrink-0">
                                                            <button
                                                                type="button"
                                                                onClick={() => adjustDraftQty(it.product_id, -1)}
                                                                className="w-7 h-7 rounded-lg border border-gray-200 flex items-center justify-center hover:bg-gray-100"
                                                            >
                                                                <Minus size={13} />
                                                            </button>
                                                            <span className="font-bold text-sm w-6 text-center">{it.quantity}</span>
                                                            <button
                                                                type="button"
                                                                onClick={() => adjustDraftQty(it.product_id, 1)}
                                                                className="w-7 h-7 rounded-lg border border-gray-200 flex items-center justify-center hover:bg-gray-100"
                                                            >
                                                                <Plus size={13} />
                                                            </button>
                                                            <span className="font-black text-sm text-gray-900 w-14 text-right">
                                                                ₹{(Number(it.quantity) * Number(it.price)).toFixed(0)}
                                                            </span>
                                                        </div>
                                                    </div>
                                                    <input
                                                        type="text"
                                                        value={it.note || ''}
                                                        onChange={(e) => updateDraftNote(it.product_id, e.target.value)}
                                                        placeholder="Kitchen note (e.g. Less spicy, No onion)..."
                                                        className="w-full px-2.5 py-1 bg-gray-50 border border-gray-200 rounded-lg text-[11px] outline-none focus:bg-white focus:border-orange-300"
                                                    />
                                                </div>
                                            );
                                        })
                                    )}
                                </div>

                                {/* Footer Actions */}
                                <div className="p-4 border-t border-gray-200 bg-gray-50 space-y-2.5 shrink-0">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-bold uppercase text-gray-500">Running Table Total</span>
                                        <span className="text-2xl font-black text-gray-900">₹{draftTotal.toFixed(2)}</span>
                                    </div>

                                    <div className="grid grid-cols-2 gap-2">
                                        <button
                                            type="button"
                                            disabled={savingOrder || draftItems.length === 0 || unsentCount === 0}
                                            onClick={() => handleSaveAndPrintKot(false)}
                                            className="py-2.5 px-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm"
                                        >
                                            <ChefHat size={15} />
                                            {unsentCount > 0 ? `Save & Print KOT (${unsentCount})` : 'KOT Up-to-Date'}
                                        </button>
                                        <button
                                            type="button"
                                            disabled={savingOrder || draftItems.length === 0}
                                            onClick={handleSettleBill}
                                            className="py-2.5 px-3 bg-orange-600 hover:bg-orange-700 disabled:bg-orange-300 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm"
                                        >
                                            <CreditCard size={15} /> Settle &amp; Print Bill
                                        </button>
                                    </div>

                                    <div className="flex items-center justify-between text-xs pt-0.5">
                                        <button
                                            type="button"
                                            disabled={savingOrder}
                                            onClick={() => saveDraftOrder(false)}
                                            className="font-bold text-gray-600 hover:text-gray-900"
                                        >
                                            Save Order Only
                                        </button>
                                        {draftItems.length > 0 && (
                                            <button
                                                type="button"
                                                disabled={savingOrder}
                                                onClick={() => handleSaveAndPrintKot(true)}
                                                className="font-bold text-indigo-600 hover:underline"
                                            >
                                                Reprint Full KOT
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={handleClearTable}
                                            className="font-bold text-red-600 hover:underline inline-flex items-center gap-1"
                                        >
                                            <Ban size={12} /> Clear Table
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Add Table Modal */}
            {isAddTableOpen && (
                <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl max-w-sm w-full overflow-hidden shadow-2xl">
                        <div className="p-4 border-b bg-orange-50 flex justify-between items-center">
                            <h3 className="font-bold text-gray-800">Add Dining Table</h3>
                            <button type="button" onClick={() => setIsAddTableOpen(false)}><X size={18} /></button>
                        </div>
                        <form onSubmit={handleCreateTable} className="p-4 space-y-3 text-sm">
                            <div>
                                <label className="text-xs font-bold text-gray-500 uppercase">Table Name *</label>
                                <input
                                    type="text"
                                    required
                                    autoFocus
                                    value={newTableForm.name}
                                    onChange={(e) => setNewTableForm({ ...newTableForm, name: e.target.value })}
                                    className="w-full mt-1 p-2 border rounded-lg"
                                    placeholder="e.g. T7, VIP-1, Parcel-1"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-2.5">
                                <div>
                                    <label className="text-xs font-bold text-gray-500 uppercase">Area / Floor</label>
                                    <input
                                        type="text"
                                        value={newTableForm.area}
                                        onChange={(e) => setNewTableForm({ ...newTableForm, area: e.target.value })}
                                        className="w-full mt-1 p-2 border rounded-lg"
                                        placeholder="AC Hall / Garden"
                                    />
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-gray-500 uppercase">Seats</label>
                                    <input
                                        type="number"
                                        min="1"
                                        value={newTableForm.capacity}
                                        onChange={(e) => setNewTableForm({ ...newTableForm, capacity: Number(e.target.value) || 4 })}
                                        className="w-full mt-1 p-2 border rounded-lg"
                                    />
                                </div>
                            </div>
                            <div className="flex justify-end gap-2 pt-2">
                                <button type="button" onClick={() => setIsAddTableOpen(false)} className="px-4 py-2 border rounded-lg text-xs font-bold">Cancel</button>
                                <button type="submit" className="px-4 py-2 bg-orange-600 text-white rounded-lg text-xs font-bold">Create Table</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* KOT Print Modal */}
            {kotPreview && (
                <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl max-w-sm w-full overflow-hidden shadow-2xl">
                        <div className="p-4 border-b bg-indigo-50 flex justify-between items-center">
                            <div className="flex items-center gap-2">
                                <CheckCircle2 size={18} className="text-emerald-600" />
                                <h3 className="font-bold text-gray-800">
                                    KOT #{String(kotPreview.kot_number).padStart(3, '0')} Ready
                                </h3>
                            </div>
                            <button type="button" onClick={() => setKotPreview(null)}><X size={18} /></button>
                        </div>
                        <div className="p-4 space-y-3">
                            <div id="printable-invoice-area" className="border border-dashed border-gray-300 rounded-xl p-3 font-mono text-xs space-y-2 bg-gray-50">
                                <div className="text-center border-b border-dashed border-gray-300 pb-2">
                                    <p className="font-black text-sm">KITCHEN ORDER TICKET</p>
                                    <p className="font-bold text-orange-700 text-base">
                                        KOT #{String(kotPreview.kot_number).padStart(3, '0')} • {kotPreview.table_name}
                                    </p>
                                    <p className="text-[10px] text-gray-500 uppercase">
                                        {kotPreview.area} • {String(kotPreview.order_type || 'dine_in').replace('_', ' ')}
                                    </p>
                                </div>
                                <div className="space-y-1">
                                    {(kotPreview.items || []).map((it, idx) => (
                                        <div key={idx}>
                                            <div className="flex justify-between font-bold">
                                                <span>{it.name}</span>
                                                <span>x{it.quantity}</span>
                                            </div>
                                            {it.note && <p className="text-[10px] text-orange-700 pl-2">&gt;&gt; {it.note}</p>}
                                        </div>
                                    ))}
                                </div>
                            </div>
                            <div className="space-y-2">
                                <button
                                    type="button"
                                    disabled={btPrinting}
                                    onClick={handleKotBtPrint}
                                    className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5"
                                >
                                    <Bluetooth size={14} /> {btConnected ? 'Print KOT on Bluetooth (58mm)' : 'Pair & Print KOT Bluetooth'}
                                </button>
                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => printKotRawBt(kotPreview, shopProfile, '58')}
                                        className="py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl font-bold text-xs flex items-center justify-center gap-1"
                                    >
                                        <Smartphone size={13} /> RawBT (Android)
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            document.body.setAttribute('data-print-mode', 'thermal58');
                                            window.print();
                                        }}
                                        className="py-2 bg-gray-900 hover:bg-black text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1"
                                    >
                                        <Printer size={13} /> System Print
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Final Table Settlement Checkout */}
            {checkoutContext && (
                <CheckoutModal
                    overrideItems={checkoutContext.overrideItems}
                    tableContext={checkoutContext.tableContext}
                    onClose={() => setCheckoutContext(null)}
                    onSettled={() => {
                        setCheckoutContext(null);
                        setActiveTable(null);
                        fetchData();
                    }}
                />
            )}
        </div>
    );
};

export default RestaurantTables;
