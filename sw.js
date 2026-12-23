/* BHBCapp offline support and fast opening: the app's own files are kept on the phone.
   Each open uses the kept copy straight away and fetches the newest in the background for next time.
   A new release changes CACHE below, so phones install it and reload once (see common.js). */
const CACHE = 'bhbcapp-v117';
const FILES = ['./', 'index.html', 'css/style.css', 'css/theme-warm.css', 'css/theme-event.css', 'css/flat.css', 'css/side.css', 'css/look.css', 'js/config.js', 'js/common.js', 'js/sync.js', 'js/mypic.js', 'js/schedule.js', 'js/meeting.js', 'js/push.js', 'js/prayer.js', 'js/finance.js', 'js/survey.js', 'js/occasion.js', 'js/calendar.js', 'js/home.js', 'js/find.js', 'js/admin.js', 'js/photos.js', 'js/notes.js', 'js/likes.js', 'js/post.js', 'js/comments.js', 'js/announce.js', 'js/pastor.js', 'js/sunday.js', 'js/print.js', 'js/tools.js', 'js/songfile.js',
  'manifest.webmanifest', 'img/logo-mark.png', 'img/logo-full.png', 'img/icon-192.png', 'img/favicon-64.png', 'img/wave-cover.svg', 'img/wave-w.svg', 'img/wave-s.svg', 'img/wave-t.svg', 'img/wave-u.svg', 'img/wave-p.svg',
  'vendor/jspdf.umd.min.js', 'vendor/jszip.min.js', 'vendor/fonts/roboto-mono-regular.ttf', 'vendor/fonts/roboto-mono-bold.ttf', 'vendor/xlsx.full.min.js', 'vendor/fonts/figtree-latin.woff2', 'vendor/fonts/figtree-latin-ext.woff2', 'vendor/fonts/fraunces-latin.woff2', 'vendor/fonts/inter-latin.woff2', 'vendor/fonts/lora-italic.woff2', 'vendor/fonts/playfair-italic.woff2', 'vendor/fonts/caveat.woff2', 'vendor/fonts/dancing-script.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k.startsWith('bhbcapp-')).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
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

/* Phone notices. The push carries nothing: the notice asks the spreadsheet's script what is new for the person
   logged in on this phone, and falls back to a plain notice if the script can't be reached in time. */
self.addEventListener('push', e => {
  e.waitUntil((async () => {
    let body = 'Something new in BHBC Portal. Tap to see it.', n = 0;
    try {
      const c = await caches.open('bhbc-auth'), hit = await c.match('auth'), a = hit && await hit.json();
      if (a && a.api && a.token) {
        const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
        const r = await fetch(a.api, { method: 'POST', body: JSON.stringify({ action: 'notes', token: a.token }), signal: ctl.signal });
        clearTimeout(t);
        const j = await r.json();
        if (j.ok && j.n) { body = j.text; n = j.all || j.n; }
      }
    } catch (err) { /* plain notice */ }
    try { if (n && self.navigator.setAppBadge) await self.navigator.setAppBadge(n); } catch (err) { /* no badges here */ }
    await self.registration.showNotification('BHBC Portal', { body, icon: 'img/icon-192.png', badge: 'img/badge-96.png', tag: 'bhbc-new', renotify: true, data: { url: './#notes' } });
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './#notes', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    const c = cs.find(x => x.url.startsWith(self.registration.scope));
    if (c) { if (c.navigate) c.navigate(url).catch(() => {}); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
