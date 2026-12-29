/* Visualize service worker (Prompt 15): web push, notification deep links,
 * and an offline shell for the admin.
 *
 * Caches (all versioned; anything not in VERSION is deleted on activate):
 *   shell-v*   the navigation shell (index.html), the hashed /assets, /fonts,
 *              the icons, the brand files and the manifest: cache first, filled as they load
 *              (the precache is tiny on purpose; the worker registers after
 *              first paint and never competes with the app's own requests)
 *   api-v*     the last successful GET of call-leads, projects, orders,
 *              concept-packs, and settings: network first, cache when the
 *              network fails, so the admin opens and reads offline
 * Writes are never cached or replayed (the app refuses them offline).
 * /api/caller/ (Billy's Call Room) is network only: never cached, never served from a cache.
 */
const VERSION = 'v3.1.0'; // bumped for Brand v3: installs fetch the new icons
const SHELL = `shell-${VERSION}`;
const API = `api-${VERSION}`;
const PRECACHE = ['/', '/manifest.webmanifest', '/brand/svg/visualize-icon-reversed.svg', '/brand/svg/visualize-wordmark-reversed.svg', '/icon-192.png', '/badge-96.png']; // the rest of the shell, the fonts, and the chunks fill in as the app requests them
const API_CACHED = ['/api/admin/call-leads', '/api/admin/projects', '/api/admin/orders', '/api/admin/concept-packs', '/api/admin/settings'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE).catch(() => {})).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== API).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const isShellAsset = (url) => url.pathname.startsWith('/assets/') || url.pathname.startsWith('/fonts/') || url.pathname.startsWith('/brand/') || /^\/(icon-\d+|icon-512-maskable|apple-touch-icon|badge-96)\.png$/.test(url.pathname) || url.pathname === '/manifest.webmanifest';
const isCachedApi = (url) => API_CACHED.some((p) => url.pathname === p) && !url.searchParams.has('deleted');

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // The Call Room (Billy's side): network only. A caller response is never read from a cache and never written to one, whatever the lists above say.
  if (url.pathname.startsWith('/api/caller/')) return;
  // A fresh fetch (the refetch after a send, x-vz-fresh) goes straight to the network and is never stored.
  if (req.headers.get('x-vz-fresh') === '1' || req.cache === 'no-store') return;
  if (req.mode === 'navigate') {
    // Network first for the document; the cached shell when offline.
    event.respondWith(fetch(req).then((res) => { const copy = res.clone(); caches.open(SHELL).then((c) => c.put('/', copy)); return res; }).catch(() => caches.match('/')));
    return;
  }
  if (isShellAsset(url)) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(SHELL).then((c) => c.put(req, copy)); } return res; })));
    return;
  }
  if (isCachedApi(url)) {
    event.respondWith(fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(API).then((c) => c.put(req, copy)); } return res; }).catch(() => caches.match(req).then((hit) => hit || new Response(JSON.stringify({ error: 'offline', items: [] }), { status: 503, headers: { 'Content-Type': 'application/json' } }))));
  }
});

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { /* non JSON push */ }
  event.waitUntil(
    self.registration.showNotification(data.title || 'New submission', {
      body: data.body || 'Open the admin panel to view it.',
      icon: '/icon-192.png',
      badge: '/badge-96.png',
      data: { url: data.url || '/' },
      ...(data.tag ? { tag: String(data.tag), renotify: true } : {}), // a repeat of the same thing replaces the banner on the lock screen
    })
  );
});

/* The browser replaced or dropped this device's push subscription (the push service rotated it): make a new one and tell the server,
 * so reminders do not go quiet until someone opens Settings. The admin cookie goes along with the request. If anything here fails
 * the app subscribes again on its next open (src/lib/usePushSync.js). */
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil((async () => {
    try {
      const old = event.oldSubscription;
      let sub = event.newSubscription || null;
      if (!sub) {
        let options = old && old.options ? { userVisibleOnly: true, applicationServerKey: old.options.applicationServerKey } : null;
        if (!options || !options.applicationServerKey) {
          const key = (await (await fetch('/api/push-key')).json()).key;
          if (!key) return;
          options = { userVisibleOnly: true, applicationServerKey: key };
        }
        sub = await self.registration.pushManager.subscribe(options);
      }
      await fetch('/api/admin/push-subscribe', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscription: sub.toJSON() }) });
    } catch { /* the app subscribes again on its next open */ }
  })());
});

/* The client app's Home opened from a push says so in its address: the welcome is for Home opened by hand, never a tap on a message.
   Every other page of it, and every other host, is opened as it is. */
function fromPush(url) {
  try { const u = new URL(url, self.location.origin); if (/^app\./.test(u.hostname) && u.pathname === '/' && !u.search) { u.searchParams.set('from', 'push'); return u.href; } } catch { /* opened as it is */ }
  return url;
}
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = fromPush(event.notification.data?.url || '/');
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (!('focus' in w)) continue;
      /* Awaited, so a window that cannot be driven (a page of another origin, one that is closing) is skipped instead of eating the tap. */
      try { if ('navigate' in w) await w.navigate(url); await w.focus(); return; } catch { /* try the next window */ }
    }
    try { await self.clients.openWindow(url); } catch { /* nothing more can be done from here */ }
  })());
});
