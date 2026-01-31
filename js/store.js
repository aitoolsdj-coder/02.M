// js/store.js

const DB_NAME = 'mag_store';
const DB_VERSION = 1;

export default class Store {
    static dbPromise = null;

    static async openDB() {
        if (this.dbPromise) return this.dbPromise;

        this.dbPromise = new Promise((resolve, reject) => {
            const request = indexedDB.open(DB_NAME, DB_VERSION);

            request.onupgradeneeded = (e) => {
                const db = e.target.result;

                // Settings Store (key-value)
                if (!db.objectStoreNames.contains('settings')) {
                    db.createObjectStore('settings', { keyPath: 'key' });
                }

                // Outbox Store (packages)
                if (!db.objectStoreNames.contains('outbox')) {
                    const os = db.createObjectStore('outbox', { keyPath: 'id', autoIncrement: true });
                    os.createIndex('status', 'status', { unique: false });
                    os.createIndex('created', 'created_at', { unique: false });
                }
            };

            request.onsuccess = (e) => resolve(e.target.result);
            request.onerror = (e) => reject(e.target.error);
        });

        return this.dbPromise;
    }

    // --- Settings ---

    static async getSetting(key) {
        const db = await this.openDB();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('settings', 'readonly');
            const store = tx.objectStore('settings');
            const req = store.get(key);
            req.onsuccess = () => resolve(req.result ? req.result.value : null);
            req.onerror = () => reject(req.error);
        });
    }

    static async setSetting(key, value) {
        const db = await this.openDB();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('settings', 'readwrite');
            const store = tx.objectStore('settings');
            const req = store.put({ key, value });
            req.onsuccess = () => resolve();
            req.onerror = () => reject(req.error);
        });
    }

    // --- Outbox ---

    static async addPackage(pkg) {
        const db = await this.openDB();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('outbox', 'readwrite');
            const store = tx.objectStore('outbox');
            // Ensure status is initialized
            pkg.status = pkg.status || 'DRAFT';
            const req = store.add(pkg);
            req.onsuccess = () => resolve(req.result); // Returns ID
            req.onerror = () => reject(req.error);
        });
    }

    static async getPackages() {
        const db = await this.openDB();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('outbox', 'readonly');
            const store = tx.objectStore('outbox');
            // Get all, reverse sort by ID manually if needed
            const req = store.getAll();
            req.onsuccess = () => resolve(req.result.reverse());
            req.onerror = () => reject(req.error);
        });
    }

    static async updatePackage(id, updates) {
        const db = await this.openDB();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('outbox', 'readwrite');
            const store = tx.objectStore('outbox');
            const getReq = store.get(id);

            getReq.onsuccess = () => {
                const data = getReq.result;
                if (!data) {
                    reject(new Error('Package not found'));
                    return;
                }
                const updated = { ...data, ...updates };
                const putReq = store.put(updated);
                putReq.onsuccess = () => resolve(updated);
                putReq.onerror = () => reject(putReq.error);
            };
            getReq.onerror = () => reject(getReq.error);
        });
    }

    static async deletePackage(id) {
        const db = await this.openDB();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('outbox', 'readwrite');
            const store = tx.objectStore('outbox');
            const req = store.delete(id);
            req.onsuccess = () => resolve();
            req.onerror = () => reject(req.error);
        });
    }
}
