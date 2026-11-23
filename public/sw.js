/**
 * 观风集 service worker：静态资源 cache-first，页面 network-first。
 * 页面始终优先取网络，只有离线时才回退缓存，避免旧页面赖着不更新。
 */
// 替换背景图 / 图标但文件名不变时，必须同时升 VERSION，否则老用户会一直看到旧缓存。
const VERSION = 'v6';
const STATIC_CACHE = `gfj-static-${VERSION}`;
const PAGE_CACHE = `gfj-pages-${VERSION}`;
const STATIC_PREFIXES = ['/_astro/', '/prosody/', '/fonts/', '/backgrounds/', '/icons/', '/favicon', '/manifest.webmanifest', '/vendor/'];

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith('gfj-') && k !== STATIC_CACHE && k !== PAGE_CACHE)
          .map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(req);
          if (fresh.ok) {
            const cache = await caches.open(PAGE_CACHE);
            cache.put(req, fresh.clone());
          }
          return fresh;
        } catch {
          const cached = await caches.match(req);
          if (cached) return cached;
          // 离线打开没去过的页：先回书斋（纯文字），没有再回首页
          const root = (await caches.match('/library.html')) || (await caches.match('/'));
          if (root) return root;
          return new Response('离线时暂时打不开这一页。联网后刷新即可。', {
            status: 503,
            headers: { 'content-type': 'text/plain;charset=utf-8' },
          });
        }
      })(),
    );
    return;
  }

  if (STATIC_PREFIXES.some((p) => url.pathname.startsWith(p))) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(req);
        if (cached) return cached;
        const fresh = await fetch(req);
        if (fresh.ok) {
          const cache = await caches.open(STATIC_CACHE);
          cache.put(req, fresh.clone());
        }
        return fresh;
      })(),
    );
  }
});
