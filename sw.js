/* BHBCapp offline support: the app's own files are cached so it opens without a connection.
   Each visit fetches fresh copies in the background, so updates arrive on the next open. */
const CACHE = 'bhbcapp-v2';
const FILES = ['./', 'index.html', 'css/style.css', 'js/common.js', 'js/schedule.js', 'js/meeting.js',
  'manifest.webmanifest', 'img/logo-mark.png', 'img/logo-full.png', 'img/icon-192.png', 'img/favicon-64.png',
  'vendor/jspdf.umd.min.js', 'vendor/xlsx.full.min.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // Google, Claude and fonts go straight to the network
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
