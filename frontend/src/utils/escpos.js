// Pure JavaScript ESC/POS Thermal Receipt Generator for 58mm (32 cols) & 80mm (48 cols) printers

const ESC = 0x1b;
const GS = 0x1d;

function sanitizeAscii(text) {
    return String(text ?? '')
        .replace(/₹/g, 'Rs.')
        .replace(/[–—]/g, '-')
        .replace(/[“”]/g, '"')
        .replace(/[‘’]/g, "'")
        .replace(/[^\x20-\x7E\n]/g, ' ');
}

function encodeAscii(text) {
    const clean = sanitizeAscii(text);
    const bytes = [];
    for (let i = 0; i < clean.length; i++) {
        bytes.push(clean.charCodeAt(i) & 0x7f);
    }
    return bytes;
}

class EscPosBuilder {
    constructor(paperWidth = '80') {
        this.cols = String(paperWidth) === '58' ? 32 : 48;
        this.buf = [];
        // ESC @ - Initialize printer
        this.raw([ESC, 0x40]);
    }

    raw(bytes) {
        for (const b of bytes) this.buf.push(b);
        return this;
    }

    align(mode) {
        const map = { left: 0, center: 1, right: 2 };
        return this.raw([ESC, 0x61, map[mode] ?? 0]);
    }

    bold(on) {
        return this.raw([ESC, 0x45, on ? 1 : 0]);
    }

    size(normal = true) {
        // GS ! n : 0x00 normal, 0x11 double width + double height, 0x01 double height
        return this.raw([GS, 0x21, normal ? 0x00 : 0x11]);
    }

    doubleHeight(on) {
        return this.raw([GS, 0x21, on ? 0x01 : 0x00]);
    }

    line(text = '') {
        this.raw(encodeAscii(text));
        this.raw([0x0a]);
        return this;
    }

    hr(char = '-') {
        return this.line(char.repeat(this.cols));
    }

    pair(left, right) {
        const l = sanitizeAscii(left);
        const r = sanitizeAscii(right);
        if (l.length + r.length + 1 <= this.cols) {
            return this.line(l + ' '.repeat(this.cols - l.length - r.length) + r);
        }
        const maxLeft = Math.max(4, this.cols - r.length - 1);
        return this.line(l.slice(0, maxLeft) + ' ' + r);
    }

    wrapLine(text) {
        const clean = sanitizeAscii(text).trim();
        if (!clean) return this;
        for (let i = 0; i < clean.length; i += this.cols) {
            this.line(clean.slice(i, i + this.cols));
        }
        return this;
    }

    feed(lines = 3) {
        return this.raw([ESC, 0x64, Math.max(1, Math.min(10, lines))]);
    }

    cut() {
        // GS V 66 0 - Partial paper cut (ignored gracefully by tear-bar printers)
        return this.raw([GS, 0x56, 0x42, 0x00]);
    }

    build() {
        return new Uint8Array(this.buf);
    }
}

export function uint8ToBase64(uint8Array) {
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < uint8Array.length; i += chunkSize) {
        const chunk = uint8Array.subarray(i, i + chunkSize);
        binary += String.fromCharCode.apply(null, chunk);
    }
    return btoa(binary);
}

export function buildRawBtUrl(uint8Array) {
    return `rawbt:base64,${uint8ToBase64(uint8Array)}`;
}

export function buildTestPrintEscPos(shopProfile = {}, paperWidth = '80') {
    const storeName = (shopProfile?.name || 'CHHOTASHOP SUPERMART').toUpperCase();
    const b = new EscPosBuilder(paperWidth);

    b.align('center')
        .bold(true)
        .doubleHeight(true)
        .wrapLine(storeName)
        .doubleHeight(false)
        .bold(false);

    if (shopProfile?.address) b.wrapLine(shopProfile.address);
    if (shopProfile?.phone) b.line(`Ph: ${shopProfile.phone}`);

    b.hr('=')
        .bold(true)
        .line('BLUETOOTH PRINTER TEST OK')
        .bold(false)
        .line(`Paper Width: ${String(paperWidth) === '58' ? '58mm (32 cols)' : '80mm (48 cols)'}`)
        .line(`Time: ${new Date().toLocaleString('en-IN')}`)
        .hr('-')
        .line('ChhotaShop POS Mobile Ready!')
        .hr('=')
        .feed(3)
        .cut();

    return b.build();
}

