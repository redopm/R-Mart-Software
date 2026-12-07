export const PLANS = [
    {
        id: 'standard',
        name: 'Standard',
        tagline: 'For single-counter kirana, boutique & general retail shops',
        popular: false,
        annualTotalInr: 2988,
        annualMonthlyEqInr: 249,
        monthlyInr: 299,
        limits: [
            '1 Register',
            '2 Users',
            '1 Store Location',
            'Unlimited POS transactions',
        ],
        inheritLabel: null,
        features: [
            'Inventory & Batch Management',
            'Customer Udhaar Khata & Vendors',
            'GST 2.0 Billing (0%, 5%, 18%, 40%)',
            '1-Click CA GSTR-1 HSN CSV Export',
            'Barcode Generation & Label Printing',
            '58mm/80mm Thermal & A4 Invoices',
            'WhatsApp Digital Receipts',
        ],
    },
    {
        id: 'professional',
        name: 'Professional',
        tagline: 'Best for growing sweets, restaurants, pharmacies & supermarkets',
        popular: true,
        annualTotalInr: 5988,
        annualMonthlyEqInr: 499,
        monthlyInr: 599,
        limits: [
            '3 Registers',
            '6 Users',
            '2 Store Locations',
            'Unlimited POS transactions',
        ],
        inheritLabel: 'Everything in Standard +',
        features: [
            'Industry-Adaptive POS Engine',
            'Restaurant Floor & Table KOT Sync',
            'Sweet Shop Loose-Weight & Box Pricing',
            'Pharmacy Batch, Expiry & Salt Alerts',
            'Cashier Shift & Cash Drawer Tracking',
            'Low-Stock & Near-Expiry Email Alerts',
        ],
    },
    {
        id: 'premium',
        name: 'Premium',
        tagline: 'Multi-branch chains, franchises & high-volume enterprises',
        popular: false,
        annualTotalInr: 10788,
        annualMonthlyEqInr: 899,
        monthlyInr: 1099,
        limits: [
            '5 Registers',
            '15 Users',
            '5 Store Locations',
            'Unlimited POS transactions',
        ],
        inheritLabel: 'Everything in Professional +',
        features: [
            'Multi-Location Central Dashboard',
            'Role-Based Cashier & Stock Permissions',
            'Custom Wholesale & VIP Price Lists',
            'Automated Purchase & Supplier Ledger',
            'Custom Branded Thermal Receipt Header',
            'Priority Phone & WhatsApp Onboarding',
        ],
    },
];

export const ADDONS = [
    {
        key: 'extra_users',
        label: 'Additional Users',
        unit: 'user',
        description: 'Add extra Cashier or Inventory Manager staff logins',
        annualInr: 499,
        monthlyInr: 59,
    },
    {
        key: 'extra_registers',
        label: 'Additional Registers',
        unit: 'register',
        description: 'Add extra concurrent billing counters / POS terminals',
        annualInr: 999,
        monthlyInr: 119,
    },
    {
        key: 'extra_locations',
        label: 'Additional Storage Locations',
        unit: 'location',
        description: 'Track separate godowns, branches, or dark stores',
        annualInr: 1999,
        monthlyInr: 249,
    },
];

export function getPlanById(planId) {
    return PLANS.find((p) => p.id === planId) || PLANS[1];
}

export function calculatePlanTotal(planId, billingCycle = 'annual', addons = {}) {
    const plan = getPlanById(planId);
    const isAnnual = billingCycle === 'annual';
    const baseTotal = isAnnual ? plan.annualTotalInr : plan.monthlyInr;

    const addonBreakdown = ADDONS.map((addon) => {
        const qty = Math.max(0, Number(addons[addon.key] || 0));
        const unitPrice = isAnnual ? addon.annualInr : addon.monthlyInr;
        return {
            ...addon,
            qty,
            unitPrice,
            subtotal: qty * unitPrice,
        };
    });

    const addonsTotal = addonBreakdown.reduce((sum, item) => sum + item.subtotal, 0);
    return {
        plan,
        billingCycle,
        baseTotal,
        addonsTotal,
        grandTotal: baseTotal + addonsTotal,
        addonBreakdown,
    };
}
