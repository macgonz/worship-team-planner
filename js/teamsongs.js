/* Song files of a Sunday. In Tools, "Add to team" puts the PDF on a Sunday; it then shows at the bottom of that Sunday on the Worship Team
   page, for the Worship Team and admins. The files are private: they come through the script ('tsget'), there are no links. A file that was
   opened once is kept on this phone, so it also opens without a connection. The pages are drawn by pdf.js, loaded only when there is a file. */
'use strict';
(function () {
  const KEY = 'bhbc-ts', STORE = 'bhbc-ts', WEEKS = 13, me = () => (BHBC.me && BHBC.me.name) || '', plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const may = () => !!(me() && window.BHBC && BHBC.online && BHBC_SONGS()), iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const dOf = k => { const [y, m, x] = k.split('-').map(Number); return new Date(y, m - 1, x); }, say = k => fmt(dOf(k), { month: 'long', day: 'numeric' });
  const oops = j => Object.assign(new Error(j.error), { userMessage: /unknown action/i.test(j.error || '') ? 'This is not switched on yet. The spreadsheet’s script needs the update first.' : String(j.error || 'That didn’t work. Please try again.').replace(/^Error: /, '') });
  let list = [], who = null, at = 0, asking = null;
  function mine() { if (who === me()) return; who = me(); at = 0; docs.clear(); const c = load(KEY); list = c && c.me === who ? c.files || [] : []; }
  function keep(l) {
    list = l; store(KEY, { me: me(), files: l }); draw();
    const ids = new Set(l.map(f => f.id)); [...docs.keys()].forEach(k => { if (!ids.has(k)) docs.delete(k); });
    shelf().then(async c => { if (c) (await c.keys()).forEach(r => { if (!ids.has(r.url.split('/').pop())) c.delete(r); }); }).catch(() => {});
  }
  // the list, asked again when the page is opened and the last answer is a minute old
  function ask(now) {
    mine(); if (!may() || (!now && Date.now() - at < 6e4)) return Promise.resolve(); if (asking) return asking;
    const by = who; at = Date.now();
    return (asking = BHBC.call('tslist').then(j => { if (j.ok && by === me()) keep(j.files); else if (!j.ok) at = 0; }).catch(() => { at = 0; }).finally(() => { asking = null; }));
  }

  /* ---------- a file, and its pages ---------- */
  const docs = new Map(), shelf = () => window.caches ? caches.open(STORE).catch(() => null) : Promise.resolve(null), slot = f => '/team-songs/' + f.id;
  async function bytes(f) {
    const c = await shelf(), hit = c && await c.match(slot(f)).catch(() => null); if (hit) return new Uint8Array(await hit.arrayBuffer());
    let j; try { j = await BHBC.call('tsget', { id: f.id }); } catch (e) { throw oops({ error: 'The file could not be loaded. Check the connection and try again.' }); }
    if (!j.ok) { if (j.gone) ask(true); throw oops(j); }
    const s = atob(j.data), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    if (c && me()) c.put(slot(f), new Response(u.slice(), { headers: { 'Content-Type': 'application/pdf' } })).catch(() => {});
    return u;
  }
  const here = p => new URL('vendor/pdfjs/' + p, document.baseURI).href;
  function open(f) {
    if (docs.has(f.id)) return docs.get(f.id);
    const go = (async () => {
      const [u] = await Promise.all([bytes(f), lib('vendor/pdfjs/pdf.min.js', () => window.pdfjsLib)]); pdfjsLib.GlobalWorkerOptions.workerSrc = here('pdf.worker.min.js');
      const pdf = await pdfjsLib.getDocument({ data: u.slice(), isEvalSupported: false, useSystemFonts: false, standardFontDataUrl: here('') }).promise;
      return { u, pdf, n: pdf.numPages };
    })();
    docs.set(f.id, go); go.catch(() => docs.delete(f.id)); return go;
  }
  // drawn beside the screen first, so that a page never shows half done
  async function paint(d, n, c, px) {
    const want = c.dataset.want = n + '@' + Math.round(px), p = await d.pdf.getPage(n), v0 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: px / v0.width }), o = document.createElement('canvas');
    o.width = Math.round(v.width); o.height = Math.round(v.height); await p.render({ canvasContext: o.getContext('2d'), viewport: v }).promise;
    if (c.dataset.want !== want) return; c.width = o.width; c.height = o.height; c.getContext('2d').drawImage(o, 0, 0); c.dataset.done = '1';
  }
  const sharp = c => Math.min(2400, c.clientWidth * Math.max(2, devicePixelRatio || 1));

  /* ---------- at the bottom of a Sunday ---------- */
  let day = '', drawn = '', near = null;
  function draw(k) {
    if (k) day = k; const box = $('tsBox'); if (!box) return; mine();
    const l = may() ? list.filter(f => f.d === day).sort((a, b) => a.at - b.at) : [], sig = day + JSON.stringify(l);
    if (sig === drawn) return; drawn = sig; box.hidden = !l.length; if (near) near.disconnect();
    box.innerHTML = l.length ? '<h3 class="grph">Songs</h3>' + l.map(f => `<article class="card tsf" data-id="${esc(f.id)}"><h4>${esc(f.t)}</h4><small>${plural(f.pg || 1, 'page')}</small><small>Added by ${f.by === me() ? 'you' : esc(f.by)}</small>` +
      `<button type="button" class="tsp" data-do="view" aria-label="View ${esc(f.t)} in full"><canvas width="0" height="0" aria-hidden="true"></canvas><span class="tsw">Loading…</span></button>` +
      `<div class="tsb"><button type="button" data-do="view">View full</button><button type="button" data-do="save">Download</button>${f.del ? '<button type="button" class="tsd" data-do="del">Delete</button>' : ''}</div></article>`).join('') : '';
    if (!l.length) return;
    near = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; near.unobserve(e.target); first(e.target); }), { rootMargin: '300px 0px' });
    box.querySelectorAll('.tsf').forEach(a => near.observe(a));
  }
  async function first(a) {
    const f = list.find(x => x.id === a.dataset.id), c = a.querySelector('canvas'), w = a.querySelector('.tsw'); if (!f) return;
    try { await paint(await open(f), 1, c, sharp(a.querySelector('.tsp'))); w.hidden = true; } catch (e) { console.error(e); w.textContent = (e && e.userMessage) || 'The preview could not be shown. Tap to try again.'; }
  }
  $('tsBox').addEventListener('click', e => {
    const b = e.target.closest('[data-do]'), a = b && b.closest('.tsf'), f = a && list.find(x => x.id === a.dataset.id); if (!f) return;
    if (b.dataset.do === 'view') view(f, b);
    else if (b.dataset.do === 'save') busy(b, 'Opening…', () => save(f));
    else if (confirm('Delete “' + f.t + '” from ' + say(f.d) + '? It is removed for the whole team.')) busy(b, 'Deleting…', async () => { const j = await BHBC.call('tsdel', { id: f.id }); if (!j.ok) throw oops(j); keep(j.files); toast('Deleted.'); });
  });
  const save = async f => { const u = docs.has(f.id) ? (await open(f)).u : await bytes(f); saveFile(safeName(f.t) + '.pdf', new Blob([u], { type: 'application/pdf' })); };

  /* ---------- the whole file ---------- */
  let V = null, eye = null;
  async function view(f, btn) {
    const w = btn.querySelector('.tsw'); btn.disabled = true;
    try { const d = await open(f), a = btn.closest('.tsf'); if (a && !a.querySelector('canvas').dataset.done) first(a); V = { f, d }; }
    catch (e) { console.error(e); const m = (e && e.userMessage) || 'The file could not be opened. Please try again.'; if (w) w.textContent = m; else toast(m); return; } finally { btn.disabled = false; }
    const box = $('tsPages'), v = (await V.d.pdf.getPage(1)).getViewport({ scale: 1 }); $('tsT').textContent = f.t; $('tsN').textContent = say(f.d) + ', ' + plural(V.d.n, 'page');
    box.innerHTML = Array.from({ length: V.d.n }, (_, i) => `<figure><canvas data-n="${i + 1}" role="img" aria-label="Page ${i + 1} of ${V.d.n}" width="0" height="0" style="aspect-ratio:${v.width}/${v.height}"></canvas></figure>`).join('');
    zoom(false); openModal('tsView', 'tsX'); box.scrollTo(0, 0); if (eye) eye.disconnect();
    // pages near the screen are drawn, the others are let go, so long files don't fill the phone's memory
    eye = new IntersectionObserver(es => es.forEach(e => { const c = e.target; if (e.isIntersecting) full(c); else { c.dataset.want = ''; c.width = c.height = 0; } }), { root: box, rootMargin: '60% 0px' });
    box.querySelectorAll('canvas').forEach(c => eye.observe(c));
  }
  const full = c => paint(V.d, +c.dataset.n, c, sharp(c)).catch(e => console.error(e)), big = () => $('tsPages').classList.contains('big');
  function zoom(on, c, fx, fy) {
    const box = $('tsPages'); box.classList.toggle('big', on); $('tsZ').textContent = on ? 'Zoom out' : 'Zoom in'; $('tsZ').setAttribute('aria-pressed', String(on));
    if (c) { const r = c.getBoundingClientRect(), b = box.getBoundingClientRect(); box.scrollBy(r.left + r.width * fx - (b.left + b.width / 2), r.top + r.height * fy - (b.top + b.height / 2)); }
    box.querySelectorAll('canvas').forEach(x => { if (x.width) full(x); });
  }
  $('tsPages').addEventListener('click', e => { const c = e.target.closest('canvas'); if (!c) return; const r = c.getBoundingClientRect(); zoom(!big(), c, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); });
  $('tsZ').onclick = () => { // keeps the page in the middle of the screen
    const b = $('tsPages').getBoundingClientRect(), mid = b.top + b.height / 2, c = [...$('tsPages').querySelectorAll('canvas')].find(x => x.getBoundingClientRect().bottom > mid) || null, r = c && c.getBoundingClientRect();
    zoom(!big(), c, big() ? .5 : .25, r ? Math.max(0, (mid - r.top) / r.height) : 0); };
  $('tsX').onclick = () => closeModal('tsView');
  $('tsSave').onclick = e => busy(e.currentTarget, 'Opening…', () => save(V.f));

  /* ---------- from Tools: choose the Sunday ---------- */
  let A = null; // { name ('' = after the Sunday), build: () => { blob, pages }, id, d }
  function days() {
    const d = new Date(), out = []; d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + (7 - d.getDay()) % 7);
    for (let i = 0; i < WEEKS; i++) { out.push(iso(d)); d.setDate(d.getDate() + 7); } return out;
  }
  const nameOf = a => a.name || 'Sunday Worship, ' + say(a.d), chosen = () => { $('tsAName').textContent = nameOf(A); $('tsGo').textContent = 'Add to ' + say(A.d); };
  function choices() {
    $('tsDays').innerHTML = days().map(k => { const lead = BHBC_LEAD(dOf(k)), n = list.filter(f => f.d === k).length;
      return `<label><input type="radio" name="tsDay" value="${k}"${k === A.d ? ' checked' : ''}><span><b>${esc(say(k))}</b>${lead ? `<small>${lead === me() ? 'You lead' : esc(lead) + ' leads'}</small>` : ''}${n ? `<small>${plural(n, 'song file')} already there</small>` : ''}</span></label>`; }).join('');
    chosen();
  }
  function choose(o) {
    mine(); A = Object.assign({ id: crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 12), d: days()[0] }, o);
    $('tsErr').textContent = ''; choices(); openModal('tsAdd', 'tsNo'); $('tsDays').scrollTop = 0; const a = A; ask(true).then(() => { if (A === a && !$('tsAdd').hidden && !a.busy) choices(); });
  }
  $('tsDays').addEventListener('change', e => { A.d = e.target.value; chosen(); });
  $('tsNo').onclick = () => closeModal('tsAdd');
  $('tsGo').onclick = e => {
    const a = A, d = a.d; $('tsErr').textContent = ''; a.busy = true; $('tsDays').inert = true;
    busy(e.currentTarget, 'Adding…', async () => {
      const out = a.out = a.out || await a.build(), u = new Uint8Array(await out.blob.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192));
      let j; try { j = await BHBC.call('tsadd', { id: a.id, d, name: nameOf(a), pg: out.pages, data: btoa(s) }); } catch (x) { throw oops({ error: 'No connection. Please try again.' }); }
      if (!j.ok) throw oops(j);
      const c = await shelf(); if (c) c.put('/team-songs/' + a.id, new Response(u, { headers: { 'Content-Type': 'application/pdf' } })).catch(() => {});
      keep(j.files); if (A === a) closeModal('tsAdd'); toastAction('Added to ' + say(d) + '.', 'See it', () => BHBC_WTSUN(dOf(d)), 8000);
    }, $('tsErr')).finally(() => { a.busy = false; $('tsDays').inert = false; });
  };

  window.BHBC_TS = { sunday: d => { draw(iso(d)); if (document.body.dataset.view === 'sunday') ask(); }, choose };
  document.addEventListener('viewchange', () => { if (document.body.dataset.view === 'sunday') ask(); });
  document.addEventListener('bhbcdata', () => { if (who !== me()) { drawn = ''; draw(); if (document.body.dataset.view === 'sunday') ask(); } });
})();
