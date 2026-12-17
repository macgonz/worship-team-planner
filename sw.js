/* BHBCapp offline support: the app's own files are cached so it opens without a connection.
   Online, every open loads the newest files; the saved copies are used only when offline. */
const CACHE = 'bhbcapp-v15';
const FILES = ['./', 'index.html', 'css/style.css', 'js/config.js', 'js/common.js', 'js/sync.js', 'js/schedule.js', 'js/meeting.js', 'js/prayer.js', 'js/finance.js', 'js/survey.js', 'js/calendar.js', 'js/home.js',
  'manifest.webmanifest', 'img/logo-mark.png', 'img/logo-full.png', 'img/icon-192.png', 'img/favicon-64.png',
  'vendor/jspdf.umd.min.js', 'vendor/xlsx.full.min.js', 'vendor/fonts/figtree-latin.woff2', 'vendor/fonts/figtree-latin-ext.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // Google, Claude and fonts go straight to the network
  // Network first, so every open gets the newest version; the saved copy is used only when offline.
  e.respondWith(caches.open(CACHE).then(c => fetch(e.request, { cache: 'no-cache' })
    .then(r => { if (r.ok) c.put(e.request, r.clone()); return r; })
    .catch(() => c.match(e.request, { ignoreSearch: true }))));
});
