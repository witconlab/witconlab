// Admin app service worker: app-shell cache + Firebase background push display.
const CACHE = 'strawberry-admin-v11';
const SHELL = ['./', './index.html', './admin.css', './admin.js', './api.js', './ui.js', './admin-util.js', './firebase-config.js',
  './screens/dash.js', './screens/orders.js', './screens/stock.js', './screens/stats.js', './screens/harvest.js', './screens/photos.js',
  './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', '../css/order.css', '../js/config.js', '../js/order-util.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// Static: cache-first, refreshed in the background. API (POST / script.google.com) always goes to the network.
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const net = () => fetch(e.request).then((r) => { if (r.ok) caches.open(CACHE).then((c) => c.put(e.request, r.clone())); return r; });
  // firebase-config.js / config.js are network-first so filling in real values takes effect on the next load
  if (/\/(firebase-config|config)\.js$/.test(u.pathname)) return e.respondWith(net().catch(() => caches.match(e.request)));
  e.respondWith(caches.match(e.request).then((hit) => {
    if (!hit) return net();
    net().catch(() => {});
    return hit;
  }));
});

// Push: only when the page registered us with a real firebase config (?cfg=…). Placeholder -> nothing happens.
try {
  const cfg = JSON.parse(new URL(self.location).searchParams.get('cfg') || 'null');
  if (cfg) {
    importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js', 'https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');
    firebase.initializeApp(cfg);
    // Messages with a `notification` payload are shown by the browser itself; show data-only ones here.
    firebase.messaging().onBackgroundMessage((p) => {
      if (p.notification) return;
      const d = p.data || {};
      return self.registration.showNotification(d.title || '딸기 주문', { body: d.body || '', icon: './icons/icon-192.png' });
    });
  }
} catch (err) { /* push stays off */ }

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    const c = cs.find((x) => x.url.startsWith(self.registration.scope));
    return c ? c.focus() : self.clients.openWindow('./');
  }));
});