export function buildInvoiceEscPos(sale = {}, shopProfile = {}, paperWidth = '80', includeTokenSlip = null) {
    const store = {
        name: (shopProfile?.name || import.meta.env.VITE_STORE_NAME || 'CHHOTASHOP SUPERMART').toUpperCase(),
        cin: shopProfile?.cin || '',
        gstin: shopProfile?.gstin || '',
        fssai: shopProfile?.fssai || '',
        address: shopProfile?.address || '',
        phone: shopProfile?.phone || '',
        defaultGstRate: Number(shopProfile?.default_gst_rate ?? 5),
        footer: shopProfile?.receipt_footer || '*** THANK YOU VISIT AGAIN ***',
        tokenLabel: (shopProfile?.token_counter_label || 'COUNTER / DELIVERY COPY').toUpperCase(),
    };
    const withToken =
        includeTokenSlip !== null
            ? Boolean(includeTokenSlip)
            : Boolean(shopProfile?.enable_token_slip || sale?.token_number);
    const tokenLabel = sale?.token_number
        ? String(sale.token_number).padStart(2, '0')
        : String(sale?.invoice_no || '01').slice(-2);

    const rawItems = sale?.items || [];
    const discount = Number(sale?.discount || 0);
    const grossTotal = Number(
        sale?.total_amount ||
            rawItems.reduce(
                (acc, it) => acc + Number(it.price_used ?? it.price ?? 0) * Number(it.quantity || 1),
                0
            )
    );
    const finalAmount = Number(sale?.final_amount ?? Math.max(0, grossTotal - discount));
    const discountFactor = grossTotal > 0 ? Math.max(0, finalAmount / grossTotal) : 1;

    let totalQty = 0;
    let totalMrp = 0;
    const slabMap = {};

    const items = rawItems.map((it) => {
        const name = it.product?.name || it.name || `Item #${it.product_id}`;
        const hsn = it.product?.hsn_code || it.hsn_code || '';
        const gstRate = Number(it.product?.gst_rate ?? it.gst_rate ?? store.defaultGstRate);
        const qty = Number(it.quantity || 1);
        const unit = it.product?.unit || it.unit || 'pcs';
        const rate = Number(it.price_used ?? it.price ?? 0);
        const mrp = Number(it.product?.mrp || it.mrp || it.product?.retail_price || rate);
        const lineGross = rate * qty;
        const lineNet = lineGross * discountFactor;
        const taxable = gstRate > 0 ? lineNet / (1 + gstRate / 100) : lineNet;
        const taxAmt = lineNet - taxable;

        totalQty += qty;
        totalMrp += mrp * qty;

        const key = gstRate.toFixed(1);
        if (!slabMap[key]) slabMap[key] = { rate: gstRate, taxable: 0, cgst: 0, sgst: 0 };
        slabMap[key].taxable += taxable;
        slabMap[key].cgst += taxAmt / 2;
        slabMap[key].sgst += taxAmt / 2;

        return { name, hsn, gstRate, qty, unit, rate, lineGross };
    });

    const billDate = sale?.created_at ? new Date(sale.created_at) : new Date();
    const dateStr = `${billDate.toLocaleDateString('en-IN')} ${billDate.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
    })}`;
    const cols = String(paperWidth) === '58' ? 32 : 48;

    const b = new EscPosBuilder(paperWidth);

    // Store Header
    b.align('center')
        .bold(true)
        .doubleHeight(true)
        .wrapLine(store.name)
        .doubleHeight(false)
        .bold(false);

    if (store.gstin) b.line(`GSTIN: ${store.gstin}`);
    if (store.fssai) b.line(`FSSAI: ${store.fssai}`);
    if (store.cin) b.line(`CIN: ${store.cin}`);
    if (store.address) b.wrapLine(store.address);
    if (store.phone) b.line(`Ph: ${store.phone}`);

    b.hr('-');
    b.bold(true)
        .line(`${store.gstin ? 'TAX INVOICE' : 'RETAIL RECEIPT'}${sale?.is_offline ? ' [OFFLINE]' : ''}`)
        .bold(false);
    if (withToken) {
        b.bold(true)
            .doubleHeight(true)
            .line(`TOKEN #${tokenLabel} (CUSTOMER COPY)`)
            .doubleHeight(false)
            .bold(false);
    }

    b.align('left');
    b.pair(`Bill: ${sale?.invoice_no || '-'}`, dateStr);
    b.pair(`Type: ${(sale?.sale_type || 'retail').toUpperCase()}`, `Mode: ${sale?.payment_mode || 'Cash'}`);
    if (sale?.table_number || sale?.order_type) {
        const tblPart = sale?.table_number ? `Table: ${sale.table_number}` : 'Order';
        const ordPart = sale?.order_type ? ` (${String(sale.order_type).replace('_', ' ').toUpperCase()})` : '';
        const kotPart = sale?.kot_number ? ` KOT#${sale.kot_number}` : '';
        b.wrapLine(`${tblPart}${ordPart}${kotPart}`);
    }
    if (sale?.patient_name || sale?.doctor_name) {
        const pat = sale?.patient_name ? `Pt: ${sale.patient_name}` : '';
        const doc = sale?.doctor_name ? `Dr: ${sale.doctor_name}` : '';
        b.wrapLine([pat, doc].filter(Boolean).join(' | '));
    }
    if (sale?.customer?.name || sale?.customer_phone) {
        const ph = sale?.customer?.phone_number || sale?.customer_phone || '';
        b.wrapLine(`Cust: ${sale?.customer?.name || 'Customer'}${ph ? ` (${ph})` : ''}`);
    }

    b.hr('-');
    // Column header
    b.bold(true).pair('Item / HSN', 'Qty x Rate   Amt').bold(false);
    b.hr('-');

    for (const it of items) {
        const qtyDisplay = Number.isInteger(it.qty) ? String(it.qty) : it.qty.toFixed(2);
        b.wrapLine(it.name.toUpperCase());
        const meta = it.hsn ? `HSN:${it.hsn} ${it.gstRate}%` : `GST ${it.gstRate}%`;
        const right = `${qtyDisplay}x${it.rate.toFixed(0)} = ${it.lineGross.toFixed(2)}`;
        if (cols >= 40) {
            b.pair(`  ${meta}`, right);
        } else {
            b.pair(meta, right);
        }
    }

    b.hr('-');
    const qtyRounded = Number.isInteger(totalQty) ? totalQty : Number(totalQty.toFixed(2));
    b.pair(`Items: ${items.length} Qty: ${qtyRounded}`, `Sub: Rs.${grossTotal.toFixed(2)}`);
    if (discount > 0) {
        b.pair('Discount', `-Rs.${discount.toFixed(2)}`);
    }

    b.hr('=');
    b.bold(true)
        .doubleHeight(true)
        .pair('GRAND TOTAL', `Rs.${finalAmount.toFixed(2)}`)
        .doubleHeight(false)
        .bold(false);
    b.hr('=');

    if (Number(sale?.store_credit_used || 0) > 0) {
        b.pair('Store Credit Used', `-Rs.${Number(sale.store_credit_used).toFixed(2)}`);
    }

    let splitLegs = [];
    if (sale?.split_payments_json) {
        try {
            splitLegs = JSON.parse(sale.split_payments_json);
        } catch {
            splitLegs = [];
        }
    }
    for (const leg of splitLegs) {
        b.pair(`Split (${leg.mode})`, `Rs.${Number(leg.amount).toFixed(2)}`);
    }

    if (Number(sale?.cash_tendered || 0) > 0) {
        b.pair('Cash Given', `Rs.${Number(sale.cash_tendered).toFixed(2)}`);
        b.pair('Change Returned', `Rs.${Number(sale.change_returned || 0).toFixed(2)}`);
    }

    const slabs = Object.values(slabMap).sort((a, x) => a.rate - x.rate);
    if (slabs.length > 0) {
        b.hr('-');
        b.align('center').line('GST Breakup (Inclusive)').align('left');
        if (sale?.is_igst) {
            b.pair('GST%   Taxable', 'IGST');
            for (const s of slabs) {
                b.pair(`${s.rate.toFixed(0)}%    ${s.taxable.toFixed(2)}`, (s.cgst + s.sgst).toFixed(2));
            }
        } else {
            b.pair('GST%  Taxable', 'CGST+SGST');
            for (const s of slabs) {
                b.pair(
                    `${s.rate.toFixed(0)}%   ${s.taxable.toFixed(2)}`,
                    `${s.cgst.toFixed(2)}+${s.sgst.toFixed(2)}`
                );
            }
        }
    }

    const totalSavings = Math.max(0, totalMrp - finalAmount);
    if (totalSavings > 0) {
        b.hr('-').align('center').bold(true).line(`Saved Rs.${totalSavings.toFixed(2)} on MRP`).bold(false);
    }

    b.align('center')
        .hr('-')
        .wrapLine(store.footer)
        .line('Powered by ChhotaShop')
        .feed(withToken ? 2 : 4)
        .cut();

    if (withToken) {
        b.align('center')
            .line('- - - - TEAR HERE / CUT - - - -')
            .bold(true)
            .wrapLine(store.tokenLabel)
            .size(false)
            .line(`TOKEN #${tokenLabel}`)
            .size(true)
            .bold(false)
            .hr('-');

        b.align('left');
        b.pair(`Bill: ${sale?.invoice_no || '-'}`, dateStr);
        b.line(`Mode: ${sale?.payment_mode || 'Cash'}`);
        b.hr('-');
        b.bold(true).pair('Item', 'Qty').bold(false);
        for (const it of items) {
            const qtyDisplay = Number.isInteger(it.qty) ? String(it.qty) : it.qty.toFixed(2);
            b.pair(it.name.toUpperCase(), `${qtyDisplay} ${it.unit}`);
        }
        b.hr('-');
        b.align('center')
            .line(`Items: ${items.length} | Retain Counter Slip`)
            .feed(4)
            .cut();
    }

    return b.build();
}

