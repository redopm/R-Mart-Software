import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
    Plus,
    Tag,
    Layers,
    Search,
    Edit2,
    Trash2,
    History,
    X,
    Wrench,
    FileText,
    Image as ImageIcon,
    MoreVertical,
    Download,
    Upload,
    RefreshCw,
    LayoutGrid,
    List,
    CalendarClock,
    Boxes,
    Barcode,
    Camera,
    Sparkles,
    PackagePlus,
    Archive,
    RotateCcw,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import BarcodeLabelModal from './BarcodeLabelModal';
import CameraBarcodeScannerModal from './CameraBarcodeScannerModal';
import { getIndustryConfig } from '../utils/industryConfig';

const Inventory = () => {
    const { shopProfile } = useAuth();
    const industry = getIndustryConfig(shopProfile?.business_type);
    const [searchParams, setSearchParams] = useSearchParams();
    const [activeTab, setActiveTab] = useState('items'); // 'items' | 'categories' | 'adjustments' | 'batches' | 'groups'
    const [loading, setLoading] = useState(true);
    const [viewMode, setViewMode] = useState('list');
    const [searchTerm, setSearchTerm] = useState('');
    const [isActionMenuOpen, setIsActionMenuOpen] = useState(false);
    const [isBulkUploadModalOpen, setIsBulkUploadModalOpen] = useState(false);
    const [uploadFile, setUploadFile] = useState(null);

    // Data records
    const [products, setProducts] = useState([]);
    const [categories, setCategories] = useState([]);
    const [adjustments, setAdjustments] = useState([]);
    const [vendors, setVendors] = useState([]);
    const [batches, setBatches] = useState([]);
    const [itemGroups, setItemGroups] = useState([]);

    // Modals
    const [isProductModalOpen, setIsProductModalOpen] = useState(false);
    const [editingProductId, setEditingProductId] = useState(null);
    const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
    const [isAdjustmentModalOpen, setIsAdjustmentModalOpen] = useState(false);
    const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);
    const [editingBatchId, setEditingBatchId] = useState(null);
    const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);
    const [labelModalProducts, setLabelModalProducts] = useState(null);
    const [cameraScanTarget, setCameraScanTarget] = useState(null); // null | 'intake' | 'modal'
    const [lookupBanner, setLookupBanner] = useState(null); // { type, text, imageUrl }
    const [lookupLoading, setLookupLoading] = useState(false);
    const [quickRestockProduct, setQuickRestockProduct] = useState(null);
    const [quickRestockQty, setQuickRestockQty] = useState('1');
    const [restocking, setRestocking] = useState(false);
    const [suggestedCategoryName, setSuggestedCategoryName] = useState(null);
    const [creatingCategory, setCreatingCategory] = useState(false);
    const [showArchived, setShowArchived] = useState(false);

    const [categoryForm, setCategoryForm] = useState({ name: '', parent_id: '', image_url: '' });
    const [batchForm, setBatchForm] = useState({ product_id: '', batch_number: '', mfg_date: '', expiry_date: '', quantity: 1 });
    const [groupForm, setGroupForm] = useState({ name: '', category_id: '', description: '' });

    const initialProductForm = {
        item_type: 'Goods',
        name: '',
        barcode: '',
        sku: '',
        category_id: '',
        group_id: '',
        brand: '',
        manufacturer: '',
        hsn_code: '',
        gst_rate: 5,
        salt_composition: '',
        food_type: 'veg',
        unit: 'pcs',
        is_returnable: true,
        weight: 0,
        dimensions: '',
        cost_price: 0,
        mrp: 0,
        retail_price: 0,
        wholesale_price: 0,
        inventory_account: 'Inventory Asset',
        preferred_vendor_id: '',
        stock_qty: 0,
        min_stock_alert: 5,
        is_composite: false,
        composite_components: [],
    };
    const [productForm, setProductForm] = useState(initialProductForm);

    const initialAdjustmentForm = {
        mode: 'Quantity',
        reference_number: '',
        date: new Date().toISOString().split('T')[0],
        account: 'Cost of Goods Sold',
        reason: 'Stock audit',
        description: '',
        file_attachments: '',
        items: [{ product_id: '', qty_available: 0, new_qty_on_hand: 0, qty_adjusted: 0 }],
    };
    const [adjustmentForm, setAdjustmentForm] = useState(initialAdjustmentForm);

    const fetchAll = async () => {
        setLoading(true);
        try {
            const [prodRes, catRes, adjRes, venRes, batchRes, grpRes] = await Promise.all([
                api.get('/products/?limit=500&include_inactive=true'),
                api.get('/categories/'),
                api.get('/inventory/adjustments'),
                api.get('/vendors/'),
                api.get('/batches/'),
                api.get('/item-groups/'),
            ]);
            setProducts(prodRes.data || []);
            setCategories(catRes.data || []);
            setAdjustments(adjRes.data || []);
            setVendors(venRes.data || []);
            setBatches(batchRes.data || []);
            setItemGroups(grpRes.data || []);
        } catch (error) {
            console.error('Failed to fetch inventory dashboard data', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchAll();
    }, []);

    useEffect(() => {
        const action = searchParams.get('action');
        if (!action) return;
        if (action === 'new-item') {
            setActiveTab('items');
            openCreateProduct();
        } else if (action === 'scan') {
            setActiveTab('items');
            setCameraScanTarget('intake');
        } else if (action === 'new-batch') {
            setActiveTab('batches');
            openCreateBatch();
        } else if (action === 'new-adjustment') {
            setActiveTab('adjustments');
            setIsAdjustmentModalOpen(true);
        }
        setSearchParams({}, { replace: true });
    }, [searchParams, setSearchParams]);

    const archivedCount = useMemo(
        () => products.filter((p) => p.is_active === false).length,
        [products]
    );

    const q = searchTerm.trim().toLowerCase();
    const filteredProducts = useMemo(() => {
        const visible = showArchived ? products : products.filter((p) => p.is_active !== false);
        if (!q) return visible;
        return visible.filter(
            (p) =>
                (p.name || '').toLowerCase().includes(q) ||
                (p.sku || '').toLowerCase().includes(q) ||
                (p.barcode || '').toLowerCase().includes(q) ||
                (p.brand || '').toLowerCase().includes(q) ||
                (p.salt_composition || '').toLowerCase().includes(q)
        );
    }, [products, q, showArchived]);

    const filteredCategories = useMemo(
        () => (!q ? categories : categories.filter((c) => (c.name || '').toLowerCase().includes(q))),
        [categories, q]
    );
    const filteredAdjustments = useMemo(
        () =>
            !q
                ? adjustments
                : adjustments.filter(
                      (a) =>
                          (a.reason || '').toLowerCase().includes(q) ||
                          (a.reference_number || '').toLowerCase().includes(q)
                  ),
        [adjustments, q]
    );
    const filteredBatches = useMemo(
        () =>
            !q
                ? batches
                : batches.filter(
                      (b) =>
                          (b.product_name || '').toLowerCase().includes(q) ||
                          (b.batch_number || '').toLowerCase().includes(q)
                  ),
        [batches, q]
    );
    const filteredGroups = useMemo(
        () => (!q ? itemGroups : itemGroups.filter((g) => (g.name || '').toLowerCase().includes(q))),
        [itemGroups, q]
    );

    const openCreateProduct = () => {
        setEditingProductId(null);
        setLookupBanner(null);
        setSuggestedCategoryName(null);
        setProductForm(initialProductForm);
        setIsProductModalOpen(true);
    };

    const handleCreateSuggestedCategory = async () => {
        if (!suggestedCategoryName || creatingCategory) return;
        setCreatingCategory(true);
        try {
            const res = await api.post('/categories/', { name: suggestedCategoryName });
            const created = res.data;
            setCategories((prev) => [...prev, created]);
            setProductForm((prev) => ({ ...prev, category_id: String(created.id) }));
            setSuggestedCategoryName(null);
        } catch (err) {
            alert(err.response?.data?.detail || 'Could not create category');
        } finally {
            setCreatingCategory(false);
        }
    };

    const lookupAndHandleBarcode = async (rawBarcode, { fromProductModal = false } = {}) => {
        const clean = (rawBarcode || '').trim();
        if (!clean) return;
        setLookupLoading(true);
        setSuggestedCategoryName(null);
        try {
            const res = await api.get(`/products/lookup-barcode/${encodeURIComponent(clean)}`);
            const data = res.data;

            if (data.already_in_shop && data.product && !fromProductModal) {
                setQuickRestockProduct(data.product);
                setQuickRestockQty('1');
                return;
            }

            if (data.already_in_shop && data.product && fromProductModal) {
                setLookupBanner({
                    type: 'warning',
                    text: `Already in your shop: "${data.product.name}" (Stock: ${data.product.stock_qty} ${data.product.unit}).`,
                });
                return;
            }

            const sug = data.suggestion || {};
            const resolvedGst = sug.gst_rate !== null && sug.gst_rate !== undefined ? sug.gst_rate : 5;
            const resolvedMatchedCat = sug.matched_category_id ? String(sug.matched_category_id) : '';
            if (!resolvedMatchedCat && sug.suggested_category_name) {
                setSuggestedCategoryName(sug.suggested_category_name);
            }

            if (!fromProductModal) {
                setEditingProductId(null);
                setProductForm({
                    ...initialProductForm,
                    barcode: clean,
                    sku: sug.sku || '',
                    name: sug.name || '',
                    brand: sug.brand || '',
                    manufacturer: sug.manufacturer || '',
                    category_id: resolvedMatchedCat,
                    unit: sug.unit || 'pcs',
                    weight: sug.weight ?? 0,
                    hsn_code: sug.hsn_code || '',
                    gst_rate: resolvedGst,
                    mrp: sug.mrp ?? 0,
                    retail_price: sug.mrp ?? 0,
                });
                setIsProductModalOpen(true);
            } else {
                setProductForm((prev) => ({
                    ...prev,
                    barcode: clean,
                    sku: prev.sku?.trim() ? prev.sku : sug.sku || prev.sku,
                    name: prev.name?.trim() ? prev.name : sug.name || prev.name,
                    brand: prev.brand?.trim() ? prev.brand : sug.brand || prev.brand,
                    manufacturer: prev.manufacturer?.trim() ? prev.manufacturer : sug.manufacturer || prev.manufacturer,
                    category_id: prev.category_id ? prev.category_id : resolvedMatchedCat,
                    unit: sug.unit || prev.unit,
                    weight: prev.weight ? prev.weight : sug.weight ?? prev.weight,
                    hsn_code: prev.hsn_code?.trim() ? prev.hsn_code : sug.hsn_code || prev.hsn_code,
                    gst_rate: sug.gst_rate !== null && sug.gst_rate !== undefined ? sug.gst_rate : prev.gst_rate,
                    mrp: prev.mrp ? prev.mrp : sug.mrp ?? prev.mrp,
                    retail_price: prev.retail_price ? prev.retail_price : sug.mrp ?? prev.retail_price,
                }));
            }

            if (data.found) {
                const srcLabel =
                    data.source === 'openfoodfacts'
                        ? 'OpenFoodFacts FMCG Database'
                        : 'ChhotaShop Shared Master Catalog';
                const gstHint = sug.hsn_code
                    ? ` (HSN ${sug.hsn_code}, GST ${resolvedGst}% suggested — verify & enter Cost/Stock)`
                    : ' — verify HSN/GST & enter Cost/Retail Price & Stock Qty';
                setLookupBanner({
                    type: 'success',
                    text: `Auto-filled from ${srcLabel}${gstHint}`,
                    imageUrl: sug.image_url || null,
                });
            } else {
                setLookupBanner({
                    type: 'info',
                    text: `Barcode ${clean} not in global catalog yet — fill details once & save so future scans auto-fill!`,
                });
            }
        } catch (err) {
            setLookupBanner({
                type: 'warning',
                text: err.response?.data?.detail || 'Could not look up barcode. You can enter details manually.',
            });
            if (!fromProductModal) {
                setEditingProductId(null);
                setProductForm({ ...initialProductForm, barcode: clean });
                setIsProductModalOpen(true);
            }
        } finally {
            setLookupLoading(false);
        }
    };

    const handleQuickRestock = async (e) => {
        e.preventDefault();
        if (!quickRestockProduct) return;
        const delta = parseFloat(quickRestockQty);
        if (!delta || Number.isNaN(delta)) return alert('Enter a valid quantity to add');
        setRestocking(true);
        try {
            await api.patch(`/products/${quickRestockProduct.id}/stock`, { quantity: delta });
            setQuickRestockProduct(null);
            fetchAll();
        } catch (err) {
            alert(err.response?.data?.detail || 'Failed to update stock');
        } finally {
            setRestocking(false);
        }
    };

    const openEditProduct = (p) => {
        setEditingProductId(p.id);
        setLookupBanner(null);
        setSuggestedCategoryName(null);
        setProductForm({
            ...initialProductForm,
            item_type: p.item_type || 'Goods',
            name: p.name || '',
            barcode: p.barcode || '',
            sku: p.sku || '',
            category_id: p.category_id || '',
            group_id: p.group_id || '',
            brand: p.brand || '',
            manufacturer: p.manufacturer || '',
            hsn_code: p.hsn_code || '',
            gst_rate: p.gst_rate ?? 5,
            salt_composition: p.salt_composition || '',
            food_type: p.food_type || 'veg',
            unit: p.unit || 'pcs',
            is_returnable: p.is_returnable ?? true,
            weight: p.weight || 0,
            dimensions: p.dimensions || '',
            cost_price: p.cost_price || 0,
            mrp: p.mrp || 0,
            retail_price: p.retail_price || 0,
            wholesale_price: p.wholesale_price || 0,
            inventory_account: p.inventory_account || 'Inventory Asset',
            preferred_vendor_id: p.preferred_vendor_id || '',
            stock_qty: p.stock_qty || 0,
            min_stock_alert: p.min_stock_alert ?? 5,
            is_composite: p.is_composite || false,
            composite_components: p.composite_components || [],
        });
        setIsProductModalOpen(true);
    };

    const saveProduct = async (e) => {
        e.preventDefault();
        try {
            const payload = {
                ...productForm,
                barcode: productForm.barcode?.trim() || null,
                sku: productForm.sku?.trim() || null,
                hsn_code: productForm.hsn_code?.trim() || null,
                salt_composition: productForm.salt_composition?.trim() || null,
                food_type: productForm.food_type || null,
                gst_rate: parseFloat(productForm.gst_rate) || 0,
                category_id: productForm.category_id ? parseInt(productForm.category_id, 10) : null,
                group_id: productForm.group_id ? parseInt(productForm.group_id, 10) : null,
                preferred_vendor_id: productForm.preferred_vendor_id ? parseInt(productForm.preferred_vendor_id, 10) : null,
                mrp: productForm.mrp ? parseFloat(productForm.mrp) : null,
                cost_price: parseFloat(productForm.cost_price) || 0,
                retail_price: parseFloat(productForm.retail_price) || 0,
                wholesale_price: parseFloat(productForm.wholesale_price) || 0,
                stock_qty: parseFloat(productForm.stock_qty) || 0,
                min_stock_alert: parseFloat(productForm.min_stock_alert) || 5,
                weight: productForm.weight ? parseFloat(productForm.weight) : null,
            };

            if (editingProductId) {
                await api.put(`/products/${editingProductId}`, payload);
                alert('Product Updated!');
            } else {
                await api.post('/products/', payload);
                alert('Enterprise Item Saved!');
            }
            setIsProductModalOpen(false);
            setEditingProductId(null);
            setProductForm(initialProductForm);
            fetchAll();
        } catch (error) {
            alert('Error saving product: ' + (error.response?.data?.detail || 'Unknown error'));
        }
    };

    const handleToggleArchiveProduct = async (p) => {
        const restoring = p.is_active === false;
        try {
            await api.patch(`/products/${p.id}/archive`, { is_active: restoring });
            fetchAll();
        } catch (err) {
            alert(err.response?.data?.detail || 'Failed to update product archive status');
        }
    };

    const handleDeleteProduct = async (p) => {
        if (!window.confirm(`Delete "${p.name}"?`)) return;
        try {
            await api.delete(`/products/${p.id}`);
            fetchAll();
        } catch (err) {
            const msg = err.response?.data?.detail || 'Cannot delete product';
            if (err.response?.status === 400 && /sales invoices/i.test(msg)) {
                if (window.confirm(`${msg}\n\nDo you want to Archive / Hide "${p.name}" from POS counter instead?`)) {
                    handleToggleArchiveProduct(p);
                }
            } else {
                alert(msg);
            }
        }
    };

    const saveCategory = async (e) => {
        e.preventDefault();
        try {
            const payload = { ...categoryForm };
            if (!payload.parent_id) delete payload.parent_id;
            await api.post('/categories/', payload);
            setIsCategoryModalOpen(false);
            setCategoryForm({ name: '', parent_id: '', image_url: '' });
            fetchAll();
        } catch {
            alert('Error saving category.');
        }
    };

    const openCreateBatch = () => {
        setEditingBatchId(null);
        setBatchForm({ product_id: '', batch_number: '', mfg_date: '', expiry_date: '', quantity: 1 });
        setIsBatchModalOpen(true);
    };

    const openEditBatch = (b) => {
        setEditingBatchId(b.id);
        setBatchForm({
            product_id: String(b.product_id),
            batch_number: b.batch_number || '',
            mfg_date: b.mfg_date || '',
            expiry_date: b.expiry_date || '',
            quantity: b.quantity ?? 0,
        });
        setIsBatchModalOpen(true);
    };

    const saveBatch = async (e) => {
        e.preventDefault();
        if (!editingBatchId && !batchForm.product_id) return alert('Select a product');
        try {
            if (editingBatchId) {
                await api.put(`/batches/${editingBatchId}`, {
                    batch_number: batchForm.batch_number.trim(),
                    mfg_date: batchForm.mfg_date || null,
                    expiry_date: batchForm.expiry_date || null,
                    quantity: parseFloat(batchForm.quantity) || 0,
                });
            } else {
                await api.post(`/products/${batchForm.product_id}/batches/`, {
                    batch_number: batchForm.batch_number.trim(),
                    mfg_date: batchForm.mfg_date || null,
                    expiry_date: batchForm.expiry_date || null,
                    quantity: parseFloat(batchForm.quantity) || 1,
                });
            }
            setIsBatchModalOpen(false);
            setEditingBatchId(null);
            setBatchForm({ product_id: '', batch_number: '', mfg_date: '', expiry_date: '', quantity: 1 });
            fetchAll();
        } catch (err) {
            alert(err.response?.data?.detail || 'Failed to save batch');
        }
    };

    const handleDeleteBatch = async (b) => {
        if (!window.confirm(`Delete batch "${b.batch_number}" (${b.quantity} units)?`)) return;
        try {
            await api.delete(`/batches/${b.id}`);
            fetchAll();
        } catch (err) {
            alert(err.response?.data?.detail || 'Failed to delete batch');
        }
    };

    const saveItemGroup = async (e) => {
        e.preventDefault();
        try {
            await api.post('/item-groups/', {
                name: groupForm.name.trim(),
                category_id: groupForm.category_id ? parseInt(groupForm.category_id, 10) : null,
                description: groupForm.description || null,
            });
            setIsGroupModalOpen(false);
            setGroupForm({ name: '', category_id: '', description: '' });
            fetchAll();
        } catch (err) {
            alert(err.response?.data?.detail || 'Failed to create group');
        }
    };

    const deleteItemGroup = async (id) => {
        if (!window.confirm('Delete this Item Group?')) return;
        try {
            await api.delete(`/item-groups/${id}`);
            fetchAll();
        } catch (err) {
            alert(err.response?.data?.detail || 'Failed to delete group');
        }
    };

    const saveAdjustment = async (e) => {
        e.preventDefault();
        try {
            if (adjustmentForm.items.some((i) => !i.product_id)) {
                return alert('Please select a product for all adjustment rows.');
            }
            await api.post('/inventory/adjust', adjustmentForm);
            alert('Inventory Audit Adjustment Completed!');
            setIsAdjustmentModalOpen(false);
            setAdjustmentForm(initialAdjustmentForm);
            fetchAll();
        } catch (error) {
            alert('Adjustment Failed: ' + (error.response?.data?.detail || 'Validation Error'));
        }
    };

    const handleBulkUpload = async (e) => {
        e.preventDefault();
        if (!uploadFile) return alert('Please select a CSV file first');

        const formData = new FormData();
        formData.append('file', uploadFile);

        try {
            const res = await api.post('/products/bulk-upload', formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            alert(`Upload Success! Imported ${res.data.success_count} items. Errors: ${res.data.errors.length}`);
            setIsBulkUploadModalOpen(false);
            setUploadFile(null);
            fetchAll();
        } catch (error) {
            alert('Upload failed: ' + (error.response?.data?.detail || 'Unknown error'));
        }
    };

    const downloadTemplate = async () => {
        try {
            const response = await api.get('/products/csv-template', { responseType: 'blob' });
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', 'inventory_template.csv');
            document.body.appendChild(link);
            link.click();
            link.parentNode.removeChild(link);
        } catch {
            alert('Failed to download CSV template');
        }
    };

    return (
        <div className="h-full flex flex-col bg-gray-50 p-6 overflow-hidden">
            {/* Header */}
            <div className="flex flex-wrap justify-between items-end gap-3 mb-5 shrink-0">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800 tracking-tight">{industry.labels.inventory}</h1>
                    <p className="text-sm text-gray-500 mt-1">
                        Manage {industry.labels.inventory}, HSN/GST 2.0, Batches &amp; Expiry, Item Groups &amp; Adjustments
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    {activeTab === 'categories' && (
                        <button
                            onClick={() => setIsCategoryModalOpen(true)}
                            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg shadow hover:bg-blue-700 font-bold text-sm"
                        >
                            <Layers size={18} /> New Category
                        </button>
                    )}
                    {activeTab === 'adjustments' && (
                        <button
                            onClick={() => setIsAdjustmentModalOpen(true)}
                            className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg shadow hover:bg-red-700 font-bold text-sm"
                        >
                            <Wrench size={18} /> New Adjustment
                        </button>
                    )}
                    {activeTab === 'batches' && (
                        <>
                            <button
                                onClick={() => setLabelModalProducts(filteredProducts)}
                                className="flex items-center gap-2 px-3.5 py-2 bg-indigo-50 border border-indigo-200 text-indigo-700 rounded-lg shadow-sm hover:bg-indigo-100 font-bold text-sm"
                            >
                                <Barcode size={17} /> Print Barcode Stickers
                            </button>
                            <button
                                onClick={openCreateBatch}
                                className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg shadow hover:bg-emerald-700 font-bold text-sm"
                            >
                                <CalendarClock size={18} /> Add Batch
                            </button>
                        </>
                    )}
                    {activeTab === 'groups' && (
                        <button
                            onClick={() => setIsGroupModalOpen(true)}
                            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg shadow hover:bg-indigo-700 font-bold text-sm"
                        >
                            <Boxes size={18} /> New Item Group
                        </button>
                    )}
                    {activeTab === 'items' && (
                        <>
                            <button
                                onClick={() => setCameraScanTarget('intake')}
                                className="flex items-center gap-2 px-3.5 py-2 bg-emerald-600 text-white rounded-lg shadow hover:bg-emerald-700 font-bold text-sm"
                                title="Scan Packet Barcode to Auto-Fill New Item or Quick Restock"
                            >
                                <Camera size={17} /> Scan Barcode
                            </button>
                            <button
                                onClick={() => setLabelModalProducts(filteredProducts)}
                                className="flex items-center gap-2 px-3.5 py-2 bg-indigo-50 border border-indigo-200 text-indigo-700 rounded-lg shadow-sm hover:bg-indigo-100 font-bold text-sm"
                            >
                                <Barcode size={17} /> Print Barcode Stickers
                            </button>
                            <button
                                onClick={openCreateProduct}
                                className="flex items-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg shadow hover:bg-orange-700 font-bold text-sm"
                            >
                                <Plus size={18} /> New Item
                            </button>
                        </>
                    )}

                    {/* Action Menu */}
                    <div className="relative">
                        <button
                            onClick={() => setIsActionMenuOpen(!isActionMenuOpen)}
                            className="p-2 bg-white border border-gray-200 text-gray-600 rounded-lg shadow-sm hover:bg-gray-50 transition-colors"
                        >
                            <MoreVertical size={20} />
                        </button>
                        {isActionMenuOpen && (
                            <div className="absolute right-0 mt-2 w-56 bg-white border border-gray-100 rounded-xl shadow-xl z-50 overflow-hidden text-sm">
                                <button
                                    onClick={() => {
                                        setLabelModalProducts(filteredProducts);
                                        setIsActionMenuOpen(false);
                                    }}
                                    className="w-full text-left px-4 py-3 hover:bg-gray-50 flex items-center gap-3 text-indigo-700 font-bold border-b border-gray-50"
                                >
                                    <Barcode size={16} className="text-indigo-500" /> Print Barcode Stickers
                                </button>
                                <button
                                    onClick={() => {
                                        setIsBulkUploadModalOpen(true);
                                        setIsActionMenuOpen(false);
                                    }}
                                    className="w-full text-left px-4 py-3 hover:bg-gray-50 flex items-center gap-3 text-gray-700 font-medium border-b border-gray-50"
                                >
                                    <Upload size={16} className="text-gray-400" /> Import Items (CSV)
                                </button>
                                <button
                                    onClick={() => {
                                        downloadTemplate();
                                        setIsActionMenuOpen(false);
                                    }}
                                    className="w-full text-left px-4 py-3 hover:bg-gray-50 flex items-center gap-3 text-gray-700 font-medium border-b border-gray-50"
                                >
                                    <Download size={16} className="text-gray-400" /> Download CSV Template
                                </button>
                                <button
                                    onClick={() => {
                                        fetchAll();
                                        setIsActionMenuOpen(false);
                                    }}
                                    className="w-full text-left px-4 py-3 hover:bg-gray-50 flex items-center gap-3 text-gray-700 font-medium"
                                >
                                    <RefreshCw size={16} className="text-gray-400" /> Refresh List
                                </button>
                            </div>
                        )}
                        {isActionMenuOpen && <div className="fixed inset-0 z-40" onClick={() => setIsActionMenuOpen(false)}></div>}
                    </div>
                </div>
            </div>

            {/* Top Navigation Tabs */}
            <div className="flex overflow-x-auto border-b border-gray-200 mb-5 shrink-0">
                <button
                    onClick={() => setActiveTab('items')}
                    className={`px-5 py-2.5 font-semibold text-sm border-b-2 transition-colors whitespace-nowrap ${
                        activeTab === 'items' ? 'border-orange-500 text-orange-600' : 'border-transparent text-gray-500 hover:text-gray-700'
                    }`}
                >
                    Items ({products.length})
                </button>
                <button
                    onClick={() => setActiveTab('batches')}
                    className={`px-5 py-2.5 font-semibold text-sm border-b-2 transition-colors whitespace-nowrap ${
                        activeTab === 'batches' ? 'border-emerald-500 text-emerald-600' : 'border-transparent text-gray-500 hover:text-gray-700'
                    }`}
                >
                    Batches &amp; Expiry ({batches.length})
                </button>
                <button
                    onClick={() => setActiveTab('groups')}
                    className={`px-5 py-2.5 font-semibold text-sm border-b-2 transition-colors whitespace-nowrap ${
                        activeTab === 'groups' ? 'border-indigo-500 text-indigo-600' : 'border-transparent text-gray-500 hover:text-gray-700'
                    }`}
                >
                    Item Groups ({itemGroups.length})
                </button>
                <button
                    onClick={() => setActiveTab('categories')}
                    className={`px-5 py-2.5 font-semibold text-sm border-b-2 transition-colors whitespace-nowrap ${
                        activeTab === 'categories' ? 'border-blue-500 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'
                    }`}
                >
                    Categories ({categories.length})
                </button>
                <button
                    onClick={() => setActiveTab('adjustments')}
                    className={`px-5 py-2.5 font-semibold text-sm border-b-2 transition-colors whitespace-nowrap ${
                        activeTab === 'adjustments' ? 'border-red-500 text-red-600' : 'border-transparent text-gray-500 hover:text-gray-700'
                    }`}
                >
                    Adjustments Log ({adjustments.length})
                </button>
            </div>

            {/* Datagrid Area */}
            <div className="flex-1 bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden flex flex-col">
                <div className="p-3.5 border-b border-gray-100 bg-gray-50/50 flex justify-between items-center">
                    <div className="relative max-w-md w-full">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                        <input
                            type="text"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder="Search by name, SKU, barcode, batch..."
                            className="w-full pl-10 pr-4 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                        />
                    </div>
                    {activeTab === 'items' && (
                        <div className="flex items-center gap-2.5 ml-4">
                            {archivedCount > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setShowArchived(!showArchived)}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                                        showArchived
                                            ? 'bg-amber-100 text-amber-800 border-amber-300'
                                            : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-100'
                                    }`}
                                >
                                    {showArchived ? `Showing All (incl. ${archivedCount} Archived)` : `Show Archived (${archivedCount})`}
                                </button>
                            )}
                            <div className="flex bg-gray-200 p-1 rounded-lg">
                                <button
                                    onClick={() => setViewMode('list')}
                                    className={`p-1.5 rounded-md transition-colors ${
                                        viewMode === 'list' ? 'bg-white shadow-sm text-gray-800' : 'text-gray-500 hover:text-gray-700'
                                    }`}
                                >
                                    <List size={18} />
                                </button>
                                <button
                                    onClick={() => setViewMode('grid')}
                                    className={`p-1.5 rounded-md transition-colors ${
                                        viewMode === 'grid' ? 'bg-white shadow-sm text-gray-800' : 'text-gray-500 hover:text-gray-700'
                                    }`}
                                >
                                    <LayoutGrid size={18} />
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                <div className="flex-1 overflow-y-auto p-4">
                    {loading ? (
                        <div className="text-center text-gray-400 py-10">Loading Data...</div>
                    ) : (
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="text-xs font-bold text-gray-400 uppercase tracking-widest border-b border-gray-200">
                                    {activeTab === 'items' && (
                                        <>
                                            <th className="pb-3 pl-4">Item Details</th>
                                            <th className="pb-3">Barcode / SKU</th>
                                            <th className="pb-3">HSN / GST</th>
                                            <th className="pb-3">Stock</th>
                                            <th className="pb-3">Cost / Price</th>
                                            <th className="pb-3 text-right pr-4">Actions</th>
                                        </>
                                    )}
                                    {activeTab === 'batches' && (
                                        <>
                                            <th className="pb-3 pl-4">Product</th>
                                            <th className="pb-3">Batch #</th>
                                            <th className="pb-3">MFG Date</th>
                                            <th className="pb-3">Expiry</th>
                                            <th className="pb-3 text-right">Qty</th>
                                            <th className="pb-3 text-right pr-4">Actions</th>
                                        </>
                                    )}
                                    {activeTab === 'groups' && (
                                        <>
                                            <th className="pb-3 pl-4">Group Name</th>
                                            <th className="pb-3">Description</th>
                                            <th className="pb-3 text-right pr-4">Actions</th>
                                        </>
                                    )}
                                    {activeTab === 'categories' && (
                                        <>
                                            <th className="pb-3 pl-4">Category Name</th>
                                            <th className="pb-3">Parent Hierarchy</th>
                                        </>
                                    )}
                                    {activeTab === 'adjustments' && (
                                        <>
                                            <th className="pb-3 pl-4">Date</th>
                                            <th className="pb-3">Reason</th>
                                            <th className="pb-3">Mode</th>
                                            <th className="pb-3 text-right pr-4">Ref Number</th>
                                        </>
                                    )}
                                </tr>
                            </thead>
                            <tbody>
                                {activeTab === 'items' &&
                                    viewMode === 'list' &&
                                    filteredProducts.map((p) => (
                                        <tr
                                            key={p.id}
                                            className={`border-b border-gray-50 hover:bg-orange-50/30 ${
                                                p.is_active === false ? 'opacity-60 bg-gray-50/60' : ''
                                            }`}
                                        >
                                            <td className="py-3 pl-4">
                                                <p className="font-bold text-gray-800 flex items-center gap-2">
                                                    {p.name}
                                                    {p.is_active === false && (
                                                        <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase rounded bg-amber-100 text-amber-800">
                                                            Archived
                                                        </span>
                                                    )}
                                                </p>
                                                <p className="text-xs text-gray-500">
                                                    {p.salt_composition ? (
                                                        <span className="text-sky-700 font-semibold">{p.salt_composition} • </span>
                                                    ) : null}
                                                    {p.brand ? `${p.brand} • ` : ''}
                                                    {p.food_type && industry.showFoodType ? `${p.food_type.replace('_', '-').toUpperCase()} • ` : ''}
                                                    {p.item_type}
                                                </p>
                                            </td>
                                            <td className="py-3 text-xs text-gray-600">
                                                <div>{p.barcode || '-'}</div>
                                                <div className="text-gray-400">{p.sku || ''}</div>
                                            </td>
                                            <td className="py-3 text-xs text-gray-600">
                                                <div>HSN: {p.hsn_code || '-'}</div>
                                                <div className="text-indigo-600 font-bold">GST {p.gst_rate ?? 5}%</div>
                                            </td>
                                            <td className="py-3 text-sm font-bold text-gray-800">
                                                <span className={p.stock_qty <= p.min_stock_alert ? 'text-red-600' : ''}>
                                                    {p.stock_qty} {p.unit}
                                                </span>
                                            </td>
                                            <td className="py-3 text-xs text-gray-600">
                                                <div className="font-bold text-gray-900">Retail: ₹{p.retail_price}</div>
                                                <div>WS: ₹{p.wholesale_price} | Cost: ₹{p.cost_price}</div>
                                            </td>
                                            <td className="py-3 text-right pr-4">
                                                <div className="inline-flex items-center gap-2">
                                                    <button
                                                        onClick={() => setLabelModalProducts([p])}
                                                        className="px-2 py-1 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded text-xs font-bold flex items-center gap-1"
                                                        title="Print Barcode Sticker"
                                                    >
                                                        <Barcode size={13} /> Labels
                                                    </button>
                                                    <button
                                                        onClick={() => openEditProduct(p)}
                                                        className="text-blue-600 hover:underline text-xs font-bold flex items-center gap-1"
                                                    >
                                                        <Edit2 size={14} /> Edit
                                                    </button>
                                                    <button
                                                        onClick={() => handleToggleArchiveProduct(p)}
                                                        className={`px-2 py-1 rounded text-xs font-bold flex items-center gap-1 ${
                                                            p.is_active === false
                                                                ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                                                : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
                                                        }`}
                                                        title={p.is_active === false ? 'Restore to POS Counter' : 'Archive / Hide from POS Counter'}
                                                    >
                                                        {p.is_active === false ? <RotateCcw size={13} /> : <Archive size={13} />}
                                                        {p.is_active === false ? 'Restore' : 'Archive'}
                                                    </button>
                                                    <button
                                                        onClick={() => handleDeleteProduct(p)}
                                                        className="text-red-500 hover:text-red-700 p-1 rounded"
                                                        title="Delete"
                                                    >
                                                        <Trash2 size={15} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}

                                {activeTab === 'items' && viewMode === 'grid' && (
                                    <tr>
                                        <td colSpan="6" className="p-4">
                                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                                                {filteredProducts.map((p) => (
                                                    <div
                                                        key={p.id}
                                                        className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm hover:shadow-md transition-all"
                                                    >
                                                        <div className="w-full h-24 bg-gray-100 rounded-lg mb-3 flex items-center justify-center text-gray-300">
                                                            <ImageIcon size={36} />
                                                        </div>
                                                        <h3 className="font-bold text-gray-800 truncate">{p.name}</h3>
                                                        <p className="text-xs text-gray-500 mb-2">
                                                            {p.barcode || p.sku || 'No code'} | GST {p.gst_rate ?? 5}%
                                                        </p>
                                                        <div className="flex justify-between items-end mt-2">
                                                            <div>
                                                                <p className="text-[10px] text-gray-400 uppercase font-bold">Stock</p>
                                                                <p className="font-extrabold text-orange-600">
                                                                    {p.stock_qty} <span className="text-xs font-normal text-gray-500">{p.unit}</span>
                                                                </p>
                                                            </div>
                                                            <div className="text-right">
                                                                <p className="text-xs font-bold text-gray-800">₹{p.retail_price}</p>
                                                                <div className="flex items-center gap-2 justify-end mt-0.5">
                                                                    <button
                                                                        onClick={() => setLabelModalProducts([p])}
                                                                        className="text-xs font-bold text-indigo-600 hover:underline"
                                                                    >
                                                                        Labels
                                                                    </button>
                                                                    <button
                                                                        onClick={() => openEditProduct(p)}
                                                                        className="text-xs font-bold text-blue-600 hover:underline"
                                                                    >
                                                                        Edit
                                                                    </button>
                                                                    <button
                                                                        onClick={() => handleToggleArchiveProduct(p)}
                                                                        className="text-xs font-bold text-amber-700 hover:underline"
                                                                    >
                                                                        {p.is_active === false ? 'Restore' : 'Archive'}
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </td>
                                    </tr>
                                )}

                                {activeTab === 'batches' &&
                                    filteredBatches.map((b) => (
                                        <tr key={b.id} className="border-b border-gray-50 hover:bg-emerald-50/30">
                                            <td className="py-3 pl-4 font-bold text-gray-800">{b.product_name}</td>
                                            <td className="py-3 text-sm font-mono text-gray-700">{b.batch_number}</td>
                                            <td className="py-3 text-xs text-gray-500">{b.mfg_date || '-'}</td>
                                            <td className="py-3 text-xs">
                                                {b.expiry_date ? (
                                                    <span
                                                        className={`px-2 py-0.5 rounded-full font-bold ${
                                                            b.days_left <= 0
                                                                ? 'bg-red-100 text-red-700'
                                                                : b.days_left <= 30
                                                                ? 'bg-amber-100 text-amber-800'
                                                                : 'bg-emerald-100 text-emerald-700'
                                                        }`}
                                                    >
                                                        {b.expiry_date} ({b.days_left <= 0 ? 'Expired' : `${b.days_left}d left`})
                                                    </span>
                                                ) : (
                                                    '-'
                                                )}
                                            </td>
                                            <td className="py-3 text-right font-bold text-gray-900">{b.quantity}</td>
                                            <td className="py-3 text-right pr-4">
                                                <div className="inline-flex items-center gap-2">
                                                    <button
                                                        onClick={() => openEditBatch(b)}
                                                        className="text-blue-600 hover:underline text-xs font-bold flex items-center gap-1"
                                                    >
                                                        <Edit2 size={14} /> Edit
                                                    </button>
                                                    <button
                                                        onClick={() => handleDeleteBatch(b)}
                                                        className="text-red-500 hover:text-red-700 p-1 rounded"
                                                        title="Delete Batch"
                                                    >
                                                        <Trash2 size={15} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}

                                {activeTab === 'groups' &&
                                    filteredGroups.map((g) => (
                                        <tr key={g.id} className="border-b border-gray-50 hover:bg-indigo-50/30">
                                            <td className="py-3 pl-4 font-bold text-gray-800">{g.name}</td>
                                            <td className="py-3 text-sm text-gray-500">{g.description || '-'}</td>
                                            <td className="py-3 text-right pr-4">
                                                <button
                                                    onClick={() => deleteItemGroup(g.id)}
                                                    className="text-red-500 hover:underline text-xs font-bold"
                                                >
                                                    Delete
                                                </button>
                                            </td>
                                        </tr>
                                    ))}

                                {activeTab === 'categories' &&
                                    filteredCategories.map((c) => (
                                        <tr key={c.id} className="border-b border-gray-50 hover:bg-blue-50/30">
                                            <td className="py-3 pl-4 font-bold text-gray-800 flex items-center gap-2">
                                                <Layers size={16} className="text-blue-400" /> {c.name}
                                            </td>
                                            <td className="py-3 text-sm text-gray-500">
                                                {c.parent_id ? `Child of ID ${c.parent_id}` : 'Primary Category'}
                                            </td>
                                        </tr>
                                    ))}

                                {activeTab === 'adjustments' &&
                                    filteredAdjustments.map((a) => (
                                        <tr key={a.id} className="border-b border-gray-50 hover:bg-red-50/30">
                                            <td className="py-3 pl-4 font-bold text-gray-800 flex items-center gap-2">
                                                <History size={16} className="text-red-400" /> {a.date}
                                            </td>
                                            <td className="py-3 text-sm font-medium text-gray-700">{a.reason}</td>
                                            <td className="py-3 text-sm">
                                                <span className="px-2 py-1 bg-gray-100 rounded text-gray-600 font-bold text-xs">{a.mode}</span>
                                            </td>
                                            <td className="py-3 text-sm text-gray-500 text-right pr-4">{a.reference_number || '-'}</td>
                                        </tr>
                                    ))}
                            </tbody>
                        </table>
                    )}
                </div>
            </div>

            {/* 1. Category Modal */}
            {isCategoryModalOpen && (
                <div className="fixed inset-0 bg-black/60 z-50 flex justify-center items-center p-4">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden p-6">
                        <h2 className="text-xl font-bold mb-4">Add Category</h2>
                        <form onSubmit={saveCategory} className="space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Category Name</label>
                                <input
                                    type="text"
                                    required
                                    value={categoryForm.name}
                                    onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })}
                                    className="w-full border p-2 rounded focus:ring-2 focus:ring-blue-500"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Parent Category</label>
                                <select
                                    value={categoryForm.parent_id}
                                    onChange={(e) => setCategoryForm({ ...categoryForm, parent_id: e.target.value })}
                                    className="w-full border p-2 rounded focus:ring-2 focus:ring-blue-500"
                                >
                                    <option value="">-- None (Primary Category) --</option>
                                    {categories.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="pt-4 flex justify-end gap-2">
                                <button type="button" onClick={() => setIsCategoryModalOpen(false)} className="px-4 py-2 bg-gray-100 rounded text-sm font-bold">
                                    Cancel
                                </button>
                                <button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded text-sm font-bold shadow-lg">
                                    Save Category
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* 2. Batch Modal */}
            {isBatchModalOpen && (
                <div className="fixed inset-0 bg-black/60 z-50 flex justify-center items-center p-4">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-md p-6">
                        <div className="flex justify-between items-center mb-4">
                            <h2 className="text-lg font-bold">{editingBatchId ? 'Edit Product Batch' : 'Add Product Batch & Expiry'}</h2>
                            <button onClick={() => { setIsBatchModalOpen(false); setEditingBatchId(null); }}><X size={20} /></button>
                        </div>
                        <form onSubmit={saveBatch} className="space-y-3.5">
                            <div>
                                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Product *</label>
                                <select
                                    required
                                    disabled={Boolean(editingBatchId)}
                                    value={batchForm.product_id}
                                    onChange={(e) => setBatchForm({ ...batchForm, product_id: e.target.value })}
                                    className="w-full border p-2 rounded text-sm disabled:bg-gray-100"
                                >
                                    <option value="">Select Product</option>
                                    {products.map((p) => (
                                        <option key={p.id} value={p.id}>{p.name}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Batch Number *</label>
                                <input
                                    type="text"
                                    required
                                    value={batchForm.batch_number}
                                    onChange={(e) => setBatchForm({ ...batchForm, batch_number: e.target.value })}
                                    className="w-full border p-2 rounded text-sm"
                                    placeholder="e.g. BATCH-DEC26"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">MFG Date</label>
                                    <input
                                        type="date"
                                        value={batchForm.mfg_date}
                                        onChange={(e) => setBatchForm({ ...batchForm, mfg_date: e.target.value })}
                                        className="w-full border p-2 rounded text-sm"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Expiry Date</label>
                                    <input
                                        type="date"
                                        value={batchForm.expiry_date}
                                        onChange={(e) => setBatchForm({ ...batchForm, expiry_date: e.target.value })}
                                        className="w-full border p-2 rounded text-sm"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Quantity *</label>
                                <input
                                    type="number"
                                    step="0.001"
                                    min="0"
                                    required
                                    value={batchForm.quantity}
                                    onChange={(e) => setBatchForm({ ...batchForm, quantity: e.target.value })}
                                    className="w-full border p-2 rounded text-sm font-bold"
                                />
                            </div>
                            <div className="pt-2 flex justify-end gap-2">
                                <button type="button" onClick={() => { setIsBatchModalOpen(false); setEditingBatchId(null); }} className="px-4 py-2 bg-gray-100 rounded text-sm font-bold">Cancel</button>
                                <button type="submit" className="px-4 py-2 bg-emerald-600 text-white rounded text-sm font-bold">{editingBatchId ? 'Update Batch' : 'Save Batch'}</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* 3. Item Group Modal */}
            {isGroupModalOpen && (
                <div className="fixed inset-0 bg-black/60 z-50 flex justify-center items-center p-4">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-md p-6">
                        <div className="flex justify-between items-center mb-4">
                            <h2 className="text-lg font-bold">New Item Group (Variants)</h2>
                            <button onClick={() => setIsGroupModalOpen(false)}><X size={20} /></button>
                        </div>
                        <form onSubmit={saveItemGroup} className="space-y-3.5">
                            <div>
                                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Group Name *</label>
                                <input
                                    type="text"
                                    required
                                    value={groupForm.name}
                                    onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })}
                                    className="w-full border p-2 rounded text-sm"
                                    placeholder="e.g. Basmati Rice Variants / Cotton T-Shirt"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Category</label>
                                <select
                                    value={groupForm.category_id}
                                    onChange={(e) => setGroupForm({ ...groupForm, category_id: e.target.value })}
                                    className="w-full border p-2 rounded text-sm"
                                >
                                    <option value="">Optional</option>
                                    {categories.map((c) => (
                                        <option key={c.id} value={c.id}>{c.name}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Description</label>
                                <input
                                    type="text"
                                    value={groupForm.description}
                                    onChange={(e) => setGroupForm({ ...groupForm, description: e.target.value })}
                                    className="w-full border p-2 rounded text-sm"
                                />
                            </div>
                            <div className="pt-2 flex justify-end gap-2">
                                <button type="button" onClick={() => setIsGroupModalOpen(false)} className="px-4 py-2 bg-gray-100 rounded text-sm font-bold">Cancel</button>
                                <button type="submit" className="px-4 py-2 bg-indigo-600 text-white rounded text-sm font-bold">Save Group</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* 4. Bulk Upload Modal */}
            {isBulkUploadModalOpen && (
                <div className="fixed inset-0 bg-black/60 z-50 flex justify-center items-center p-4">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden p-6">
                        <div className="flex justify-between items-center border-b pb-3 mb-4">
                            <h2 className="text-xl font-bold flex items-center gap-2"><Upload className="text-blue-500" /> Import Items</h2>
                            <button onClick={() => setIsBulkUploadModalOpen(false)} className="text-gray-400 hover:text-red-500"><X size={20} /></button>
                        </div>
                        <div className="mb-6 space-y-4">
                            <p className="text-sm text-gray-600">You can bulk import products using a strictly formatted CSV file.</p>
                            <button
                                onClick={downloadTemplate}
                                className="w-full px-4 py-2 border-2 border-dashed border-blue-200 text-blue-600 font-bold rounded-lg hover:bg-blue-50 flex items-center justify-center gap-2 transition-colors"
                            >
                                <Download size={16} /> Download Starter Template
                            </button>
                        </div>
                        <form onSubmit={handleBulkUpload} className="space-y-4">
                            <div className="p-4 border border-gray-200 rounded-lg bg-gray-50">
                                <label className="block text-xs font-bold text-gray-500 uppercase mb-2">Upload Completed CSV</label>
                                <input
                                    type="file"
                                    accept=".csv"
                                    required
                                    onChange={(e) => setUploadFile(e.target.files[0])}
                                    className="w-full text-sm text-gray-600 file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer"
                                />
                            </div>
                            <div className="pt-2 flex justify-end gap-2 text-sm font-bold">
                                <button type="button" onClick={() => setIsBulkUploadModalOpen(false)} className="px-5 py-2.5 bg-gray-100 rounded-lg text-gray-600 hover:bg-gray-200">
                                    Cancel
                                </button>
                                <button type="submit" className="px-5 py-2.5 bg-blue-600 text-white rounded-lg shadow-lg hover:bg-blue-700">
                                    Begin Import
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* 5. Product Create/Edit Modal */}
            {isProductModalOpen && (
                <div className="fixed inset-0 bg-black/60 z-50 flex justify-center items-center py-8 px-4">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl h-full flex flex-col">
                        <div className="p-4 border-b flex justify-between items-center bg-gray-50 shrink-0">
                            <h2 className="text-xl font-bold flex items-center gap-2">
                                <Tag className="text-orange-500" /> {editingProductId ? 'Edit Item' : 'New Enterprise Item'}
                            </h2>
                            <button onClick={() => setIsProductModalOpen(false)} className="text-gray-400 hover:text-red-500"><X size={24} /></button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-6 bg-gray-50/30">
                            <form id="productForm" onSubmit={saveProduct} className="max-w-3xl mx-auto space-y-6">
                                {lookupBanner && (
                                    <div
                                        className={`p-3.5 rounded-xl border flex items-center gap-3 text-xs font-bold ${
                                            lookupBanner.type === 'success'
                                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                                : lookupBanner.type === 'warning'
                                                ? 'bg-amber-50 border-amber-200 text-amber-800'
                                                : 'bg-blue-50 border-blue-200 text-blue-800'
                                        }`}
                                    >
                                        {lookupBanner.imageUrl && (
                                            <img
                                                src={lookupBanner.imageUrl}
                                                alt="Product preview"
                                                className="w-11 h-11 rounded-lg object-cover border bg-white shrink-0"
                                            />
                                        )}
                                        <Sparkles size={16} className="shrink-0" />
                                        <span className="flex-1">{lookupBanner.text}</span>
                                    </div>
                                )}
                                <section className="p-5 bg-white border border-gray-200 rounded-xl shadow-sm">
                                    <h3 className="text-base font-bold text-gray-800 border-b pb-2 mb-4">Item Details</h3>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="col-span-2 flex gap-4">
                                            <label className="flex items-center gap-2 cursor-pointer font-bold text-sm">
                                                <input type="radio" value="Goods" checked={productForm.item_type === 'Goods'} onChange={(e) => setProductForm({ ...productForm, item_type: e.target.value })} /> Goods
                                            </label>
                                            <label className="flex items-center gap-2 cursor-pointer font-bold text-sm">
                                                <input type="radio" value="Service" checked={productForm.item_type === 'Service'} onChange={(e) => setProductForm({ ...productForm, item_type: e.target.value })} /> Service
                                            </label>
                                        </div>
                                        <div className="col-span-2 md:col-span-1">
                                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Item Name *</label>
                                            <input type="text" required value={productForm.name} onChange={(e) => setProductForm({ ...productForm, name: e.target.value })} className="w-full border p-2 rounded focus:ring-2 focus:ring-orange-500" />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Barcode</label>
                                            <div className="flex items-center gap-1.5">
                                                <input
                                                    type="text"
                                                    value={productForm.barcode}
                                                    onChange={(e) => setProductForm({ ...productForm, barcode: e.target.value })}
                                                    onKeyDown={(e) => {
                                                        if (e.key === 'Enter') {
                                                            e.preventDefault();
                                                            lookupAndHandleBarcode(productForm.barcode, { fromProductModal: true });
                                                        }
                                                    }}
                                                    className="flex-1 border p-2 rounded focus:ring-2 focus:ring-orange-500 text-sm"
                                                    placeholder="Scan or type barcode"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => setCameraScanTarget('modal')}
                                                    className="p-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded"
                                                    title="Scan Barcode via Camera"
                                                >
                                                    <Camera size={16} />
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={!productForm.barcode?.trim() || lookupLoading}
                                                    onClick={() => lookupAndHandleBarcode(productForm.barcode, { fromProductModal: true })}
                                                    className="px-2.5 py-2 bg-orange-50 hover:bg-orange-100 disabled:opacity-50 text-orange-700 border border-orange-200 rounded text-xs font-bold shrink-0"
                                                    title="Auto-fill item details from barcode catalog"
                                                >
                                                    {lookupLoading ? '...' : 'Auto-Fill'}
                                                </button>
                                            </div>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">SKU</label>
                                            <input type="text" value={productForm.sku} onChange={(e) => setProductForm({ ...productForm, sku: e.target.value })} className="w-full border p-2 rounded" />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Unit *</label>
                                            <select value={productForm.unit} onChange={(e) => setProductForm({ ...productForm, unit: e.target.value })} className="w-full border p-2 rounded">
                                                <option value="pcs">Pieces (pcs)</option>
                                                <option value="kg">Kilograms (kg)</option>
                                                <option value="gram">Grams (gram)</option>
                                                <option value="ltr">Litre (ltr)</option>
                                                <option value="pack">Pack</option>
                                                <option value="box">Box</option>
                                                <option value="sack">Sack</option>
                                                <option value="bag">Bag</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">HSN Code</label>
                                            <input type="text" value={productForm.hsn_code} onChange={(e) => setProductForm({ ...productForm, hsn_code: e.target.value })} className="w-full border p-2 rounded" placeholder="e.g. 1006" />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">GST Rate (%)</label>
                                            <select value={productForm.gst_rate} onChange={(e) => setProductForm({ ...productForm, gst_rate: parseFloat(e.target.value) })} className="w-full border p-2 rounded">
                                                <option value="0">0% (Exempt / Nil)</option>
                                                <option value="3">3% (Gold / Bullion)</option>
                                                <option value="5">5% (Merit / Daily FMCG)</option>
                                                <option value="18">18% (Standard)</option>
                                                <option value="40">40% (Luxury / Aerated Drinks)</option>
                                                {![0, 3, 5, 18, 40].includes(Number(productForm.gst_rate)) && productForm.gst_rate !== '' && productForm.gst_rate !== null && productForm.gst_rate !== undefined && (
                                                    <option value={productForm.gst_rate}>{productForm.gst_rate}% (Legacy)</option>
                                                )}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Category</label>
                                            <select
                                                value={productForm.category_id}
                                                onChange={(e) => setProductForm({ ...productForm, category_id: e.target.value })}
                                                className="w-full border p-2 rounded"
                                            >
                                                <option value="">Select Category</option>
                                                {categories.map((c) => (
                                                    <option key={c.id} value={c.id}>{c.name}</option>
                                                ))}
                                            </select>
                                            {suggestedCategoryName && !productForm.category_id && (
                                                <button
                                                    type="button"
                                                    disabled={creatingCategory}
                                                    onClick={handleCreateSuggestedCategory}
                                                    className="mt-1.5 text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1 rounded-md inline-flex items-center gap-1"
                                                >
                                                    <Plus size={12} />
                                                    {creatingCategory
                                                        ? 'Creating...'
                                                        : `Create & Select "${suggestedCategoryName}"`}
                                                </button>
                                            )}
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Item Group</label>
                                            <select value={productForm.group_id} onChange={(e) => setProductForm({ ...productForm, group_id: e.target.value })} className="w-full border p-2 rounded">
                                                <option value="">Standalone Item</option>
                                                {itemGroups.map((g) => (
                                                    <option key={g.id} value={g.id}>{g.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Brand</label>
                                            <input type="text" value={productForm.brand} onChange={(e) => setProductForm({ ...productForm, brand: e.target.value })} className="w-full border p-2 rounded" />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Manufacturer</label>
                                            <input type="text" value={productForm.manufacturer} onChange={(e) => setProductForm({ ...productForm, manufacturer: e.target.value })} className="w-full border p-2 rounded" />
                                        </div>
                                        {industry.showSaltComposition && (
                                            <div className="col-span-2 md:col-span-1">
                                                <label className="block text-xs font-bold text-sky-700 uppercase mb-1">Salt / Composition</label>
                                                <input
                                                    type="text"
                                                    value={productForm.salt_composition}
                                                    onChange={(e) => setProductForm({ ...productForm, salt_composition: e.target.value })}
                                                    className="w-full border border-sky-200 bg-sky-50/40 p-2 rounded"
                                                    placeholder="e.g. Paracetamol 500mg + Caffeine"
                                                />
                                            </div>
                                        )}
                                        {industry.showFoodType && (
                                            <div>
                                                <label className="block text-xs font-bold text-emerald-700 uppercase mb-1">Food Type (Veg / Non-Veg)</label>
                                                <select
                                                    value={productForm.food_type || 'veg'}
                                                    onChange={(e) => setProductForm({ ...productForm, food_type: e.target.value })}
                                                    className="w-full border border-emerald-200 bg-emerald-50/40 p-2 rounded"
                                                >
                                                    <option value="veg">Veg (Green)</option>
                                                    <option value="non_veg">Non-Veg (Red)</option>
                                                    <option value="egg">Egg (Yellow)</option>
                                                </select>
                                            </div>
                                        )}
                                    </div>
                                </section>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <section className="p-5 bg-white border border-gray-200 rounded-xl shadow-sm space-y-3.5">
                                        <h3 className="text-base font-bold text-gray-800 border-b pb-2">Sales Information</h3>
                                        <div>
                                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Selling Price (Retail) *</label>
                                            <input type="number" step="0.01" required value={productForm.retail_price} onChange={(e) => setProductForm({ ...productForm, retail_price: e.target.value })} className="w-full border p-2 rounded" />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Selling Price (Wholesale)</label>
                                            <input type="number" step="0.01" value={productForm.wholesale_price} onChange={(e) => setProductForm({ ...productForm, wholesale_price: e.target.value })} className="w-full border p-2 rounded" />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">MRP</label>
                                            <input type="number" step="0.01" value={productForm.mrp} onChange={(e) => setProductForm({ ...productForm, mrp: e.target.value })} className="w-full border p-2 rounded" />
                                        </div>
                                    </section>
                                    <section className="p-5 bg-white border border-gray-200 rounded-xl shadow-sm space-y-3.5">
                                        <h3 className="text-base font-bold text-gray-800 border-b pb-2">Purchase &amp; Stock</h3>
                                        <div>
                                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Cost Price *</label>
                                            <input type="number" step="0.01" required value={productForm.cost_price} onChange={(e) => setProductForm({ ...productForm, cost_price: e.target.value })} className="w-full border p-2 rounded" />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Preferred Vendor</label>
                                            <select value={productForm.preferred_vendor_id} onChange={(e) => setProductForm({ ...productForm, preferred_vendor_id: e.target.value })} className="w-full border p-2 rounded">
                                                <option value="">Select Vendor</option>
                                                {vendors.map((v) => (
                                                    <option key={v.id} value={v.id}>{v.display_name || v.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div className="grid grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Stock Qty</label>
                                                <input type="number" step="0.001" value={productForm.stock_qty} onChange={(e) => setProductForm({ ...productForm, stock_qty: e.target.value })} className="w-full border p-2 rounded" />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Min Alert</label>
                                                <input type="number" step="0.001" value={productForm.min_stock_alert} onChange={(e) => setProductForm({ ...productForm, min_stock_alert: e.target.value })} className="w-full border p-2 rounded" />
                                            </div>
                                        </div>
                                    </section>
                                </div>
                            </form>
                        </div>
                        <div className="p-4 border-t bg-gray-50 flex justify-end gap-3 shrink-0">
                            <button onClick={() => setIsProductModalOpen(false)} className="px-6 py-2.5 rounded-lg font-bold text-gray-600 hover:bg-white border shadow-sm">
                                Cancel
                            </button>
                            <button type="submit" form="productForm" className="px-6 py-2.5 bg-orange-600 text-white rounded-lg font-bold shadow-lg hover:bg-orange-700">
                                {editingProductId ? 'Update Item' : 'Save Item'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* 6. Master Adjustment Form */}
            {isAdjustmentModalOpen && (
                <div className="fixed inset-0 bg-black/60 z-50 flex justify-center py-6 px-4">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-5xl h-full flex flex-col">
                        <div className="p-4 border-b bg-red-50 flex justify-between items-center shrink-0">
                            <h2 className="text-xl font-bold flex items-center gap-2 text-red-900"><FileText className="text-red-600" /> New Adjustment</h2>
                            <button onClick={() => setIsAdjustmentModalOpen(false)} className="text-red-400 hover:text-red-700"><X size={24} /></button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-6 bg-gray-50/50 space-y-6">
                            <div className="flex gap-8 border-b pb-4">
                                <label className="flex items-center gap-2 cursor-pointer font-bold text-gray-700">
                                    <input type="radio" value="Quantity" checked={adjustmentForm.mode === 'Quantity'} onChange={(e) => setAdjustmentForm({ ...adjustmentForm, mode: e.target.value })} /> Quantity Adjustment
                                </label>
                                <label className="flex items-center gap-2 cursor-pointer font-bold text-gray-700">
                                    <input type="radio" value="Value" checked={adjustmentForm.mode === 'Value'} onChange={(e) => setAdjustmentForm({ ...adjustmentForm, mode: e.target.value })} /> Value Adjustment
                                </label>
                            </div>

                            <div className="grid grid-cols-3 gap-6">
                                <div>
                                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Reference Number</label>
                                    <input type="text" value={adjustmentForm.reference_number} onChange={(e) => setAdjustmentForm({ ...adjustmentForm, reference_number: e.target.value })} className="w-full border p-2 rounded" />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Date *</label>
                                    <input type="date" required value={adjustmentForm.date} onChange={(e) => setAdjustmentForm({ ...adjustmentForm, date: e.target.value })} className="w-full border p-2 rounded" />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Account *</label>
                                    <input type="text" value={adjustmentForm.account} disabled className="w-full border p-2 rounded bg-gray-100 text-gray-600" />
                                </div>
                                <div className="col-span-3">
                                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Reason *</label>
                                    <input type="text" required value={adjustmentForm.reason} onChange={(e) => setAdjustmentForm({ ...adjustmentForm, reason: e.target.value })} placeholder="e.g. Stock on fire, Theft, Auditing" className="w-full border p-2 rounded" />
                                </div>
                            </div>

                            <div className="bg-white border rounded-xl overflow-hidden shadow-sm">
                                <h3 className="bg-gray-100 px-4 py-3 font-bold text-sm text-gray-700 border-b">Item Table</h3>
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="text-xs font-bold text-gray-500 uppercase border-b bg-gray-50">
                                            <th className="p-3">Item Details</th>
                                            <th className="p-3 w-32">Qty Available</th>
                                            <th className="p-3 w-32">New QTY on Hand</th>
                                            <th className="p-3 w-32">Qty Adjusted</th>
                                            <th className="p-3 w-10"></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {adjustmentForm.items.map((item, idx) => (
                                            <tr key={idx} className="border-b">
                                                <td className="p-3">
                                                    <select
                                                        required
                                                        value={item.product_id}
                                                        onChange={(e) => {
                                                            const pId = parseInt(e.target.value, 10);
                                                            const prod = products.find((p) => p.id === pId);
                                                            const newArr = [...adjustmentForm.items];
                                                            newArr[idx].product_id = pId;
                                                            newArr[idx].qty_available = prod ? prod.stock_qty : 0;
                                                            newArr[idx].new_qty_on_hand = prod ? prod.stock_qty : 0;
                                                            newArr[idx].qty_adjusted = 0;
                                                            setAdjustmentForm({ ...adjustmentForm, items: newArr });
                                                        }}
                                                        className="w-full border rounded p-2 text-sm"
                                                    >
                                                        <option value="">Select an Item</option>
                                                        {products.map((p) => (
                                                            <option key={p.id} value={p.id}>{p.name}</option>
                                                        ))}
                                                    </select>
                                                </td>
                                                <td className="p-3 bg-gray-50 text-center font-medium">{item.qty_available}</td>
                                                <td className="p-3">
                                                    <input
                                                        type="number"
                                                        required
                                                        value={item.new_qty_on_hand}
                                                        onChange={(e) => {
                                                            const nq = parseInt(e.target.value || 0, 10);
                                                            const newArr = [...adjustmentForm.items];
                                                            newArr[idx].new_qty_on_hand = nq;
                                                            newArr[idx].qty_adjusted = nq - item.qty_available;
                                                            setAdjustmentForm({ ...adjustmentForm, items: newArr });
                                                        }}
                                                        className="w-full border rounded p-2 text-center text-sm font-bold focus:ring-2 focus:ring-red-500"
                                                    />
                                                </td>
                                                <td className="p-3 text-center font-bold text-sm text-gray-700">
                                                    {item.qty_adjusted > 0 ? `+${item.qty_adjusted}` : item.qty_adjusted}
                                                </td>
                                                <td className="p-3 text-center">
                                                    <button
                                                        onClick={() => {
                                                            const newArr = adjustmentForm.items.filter((_, i) => i !== idx);
                                                            setAdjustmentForm({ ...adjustmentForm, items: newArr });
                                                        }}
                                                        className="text-red-400 hover:bg-red-50 p-1 rounded"
                                                    >
                                                        <X size={18} />
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                                <div className="p-3 border-t bg-gray-50 flex gap-4">
                                    <button
                                        onClick={() =>
                                            setAdjustmentForm({
                                                ...adjustmentForm,
                                                items: [...adjustmentForm.items, { product_id: '', qty_available: 0, new_qty_on_hand: 0, qty_adjusted: 0 }],
                                            })
                                        }
                                        className="text-sm font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1"
                                    >
                                        + Add another line
                                    </button>
                                </div>
                            </div>
                        </div>
                        <div className="p-4 border-t bg-white flex justify-end gap-3 shrink-0">
                            <button onClick={() => setIsAdjustmentModalOpen(false)} className="px-6 py-2.5 rounded-lg font-bold text-gray-600 hover:bg-gray-100 shadow-sm border">
                                Cancel
                            </button>
                            <button onClick={saveAdjustment} className="px-8 py-2.5 bg-red-600 text-white rounded-lg font-bold shadow-lg shadow-red-500/30 hover:bg-red-700">
                                Apply Adjustment
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {labelModalProducts && (
                <BarcodeLabelModal
                    products={labelModalProducts}
                    shopProfile={shopProfile}
                    onClose={() => setLabelModalProducts(null)}
                />
            )}

            {/* Quick Restock Modal (When scanned barcode already exists in shop) */}
            {quickRestockProduct && (
                <div className="fixed inset-0 bg-black/60 z-50 flex justify-center items-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
                        <div className="flex justify-between items-start border-b pb-3">
                            <div className="flex items-center gap-2.5">
                                <div className="w-10 h-10 bg-emerald-100 text-emerald-700 rounded-lg flex items-center justify-center">
                                    <PackagePlus size={20} />
                                </div>
                                <div>
                                    <h3 className="font-bold text-gray-900 text-base">Quick Restock Item</h3>
                                    <p className="text-xs text-gray-500">Barcode already in your shop</p>
                                </div>
                            </div>
                            <button onClick={() => setQuickRestockProduct(null)} className="text-gray-400 hover:text-gray-700">
                                <X size={18} />
                            </button>
                        </div>

                        <div className="bg-gray-50 border rounded-xl p-3.5 text-xs space-y-1">
                            <p className="font-bold text-sm text-gray-900">{quickRestockProduct.name}</p>
                            <p className="text-gray-600">
                                Barcode: <span className="font-mono font-bold">{quickRestockProduct.barcode || '-'}</span> | Retail: <b>₹{quickRestockProduct.retail_price}</b>
                            </p>
                            <p className="text-emerald-700 font-bold">
                                Current Stock: {quickRestockProduct.stock_qty} {quickRestockProduct.unit}
                            </p>
                        </div>

                        <form onSubmit={handleQuickRestock} className="space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">
                                    Incoming Qty to Add ({quickRestockProduct.unit}) *
                                </label>
                                <input
                                    type="number"
                                    step="0.001"
                                    required
                                    autoFocus
                                    value={quickRestockQty}
                                    onChange={(e) => setQuickRestockQty(e.target.value)}
                                    className="w-full border-2 border-emerald-300 rounded-lg px-3.5 py-2.5 text-lg font-black text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                />
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => {
                                        const prod = quickRestockProduct;
                                        setQuickRestockProduct(null);
                                        openEditProduct(prod);
                                    }}
                                    className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-bold"
                                >
                                    Full Edit
                                </button>
                                <button
                                    type="submit"
                                    disabled={restocking}
                                    className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-bold shadow"
                                >
                                    {restocking ? 'Updating...' : `Add +${quickRestockQty || 0} Stock`}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Camera Barcode Scanner for Inventory Intake / Item Modal */}
            {cameraScanTarget && (
                <CameraBarcodeScannerModal
                    continuous={false}
                    title={cameraScanTarget === 'intake' ? 'Scan Packet Barcode (Auto-Fill / Restock)' : 'Scan Item Barcode'}
                    onScan={(code) => {
                        const target = cameraScanTarget;
                        setCameraScanTarget(null);
                        lookupAndHandleBarcode(code, { fromProductModal: target === 'modal' });
                    }}
                    onClose={() => setCameraScanTarget(null)}
                />
            )}
        </div>
    );
};

export default Inventory;
