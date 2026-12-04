const scope = new URL(self.registration.scope);
const cachePrefix = 'multibagger-shell-' + encodeURIComponent(scope.pathname) + '-';
const cacheName = cachePrefix + 'v34';
const staticAssets = ['icon.svg', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest', 'watchlist-blue-chart.png'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    const response = await fetch(scope, { cache: 'reload' });
    if (!response.ok) throw new Error('App shell unavailable');
    const html = await response.clone().text();
    const bundledAssets = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
      .map(match => new URL(match[1], scope))
      .filter(url => url.origin === scope.origin && url.pathname.startsWith(scope.pathname + 'assets/'));
    await cache.addAll([...bundledAssets, ...staticAssets.map(asset => new URL(asset, scope))].map(url => url.href));
    await cache.put(scope.href, response);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if ((key.startsWith(cachePrefix) && key !== cacheName) ||
          (scope.pathname === '/' && key === 'multibagger-shell-v1')) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== scope.origin ||
      !url.pathname.startsWith(scope.pathname)) return;
  const assetPath = url.pathname.slice(scope.pathname.length);
  if (assetPath.startsWith('api/')) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(async () => {
      const cache = await caches.open(cacheName);
      return await cache.match(scope.href) || Response.error();
    }));
  } else if (assetPath.startsWith('assets/') || staticAssets.includes(assetPath)) {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      return await cache.match(event.request) || fetch(event.request);
    })());
  }
});
