// Lightweight IndexedDB wrapper for Offline POS resilience

const DB_NAME = 'chhotashop_offline_v1';
const DB_VERSION = 1;

function openDB() {
    return new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') {
            return reject(new Error('IndexedDB not supported'));
        }
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            if (!db.objectStoreNames.contains('products')) {
                db.createObjectStore('products', { keyPath: 'id' });
            }
            if (!db.objectStoreNames.contains('customers')) {
                db.createObjectStore('customers', { keyPath: 'id' });
            }
            if (!db.objectStoreNames.contains('meta')) {
                db.createObjectStore('meta', { keyPath: 'key' });
            }
            if (!db.objectStoreNames.contains('pendingSales')) {
                db.createObjectStore('pendingSales', { keyPath: 'local_id' });
            }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

async function putAll(storeName, items) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        store.clear();
        (items || []).forEach((item) => store.put(item));
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}

async function getAll(storeName) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
    });
}

export async function cacheProducts(products) {
    try {
        await putAll('products', products);
    } catch (e) {
        console.warn('Failed to cache products offline:', e);
    }
}

export async function getCachedProducts() {
    try {
        return await getAll('products');
    } catch {
        return [];
    }
}

export async function decrementCachedStock(items) {
    try {
        const products = await getCachedProducts();
        const qtyMap = {};
        (items || []).forEach((i) => {
            qtyMap[i.product_id] = (qtyMap[i.product_id] || 0) + (i.quantity || 0);
        });
        const updated = products.map((p) => {
            if (qtyMap[p.id]) {
                return { ...p, stock_qty: Math.max(0, (p.stock_qty || 0) - qtyMap[p.id]) };
            }
            return p;
        });
        await putAll('products', updated);
    } catch (e) {
        console.warn('Failed to decrement cached stock:', e);
    }
}

export async function cacheCustomers(customers) {
    try {
        await putAll('customers', customers);
    } catch (e) {
        console.warn('Failed to cache customers offline:', e);
    }
}

export async function getCachedCustomers() {
    try {
        return await getAll('customers');
    } catch {
        return [];
    }
}

export async function cacheShopProfile(profile) {
    try {
        const db = await openDB();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('meta', 'readwrite');
            tx.objectStore('meta').put({ key: 'shopProfile', value: profile });
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
    } catch (e) {
        console.warn('Failed to cache shop profile:', e);
    }
}

export async function getCachedShopProfile() {
    try {
        const db = await openDB();
        return new Promise((resolve) => {
            const tx = db.transaction('meta', 'readonly');
            const req = tx.objectStore('meta').get('shopProfile');
            req.onsuccess = () => resolve(req.result?.value || null);
            req.onerror = () => resolve(null);
        });
    } catch {
        return null;
    }
}

export async function queueOfflineSale(saleRecord) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction('pendingSales', 'readwrite');
        tx.objectStore('pendingSales').put(saleRecord);
        tx.oncomplete = () => resolve(saleRecord);
        tx.onerror = () => reject(tx.error);
    });
}

export async function getPendingSales() {
    try {
        const list = await getAll('pendingSales');
        return list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    } catch {
        return [];
    }
}

export async function removePendingSale(localId) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction('pendingSales', 'readwrite');
        tx.objectStore('pendingSales').delete(localId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}

export async function syncPendingSales(apiClient) {
    const pending = await getPendingSales();
    if (!pending.length) {
        return { syncedCount: 0, failedCount: 0, remaining: 0 };
    }

    let syncedCount = 0;
    let failedCount = 0;

    // Sync oldest first
    const ordered = [...pending].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    for (const entry of ordered) {
        try {
            let customerId = entry.payload.customer_id || null;
            if (!customerId && entry.pending_customer?.phone_number) {
                try {
                    const created = await apiClient.post('/customers/', entry.pending_customer);
                    customerId = created.data.id;
                } catch {
                    // Maybe customer already exists; look up by phone
                    const listRes = await apiClient.get(`/customers/?search=${encodeURIComponent(entry.pending_customer.phone_number)}`);
                    const match = (listRes.data || []).find(
                        (c) => c.phone_number === entry.pending_customer.phone_number
                    );
                    if (match) customerId = match.id;
                }
            }

            const payloadToSend = {
                ...entry.payload,
                customer_id: customerId,
            };
            await apiClient.post('/sales/', payloadToSend);
            await removePendingSale(entry.local_id);
            syncedCount += 1;
        } catch (err) {
            failedCount += 1;
            // Stop early if network is still down
            if (!err.response) break;
        }
    }

    const remainingList = await getPendingSales();
    window.dispatchEvent(new CustomEvent('chhotashop:pending-sync-updated', { detail: { count: remainingList.length } }));
    return { syncedCount, failedCount, remaining: remainingList.length };
}
