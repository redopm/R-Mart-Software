import React, { useState, useEffect, useCallback } from 'react';
import {
    PieChart,
    TrendingUp,
    CalendarDays,
    Download,
    AlertTriangle,
    PackageX,
    RefreshCw,
    FileSpreadsheet,
    Wallet,
    Search,
    ArrowLeft,
    BookOpen,
} from 'lucide-react';
import api from '../services/api';

function formatDateISO(d) {
    return d.toISOString().split('T')[0];
}

const Reports = () => {
    const today = new Date();
    const thirtyAgo = new Date(today);
    thirtyAgo.setDate(today.getDate() - 29);

    const [startDate, setStartDate] = useState(formatDateISO(thirtyAgo));
    const [endDate, setEndDate] = useState(formatDateISO(today));
    const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'stock' | 'gst' | 'catalog'
    const [analytics, setAnalytics] = useState(null);
    const [gstSummary, setGstSummary] = useState(null);
    const [catalogList, setCatalogList] = useState([]);
    const [catalogCategory, setCatalogCategory] = useState('All');
    const [catalogSearch, setCatalogSearch] = useState('');
    const [activeReport, setActiveReport] = useState(null);
    const [reportLoading, setReportLoading] = useState(false);
    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState('');

    const fetchReports = useCallback(async () => {
        setLoading(true);
        setErrorMsg('');
        try {
            const [aRes, gRes, cRes] = await Promise.all([
                api.get(`/reports/analytics?start_date=${startDate}&end_date=${endDate}`),
                api.get(`/reports/gst-summary?start_date=${startDate}&end_date=${endDate}`),
                api.get('/reports/catalog'),
            ]);
            setAnalytics(aRes.data);
            setGstSummary(gRes.data);
            setCatalogList(cRes.data || []);
        } catch (err) {
            setErrorMsg(err.response?.data?.detail || 'Failed to load analytics reports.');
        } finally {
            setLoading(false);
        }
    }, [startDate, endDate]);

    const openCatalogReport = async (reportId) => {
        setReportLoading(true);
        try {
            const res = await api.get(
                `/reports/catalog/${reportId}?start_date=${startDate}&end_date=${endDate}`
            );
            setActiveReport(res.data);
        } catch (err) {
            alert(err.response?.data?.detail || 'Failed to load report');
        } finally {
            setReportLoading(false);
        }
    };

    const downloadCatalogCsv = async (reportId) => {
        try {
            const res = await api.get(
                `/reports/catalog/${reportId}?start_date=${startDate}&end_date=${endDate}&export_csv=true`,
                { responseType: 'blob' }
            );
            const url = window.URL.createObjectURL(new Blob([res.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `${reportId}_${startDate}_${endDate}.csv`);
            document.body.appendChild(link);
            link.click();
            link.parentNode.removeChild(link);
        } catch (err) {
            alert(err.response?.data?.detail || 'Failed to download CSV');
        }
    };

    useEffect(() => {
        fetchReports();
    }, [fetchReports]);

    useEffect(() => {
        if (activeTab === 'catalog' && activeReport?.report_id) {
            openCatalogReport(activeReport.report_id);
        }
    }, [startDate, endDate]);

    const applyPreset = (days) => {
        const end = new Date();
        const start = new Date();
        if (days === 'month') {
            start.setDate(1);
        } else {
            start.setDate(end.getDate() - (days - 1));
        }
        setStartDate(formatDateISO(start));
        setEndDate(formatDateISO(end));
    };

    const handleDownloadGstCsv = async () => {
        try {
            const res = await api.get(
                `/reports/gst-summary?start_date=${startDate}&end_date=${endDate}&export_csv=true`,
                { responseType: 'blob' }
            );
            const url = window.URL.createObjectURL(new Blob([res.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `gstr1_hsn_summary_${startDate}_${endDate}.csv`);
            document.body.appendChild(link);
            link.click();
            link.parentNode.removeChild(link);
        } catch (err) {
            alert(err.response?.data?.detail || 'Failed to download GSTR-1 CSV');
        }
    };

    const maxDailyRevenue = Math.max(1, ...(analytics?.daily_trend || []).map((d) => d.revenue || 0));
    const paymentEntries = Object.entries(analytics?.payment_breakdown || {});
    const totalPaymentAmt = Math.max(1, paymentEntries.reduce((s, [, v]) => s + v, 0));

    return (
        <div className="h-full flex flex-col bg-gray-50 p-6 overflow-y-auto">
            {/* Header & Date Controls */}
            <div className="flex flex-wrap justify-between items-end gap-4 mb-6 shrink-0">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800 tracking-tight">Reports & GST Analytics</h1>
                    <p className="text-sm text-gray-500 mt-1">
                        Real-time Net Profit, Dead Stock, Expiry Alerts &amp; CA-ready GSTR-1 HSN export
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <div className="flex bg-white border border-gray-200 rounded-lg p-1 shadow-sm text-xs font-bold">
                        <button onClick={() => applyPreset(1)} className="px-2.5 py-1.5 rounded hover:bg-orange-50 text-gray-700">Today</button>
                        <button onClick={() => applyPreset(7)} className="px-2.5 py-1.5 rounded hover:bg-orange-50 text-gray-700">7 Days</button>
                        <button onClick={() => applyPreset(30)} className="px-2.5 py-1.5 rounded hover:bg-orange-50 text-gray-700">30 Days</button>
                        <button onClick={() => applyPreset('month')} className="px-2.5 py-1.5 rounded hover:bg-orange-50 text-gray-700">This Month</button>
                    </div>
                    <div className="flex items-center gap-1.5 bg-white border border-gray-200 rounded-lg px-2.5 py-1.5 shadow-sm text-xs">
                        <CalendarDays size={14} className="text-orange-500" />
                        <input
                            type="date"
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                            className="outline-none font-semibold text-gray-700"
                        />
                        <span className="text-gray-400">to</span>
                        <input
                            type="date"
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                            className="outline-none font-semibold text-gray-700"
                        />
                    </div>
                    <button
                        onClick={fetchReports}
                        className="p-2 bg-white border border-gray-200 rounded-lg shadow-sm text-gray-600 hover:bg-gray-100"
                        title="Refresh"
                    >
                        <RefreshCw size={16} />
                    </button>
                </div>
            </div>

            {errorMsg && (
                <div className="mb-4 p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm font-medium">
                    {errorMsg}
                </div>
            )}

            {/* KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-6 shrink-0">
                <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
                    <p className="text-[11px] font-bold text-gray-400 uppercase">Total Sales ({analytics?.total_orders || 0} bills)</p>
                    <h3 className="text-2xl font-black text-gray-900 mt-1">
                        ₹{(analytics?.total_revenue || 0).toLocaleString('en-IN')}
                    </h3>
                </div>
                <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
                    <p className="text-[11px] font-bold text-gray-400 uppercase">Gross Margin Profit</p>
                    <h3 className="text-2xl font-black text-blue-600 mt-1">
                        ₹{(analytics?.gross_profit || 0).toLocaleString('en-IN')}
                    </h3>
                </div>
                <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
                    <p className="text-[11px] font-bold text-gray-400 uppercase">Shop Expenses</p>
                    <h3 className="text-2xl font-black text-amber-600 mt-1">
                        ₹{(analytics?.total_expenses || 0).toLocaleString('en-IN')}
                    </h3>
                </div>
                <div className="bg-white p-4 rounded-xl border border-emerald-200 shadow-sm">
                    <p className="text-[11px] font-bold text-emerald-700 uppercase">Net Profit</p>
                    <h3
                        className={`text-2xl font-black mt-1 ${
                            (analytics?.net_profit || 0) >= 0 ? 'text-emerald-600' : 'text-red-600'
                        }`}
                    >
                        ₹{(analytics?.net_profit || 0).toLocaleString('en-IN')}
                    </h3>
                </div>
                <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
                    <p className="text-[11px] font-bold text-gray-400 uppercase">Total Udhaar Pending</p>
                    <h3 className="text-2xl font-black text-red-600 mt-1">
                        ₹{(analytics?.total_udhaar_pending || 0).toLocaleString('en-IN')}
                    </h3>
                </div>
            </div>

            {/* Tabs */}
            <div className="flex gap-2 border-b border-gray-200 mb-5 shrink-0">
                <button
                    onClick={() => setActiveTab('overview')}
                    className={`px-5 py-2.5 text-sm font-bold border-b-2 transition ${
                        activeTab === 'overview' ? 'border-orange-600 text-orange-600' : 'border-transparent text-gray-500'
                    }`}
                >
                    Sales &amp; Profit
                </button>
                <button
                    onClick={() => setActiveTab('stock')}
                    className={`px-5 py-2.5 text-sm font-bold border-b-2 transition ${
                        activeTab === 'stock' ? 'border-red-600 text-red-600' : 'border-transparent text-gray-500'
                    }`}
                >
                    Dead Stock &amp; Expiry ({(analytics?.dead_stock?.length || 0) + (analytics?.expiring_batches?.length || 0)})
                </button>
                <button
                    onClick={() => setActiveTab('gst')}
                    className={`px-5 py-2.5 text-sm font-bold border-b-2 transition ${
                        activeTab === 'gst' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-500'
                    }`}
                >
                    GSTR-1 / CA Tax Summary
                </button>
                <button
                    onClick={() => { setActiveTab('catalog'); setActiveReport(null); }}
                    className={`px-5 py-2.5 text-sm font-bold border-b-2 transition flex items-center gap-1.5 ${
                        activeTab === 'catalog' ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-gray-500'
                    }`}
                >
                    <BookOpen size={15} /> All Reports Hub ({catalogList.length || 16})
                </button>
            </div>

            {loading ? (
                <div className="flex-1 bg-white rounded-xl border p-12 text-center text-gray-400">
                    Calculating analytics...
                </div>
            ) : activeTab === 'overview' ? (
                <div className="space-y-6">
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        {/* Daily Trend Bars */}
                        <div className="lg:col-span-2 bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
                            <h3 className="font-bold text-gray-800 mb-4 flex items-center gap-2">
                                <TrendingUp size={18} className="text-orange-500" /> Daily Sales &amp; Profit Trend
                            </h3>
                            {!analytics?.daily_trend?.length ? (
                                <p className="text-sm text-gray-400 italic py-8 text-center">No sales in selected date range.</p>
                            ) : (
                                <div className="flex items-end gap-2 h-48 overflow-x-auto pb-2 pt-4">
                                    {analytics.daily_trend.map((d) => {
                                        const pct = Math.max(6, Math.round((d.revenue / maxDailyRevenue) * 100));
                                        return (
                                            <div key={d.date} className="flex-1 min-w-[34px] flex flex-col items-center group">
                                                <div className="text-[10px] font-bold text-gray-600 opacity-0 group-hover:opacity-100 transition mb-1">
                                                    ₹{Math.round(d.revenue)}
                                                </div>
                                                <div className="w-full max-w-[34px] bg-orange-100 rounded-t-md flex items-end h-32 overflow-hidden">
                                                    <div
                                                        style={{ height: `${pct}%` }}
                                                        className="w-full bg-orange-500 hover:bg-orange-600 rounded-t-md transition-all"
                                                        title={`${d.date}: Revenue ₹${d.revenue} | Profit ₹${d.profit} (${d.orders} bills)`}
                                                    />
                                                </div>
                                                <span className="text-[10px] text-gray-400 mt-1.5 font-medium">
                                                    {d.date.slice(5)}
                                                </span>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {/* Payment Modes */}
                        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
                            <h3 className="font-bold text-gray-800 mb-4 flex items-center gap-2">
                                <Wallet size={18} className="text-blue-500" /> Payment Breakdown
                            </h3>
                            {!paymentEntries.length ? (
                                <p className="text-sm text-gray-400 italic py-8 text-center">No payments recorded.</p>
                            ) : (
                                <div className="space-y-3">
                                    {paymentEntries.map(([mode, amt]) => {
                                        const pct = Math.round((amt / totalPaymentAmt) * 100);
                                        return (
                                            <div key={mode}>
                                                <div className="flex justify-between text-xs font-bold mb-1">
                                                    <span className="text-gray-700">{mode}</span>
                                                    <span className="text-gray-900">₹{amt.toLocaleString('en-IN')} ({pct}%)</span>
                                                </div>
                                                <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                                                    <div
                                                        style={{ width: `${pct}%` }}
                                                        className="h-full bg-indigo-500 rounded-full"
                                                    />
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Top Selling Products */}
                    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                        <div className="p-4 border-b bg-gray-50 flex justify-between items-center">
                            <h3 className="font-bold text-gray-800 flex items-center gap-2">
                                <PieChart size={18} className="text-emerald-600" /> Top Selling Products
                            </h3>
                            <span className="text-xs text-gray-500 font-semibold">
                                Avg Bill Value: ₹{(analytics?.avg_order_value || 0).toFixed(2)}
                            </span>
                        </div>
                        {!analytics?.top_products?.length ? (
                            <div className="p-6 text-center text-gray-400 text-sm italic">No product sales yet.</div>
                        ) : (
                            <table className="w-full text-sm">
                                <thead className="bg-gray-50 text-xs font-bold text-gray-500 uppercase">
                                    <tr>
                                        <th className="p-3 text-left">Product</th>
                                        <th className="p-3 text-right">Qty Sold</th>
                                        <th className="p-3 text-right">Revenue</th>
                                        <th className="p-3 text-right">Est. Profit</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {analytics.top_products.map((p) => (
                                        <tr key={p.product_id} className="hover:bg-gray-50">
                                            <td className="p-3 font-semibold text-gray-800">{p.name}</td>
                                            <td className="p-3 text-right font-bold">{p.qty_sold}</td>
                                            <td className="p-3 text-right font-bold text-gray-900">₹{p.revenue.toLocaleString('en-IN')}</td>
                                            <td className="p-3 text-right font-bold text-emerald-600">₹{p.profit.toLocaleString('en-IN')}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                </div>
            ) : activeTab === 'stock' ? (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Dead Stock */}
                    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                        <div className="p-4 border-b bg-amber-50 flex items-center gap-2">
                            <PackageX size={18} className="text-amber-600" />
                            <h3 className="font-bold text-gray-800">Dead Stock (0 Sales in Selected Period)</h3>
                        </div>
                        {!analytics?.dead_stock?.length ? (
                            <div className="p-6 text-center text-emerald-600 text-sm font-semibold">
                                Great! Every stocked item had sales in this period.
                            </div>
                        ) : (
                            <table className="w-full text-sm">
                                <thead className="bg-gray-50 text-xs font-bold text-gray-500 uppercase">
                                    <tr>
                                        <th className="p-3 text-left">Item</th>
                                        <th className="p-3 text-right">In Stock</th>
                                        <th className="p-3 text-right">Locked Value</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {analytics.dead_stock.map((d) => (
                                        <tr key={d.id}>
                                            <td className="p-3 font-semibold text-gray-800">
                                                {d.name}
                                                {d.sku && <span className="text-xs text-gray-400 ml-1">({d.sku})</span>}
                                            </td>
                                            <td className="p-3 text-right font-bold text-amber-700">{d.stock_qty}</td>
                                            <td className="p-3 text-right font-bold text-gray-700">₹{d.stock_value.toLocaleString('en-IN')}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>

                    {/* Expiring Batches */}
                    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                        <div className="p-4 border-b bg-red-50 flex items-center gap-2">
                            <AlertTriangle size={18} className="text-red-600" />
                            <h3 className="font-bold text-gray-800">Expiring / Expired Batches (Next 30 Days)</h3>
                        </div>
                        {!analytics?.expiring_batches?.length ? (
                            <div className="p-6 text-center text-gray-400 text-sm italic">
                                No batches expiring within 30 days.
                            </div>
                        ) : (
                            <table className="w-full text-sm">
                                <thead className="bg-gray-50 text-xs font-bold text-gray-500 uppercase">
                                    <tr>
                                        <th className="p-3 text-left">Product / Batch</th>
                                        <th className="p-3 text-center">Qty</th>
                                        <th className="p-3 text-right">Expiry</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {analytics.expiring_batches.map((b) => (
                                        <tr key={b.id}>
                                            <td className="p-3">
                                                <div className="font-semibold text-gray-800">{b.product_name}</div>
                                                <div className="text-xs text-gray-500">Batch: {b.batch_number}</div>
                                            </td>
                                            <td className="p-3 text-center font-bold">{b.quantity}</td>
                                            <td className="p-3 text-right">
                                                <span
                                                    className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                                                        b.days_left <= 0
                                                            ? 'bg-red-100 text-red-700'
                                                            : 'bg-amber-100 text-amber-800'
                                                    }`}
                                                >
                                                    {b.expiry_date} ({b.days_left <= 0 ? 'Expired' : `${b.days_left}d`})
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                </div>
            ) : activeTab === 'catalog' ? (
                /* Enterprise All Reports Hub (16 Reports + Interactive Viewer + CSV) */
                activeReport ? (
                    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                        <div className="p-4 border-b bg-gray-50 flex flex-wrap justify-between items-center gap-3">
                            <div className="flex items-center gap-3">
                                <button
                                    onClick={() => setActiveReport(null)}
                                    className="px-3 py-1.5 bg-white border border-gray-200 hover:bg-gray-100 rounded-lg text-xs font-bold flex items-center gap-1 text-gray-700"
                                >
                                    <ArrowLeft size={14} /> All Reports
                                </button>
                                <div>
                                    <h3 className="font-bold text-gray-900">{activeReport.title}</h3>
                                    <p className="text-xs text-gray-500">
                                        {activeReport.category} • {activeReport.start_date} to {activeReport.end_date} ({activeReport.rows.length} rows)
                                    </p>
                                </div>
                            </div>
                            <button
                                onClick={() => downloadCatalogCsv(activeReport.report_id)}
                                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow"
                            >
                                <Download size={14} /> Export CSV
                            </button>
                        </div>

                        {reportLoading ? (
                            <div className="p-10 text-center text-gray-400">Generating report...</div>
                        ) : activeReport.rows.length === 0 ? (
                            <div className="p-10 text-center text-gray-400 text-sm italic">
                                No records found for this report in selected date range.
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead className="bg-gray-50 border-b text-xs font-bold text-gray-500 uppercase">
                                        <tr>
                                            {activeReport.columns.map((col) => (
                                                <th
                                                    key={col.key}
                                                    className={`p-3 ${col.align === 'right' ? 'text-right' : 'text-left'}`}
                                                >
                                                    {col.label}
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y">
                                        {activeReport.rows.map((row, idx) => (
                                            <tr key={idx} className="hover:bg-gray-50">
                                                {activeReport.columns.map((col) => {
                                                    const val = row[col.key];
                                                    let formatted = val ?? '-';
                                                    if (col.format === 'currency' && typeof val === 'number') {
                                                        formatted = `₹${val.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
                                                    } else if (col.format === 'percent' && typeof val === 'number') {
                                                        formatted = `${val.toFixed(1)}%`;
                                                    }
                                                    return (
                                                        <td
                                                            key={col.key}
                                                            className={`p-3 ${col.align === 'right' ? 'text-right font-semibold' : 'text-gray-800'}`}
                                                        >
                                                            {formatted}
                                                        </td>
                                                    );
                                                })}
                                            </tr>
                                        ))}
                                    </tbody>
                                    {activeReport.totals && Object.keys(activeReport.totals).length > 0 && (
                                        <tfoot className="bg-gray-100 border-t-2 font-black text-gray-900">
                                            <tr>
                                                {activeReport.columns.map((col, cIdx) => {
                                                    const tval = activeReport.totals[col.key];
                                                    if (cIdx === 0 && tval === undefined) {
                                                        return <td key={col.key} className="p-3">TOTAL</td>;
                                                    }
                                                    let formatted = '';
                                                    if (tval !== undefined) {
                                                        formatted =
                                                            col.format === 'currency'
                                                                ? `₹${Number(tval).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                                                : tval;
                                                    }
                                                    return (
                                                        <td key={col.key} className={`p-3 ${col.align === 'right' ? 'text-right' : ''}`}>
                                                            {formatted}
                                                        </td>
                                                    );
                                                })}
                                            </tr>
                                        </tfoot>
                                    )}
                                </table>
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                        <div className="p-4 border-b bg-gray-50 flex flex-wrap justify-between items-center gap-3">
                            <div className="flex flex-wrap gap-1.5">
                                {['All', 'Sales', 'Inventory', 'Receivables & Payables', 'GST & Compliance'].map((cat) => (
                                    <button
                                        key={cat}
                                        onClick={() => setCatalogCategory(cat)}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                                            catalogCategory === cat
                                                ? 'bg-emerald-600 text-white shadow-sm'
                                                : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-100'
                                        }`}
                                    >
                                        {cat}
                                    </button>
                                ))}
                            </div>
                            <div className="relative w-full sm:w-64">
                                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                                <input
                                    type="text"
                                    value={catalogSearch}
                                    onChange={(e) => setCatalogSearch(e.target.value)}
                                    placeholder="Search reports..."
                                    className="w-full pl-9 pr-3 py-1.5 bg-white border border-gray-200 rounded-lg text-xs outline-none focus:ring-2 focus:ring-emerald-500"
                                />
                            </div>
                        </div>
                        <table className="w-full text-sm">
                            <thead className="bg-gray-50 border-b text-xs font-bold text-gray-500 uppercase">
                                <tr>
                                    <th className="p-3.5 text-left">Report Name</th>
                                    <th className="p-3.5 text-left">Category</th>
                                    <th className="p-3.5 text-left hidden md:table-cell">Description</th>
                                    <th className="p-3.5 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {catalogList
                                    .filter((r) => catalogCategory === 'All' || r.category === catalogCategory)
                                    .filter((r) => {
                                        const q = catalogSearch.trim().toLowerCase();
                                        if (!q) return true;
                                        return (
                                            r.title.toLowerCase().includes(q) ||
                                            r.category.toLowerCase().includes(q) ||
                                            r.description.toLowerCase().includes(q)
                                        );
                                    })
                                    .map((rep) => (
                                        <tr key={rep.id} className="hover:bg-emerald-50/30">
                                            <td className="p-3.5 font-bold text-gray-900">
                                                <button
                                                    onClick={() => openCatalogReport(rep.id)}
                                                    className="hover:text-emerald-700 hover:underline text-left"
                                                >
                                                    {rep.title}
                                                </button>
                                            </td>
                                            <td className="p-3.5">
                                                <span className="px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-700 text-xs font-bold">
                                                    {rep.category}
                                                </span>
                                            </td>
                                            <td className="p-3.5 text-xs text-gray-500 hidden md:table-cell">{rep.description}</td>
                                            <td className="p-3.5 text-right space-x-2 whitespace-nowrap">
                                                <button
                                                    onClick={() => openCatalogReport(rep.id)}
                                                    className="px-3 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-md text-xs font-bold"
                                                >
                                                    Open
                                                </button>
                                                <button
                                                    onClick={() => downloadCatalogCsv(rep.id)}
                                                    className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-md text-xs font-bold inline-flex items-center gap-1"
                                                >
                                                    <Download size={12} /> CSV
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                            </tbody>
                        </table>
                    </div>
                )
            ) : (
                /* GSTR-1 / CA Tax Summary Tab */
                <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                    <div className="p-4 border-b bg-indigo-50/60 flex flex-wrap justify-between items-center gap-3">
                        <div className="flex items-center gap-2">
                            <FileSpreadsheet size={20} className="text-indigo-600" />
                            <div>
                                <h3 className="font-bold text-gray-800">GSTR-1 HSN &amp; GST Slab Summary</h3>
                                <p className="text-xs text-gray-500">Share directly with your CA for monthly GST filing</p>
                            </div>
                        </div>
                        <button
                            onClick={handleDownloadGstCsv}
                            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow"
                        >
                            <Download size={15} /> Export GSTR-1 CSV
                        </button>
                    </div>

                    {!gstSummary?.rows?.length ? (
                        <div className="p-8 text-center text-gray-400 text-sm italic">
                            No taxable sales in this period.
                        </div>
                    ) : (
                        <table className="w-full text-sm">
                            <thead className="bg-gray-50 text-xs font-bold text-gray-500 uppercase">
                                <tr>
                                    <th className="p-3 text-left">HSN Code</th>
                                    <th className="p-3 text-right">GST %</th>
                                    <th className="p-3 text-right">Qty</th>
                                    <th className="p-3 text-right">Taxable</th>
                                    <th className="p-3 text-right">CGST</th>
                                    <th className="p-3 text-right">SGST</th>
                                    <th className="p-3 text-right">IGST</th>
                                    <th className="p-3 text-right">Total</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {gstSummary.rows.map((r, i) => (
                                    <tr key={i} className="hover:bg-gray-50">
                                        <td className="p-3 font-bold text-gray-800">{r.hsn_code}</td>
                                        <td className="p-3 text-right">{r.gst_rate}%</td>
                                        <td className="p-3 text-right">{r.qty}</td>
                                        <td className="p-3 text-right">₹{r.taxable_value.toFixed(2)}</td>
                                        <td className="p-3 text-right">₹{r.cgst.toFixed(2)}</td>
                                        <td className="p-3 text-right">₹{r.sgst.toFixed(2)}</td>
                                        <td className="p-3 text-right">₹{r.igst.toFixed(2)}</td>
                                        <td className="p-3 text-right font-bold">₹{r.total_value.toFixed(2)}</td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot className="bg-gray-100 font-black text-gray-900 border-t-2">
                                <tr>
                                    <td colSpan="3" className="p-3">TOTAL</td>
                                    <td className="p-3 text-right">₹{gstSummary.totals.taxable_value.toFixed(2)}</td>
                                    <td className="p-3 text-right">₹{gstSummary.totals.cgst.toFixed(2)}</td>
                                    <td className="p-3 text-right">₹{gstSummary.totals.sgst.toFixed(2)}</td>
                                    <td className="p-3 text-right">₹{gstSummary.totals.igst.toFixed(2)}</td>
                                    <td className="p-3 text-right">₹{gstSummary.totals.total_value.toFixed(2)}</td>
                                </tr>
                            </tfoot>
                        </table>
                    )}
                </div>
            )}
        </div>
    );
};

export default Reports;
