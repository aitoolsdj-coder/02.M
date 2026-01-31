// js/settings.js
import Store from './store.js';
import Utils from './utils.js';

export default class Settings {
    static async init() {
        // Load settings into Inputs
        const keys = ['n8n_photo_url', 'n8n_data_url', 'api_key', 'user_name'];
        const inputIds = {
            'n8n_photo_url': 'set-webhook-photo',
            'n8n_data_url': 'set-webhook-data',
            'api_key': 'set-api-key',
            'user_name': 'set-user-name'
        };

        const DEFAULTS = {
            n8n_photo_url: 'https://jakubdworak.app.n8n.cloud/webhook/mag/photo',
            n8n_data_url: 'https://jakubdworak.app.n8n.cloud/webhook/mag/data'
        };

        for (const key of keys) {
            const val = await Store.getSetting(key);
            const el = document.getElementById(inputIds[key]);
            if (el) {
                // Use stored value OR default OR empty
                el.value = val || DEFAULTS[key] || '';

                // Save on blur
                el.addEventListener('blur', async () => {
                    await Store.setSetting(key, el.value.trim());
                    Utils.showToast('Ustawienia zapisane');
                });
            }
        }

        // Test Button
        document.getElementById('btn-test-submission').addEventListener('click', () => {
            this.runDiagnostics();
        });
    }

    static async get(key) {
        return await Store.getSetting(key);
    }

    static async getAll() {
        // Defaults
        const DEFAULTS = {
            n8n_photo_url: 'https://jakubdworak.app.n8n.cloud/webhook/mag/photo',
            n8n_data_url: 'https://jakubdworak.app.n8n.cloud/webhook/mag/data'
        };

        return {
            photoUrl: await Store.getSetting('n8n_photo_url') || DEFAULTS.n8n_photo_url,
            dataUrl: await Store.getSetting('n8n_data_url') || DEFAULTS.n8n_data_url,
            apiKey: await Store.getSetting('api_key'),
            userName: await Store.getSetting('user_name')
        };
    }

    static getUser() {
        // Note: This needs to be async or cached. 
        // For app init sync check, we might assume it isn't loaded yet.
        // We'll rely on async calls in logic.
        return null; // Placeholder, logic should use async
    }

    static async runDiagnostics() {
        const out = document.getElementById('test-output');
        out.classList.remove('hidden');
        out.textContent = 'Running diagnostics...\n';

        const settings = await this.getAll();
        out.textContent += `User: ${settings.userName || 'MISSING'}\n`;
        out.textContent += `Photo URL: ${settings.photoUrl ? 'OK' : 'MISSING'}\n`;
        out.textContent += `Data URL: ${settings.dataUrl ? 'OK' : 'MISSING'}\n`;

        if (!settings.photoUrl || !settings.dataUrl) {
            out.textContent += 'ERR: Webhook URLs missing.\n';
            return;
        }

        out.textContent += 'Initiating Test Submission...\n';

        try {
            // Create dummy 1x1 pixel image
            const canvas = document.createElement('canvas');
            canvas.width = 1;
            canvas.height = 1;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = 'red';
            ctx.fillRect(0, 0, 1, 1);

            canvas.toBlob(async (blob) => {
                const Uploader = (await import('./uploader.js')).default;
                const Utils = (await import('./utils.js')).default;

                try {
                    const desc = "TEST SUBMISSION " + new Date().toISOString();
                    const user = settings.userName || "Tester";

                    out.textContent += `Payload: Desc="${desc}", User="${user}"\n`;
                    out.textContent += `Image Blob: ${blob.size} bytes\n`;

                    const id = await Uploader.createPackage(blob, desc, user);
                    out.textContent += `Created Package ID: ${id}\n`;
                    out.textContent += `Check History tab for progress.\n`;
                    Utils.showToast('Test rozpoczęty - sprawdź Historię');
                } catch (err) {
                    out.textContent += `ERR: ${err.message}\n`;
                }
            }, 'image/jpeg');

        } catch (e) {
            out.textContent += `ERR: ${e.message}\n`;
        }
    }
}
