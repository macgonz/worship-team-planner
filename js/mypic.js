/* Profile photos. BHBC_PIC.img(name) puts someone's photo over their initials; the Me tab is where people add, change and remove their own.
   The list { name: Drive file } comes with the data; a script from before the photos sends none, and then nothing about them shows. */
'use strict';
(function () {
  const KEY = 'bhbc-pics', MINE = 'bhbc-mypic', SIZE = 480;
  const me = () => window.BHBC && BHBC.me ? BHBC.me.name : '';
  const kept = load(KEY); let d = kept && kept.me === me() ? kept : { pics: {}, pmr: [], ok: false };
  const url = (fid, w) => 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(fid) + '&sz=w' + w;
  // my own photo is kept on this phone too: Drive needs a moment before it can show a new one
  const src = (name, w) => { const f = d.pics[name], m = name === me() ? load(MINE) : null; return !f ? '' : m && m.fid === f ? m.url : url(f, w); };
  const img = (name, w = 128) => { const s = src(name, w); return s ? `<img src="${esc(s)}" alt="" loading="lazy" draggable="false">` : ''; };
  // a photo that can't be shown leaves the initials
  document.addEventListener('error', e => { const t = e.target; if (t.tagName === 'IMG' && t.closest('.av,.ppin')) t.remove(); }, true);
  const canEdit = () => d.ok && BHBC.online && !!me() && !BHBC.me.viewAs;

  document.addEventListener('bhbcdata', e => {
    const x = e.detail || {}; d = { me: me(), pics: x.pics || {}, pmr: x.pmr || [], ok: !!x.pics }; store(KEY, d);
    const m = load(MINE); if (m && m.fid !== d.pics[me()]) localStorage.removeItem(MINE);
  });

  function draw() {
    const has = !!d.pics[me()], can = canEdit(), b = $('mePic');
    const html = window.BHBC_ME ? BHBC_ME.av(me(), 'me') : ''; if ($('mePicIn').innerHTML !== html) $('mePicIn').innerHTML = html;
    b.disabled = !can; b.classList.toggle('ro', !can); b.setAttribute('aria-label', has ? 'Change your photo' : 'Add your photo');
    $('mePicAdd').hidden = !can || has;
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
    if (!crop) $('ppNow').innerHTML = BHBC_ME.av(me(), 'me');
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
  function set(fid, dataUrl) {
    if (fid) { d.pics[me()] = fid; store(MINE, { fid, url: dataUrl }); } else { delete d.pics[me()]; localStorage.removeItem(MINE); }
    store(KEY, d); draw(); BHBC_ME.redraw(); document.dispatchEvent(new CustomEvent('viewchange', { detail: document.body.dataset.view }));
  }
  const send = (btn, label, body, done) => {
    sending = true; $('ppZoom').disabled = $('ppPick').disabled = $('ppDel').disabled = true; $('ppErr').textContent = '';
    return busy(btn, label, async () => {
      const j = await BHBC.call('mepic', body).catch(() => ({ ok: false, error: 'No connection. Check your internet, then try again.' })); if (!j.ok) throw Object.assign(new Error(j.error), { userMessage: j.error || 'That didn’t work. Please try again.' });
      done(j); closeModal('ppModal');
    }, $('ppErr')).finally(() => { sending = false; $('ppZoom').disabled = $('ppPick').disabled = $('ppDel').disabled = false; });
  };
  $('ppSave').onclick = () => {
    const s = scale(), side = D / s, c = document.createElement('canvas'); c.width = c.height = SIZE;
    c.getContext('2d').drawImage(can, can.width / 2 - (x + D / 2) / s, can.height / 2 - (y + D / 2) / s, side, side, 0, 0, SIZE, SIZE);
    const u = c.toDataURL('image/jpeg', .86);
    send($('ppSave'), 'Saving…', { data: u.split(',')[1] }, j => { set(j.fid, u); toast('Your photo is saved.'); });
  };
  $('ppDel').onclick = () => send($('ppDel'), 'Removing…', { del: true }, () => { set(''); toast('Your photo is removed.'); });
  $('ppNo').onclick = () => { if (!sending) closeModal('ppModal'); };

  window.BHBC_PIC = { img, draw, get pmr() { return d.pmr || []; } };
})();
