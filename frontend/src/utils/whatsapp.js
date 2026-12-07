export function sanitizeIndianPhone(phone) {
    if (!phone) return '';
    const digits = String(phone).replace(/\D/g, '');
    if (digits.length === 10) return `91${digits}`;
    if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
    if (digits.length >= 11) return digits;
    return '';
}

export function buildInvoiceWhatsAppUrl(sale, shopProfile, overridePhone) {
    const storeName = shopProfile?.name || import.meta.env.VITE_STORE_NAME || 'CHHOTASHOP SUPERMART';
    const upiId = shopProfile?.upi_id || import.meta.env.VITE_UPI_ID || '';
    const phone = sanitizeIndianPhone(overridePhone || sale?.customer?.phone_number || sale?.customer_phone || '');

    const invoiceNo = sale?.invoice_no || 'INV-BILL';
    const dt = sale?.created_at ? new Date(sale.created_at) : new Date();
    const dateStr = dt.toLocaleDateString('en-IN') + ' ' + dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

    const lines = [
        `*${storeName}*`,
        shopProfile?.gstin ? `GSTIN: ${shopProfile.gstin}` : null,
        `Bill No: *${invoiceNo}*`,
        `Date: ${dateStr}`,
        sale?.customer?.name ? `Customer: ${sale.customer.name}` : null,
        '--------------------------------',
    ].filter(Boolean);

    const items = sale?.items || [];
    items.forEach((item, idx) => {
        const name = item.product?.name || item.name || `Item #${item.product_id}`;
        const qty = item.quantity || 1;
        const rate = Number(item.price_used ?? item.price ?? 0);
        const amt = (qty * rate).toFixed(2);
        lines.push(`${idx + 1}. ${name}`);
        lines.push(`   ${qty} x ₹${rate.toFixed(2)} = *₹${amt}*`);
    });

    lines.push('--------------------------------');
    if (Number(sale?.discount || 0) > 0) {
        lines.push(`Subtotal: ₹${Number(sale.total_amount || 0).toFixed(2)}`);
        lines.push(`Discount: -₹${Number(sale.discount || 0).toFixed(2)}`);
    }
    lines.push(`*Total Payable: ₹${Number(sale?.final_amount || 0).toFixed(2)}*`);
    lines.push(`Payment Mode: ${sale?.payment_mode || 'Cash'}`);

    if (sale?.payment_mode === 'Udhaar' && upiId) {
        lines.push(`Pay via UPI: ${upiId}`);
    }
    lines.push('');
    lines.push('Thank you for shopping with us!');

    const text = encodeURIComponent(lines.join('\n'));
    return phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
}

export function buildUdhaarReminderWhatsAppUrl(customer, shopProfile) {
    const storeName = shopProfile?.name || import.meta.env.VITE_STORE_NAME || 'CHHOTASHOP SUPERMART';
    const upiId = shopProfile?.upi_id || import.meta.env.VITE_UPI_ID || '';
    const phone = sanitizeIndianPhone(customer?.phone_number || '');
    const due = Number(customer?.pending_balance || 0).toFixed(2);

    const lines = [
        `Namaste *${customer?.name || 'Customer'}* ji,`,
        `Aapka *${storeName}* par Udhaar Khata balance *₹${due}* pending hai.`,
        upiId ? `Kripya UPI ID *${upiId}* par payment karke screenshot bhej dein.` : 'Kripya jald se jald payment settle karne ki kripa karein.',
        shopProfile?.phone ? `Contact: ${shopProfile.phone}` : null,
        'Dhanyawad!',
    ].filter(Boolean);

    const text = encodeURIComponent(lines.join('\n'));
    return phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
}

export function buildPaymentReceiptWhatsAppUrl(customer, amountPaid, remainingBalance, paymentMode, shopProfile) {
    const storeName = shopProfile?.name || import.meta.env.VITE_STORE_NAME || 'CHHOTASHOP SUPERMART';
    const phone = sanitizeIndianPhone(customer?.phone_number || '');

    const lines = [
        `*Payment Receipt - ${storeName}*`,
        `Customer: ${customer?.name || 'Customer'}`,
        `Amount Received: *₹${Number(amountPaid || 0).toFixed(2)}* (${paymentMode || 'Cash'})`,
        `Remaining Udhaar Balance: *₹${Number(remainingBalance || 0).toFixed(2)}*`,
        `Date: ${new Date().toLocaleDateString('en-IN')}`,
        'Dhanyawad!',
    ];

    const text = encodeURIComponent(lines.join('\n'));
    return phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
}
