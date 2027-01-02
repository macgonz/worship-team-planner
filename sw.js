/* BHBCapp offline support and fast opening: the app's own files are kept on the phone.
   Each open uses the kept copy straight away and fetches the newest in the background for next time.
   A new release changes CACHE below, so phones install it and reload once (see common.js). */
const CACHE = 'bhbcapp-v174';
const FILES = ['./', 'index.html', 'css/style.css', 'css/theme-warm.css', 'css/theme-event.css', 'css/flat.css', 'css/side.css', 'css/desk.css', 'js/config.js', 'js/getapp.js', 'js/common.js', 'js/sync.js', 'js/mypic.js', 'js/backs.js', 'js/schedule.js', 'js/meeting.js', 'js/push.js', 'js/settings.js', 'js/prayer.js', 'js/finance.js', 'js/survey.js', 'js/occasion.js', 'js/calendar.js', 'js/home.js', 'js/desk.js', 'js/find.js', 'js/admin.js', 'js/photos.js', 'js/notes.js', 'js/likes.js', 'js/post.js', 'js/comments.js', 'js/announce.js', 'js/pastor.js', 'js/sunday.js', 'js/print.js', 'js/tools.js', 'js/dgpdf.js', 'js/dglesson.js', 'js/disciple.js', 'js/teamsongs.js', 'js/songfile.js',
  'manifest.webmanifest', 'img/logo-mark.png', 'img/wave-top.svg', 'img/logo-soft.webp', 'img/logo-full.png', 'img/icon-192.png', 'img/favicon-64.png',
  'vendor/jspdf.umd.min.js', 'vendor/jszip.min.js', 'vendor/xlsx.full.min.js', 'vendor/fonts/figtree-latin.woff2', 'vendor/fonts/figtree-latin-ext.woff2', 'vendor/fonts/fraunces-latin.woff2', 'vendor/fonts/plus-jakarta-latin.woff2', 'vendor/fonts/lora-italic.woff2', 'vendor/fonts/playfair-italic.woff2', 'vendor/fonts/caveat.woff2', 'vendor/fonts/dancing-script.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k.startsWith('bhbcapp-')).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method === 'GET' && u.origin === 'https://drive.google.com' && u.pathname === '/thumbnail') { e.respondWith(photo(e, u)); return; }
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // Google, Claude and fonts go straight to the network
  // The kept copy first, refreshed in the background; the network when nothing is kept yet.
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true }).then(hit => {
    const net = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
    return net;
  })));
});

/* Photos of posts: the first look comes from Google, every look after that from this phone. A photo in Drive never changes (a new one gets a
   new id), so the kept copy is always right. The newest PICS_MAX are kept, apart from the app's files, so a new release does not drop them. Logging out clears them. */
const PICS = 'bhbc-photos', PICS_MAX = 200, OPAQUE_MAX = 40;
async function photo(e, u) {
  let c = null; try { c = await caches.open(PICS); const hit = await c.match(e.request.url); if (hit) return hit; } catch (x) { c = null; }
  let r = null;
  try { // straight to Google's photo address: works for a photo shared by link, and skips the detour through Drive
    r = await fetch('https://lh3.googleusercontent.com/d/' + encodeURIComponent(u.searchParams.get('id') || '') + '=' + (u.searchParams.get('sz') || 'w1200'), { mode: 'cors', credentials: 'omit' });
    if (!r.ok || !/^image\//.test(r.headers.get('Content-Type') || '')) r = null;
  } catch (x) { r = null; } // not shared by link: Drive may still show it to someone logged in to Google
  if (!r) r = await fetch(e.request);
  if (c && (r.ok || r.type === 'opaque')) { const copy = r.clone(); e.waitUntil(c.put(e.request.url, copy).then(() => trim(c, r.type === 'opaque')).catch(() => {})); }
  return r;
}
async function trim(c, big) { // a copy the phone can't look into counts for much more space, so fewer of those are kept
  const ks = await c.keys(), max = big ? OPAQUE_MAX : PICS_MAX; await Promise.all(ks.slice(0, Math.max(0, ks.length - max)).map(k => c.delete(k)));
}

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
