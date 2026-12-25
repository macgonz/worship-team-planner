/* Profile photos. BHBC_PIC.img(name) puts someone's photo over their initials; the Me tab is where people add, change and remove their own.
   The list { name: photo id } comes with the data; a script from before the photos sends none, and then nothing about them shows.
   The photos themselves are tiny copies that this phone asks for once and keeps, so they show at once, also without internet. */
'use strict';
(function () {
  const KEY = 'bhbc-pics', MINE = 'bhbc-mypic', SMALLS = 'bhbc-picd', SIZE = 480, SMALL = 168;
  const me = () => window.BHBC && BHBC.me ? BHBC.me.name : '';
  const mine0 = k => { const x = load(k); return x && x.me === me() ? x : null; };
  let d = mine0(KEY) || { pics: {}, pmr: [], ok: false }, sm = (mine0(SMALLS) || {}).m || {}, big = mine0(MINE);
  // each photo becomes one short address that every circle shares, so a page full of names stays light
  const urls = {};
  const url = (id, b64) => {
    if (!urls[id]) try { urls[id] = URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: 'image/jpeg' })); } catch (e) { return ''; }
    return urls[id];
  };
  const tag = (s, cls) => s ? `<img${cls ? ' class="' + cls + '"' : ''} src="${s}" alt="" decoding="sync" draggable="false">` : '';
  const small = name => { const f = d.pics[name]; return f && sm[f] ? url(f, sm[f]) : ''; };
  const img = name => tag(small(name));
  // long lists: the photos further down go in a few at a time once the page is on the screen, so opening it never waits for them
  const ready = name => !!urls[d.pics[name]];
  const warmed = []; // made ready ahead of time, two at a time, for the first screen of a list that is likely to be opened
  const warm = names => { const q = names.filter(n => !ready(n) && sm[d.pics[n]]);
    const next = () => { q.splice(0, 2).forEach(n => { const i = new Image(); i.src = small(n); if (i.decode) i.decode().catch(() => {}); warmed.push(i); }); if (q.length) setTimeout(next, 60); };
    next(); };
  const rest = root => {
    const q = [...root.querySelectorAll('.av[data-pn]')].filter(a => !a.querySelector('img') && sm[d.pics[a.dataset.pn]]);
    const next = () => {
      const now = q.splice(0, 4).filter(a => a.isConnected && !a.querySelector('img'));
      now.forEach(a => a.insertAdjacentHTML('beforeend', tag(small(a.dataset.pn), 'new').replace('"sync"', '"async"')));
      if (q.length) setTimeout(next, now.length ? 30 : 0);
    };
    if (q.length) requestAnimationFrame(() => setTimeout(next, 0));
  };
  // my own, large and sharp, for the Me tab
  const large = () => { const f = d.pics[me()]; return tag(f && big && big.fid === f ? url('big' + f, big.b64) : small(me())); };
  const circle = () => { const t = document.createElement('template'); t.innerHTML = BHBC_AV(me(), 'me'); const i = t.content.firstChild; i.querySelectorAll('img').forEach(x => x.remove()); i.removeAttribute('data-pn'); i.insertAdjacentHTML('beforeend', large()); return i.outerHTML; };
  // photos that came in later go into the circles that are already on the page; nothing is drawn again and nothing moves
  const fill = () => { document.querySelectorAll('.av[data-pn]').forEach(a => {
    const s = small(a.dataset.pn), old = a.querySelector('img'); if (old && old.src === s) return; if (old) old.remove(); if (s) a.insertAdjacentHTML('beforeend', tag(s, 'new'));
  }); draw(); };
  const keep = () => { store(SMALLS, { me: me(), m: sm }); };
  const canEdit = () => d.ok && BHBC.online && !!me() && !BHBC.me.viewAs;

  // ask once for the photos this phone does not have yet
  let asking = false;
  async function fetchNew() {
    if (asking || !d.ok || !me() || !BHBC.online) return;
    const who = me(), own = d.pics[who], ids = [...new Set(Object.values(d.pics))].filter(f => !sm[f]), wantBig = !!own && !(big && big.fid === own);
    if (!ids.length && !wantBig) return;
    asking = true;
    try {
      const j = await BHBC.call('picget', { ids, big: wantBig }); if (!j.ok || who !== me()) return;
      Object.assign(sm, j.pics || {});
      if (j.big) { big = { me: who, fid: j.bigId, b64: j.big }; store(MINE, big); }
      keep(); fill();
    } catch (e) { /* the initials stay; the next load asks again */ } finally { asking = false; }
  }
  document.addEventListener('bhbcdata', e => {
    const x = e.detail || {}, m = me(); if (d.me !== m) { sm = {}; big = null; }
    d = { me: m, pics: x.pics || {}, pmr: x.pmr || [], ok: !!x.pics }; store(KEY, d);
    const used = new Set(Object.values(d.pics)); let gone = false; Object.keys(sm).forEach(f => { if (!used.has(f)) { delete sm[f]; gone = true; } }); if (gone) keep();
    if (big && big.fid !== d.pics[m]) { big = null; localStorage.removeItem(MINE); }
    fill(); fetchNew();
  });
  addEventListener('online', fetchNew); setTimeout(fetchNew, 3000);

  // the Me tab wears the photo too; without one it keeps its icon
  const person = $('t-me').querySelector('svg');
  function tabIcon() {
    const t = $('t-me'), s = small(me()), old = t.querySelector('.tabpic'); if ((old ? old.dataset.s : '') === s) return; if (old) old.remove();
    person.style.display = s ? 'none' : ''; if (!s) return;
    const i = document.createElement('img'); i.className = 'tabpic'; i.alt = ''; i.src = s; i.dataset.s = s; i.decoding = 'sync'; i.draggable = false; i.onerror = () => { i.remove(); person.style.display = ''; }; t.prepend(i);
  }

  function draw() {
    const has = !!d.pics[me()], can = canEdit(), b = $('mePic');
    const html = window.BHBC_ME ? circle() : ''; if ($('mePicIn').innerHTML !== html) $('mePicIn').innerHTML = html;
    b.disabled = !can; b.classList.toggle('ro', !can); b.setAttribute('aria-label', has ? 'Change your photo' : 'Add your photo');
    $('mePicAdd').hidden = !can || has;
    tabIcon();
  }

  /* ---------- choose, move, zoom, save ---------- */
  const can = $('ppCan'), stage = $('ppStage'), D = 250; // D: the circle, in screen pixels
  let im = null, z = 1, x = 0, y = 0, sending = false; const pts = new Map(); let gap = 0;
  const scale = () => D / Math.min(can.width, can.height) * z;
  function place() {
    const s = scale(), mx = Math.max(0, (can.width * s - D) / 2), my = Math.max(0, (can.height * s - D) / 2);
    x = Math.min(mx, Math.max(-mx, x)); y = Math.min(my, Math.max(-my, y));
    can.style.width = can.width * s + 'px'; can.style.height = can.height * s + 'px'; can.style.transform = `translate(calc(-50% + ${x}px),calc(-50% + ${y}px))`;
  }
  const zoom = v => { const n = Math.min(4, Math.max(1, v)); x *= n / z; y *= n / z; z = n; $('ppZoom').value = z; place(); };
  function show(crop) {
    im = crop; $('ppErr').textContent = ''; $('ppCrop').hidden = $('ppSave').hidden = !crop; $('ppNow').hidden = $('ppPick').hidden = $('ppDel').hidden = crop;
    $('ppSub').textContent = crop ? 'Drag to move it. Everyone who logs in to the app can see your photo.' : 'Everyone who logs in to the app can see it.'; $('ppNo').textContent = crop ? 'Cancel' : 'Close';
    if (!crop) $('ppNow').innerHTML = circle();
  }
  const start = () => { if (!canEdit()) return; if (!d.pics[me()]) { $('ppFile').click(); return; } show(false); openModal('ppModal', 'ppPick'); };
  $('mePic').onclick = $('mePicAdd').onclick = start;
  $('ppPick').onclick = () => $('ppFile').click();
  $('ppFile').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    let bm;
    try { bm = await createImageBitmap(f, { imageOrientation: 'from-image' }); if (!bm.width || !bm.height) throw 0; }
    catch (err) { const m = 'This photo can’t be opened. Choose a JPG or PNG photo.'; if ($('ppModal').hidden) toast(m); else $('ppErr').textContent = m; return; }
    const k = Math.min(1, 1600 / Math.max(bm.width, bm.height)); can.width = Math.max(1, Math.round(bm.width * k)); can.height = Math.max(1, Math.round(bm.height * k));
    const c = can.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, can.width, can.height); c.drawImage(bm, 0, 0, can.width, can.height); if (bm.close) bm.close();
    z = 1; x = y = 0; $('ppZoom').value = 1; show(true); if ($('ppModal').hidden) openModal('ppModal', 'ppSave'); place();
  };
  $('ppZoom').oninput = e => zoom(+e.target.value);
  const spread = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  stage.onpointerdown = e => { if (sending) return; stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 2) gap = spread(); };
  stage.onpointermove = e => {
    const p = pts.get(e.pointerId); if (!p) return;
    if (pts.size === 1) { x += e.clientX - p.x; y += e.clientY - p.y; }
    p.x = e.clientX; p.y = e.clientY;
    if (pts.size === 2) { const g = spread(); if (gap) zoom(z * g / gap); gap = g; } else place();
  };
  stage.onpointerup = stage.onpointercancel = e => { pts.delete(e.pointerId); gap = 0; };
  stage.onkeydown = e => { const m = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key]; if (m && !sending) { e.preventDefault(); x += m[0]; y += m[1]; place(); } };
  stage.addEventListener('wheel', e => { if (sending) return; e.preventDefault(); zoom(z * (e.deltaY < 0 ? 1.08 : 1 / 1.08)); }, { passive: false });

  // the new list goes everywhere the initials are
  function set(fid, b64, s) {
    if (fid) { d.pics[me()] = fid; sm[fid] = s; big = { me: me(), fid, b64 }; store(MINE, big); keep(); } else { delete d.pics[me()]; big = null; localStorage.removeItem(MINE); }
    store(KEY, d); fill();
  }
  const send = (btn, label, body, done) => {
    sending = true; $('ppZoom').disabled = $('ppPick').disabled = $('ppDel').disabled = true; $('ppErr').textContent = '';
    return busy(btn, label, async () => {
      const j = await BHBC.call('mepic', body).catch(() => ({ ok: false, error: 'No connection. Check your internet, then try again.' })); if (!j.ok) throw Object.assign(new Error(j.error), { userMessage: j.error || 'That didn’t work. Please try again.' });
      done(j); closeModal('ppModal');
    }, $('ppErr')).finally(() => { sending = false; $('ppZoom').disabled = $('ppPick').disabled = $('ppDel').disabled = false; });
  };
  $('ppSave').onclick = () => {
    const s = scale(), side = D / s, c = document.createElement('canvas'), t = document.createElement('canvas'); c.width = c.height = SIZE; t.width = t.height = SMALL;
    c.getContext('2d').drawImage(can, can.width / 2 - (x + D / 2) / s, can.height / 2 - (y + D / 2) / s, side, side, 0, 0, SIZE, SIZE);
    const tc = t.getContext('2d'); tc.imageSmoothingQuality = 'high'; tc.drawImage(c, 0, 0, SMALL, SMALL);
    const b64 = (x, q) => x.toDataURL('image/jpeg', q).split(',')[1], u = b64(c, .86), v = b64(t, .8);
    send($('ppSave'), 'Saving…', { data: u, small: v }, j => { set(j.fid, u, v); toast('Your photo is saved.'); });
  };
  $('ppDel').onclick = () => send($('ppDel'), 'Removing…', { del: true }, () => { set(''); toast('Your photo is removed.'); });
  $('ppNo').onclick = () => { if (!sending) closeModal('ppModal'); };

  window.BHBC_PIC = { img, ready, rest, warm, draw, get pmr() { return d.pmr || []; } };
})();
