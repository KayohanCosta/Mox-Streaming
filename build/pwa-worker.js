/* Generated with a content-hashed allowlist by build/pwa.ts. No runtime writes. */
const CACHE = '__MOX_CACHE__';
const STATIC = __MOX_FILES__;
const paths = new Set(STATIC);
const hostname = new URL(self.location.origin).hostname;
// Generated Vercel deployment URLs can be protected by SSO. Never put their
// authenticated responses in an offline cache that survives logout.
const protectedDeployment = hostname.endsWith('.vercel.app') && hostname !== 'mox-streaming.vercel.app';
const isPage = path => /^(?:\/|\/my-list\/?|\/search\/?|\/profiles\/?|\/tv\/?|\/acervo\/?|\/catalog\/?|\/category\/[a-z]+\/?|\/details\/(?:movie|tv)\/\d+\/?|\/source\/[^/]+\/?)$/.test(path);

self.addEventListener('install', event => {
  if (protectedDeployment) {
    // Replace older workers that tried to precache the protected shell anonymously.
    event.waitUntil(self.skipWaiting());
    return;
  }
  // Precache only build output and known public assets, never authenticated requests.
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    try {
      const assets = await Promise.all(STATIC.map(async path => {
        const response = await fetch(new Request(path, { cache: path.startsWith('/assets/') ? 'force-cache' : 'reload', credentials: 'omit' }));
        if (!response.ok || response.redirected) throw new Error(`Cannot cache ${path}`);
        const type = response.headers.get('Content-Type') || '';
        if (!path.endsWith('.html') && type.includes('text/html')) throw new Error(`Invalid static response for ${path}`);
        return [path, response];
      }));
      await Promise.all(assets.map(([path, response]) => cache.put(path, response)));
    } catch (error) { await caches.delete(CACHE); throw error; }
    // Do not interrupt playback or automatically replace a running page.
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('mox-shell-') && (protectedDeployment || key !== CACHE)).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('message', event => {
  if (event.data?.type === 'MOX_UPDATE') event.waitUntil(self.skipWaiting());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || request.headers.has('authorization') || request.headers.has('range')) return;
  const staticAsset = !url.search && paths.has(url.pathname) && !['video', 'audio', '', 'document'].includes(request.destination);
  if (protectedDeployment) {
    // Use the browser's existing same-origin SSO session, with no cache writes
    // and no redirects to the Vercel login service for background assets.
    if (request.mode !== 'navigate' && staticAsset) {
      event.respondWith(fetch(request, { credentials: 'same-origin', cache: 'no-store', redirect: 'error' }));
    }
    return;
  }
  // Navigations always go to the network; if unreachable, show the offline page, not stale app code.
  if (request.mode === 'navigate' && isPage(url.pathname)) {
    event.respondWith(fetch(request, { cache: 'no-store' }).catch(async () => {
      const cache = await caches.open(CACHE);
      return await cache.match('/offline.html') || Response.error();
    }));
    return;
  }
  // Exact build allowlist: no cross-origin, query-string requests, API, manifests de mídia, auth or HLS.
  if (url.search || !paths.has(url.pathname) || request.destination === 'video' || request.destination === 'audio' || request.destination === '') return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return await cache.match(url.pathname) || fetch(request, { credentials: 'same-origin' });
  })());
});
