
// js/app.js
import Store from './store.js';
import Settings from './settings.js';
import Uploader from './uploader.js';
import Utils from './utils.js';

// DOM Elements
const els = {
    views: document.querySelectorAll('.view'),
    navItems: document.querySelectorAll('.nav-item'),

    // New Package View
    photoInput: document.getElementById('package-photo'),
    photoPreview: document.getElementById('photo-preview'),
    photoPreviewImg: document.querySelector('#photo-preview img'),
    btnRetake: document.getElementById('btn-retake'),
    descInput: document.getElementById('package-desc'),
    userDisplay: document.getElementById('user-display'),
    btnReset: document.getElementById('btn-reset'),
    btnSubmit: document.getElementById('btn-submit'),

    // History View
    historyList: document.getElementById('history-list'),
    filterAll: document.getElementById('btn-filter-all'),
    filterFailed: document.getElementById('btn-filter-failed'),
};

let currentFilter = 'ALL';

document.addEventListener('DOMContentLoaded', async () => {
    // Init Modules
    await Settings.init();
    await Uploader.init();

    // Bind UI
    initNavigation();
    initNewPackageEvents();
    initHistoryEvents();

    // Subscribe to updates
    Uploader.subscribe(() => renderHistory());

    // Initial Render
    renderHistory();
    updateUserDisplay();

    // Request Notification permission? PWA usually doesn't need explicit unless Push.

    // Service Worker Registration
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('./sw.js')
            .then(reg => console.log('SW Registered'))
            .catch(err => console.error('SW Fail', err));
    }
});

// --- Navigation ---
function initNavigation() {
    els.navItems.forEach(item => {
        item.addEventListener('click', () => {
            const targetId = item.getAttribute('data-target');

            // If going to History, refresh it
            if (targetId === 'view-history') renderHistory();
            // If going to New, update user
            if (targetId === 'view-new') updateUserDisplay();

            navigateTo(targetId);
        });
    });
}

function navigateTo(viewId) {
    els.views.forEach(v => v.classList.remove('active'));
    els.navItems.forEach(n => n.classList.remove('active'));

    document.getElementById(viewId).classList.add('active');
    document.querySelector(`.nav-item[data-target="${viewId}"]`).classList.add('active');
}

async function updateUserDisplay() {
    const user = await Settings.get('user_name');
    els.userDisplay.textContent = user || '— (Ustaw w Ustawieniach)';
}

// --- New Package Actions ---
function initNewPackageEvents() {
    // Photo Preview
    els.photoInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (e) => {
                els.photoPreviewImg.src = e.target.result;
                els.photoPreview.classList.remove('hidden');
                document.querySelector('.photo-input-label').classList.add('hidden');
            };
            reader.readAsDataURL(file);
        }
    });

    // Retake Photo
    els.btnRetake.addEventListener('click', resetPhoto);

    // Reset Form
    els.btnReset.addEventListener('click', () => {
        resetPhoto();
        els.descInput.value = '';
    });

    // Submit
    els.btnSubmit.addEventListener('click', async () => {
        const file = els.photoInput.files[0];
        const desc = els.descInput.value.trim();
        const user = await Settings.get('user_name');

        // Validation
        if (!file) {
            Utils.showToast('Zdjęcie jest wymagane!');
            return;
        }
        if (desc.length < 3) {
            Utils.showToast('Opis musi mieć min. 3 znaki');
            return;
        }
        if (!user) {
            Utils.showToast('Uzupełnij profil w Ustawieniach');
            navigateTo('view-settings');
            return;
        }

        // Lock UI
        els.btnSubmit.disabled = true;
        els.btnSubmit.textContent = 'Przetwarzanie...';

        try {
            await Uploader.createPackage(file, desc, user);

            // Success Logic
            Utils.showToast('Paczka dodana do kolejki');

            // Reset and Navigate
            resetPhoto();
            els.descInput.value = '';
            els.btnSubmit.disabled = false; // Re-enable for next
            els.btnSubmit.textContent = 'Wyślij';

            navigateTo('view-history');
        } catch (e) {
            console.error(e);
            Utils.showToast('Błąd: ' + e.message);
            els.btnSubmit.disabled = false;
            els.btnSubmit.textContent = 'Wyślij';
        }
    });
}

function resetPhoto() {
    els.photoInput.value = '';
    els.photoPreview.classList.add('hidden');
    document.querySelector('.photo-input-label').classList.remove('hidden');
}

// --- History Render ---
function initHistoryEvents() {
    els.filterAll.addEventListener('click', () => {
        currentFilter = 'ALL';
        els.filterAll.classList.add('active');
        els.filterFailed.classList.remove('active');
        renderHistory();
    });

    els.filterFailed.addEventListener('click', () => {
        currentFilter = 'FAILED';
        els.filterFailed.classList.add('active');
        els.filterAll.classList.remove('active');
        renderHistory();
    });
}

async function renderHistory() {
    const packages = await Store.getPackages();
    els.historyList.innerHTML = '';

    const filtered = packages.filter(p => {
        if (currentFilter === 'FAILED') {
            return p.status.includes('FAILED');
        }
        return true;
    });

    if (filtered.length === 0) {
        els.historyList.innerHTML = '<div class="empty-state" style="text-align:center; padding:20px; color:var(--color-text-muted);">Brak wpisów</div>';
        return;
    }

    filtered.forEach(p => {
        const item = document.createElement('div');

        let statusClass = 'status-pending';
        let statusText = p.message || p.status;

        if (p.status === 'DONE') {
            statusClass = 'status-done';
            statusText = 'Zapisano';
        } else if (p.status.includes('FAILED')) {
            statusClass = 'status-failed';
        } else {
            statusClass = 'status-pending';
        }

        item.className = `history-item ${statusClass}`;

        // Thumbnail (placeholder if blob not easy to access, but we can try to create URL)
        // Note: Creating object URL from Blob stored in IDB is possible valid.
        // We will just show a generic icon to avoid memory leaks or complex logic for now, 
        // or a small placeholder.

        item.innerHTML = `
            <div class="history-info">
                <div style="display:flex; justify-content:space-between; align-items:flex-start">
                    <span class="history-id" style="font-family:monospace; font-size:0.75rem; opacity:0.7">${p.source_id.split('-').pop()}</span>
                    <span class="history-time" style="font-size:0.75rem; opacity:0.5">${formatTime(p.created_at)}</span>
                </div>
                <div class="history-desc" style="font-weight:600; margin: 4px 0;">${p.description}</div>
                <div class="history-status" style="display:flex; justify-content:space-between; align-items:center;">
                    <span>${statusText}</span>
                    ${renderActions(p)}
                </div>
            </div>
        `;

        // Bind actions
        const splitLink = p.drive_link ? `<a href="${p.drive_link}" target="_blank" style="color:var(--color-primary); text-decoration:none; margin-left:10px;">Link</a>` : '';
        if (p.status === 'DONE' && p.drive_link) {
            item.querySelector('.history-status').insertAdjacentHTML('beforeend', splitLink);
        }

        const btnRetry = item.querySelector('.btn-retry');
        if (btnRetry) {
            btnRetry.addEventListener('click', (e) => {
                e.stopPropagation();
                Uploader.retryPackage(p.id);
            });
        }

        els.historyList.appendChild(item);
    });
}

function renderActions(pkg) {
    if (pkg.status.includes('FAILED')) {
        return `<button class="btn-retry" style="background:var(--color-primary); color:white; border:none; padding:4px 12px; border-radius:12px; font-size:0.75rem;">Ponów</button>`;
    }
    return '';
}

function formatTime(iso) {
    const d = new Date(iso);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