export function buildKotEscPos({ kot, shopProfile, paperWidth = '58' }) {
    const storeName = (shopProfile?.name || 'CHHOTASHOP KITCHEN').toUpperCase();
    const b = new EscPosBuilder(paperWidth);
    const dt = kot?.created_at ? new Date(kot.created_at) : new Date();
    const timeStr = dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    const kotNumStr = String(kot?.kot_number ?? 1).padStart(3, '0');
    const orderTypeLabel = String(kot?.order_type || 'dine_in').replace('_', ' ').toUpperCase();

    b.align('center')
        .bold(true)
        .wrapLine(storeName)
        .line('*** KITCHEN ORDER TICKET ***')
        .size(false)
        .line(`KOT #${kotNumStr}`)
        .size(true)
        .doubleHeight(true)
        .line(`TABLE: ${kot?.table_name || 'COUNTER'} (${orderTypeLabel})`)
        .doubleHeight(false)
        .bold(false)
        .hr('-');

    b.align('left');
    b.pair(`Area: ${kot?.area || 'Main Hall'}`, timeStr);
    if (kot?.guest_name) {
        b.wrapLine(`Guest: ${kot.guest_name}`);
    }
    b.hr('-');
    b.bold(true).pair('Item / Dish', 'Qty').bold(false);
    b.hr('-');

    const items = kot?.items || [];
    for (const it of items) {
        const qtyVal = Number(it.quantity || 0);
        const qtyStr = Number.isInteger(qtyVal) ? String(qtyVal) : qtyVal.toFixed(2);
        b.bold(true).pair(String(it.name || 'Item').toUpperCase(), `${qtyStr} ${it.unit || ''}`.trim()).bold(false);
        if (it.note) {
            b.wrapLine(`  >> Note: ${it.note}`);
        }
    }

    b.hr('=')
        .align('center')
        .line(`Total Lines: ${items.length} | Kitchen Copy`)
        .feed(4)
        .cut();

    return b.build();
}
