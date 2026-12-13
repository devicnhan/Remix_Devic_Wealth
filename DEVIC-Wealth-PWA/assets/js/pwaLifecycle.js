import { showIosInstallGuideModal } from './modals.js';

let deferredPrompt = null;
let waitingWorker = null;

function isIosDevice() {
  const ua = window.navigator.userAgent || '';
  return /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function isStandaloneMode() {
  return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

function updateInstallButtonVisibility() {
  const btn = document.getElementById('pwa-install-btn');
  const label = document.getElementById('pwa-install-label');
  if (!btn) return;
  if (isStandaloneMode()) {
    btn.classList.add('hidden');
    return;
  }
  btn.classList.remove('hidden');
  if (label) label.textContent = isIosDevice() && !deferredPrompt ? 'Cài iPhone' : 'Cài App';
}

export function initStandalonePwaLifecycle(onToast) {
  updateInstallButtonVisibility();

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    updateInstallButtonVisibility();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    updateInstallButtonVisibility();
    onToast && onToast('Đã cài đặt DEVIC Wealth thành ứng dụng độc lập!', 'success');
  });

  document.getElementById('pwa-install-btn')?.addEventListener('click', async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
      updateInstallButtonVisibility();
      return;
    }
    showIosInstallGuideModal();
  });

  document.getElementById('pwa-apply-update-btn')?.addEventListener('click', () => {
    if (waitingWorker) {
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    } else {
      window.location.reload();
    }
  });

  document.getElementById('pwa-dismiss-update-btn')?.addEventListener('click', () => {
    document.getElementById('pwa-update-banner')?.classList.add('hidden');
  });

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./service-worker.js').then((reg) => {
      if (reg.waiting) {
        waitingWorker = reg.waiting;
        document.getElementById('pwa-update-banner')?.classList.remove('hidden');
      }
      reg.addEventListener('updatefound', () => {
        const newWorker = reg.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            waitingWorker = newWorker;
            document.getElementById('pwa-update-banner')?.classList.remove('hidden');
          } else if (newWorker.state === 'activated' && !navigator.serviceWorker.controller) {
            document.getElementById('pwa-offline-ready-pill')?.classList.remove('hidden');
          }
        });
      });
    }).catch((err) => console.info('SW register skipped:', err));

    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });
  }
}
