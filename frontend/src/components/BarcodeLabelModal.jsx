import React, { useState } from 'react';
import { Printer, X, Barcode } from 'lucide-react';

function renderBarcodeBars(code) {
    const str = String(code || '00000000');
    const bars = [];
    for (let i = 0; i < str.length; i++) {
        const ch = str.charCodeAt(i);
        const widths = [(ch % 3) + 1, ((ch >> 2) % 2) + 1, ((ch >> 4) % 3) + 1];
        widths.forEach((w, idx) => {
            bars.push({ width: w, dark: idx % 2 === 0 });
        });
        bars.push({ width: 1, dark: false });
    }
    let x = 2;
    return (
        <svg viewBox="0 0 140 34" className="w-full h-8 mx-auto">
            {bars.map((b, i) => {
                const el = b.dark ? <rect key={i} x={x} y={0} width={b.width * 1.4} height={28} fill="#000" /> : null;
                x += b.width * 1.4;
                return el;
            })}
        </svg>
    );
}

const BarcodeLabelModal = ({ products = [], shopProfile, onClose }) => {
    const [counts, setCounts] = useState(() => {
        const map = {};
        products.slice(0, 12).forEach((p) => {
            map[p.id] = 2;
        });
        return map;
    });

    const storeName = shopProfile?.name || 'CHHOTASHOP';

    const labels = [];
    products.forEach((p) => {
        const n = Math.min(40, Math.max(0, parseInt(counts[p.id] || 0, 10)));
        for (let i = 0; i < n; i++) {
            labels.push(p);
        }
    });

    const handlePrint = () => {
        document.body.dataset.printMode = 'a4';
        const cleanup = () => {
            delete document.body.dataset.printMode;
            window.removeEventListener('afterprint', cleanup);
        };
        window.addEventListener('afterprint', cleanup);
        window.print();
    };

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 print:static print:bg-white print:p-0">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden print:shadow-none print:max-h-none">
                <div className="p-4 border-b bg-orange-50 flex justify-between items-center print:hidden shrink-0">
                    <div className="flex items-center gap-2">
                        <Barcode size={20} className="text-orange-600" />
                        <h2 className="text-lg font-bold text-gray-800">Print Barcode Stickers</h2>
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-700">
                        <X size={20} />
                    </button>
                </div>

                {/* Quantity Selector */}
                <div className="p-4 border-b bg-gray-50 max-h-40 overflow-y-auto print:hidden shrink-0">
                    <p className="text-xs font-bold text-gray-500 uppercase mb-2">Select Label Counts</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                        {products.map((p) => (
                            <div key={p.id} className="flex items-center justify-between bg-white border rounded-lg px-2.5 py-1.5 text-xs">
                                <span className="truncate font-semibold text-gray-700 pr-2">{p.name}</span>
                                <input
                                    type="number"
                                    min="0"
                                    max="40"
                                    value={counts[p.id] ?? 0}
                                    onChange={(e) => setCounts({ ...counts, [p.id]: e.target.value })}
                                    className="w-14 border rounded px-1.5 py-0.5 text-center font-bold"
                                />
                            </div>
                        ))}
                    </div>
                </div>

                {/* Printable Sticker Sheet */}
                <div id="printable-invoice-area" className="flex-1 overflow-y-auto p-6 bg-white">
                    {labels.length === 0 ? (
                        <div className="text-center py-10 text-gray-400">Set label count &gt; 0 to preview stickers.</div>
                    ) : (
                        <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                            {labels.map((p, idx) => {
                                const code = p.barcode || p.sku || `CS${String(p.id).padStart(6, '0')}`;
                                return (
                                    <div
                                        key={`${p.id}-${idx}`}
                                        className="border border-dashed border-gray-400 rounded p-2 text-center bg-white break-inside-avoid"
                                    >
                                        <p className="text-[9px] font-bold uppercase text-gray-500 truncate">{storeName}</p>
                                        <p className="text-[11px] font-bold text-gray-900 truncate mb-1">{p.name}</p>
                                        {renderBarcodeBars(code)}
                                        <p className="text-[9px] font-mono tracking-widest text-gray-700">{code}</p>
                                        <div className="flex justify-center gap-2 text-[10px] font-black mt-0.5">
                                            {p.mrp && <span className="line-through text-gray-400">MRP ₹{p.mrp}</span>}
                                            <span className="text-gray-900">₹{Number(p.retail_price || 0).toFixed(2)}</span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                <div className="p-4 border-t bg-gray-50 flex justify-end gap-3 print:hidden shrink-0">
                    <button onClick={onClose} className="px-5 py-2 border rounded-lg text-sm font-bold text-gray-600">
                        Close
                    </button>
                    <button
                        onClick={handlePrint}
                        disabled={labels.length === 0}
                        className="px-6 py-2 bg-orange-600 hover:bg-orange-700 disabled:bg-orange-300 text-white rounded-lg text-sm font-bold flex items-center gap-2 shadow"
                    >
                        <Printer size={16} /> Print {labels.length} Labels
                    </button>
                </div>
            </div>
        </div>
    );
};

export default BarcodeLabelModal;
