/* ODAY OS PWA worker.
 * Caches public UI assets only. Never stores API, auth, or financial responses.
 * Navigation always goes to the network so Vercel deploys replace the shell.
 */
const CACHE_NAME = 'oday-os-ui-__ODAY_SW_CACHE__';
const OFFLINE_URL = '/offline/index.html';
const AUTH_HEADERS = ['authorization', 'x-api-token', 'cookie'];

function hasAuthHeader(request) {
  return AUTH_HEADERS.some((name) => request.headers.get(name) || request.headers.get(name.toUpperCase()));
}

function isSensitive(request, url) {
  const method = request.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') return true;
  if (url.origin !== self.location.origin) return true;
  if (hasAuthHeader(request)) return true;
  if (request.mode === 'navigate' || request.destination === 'document') return true;
  const path = url.pathname || '/';
  if (path.startsWith('/api/')) return true;
  if (path === '/ui-deploy.json' || path === '/sw.js' || path === '/manifest.webmanifest') return true;
  if (path.toLowerCase().includes('releases')) return true;
  return false;
}

function isStaticAsset(url) {
  const path = url.pathname || '';
  if (path.startsWith('/assets/')) return true;
  if (path.startsWith('/icons/')) return true;
  return /^\/(apple-touch-icon.*|favicon\.png|oday-logo\.png)$/.test(path);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        await cache.addAll([OFFLINE_URL]);
      } catch {
        /* offline page is best-effort */
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith('oday-os-ui-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.mode === 'navigate' || request.destination === 'document') {
    event.respondWith(
      (async () => {
        try {
          return await fetch(request, { cache: 'no-store' });
        } catch {
          const cache = await caches.open(CACHE_NAME);
          const offline = await cache.match(OFFLINE_URL);
          return offline || Response.error();
        }
      })(),
    );
    return;
  }

  if (isSensitive(request, url) || !isStaticAsset(url)) {
    return;
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      try {
        const fresh = await fetch(request);
        if (fresh && fresh.ok) {
          await cache.put(request, fresh.clone());
        }
        return fresh;
      } catch {
        if (cached) return cached;
        throw new Error('asset_unavailable');
      }
    })(),
  );
});
