/* Yingxu PWA Service Worker — strict tiered caching, zero API cache, safe updates. */
const SW_APP_VERSION = '1.6.10';
const SW_BUILD_TOKEN = '__YINGXU_SW_BUILD__';
const SW_VERSION = SW_BUILD_TOKEN.includes('YINGXU_SW_BUILD') ? SW_APP_VERSION : SW_BUILD_TOKEN;

const CACHE_PREFIX = 'yingxu-sw-';
const SHELL_CACHE = `${CACHE_PREFIX}shell-${SW_VERSION}`;
const ASSET_CACHE = `${CACHE_PREFIX}assets-${SW_VERSION}`;
const BRAND_CACHE = `${CACHE_PREFIX}brand-${SW_VERSION}`;
const ACTIVE_CACHES = new Set([SHELL_CACHE, ASSET_CACHE, BRAND_CACHE]);

const PRECACHE_BRAND_URLS = [
  '/yingxu-logo.svg',
  '/apple-touch-icon.png',
  '/site.webmanifest',
];

function isBrandAsset(pathname) {
  return (
    pathname === '/yingxu-logo.svg' ||
    pathname === '/apple-touch-icon.png' ||
    pathname === '/site.webmanifest' ||
    pathname.startsWith('/icons/')
  );
}

function isNeverCachedPath(pathname) {
  return (
    pathname === '/api' ||
    pathname.startsWith('/api/') ||
    pathname === '/play115' ||
    pathname.startsWith('/play115/') ||
    pathname === '/sw.js'
  );
}

function isHtmlResponse(response) {
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  return contentType.includes('text/html');
}

function isCacheableStaticResponse(response, allowHtml = false) {
  if (!response || response.status !== 200 || response.type !== 'basic') {
    return false;
  }
  if (!allowHtml && isHtmlResponse(response)) {
    return false;
  }
  return true;
}

async function safeCachePut(cacheName, key, response) {
  try {
    const cache = await caches.open(cacheName);
    await cache.put(key, response);
  } catch {
    /* Ignore storage quota or private-mode CacheStorage failures. */
  }
}

