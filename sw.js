// Network first (always fresh when online), cache as offline fallback.
const CACHE = 'good-calendar-v8';
const ASSETS = [
  './',
  'index.html',
  'css/app.css',
  'js/boot.js',
  'js/app.js',
  'js/version.js',
  'js/timepicker.js',
  'js/sync.js',
  'js/astro.js',
  'js/shared.js',
  'js/notify.js',
  'js/dates.js',
  'js/rules.js',
  'js/store.js',
  'js/vendor/qrcode.js',
  'pwa.json',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/maskable-512.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.searchParams.has('check')) return; // update checks go straight to the network, never cached
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(req, { cache: 'no-cache' });
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch (err) {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === 'navigate') {
        const shell = await cache.match('index.html');
        if (shell) return shell;
      }
      throw err;
    }
  })());
});

// A tapped notification: open the calendar on that day (focus an open window if there is one).
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const day = e.notification.data && e.notification.data.day;
  e.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const win = list.find((w) => w.url.startsWith(self.registration.scope));
    if (win) {
      if (day) win.postMessage({ gc: 'open-day', day });
      return win.focus();
    }
    return self.clients.openWindow(day ? `./#day=${day}` : './');
  })());
});
