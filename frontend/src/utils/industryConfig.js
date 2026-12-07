export const BUSINESS_TYPES = [
    {
        id: 'retail',
        label: 'Kirana & Retail / Wholesale',
        shortLabel: 'Retail & Kirana',
        subtitle: 'Barcode Auto-Fill, Weighing Scale, Wholesale F3 & Batches',
        badgeClass: 'bg-orange-100 text-orange-800 border-orange-200',
    },
    {
        id: 'sweet_shop',
        label: 'Mithai, Sweet Shop & Bakery',
        shortLabel: 'Mithai & Bakery',
        subtitle: 'Dual Counter Token Slip (#001), 250g/500g Weight & Quick Touch',
        badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    },
    {
        id: 'restaurant',
        label: 'Restaurant, Cafe & Dhaba',
        shortLabel: 'Restaurant & Cafe',
        subtitle: 'Table Map, Kitchen KOT Print, Dine-In / Takeaway & Veg Tags',
        badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    },
    {
        id: 'pharmacy',
        label: 'Medical Store & Pharmacy',
        shortLabel: 'Medical / Pharmacy',
        subtitle: 'Salt / Composition Search, Batch Expiry & Doctor/Patient Bill',
        badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
    },
];

export const getIndustryConfig = (businessType) => {
    const type = ['retail', 'sweet_shop', 'restaurant', 'pharmacy'].includes(businessType)
        ? businessType
        : 'retail';

    switch (type) {
        case 'restaurant':
            return {
                id: 'restaurant',
                showTables: true,
                showKOT: true,
                showWeighingScale: false,
                showBarcodeScan: false,
                showWholesale: false,
                showSalesWholesaleMenu: false,
                showTokenSlip: false,
                showDoctorPatient: false,
                showSaltComposition: false,
                showFoodType: true,
                labels: {
                    badgeLabel: 'Restaurant & Cafe',
                    pos: 'Quick Billing',
                    inventory: 'Menu Items',
                    itemSingular: 'Dish / Item',
                },
            };
        case 'sweet_shop':
            return {
                id: 'sweet_shop',
                showTables: false,
                showKOT: false,
                showWeighingScale: true,
                showBarcodeScan: true,
                showWholesale: true,
                showSalesWholesaleMenu: false,
                showTokenSlip: true,
                showDoctorPatient: false,
                showSaltComposition: false,
                showFoodType: true,
                labels: {
                    badgeLabel: 'Mithai & Bakery',
                    pos: 'Counter POS',
                    inventory: 'Sweets & Items',
                    itemSingular: 'Sweet / Item',
                },
            };
        case 'pharmacy':
            return {
                id: 'pharmacy',
                showTables: false,
                showKOT: false,
                showWeighingScale: false,
                showBarcodeScan: true,
                showWholesale: true,
                showSalesWholesaleMenu: true,
                showTokenSlip: false,
                showDoctorPatient: true,
                showSaltComposition: true,
                showFoodType: false,
                labels: {
                    badgeLabel: 'Medical / Pharmacy',
                    pos: 'Chemist Billing',
                    inventory: 'Medicines & Stock',
                    itemSingular: 'Medicine',
                },
            };
        case 'retail':
        default:
            return {
                id: 'retail',
                showTables: false,
                showKOT: false,
                showWeighingScale: true,
                showBarcodeScan: true,
                showWholesale: true,
                showSalesWholesaleMenu: true,
                showTokenSlip: true,
                showDoctorPatient: false,
                showSaltComposition: false,
                showFoodType: false,
                labels: {
                    badgeLabel: 'Retail & Kirana',
                    pos: 'POS Billing',
                    inventory: 'Inventory',
                    itemSingular: 'Product',
                },
            };
    }
};
