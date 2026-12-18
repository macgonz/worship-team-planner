/* BHBCapp offline support and fast opening: the app's own files are kept on the phone.
   Each open uses the kept copy straight away and fetches the newest in the background for next time.
   A new release changes CACHE below, so phones install it and reload once (see common.js). */
const CACHE = 'bhbcapp-v35';
const FILES = ['./', 'index.html', 'css/style.css', 'js/config.js', 'js/common.js', 'js/sync.js', 'js/schedule.js', 'js/meeting.js', 'js/prayer.js', 'js/finance.js', 'js/survey.js', 'js/calendar.js', 'js/home.js', 'js/admin.js',
  'manifest.webmanifest', 'img/logo-mark.png', 'img/logo-full.png', 'img/icon-192.png', 'img/favicon-64.png',
  'vendor/jspdf.umd.min.js', 'vendor/xlsx.full.min.js', 'vendor/fonts/figtree-latin.woff2', 'vendor/fonts/figtree-latin-ext.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // Google, Claude and fonts go straight to the network
  // The kept copy first, refreshed in the background; the network when nothing is kept yet.
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true }).then(hit => {
    const net = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
    return net;
  })));
});
