/* Photo viewer: one photo fills the screen; swipe, use the arrows or the arrow keys for the next one.
   PHOTOS.grid(photos, from) gives the tiles (from: how many are shown above them), PHOTOS.whole(fid) one photo in its own shape, PHOTOS.open(photos, i, title) opens the viewer. photos: [{ fid, name }] */
'use strict';
(function () {
  const src = (f, w) => f.url || 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(f.fid) + '&sz=w' + w;
  const page = f => 'https://drive.google.com/file/d/' + encodeURIComponent(f.fid) + '/view';
  const tile = (f, n) => src(f, n === 1 ? 1200 : 600); // several beside each other: a smaller one is just as sharp
  const grid = (l, from = 0) => !l.length ? '' : `<div class="phgrid n${Math.min(l.length, 5)}">` + l.slice(0, 5).map((f, i) =>
    `<button type="button" data-ph="${i + from}" aria-label="Open photo ${i + from + 1} of ${l.length + from}"><img src="${tile(f, l.length)}" alt="" loading="lazy">${i === 4 && l.length > 5 ? `<em aria-hidden="true">+${l.length - 5}</em>` : ''}</button>`).join('') + '</div>';

  // a whole photo keeps its own shape; the shape is remembered, so a list does not jump while it loads
  const SKEY = 'bhbc-pc-shape', shape = load(SKEY) || {};
  const whole = fid => `<img src="${src({ fid }, 1200)}" alt="" loading="lazy" data-fid="${esc(fid)}"${shape[fid] ? ` style="aspect-ratio:${+shape[fid]}"` : ' class="wait"'}>`;
  const learn = list => list.addEventListener('load', e => {
    const i = e.target, f = i.dataset && i.dataset.fid; if (!f || !i.naturalWidth) return;
    const r = +(i.naturalWidth / i.naturalHeight).toFixed(3); i.className = ''; i.style.aspectRatio = r;
    if (shape[f] !== r) { shape[f] = r; const k = Object.keys(shape); if (k.length > 200) delete shape[k[0]]; store(SKEY, shape); }
  }, true);

  // fetched ahead, one at a time, so they are on this phone before the page is opened (the service worker keeps them). Not when the phone saves data.
  const asked = new Set(); let line = Promise.resolve();
  function ahead(urls) {
    const sw = navigator.serviceWorker, con = navigator.connection || {}; if (!sw || !sw.controller || con.saveData || /2g/.test(con.effectiveType || '')) return;
    urls.filter(u => !asked.has(u)).forEach(u => { asked.add(u); line = line.then(() => new Promise(res => { const im = new Image(); im.onload = im.onerror = res; setTimeout(res, 8000); im.src = u; })); });
  }
  const tiles = l => l.slice(0, 5).map(f => tile(f, l.length));
  // draws a list again without touching the photos that are already on screen
  function redraw(box, html) {
    const old = new Map(); box.querySelectorAll('.phgrid').forEach(g => { const k = g.outerHTML; if (!old.has(k)) old.set(k, []); old.get(k).push(g); });
    const t = document.createElement('template'); t.innerHTML = html;
    t.content.querySelectorAll('.phgrid').forEach(g => { const l = old.get(g.outerHTML); if (l && l.length) g.replaceWith(l.shift()); });
    box.replaceChildren(t.content);
  }
  // a photo that can't be shown is not kept, so it is asked for again next time
  document.addEventListener('error', e => { const u = e.target.tagName === 'IMG' && e.target.src; if (u && window.caches && u.startsWith('https://drive.google.com/thumbnail')) caches.open('bhbc-photos').then(c => c.delete(u)).catch(() => {}); }, true);

  const box = document.createElement('div'); box.id = 'phView'; box.hidden = true;
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Photos');
  box.innerHTML = '<header><button type="button" class="phx" aria-label="Close"></button><span role="status"></span><a target="_blank" rel="noopener">Open in Drive</a></header>' +
    '<div class="phrow" tabindex="-1"></div><button type="button" class="phgo prev" aria-label="Previous photo"></button><button type="button" class="phgo next" aria-label="Next photo"></button><footer><p></p><div class="phdots" aria-hidden="true"></div></footer>';
  document.body.appendChild(box);
  const q = s => box.querySelector(s), row = q('.phrow'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  let list = [], at = 0, back = null;

  function mark() {
    q('header span').textContent = list.length > 1 ? (at + 1) + ' of ' + list.length : ''; q('header a').hidden = !!list[at].url; q('header a').href = page(list[at]); // a photo with its own address is private
    q('.prev').hidden = at === 0; q('.next').hidden = at === list.length - 1;
    q('.phdots').innerHTML = list.length > 1 && list.length < 13 ? list.map((_, i) => `<i${i === at ? ' class="on"' : ''}></i>`).join('') : '';
    // this photo and the ones beside it are loaded, so a swipe shows the next one at once
    [at, at + 1, at - 1].forEach(i => { const im = row.children[i] && row.children[i].querySelector('img'); if (im && !im.src) im.src = im.dataset.src; });
    [...row.children].forEach((s, i) => { s.inert = i !== at; if (i !== at) s.classList.remove('big'); });
  }
  const go = (i, now) => { if (i < 0 || i >= list.length) return; row.scrollTo({ left: i * row.clientWidth, behavior: now || calm.matches ? 'auto' : 'smooth' }); };
  row.addEventListener('scroll', () => { const i = Math.round(row.scrollLeft / (row.clientWidth || 1)); if (i !== at && list[i]) { at = i; mark(); } }, { passive: true });
  addEventListener('resize', () => { if (!box.hidden) go(at, true); });

  function open(photos, i, title) {
    list = photos; at = i; back = document.activeElement; q('footer p').textContent = title || '';
    row.innerHTML = list.map((f, n) => `<div class="phs"><img data-src="${src(f, 1600)}" alt="Photo ${n + 1} of ${list.length}" draggable="false"></div>`).join('');
    box.hidden = false; document.documentElement.classList.add('phlock'); go(i, true); mark(); q('.phx').focus({ preventScroll: true });
    history.pushState({ photo: 1 }, ''); // so the phone's Back button closes the photo, not the app
  }
  function hide() { if (box.hidden) return; box.hidden = true; row.innerHTML = ''; document.documentElement.classList.remove('phlock'); if (back && back.isConnected) back.focus({ preventScroll: true }); }
  const close = () => { if (history.state && history.state.photo) history.back(); else hide(); };
  addEventListener('popstate', hide);
  q('.phx').onclick = close; q('.prev').onclick = () => go(at - 1); q('.next').onclick = () => go(at + 1);
  row.addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.parentElement.innerHTML = '<p>This photo could not be shown.<br>Try Open in Drive.</p>'; }, true);
  // two taps make a photo bigger, two more make it fit again; a tap beside the photo closes
  row.addEventListener('dblclick', e => {
    const s = e.target.closest('.phs'), im = s && s.querySelector('img'); if (!im || e.target !== im) return;
    const r = im.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height, w = r.width;
    if (s.classList.toggle('big')) { im.style.width = w * 2.5 + 'px'; const n = im.getBoundingClientRect(); s.scrollTo(n.width * fx - s.clientWidth / 2, n.height * fy - s.clientHeight / 2); } else im.style.width = '';
  });
  row.addEventListener('click', e => { if (e.target.classList.contains('phs') && !e.target.classList.contains('big')) close(); });
  addEventListener('keydown', e => {
    if (box.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); } else if (e.key === 'ArrowRight') go(at + 1); else if (e.key === 'ArrowLeft') go(at - 1);
    else if (e.key === 'Tab') { const f = [...box.querySelectorAll('button,a')].filter(x => !x.hidden && x.getClientRects().length), n = f.indexOf(document.activeElement); e.preventDefault(); f[(n + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); }
  });
  window.PHOTOS = { grid, whole, learn, open, ahead, tiles, redraw, src };
})();
