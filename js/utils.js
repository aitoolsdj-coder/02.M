// js/utils.js

export default class Utils {
    /**
     * Generates a unique Source ID per requirements.
     * Format: MAG-<YYYYMMDD>-<HHmmss>-<random6>
     */
    static generateSourceId() {
        const now = new Date();
        const yyyy = now.getFullYear();
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        const dd = String(now.getDate()).padStart(2, '0');
        const h = String(now.getHours()).padStart(2, '0');
        const m = String(now.getMinutes()).padStart(2, '0');
        const s = String(now.getSeconds()).padStart(2, '0');

        const random = Math.random().toString(36).substring(2, 8).toUpperCase();

        return `MAG-${yyyy}${mm}${dd}-${h}${m}${s}-${random}`;
    }

    /**
     * Compresses an image file (File/Blob) to JPEG, max 1600px edge.
     * @param {File} file 
     * @returns {Promise<Blob>}
     */
    static async compressImage(file) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            const reader = new FileReader();

            reader.onload = (e) => {
                img.src = e.target.result;
            };

            reader.onerror = reject;

            img.onload = () => {
                const canvas = document.createElement('canvas');
                let width = img.width;
                let height = img.height;
                const maxEdge = 1600;

                // Resize logic
                if (width > height) {
                    if (width > maxEdge) {
                        height *= maxEdge / width;
                        width = maxEdge;
                    }
                } else {
                    if (height > maxEdge) {
                        width *= maxEdge / height;
                        height = maxEdge;
                    }
                }

                canvas.width = width;
                canvas.height = height;

                const ctx = canvas.getContext('2d');
                ctx.fillStyle = 'white'; // Prevent transparent background turning black for PNGs
                ctx.fillRect(0, 0, width, height);
                ctx.drawImage(img, 0, 0, width, height);

                canvas.toBlob((blob) => {
                    resolve(blob);
                }, 'image/jpeg', 0.75); // Quality 0.75
            };

            reader.readAsDataURL(file);
        });
    }

    /**
     * Show a toast message.
     */
    static showToast(message, duration = 3000) {
        const toast = document.getElementById('toast');
        if (!toast) return;
        toast.textContent = message;
        toast.classList.remove('hidden');
        toast.classList.add('visible');

        setTimeout(() => {
            toast.classList.remove('visible');
            setTimeout(() => toast.classList.add('hidden'), 300);
        }, duration);
    }
}
