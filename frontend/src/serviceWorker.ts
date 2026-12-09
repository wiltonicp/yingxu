/// <reference types="vite/client" />

const CHUNK_RELOAD_KEY = 'yingxu-sw-chunk-reload-at';
const CHUNK_RELOAD_COOLDOWN_MS = 30_000;
const UPDATE_CHECK_INTERVAL_MS = 10 * 60 * 1000;

let initialized = false;

function canUseServiceWorker(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    window.isSecureContext
  );
}

async function cleanupDevServiceWorkers(): Promise<void> {
  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    let unregistered = false;
    await Promise.all(
      registrations.map(async (registration) => {
        const scriptUrl =
          registration.active?.scriptURL ||
          registration.waiting?.scriptURL ||
          registration.installing?.scriptURL ||
          '';
        if (!scriptUrl || scriptUrl.endsWith('/sw.js')) {
          const ok = await registration.unregister();
          if (ok) unregistered = true;
        }
      }),
    );
    if (unregistered && 'caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith('yingxu-sw-'))
          .map((key) => window.caches.delete(key)),
      );
    }
  } catch {
    /* Never interfere with local dev HMR if SW APIs are unavailable. */
  }
}

function attachChunkPreloadRecovery(): void {
  window.addEventListener('vite:preloadError', (event) => {
    try {
      const now = Date.now();
      const previous = Number(window.sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0');
      if (Number.isFinite(previous) && now - previous < CHUNK_RELOAD_COOLDOWN_MS) {
        return;
      }
      window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(now));
      event.preventDefault();
      window.location.reload();
    } catch {
      /* Avoid reload loops if sessionStorage is blocked. */
    }
  });
}

async function registerProductionServiceWorker(): Promise<void> {
  const hadController = Boolean(navigator.serviceWorker.controller);
  try {
    const registration = await navigator.serviceWorker.register('/sw.js', {
      scope: '/',
      updateViaCache: 'none',
    });

    registration.addEventListener('updatefound', () => {
      const installing = registration.installing;
      if (!installing) return;
      installing.addEventListener('statechange', () => {
        if (installing.state === 'activated' && hadController) {
          window.dispatchEvent(new CustomEvent('yingxu-sw-updated'));
        }
      });
    });

    let lastCheckedAt = Date.now();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastCheckedAt < UPDATE_CHECK_INTERVAL_MS) return;
      lastCheckedAt = now;
      registration.update().catch(() => {
        /* Silent background update check failure when offline. */
      });
    });
  } catch {
    /* Graceful no-op when SW registration is blocked by browser privacy policy. */
  }
}

export function initServiceWorker(): void {
  if (initialized || !canUseServiceWorker()) return;
  initialized = true;

  if (!import.meta.env.PROD) {
    void cleanupDevServiceWorkers();
    return;
  }

  attachChunkPreloadRecovery();

  const start = () => {
    void registerProductionServiceWorker();
  };

  if (document.readyState === 'complete') {
    start();
  } else {
    window.addEventListener('load', start, { once: true });
  }
}
