// js/uploader.js
import Store from './store.js';
import Settings from './settings.js';
import Utils from './utils.js';

export default class Uploader {
    static isProcessing = false;
    static listeners = [];

    static init() {
        // Check for pending items on load
        this.processQueue();

        // Listen for online status
        window.addEventListener('online', () => {
            Utils.showToast('Jesteś online. Wznawianie...');
            this.processQueue();
        });
    }

    // Subscribe to queue updates (for UI)
    static subscribe(callback) {
        this.listeners.push(callback);
    }

    static notify() {
        this.listeners.forEach(cb => cb());
    }

    // --- Public Actions ---

    static async createPackage(file, description, addedBy) {
        // 1. Validate
        if (!file || !description || !addedBy) throw new Error("Validation failed");

        // 2. Prepare Record
        const sourceId = Utils.generateSourceId();
        const pkg = {
            source_id: sourceId,
            description: description,
            added_by: addedBy,
            created_at: new Date().toISOString(),
            status: 'DRAFT',
            photo_blob: file, // Store raw file, compress on send? Or compress now? 
            // Better to compress NOW to save storage space.
            logs: []
        };

        // Compress immediately
        try {
            const compressed = await Utils.compressImage(file);
            pkg.photo_blob = compressed;
        } catch (e) {
            console.error('Compression failed', e);
            throw new Error('Błąd kompresji zdjęcia');
        }

        // 3. Save
        await Store.addPackage(pkg);
        this.notify();

        // 4. Trigger Process
        this.processQueue();

        return sourceId;
    }

    static async retryPackage(id) {
        const pkg = (await Store.getPackages()).find(p => p.id === id);
        if (!pkg) return;

        // Reset status based on where it failed
        if (pkg.status.includes('FAILED_PHOTO')) {
            pkg.status = 'DRAFT'; // Restart photo upload
        } else if (pkg.status.includes('FAILED_DATA')) {
            pkg.status = 'PHOTO_UPLOADED'; // Restart data submit (skip photo)
        } else {
            // Generic retry
            if (pkg.drive_link) pkg.status = 'PHOTO_UPLOADED';
            else pkg.status = 'DRAFT';
        }

        pkg.message = 'Ponawianie...';
        await Store.updatePackage(id, pkg);
        this.notify();
        this.processQueue();
    }

    // --- Processor ---

    static async processQueue() {
        if (this.isProcessing) return;
        if (!navigator.onLine) return;

        this.isProcessing = true;
        const all = await Store.getPackages();
        const pending = all.filter(p => !['DONE'].includes(p.status) && !p.status.includes('FAILED'));

        for (const pkg of pending) {
            try {
                if (pkg.status === 'DRAFT' || pkg.status === 'UPLOADING_PHOTO') {
                    await this.stepUploadPhoto(pkg);
                }

                // Re-fetch in case status changed
                const updated = (await Store.getPackages()).find(p => p.id === pkg.id);

                if (updated.status === 'PHOTO_UPLOADED' || updated.status === 'SUBMITTING_DATA') {
                    await this.stepSubmitData(updated);
                }
            } catch (e) {
                console.error('Queue Error', e);
            }
        }

        this.isProcessing = false;
        this.notify();
    }

    // --- Step 3: Photo ---
    static async stepUploadPhoto(pkg) {
        await this.updateStatus(pkg.id, 'UPLOADING_PHOTO', 'Wysyłanie zdjęcia...');

        const settings = await Settings.getAll();
        if (!settings.photoUrl) {
            await this.updateStatus(pkg.id, 'FAILED_PHOTO', 'Brak URL webhooka zdjęcia');
            return;
        }

        try {
            const formData = new FormData();
            formData.append('file', pkg.photo_blob, `${pkg.source_id}.jpg`);
            formData.append('source_id', pkg.source_id);
            formData.append('added_by', pkg.added_by);
            formData.append('description', pkg.description);

            const headers = {};
            if (settings.apiKey) headers['X-API-KEY'] = settings.apiKey;

            const res = await fetch(settings.photoUrl, {
                method: 'POST',
                headers: headers,
                body: formData
            });

            if (!res.ok) throw new Error(`HTTP ${res.status}`);

            const json = await res.json();

            // Success
            await Store.updatePackage(pkg.id, {
                status: 'PHOTO_UPLOADED',
                drive_link: json.drive_link,
                drive_file_id: json.drive_file_id,
                message: 'Zdjęcie wysłane'
            });

        } catch (e) {
            await this.updateStatus(pkg.id, 'FAILED_PHOTO', `Błąd wysyłki: ${e.message}`);
        }
    }

    // --- Step 4: Data ---
    static async stepSubmitData(pkg) {
        await this.updateStatus(pkg.id, 'SUBMITTING_DATA', 'Wysyłanie danych...');

        const settings = await Settings.getAll();
        if (!settings.dataUrl) {
            await this.updateStatus(pkg.id, 'FAILED_DATA', 'Brak URL webhooka danych');
            return;
        }

        try {
            const payload = {
                description: pkg.description,
                added_by: pkg.added_by,
                created_at: pkg.created_at,
                source_id: pkg.source_id,
                drive_link: pkg.drive_link,
                drive_file_id: pkg.drive_file_id
            };

            const headers = { 'Content-Type': 'application/json' };
            if (settings.apiKey) headers['X-API-KEY'] = settings.apiKey;

            const res = await fetch(settings.dataUrl, {
                method: 'POST',
                headers: headers,
                body: JSON.stringify(payload)
            });

            if (!res.ok) throw new Error(`HTTP ${res.status}`);

            const json = await res.json();

            // Success
            await Store.updatePackage(pkg.id, {
                status: 'DONE',
                lp: json.lp,
                dup: json.duplicate,
                message: 'Zapisano'
            });

        } catch (e) {
            await this.updateStatus(pkg.id, 'FAILED_DATA', `Błąd wysyłki: ${e.message}`);
        }
    }

    static async updateStatus(id, status, msg) {
        await Store.updatePackage(id, { status, message: msg });
        this.notify();
    }
}