function renderOfflinePage() {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <meta name="theme-color" content="#EEF2F7">
  <meta name="color-scheme" content="light dark">
  <title>暂未连接到映序</title>
  <script>
    (() => {
      let theme = 'light';
      try { theme = localStorage.getItem('yingxu-theme') || 'light'; } catch {}
      const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#090B11' : '#EEF2F7');
    })();
  </script>
  <style>
    :root {
      --bg: #EEF2F7;
      --ink: #11141B;
      --muted: rgba(24, 30, 44, 0.68);
      --card: rgba(255, 255, 255, 0.72);
      --border: rgba(255, 255, 255, 0.86);
      --border-outer: rgba(15, 23, 42, 0.08);
      --shadow: 0 22px 54px -14px rgba(15, 23, 42, 0.14), 0 4px 16px -4px rgba(15, 23, 42, 0.06);
      --specular: inset 0 1.5px 1px rgba(255, 255, 255, 0.95), inset 0 -1px 1px rgba(15, 23, 42, 0.04);
      --pill-bg: rgba(0, 122, 255, 0.11);
      --pill-ink: #0062CC;
      --pill-border: rgba(0, 122, 255, 0.22);
      --btn-bg: #007AFF;
      --btn-hover: #0066D6;
      --orb-1: rgba(96, 165, 250, 0.26);
      --orb-2: rgba(167, 139, 250, 0.22);
      --orb-3: rgba(56, 189, 248, 0.18);
    }
    :root[data-theme="dark"] {
      --bg: #090B11;
      --ink: #F5F7FA;
      --muted: rgba(235, 240, 250, 0.70);
      --card: rgba(28, 33, 46, 0.68);
      --border: rgba(255, 255, 255, 0.16);
      --border-outer: rgba(0, 0, 0, 0.46);
      --shadow: 0 26px 64px -16px rgba(0, 0, 0, 0.68), 0 6px 20px -4px rgba(0, 0, 0, 0.42);
      --specular: inset 0 1px 0.8px rgba(255, 255, 255, 0.22), inset 0 -1px 1px rgba(0, 0, 0, 0.28);
      --pill-bg: rgba(10, 132, 255, 0.16);
      --pill-ink: #7CC0FF;
      --pill-border: rgba(10, 132, 255, 0.30);
      --btn-bg: #0A84FF;
      --btn-hover: #3399FF;
      --orb-1: rgba(10, 132, 255, 0.24);
      --orb-2: rgba(139, 92, 246, 0.22);
      --orb-3: rgba(56, 189, 248, 0.16);
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      min-height: 100%;
      background: var(--bg);
      color: var(--ink);
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "SF Pro Display", "SF Pro Text", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    body {
      min-height: 100dvh;
      display: grid;
      place-items: center;
      padding: calc(env(safe-area-inset-top, 0px) + 24px) 20px calc(env(safe-area-inset-bottom, 0px) + 24px);
      background:
        radial-gradient(circle at 16% 18%, var(--orb-1), transparent 44%),
        radial-gradient(circle at 84% 22%, var(--orb-2), transparent 42%),
        radial-gradient(circle at 52% 88%, var(--orb-3), transparent 46%),
        var(--bg);
    }
    .card {
      width: min(400px, 100%);
      padding: 34px 28px 30px;
      border-radius: 28px;
      background: var(--card);
      border: 1px solid var(--border);
      outline: 1px solid var(--border-outer);
      box-shadow: var(--shadow), var(--specular);
      backdrop-filter: blur(28px) saturate(1.5);
      -webkit-backdrop-filter: blur(28px) saturate(1.5);
      text-align: center;
    }
    .logo {
      width: 68px;
      height: 68px;
      margin: 0 auto 18px;
      border-radius: 18px;
      box-shadow: 0 12px 28px -10px rgba(15, 23, 42, 0.22);
      overflow: hidden;
    }
    .logo svg { width: 100%; height: 100%; display: block; }
    .pill {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 5px 12px;
      border-radius: 999px;
      background: var(--pill-bg);
      border: 1px solid var(--pill-border);
      color: var(--pill-ink);
      font-size: 12px;
      font-weight: 600;
      margin-bottom: 14px;
    }
    .dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: currentColor;
      opacity: 0.9;
    }
    h1 {
      margin: 0 0 10px;
      font-size: 22px;
      font-weight: 700;
      letter-spacing: -0.02em;
    }
    p {
      margin: 0 0 24px;
      font-size: 14px;
      line-height: 1.7;
      color: var(--muted);
    }
    button {
      width: 100%;
      min-height: 46px;
      border: 0;
      border-radius: 16px;
      background: var(--btn-bg);
      color: #FFFFFF;
      font: inherit;
      font-size: 15px;
      font-weight: 600;
      cursor: pointer;
      box-shadow: 0 10px 24px -10px rgba(0, 122, 255, 0.65);
      transition: transform 0.16s ease, background 0.16s ease;
    }
    button:hover { background: var(--btn-hover); }
    button:active { transform: scale(0.985); }
    .hint {
      margin: 14px 0 0;
      font-size: 12px;
      color: var(--muted);
      opacity: 0.85;
    }
  </style>
</head>
<body>
  <main class="card" role="main" data-yingxu-offline="true">
    <div class="logo" aria-hidden="true">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" fill="none">
        <defs>
          <linearGradient id="c-bg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#FFFFFF"/>
            <stop offset="100%" stop-color="#EFF4FA"/>
          </linearGradient>
          <linearGradient id="c-bar-1" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#0F172A"/>
            <stop offset="100%" stop-color="#1E293B"/>
          </linearGradient>
          <linearGradient id="c-bar-2" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#0EA5E9"/>
            <stop offset="100%" stop-color="#2563EB"/>
          </linearGradient>
          <linearGradient id="c-bar-3" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#38BDF8"/>
            <stop offset="100%" stop-color="#0284C7"/>
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="116" height="116" rx="27" fill="url(#c-bg)"/>
        <rect x="3" y="3" width="114" height="114" rx="26" fill="none" stroke="#CBD5E1" stroke-opacity="0.7" stroke-width="1.5"/>
        <rect x="44" y="23" width="32" height="5.5" rx="2.75" fill="#94A3B8" opacity="0.45"/>
        <path d="M62.5 57.5 L87.5 32.5 C90.2 29.8 94.6 31.7 94.6 35.5 V49.5 C94.6 51.6 93.8 53.6 92.3 55.1 L66.5 80.9 C63.8 83.6 59.4 81.7 59.4 77.9 V64 C59.4 61.5 60.5 59.2 62.5 57.5 Z" fill="url(#c-bar-2)"/>
        <path d="M51 62 H69 V91.5 C69 94.5 66.5 97 63.5 97 H56.5 C53.5 97 51 94.5 51 91.5 Z" fill="url(#c-bar-3)" opacity="0.92"/>
        <path d="M25.4 35.5 C25.4 31.7 29.8 29.8 32.5 32.5 L66.2 66.2 C68 68 69 70.4 69 73 V84.5 C69 87.5 65.4 89 63.2 86.9 L27.7 51.4 C26.2 49.9 25.4 47.9 25.4 45.8 Z" fill="url(#c-bar-1)"/>
        <circle cx="60" cy="66" r="3.2" fill="#FFFFFF"/>
      </svg>
    </div>
    <div class="pill" role="status"><span class="dot" aria-hidden="true"></span><span>离线状态 · 等待恢复</span></div>
    <h1>暂未连接到映序</h1>
    <p>当前网络不可用，或映序服务正在重启中。请检查 Wi-Fi / 蜂窝网络后重试。</p>
    <button type="button" id="retry-btn">重新连接</button>
    <p class="hint">网络恢复后将自动刷新进入映序</p>
  </main>
  <script>
    document.getElementById('retry-btn')?.addEventListener('click', () => window.location.reload());
    window.addEventListener('online', () => window.location.reload());
  </script>
</body>
</html>`;
}

function createOfflineResponse() {
  return new Response(renderOfflinePage(), {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

async function handleDocumentRequest(request) {
  try {
    const networkResponse = await fetch(request);
    if (isCacheableStaticResponse(networkResponse, true) && isHtmlResponse(networkResponse)) {
      await safeCachePut(SHELL_CACHE, '/index.html', networkResponse.clone());
    }
    return networkResponse;
  } catch {
    return createOfflineResponse();
  }
}

async function handleAssetRequest(request) {
  try {
    const cache = await caches.open(ASSET_CACHE);
    const cached = await cache.match(request);
    if (cached) {
      return cached;
    }
  } catch {
    /* Fall through to network if CacheStorage is unavailable. */
  }
  const networkResponse = await fetch(request);
  if (isCacheableStaticResponse(networkResponse)) {
    await safeCachePut(ASSET_CACHE, request, networkResponse.clone());
  }
  return networkResponse;
}

async function handleBrandRequest(request, event) {
  let cached = null;
  try {
    const cache = await caches.open(BRAND_CACHE);
    cached = (await cache.match(request)) || (await cache.match(request, { ignoreSearch: true }));
  } catch {
    cached = null;
  }

  const networkPromise = fetch(request)
    .then(async (response) => {
      if (isCacheableStaticResponse(response)) {
        await safeCachePut(BRAND_CACHE, request, response.clone());
      }
      return response;
    })
    .catch(() => null);

  if (cached) {
    event.waitUntil(networkPromise);
    return cached;
  }

  const fresh = await networkPromise;
  if (fresh) {
    return fresh;
  }
  return new Response('', { status: 503, statusText: 'Offline' });
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(BRAND_CACHE);
      await Promise.allSettled(
        PRECACHE_BRAND_URLS.map(async (url) => {
          const response = await fetch(url, { cache: 'no-cache' });
          if (isCacheableStaticResponse(response)) {
            await cache.put(url, response);
          }
        }),
      );
    } catch {
      /* Precache is best-effort and must never block installation. */
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith('yingxu-') && !ACTIVE_CACHES.has(key))
          .map((key) => caches.delete(key)),
      );
    } catch {
      /* Ignore CacheStorage cleanup errors in restricted contexts. */
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (url.origin !== self.location.origin) return;

  const { pathname } = url;
  if (isNeverCachedPath(pathname)) return;

  const accept = request.headers.get('accept') || '';
  if (accept.includes('text/event-stream') || request.headers.has('range')) return;

  if (
    request.mode === 'navigate' ||
    request.destination === 'document' ||
    pathname === '/' ||
    pathname === '/index.html'
  ) {
    event.respondWith(handleDocumentRequest(request));
    return;
  }

  if (pathname.startsWith('/assets/')) {
    event.respondWith(handleAssetRequest(request));
    return;
  }

  if (isBrandAsset(pathname)) {
    event.respondWith(handleBrandRequest(request, event));
  }
});
