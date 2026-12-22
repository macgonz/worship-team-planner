/* Ministries tab: Tools. Pick songs from the Worship Songs folder, set the order, and get them as one Word or PDF file.
   The files are put together on this device by js/songfile.js. The Worship Team and admins can use it; the script checks too. */
'use strict';
(function () {
  const LKEY = 'bhbc-songs', PKEY = 'bhbc-tools', MAX = 30, MAX_MB = 10;
  const KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const me = () => (BHBC.me && BHBC.me.name) || '';
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, '');
  const fail = m => Object.assign(new Error(m), { userMessage: m });

  let songs = null, state = '', fil = '', asked = false; // state: '' ok, 'old' script, 'fail'
  let picks = [], name = '', named = false, flow = false, who = null, made = null;
  const files = new Map(); // song id -> { m, bytes }, kept while the app is open
  // another person on this phone starts with an empty list
  function mine() {
    if (who === me()) return;
    who = me(); asked = false; files.clear(); made = null;
    const c = load(LKEY); songs = c && c.me === who ? c.songs : null;
    const p = load(PKEY), ok = p && p.me === who;
    picks = ok ? p.picks : []; flow = !!(ok && p.flow);
  }
  const keepPicks = () => store(PKEY, { me: me(), picks, flow });
  const byId = id => (songs || []).find(s => s.id === id);

  async function get(fresh) {
    asked = true;
    try {
      const j = await BHBC.call('songs', fresh ? { fresh: 1 } : {});
      if (!j.ok) { state = /unknown action/i.test(j.error || '') ? 'old' : 'fail'; asked = false; draw(); return j.error; }
      state = ''; songs = j.songs; store(LKEY, { me: me(), songs });
      const had = picks.length; picks = picks.filter(byId); if (picks.length !== had) keepPicks();
      draw(); return '';
    } catch (e) { state = 'fail'; asked = false; draw(); return 'No connection. Please try again.'; }
  }

  /* ---------- pick ---------- */
  function draw() {
    const usable = !!songs && state !== 'old';
    $('tlAdd').hidden = $('tlFresh').hidden = !usable; $('tlSearch').disabled = !usable;
    $('tlSearch').placeholder = usable ? 'Search ' + plural(songs.length, 'song') : 'Search songs';
    const have = KEYS.filter(k => usable && songs.some(s => s.k === k)).concat(usable ? [...new Set(songs.map(s => s.k))].filter(k => k && !KEYS.includes(k)).sort() : []);
    if (fil && !have.includes(fil)) fil = '';
    $('tlKeys').innerHTML = have.length ? ['', ...have].map(k => `<button type="button" data-k="${esc(k)}" aria-pressed="${k === fil}">${k ? esc(k) : 'All keys'}</button>`).join('') : '';
    list(); bar(); order();
  }
  function list() {
    const box = $('tlList'), say = (a, b) => { box.innerHTML = `<div class="card pad mnempty"><p>${a}</p>${b ? `<p class="sub">${b}</p>` : ''}</div>`; };
    if (state === 'old') { box.innerHTML = oldScript('Tools are'); return; }
    if (!songs) { if (state !== 'fail') return say('Getting the songs…'); say('The songs could not be loaded.'); box.firstChild.insertAdjacentHTML('beforeend', '<button type="button" data-again="1">Try again</button>'); return; }
    const words = plain($('tlSearch').value).split(' ').filter(Boolean);
    const rows = songs.filter(s => (!fil || s.k === fil) && words.every(w => plain(s.n).includes(w)));
    if (!rows.length) return say(songs.length ? 'No song matches.' : 'No songs yet.', songs.length ? 'Try fewer letters or another key.' : 'Tap Add song to add the first one.');
    box.innerHTML = '<div class="card">' + rows.map(s => `<div class="tlrow"><label><input type="checkbox" value="${esc(s.id)}"${picks.includes(s.id) ? ' checked' : ''}><span>${esc(s.n)}</span></label>` +
      `<button type="button" data-key="${esc(s.id)}" class="${s.k ? '' : 'none'}" aria-label="Key of ${esc(s.n)}: ${s.k ? esc(s.k) : 'not set'}. Change">${s.k ? esc(s.k) : 'Key'}</button></div>`).join('') + '</div>';
  }
  function bar() { $('tlBar').hidden = !picks.length; $('tlCount').textContent = plural(picks.length, 'song') + ' picked'; }
  $('tlSearch').oninput = list;
  $('tlKeys').onclick = e => { const b = e.target.closest('[data-k]'); if (b) { fil = b.dataset.k; draw(); const n = [...$('tlKeys').children].find(x => x.dataset.k === fil); if (n) n.focus(); } };
  $('tlList').addEventListener('change', e => {
    const id = e.target.value;
    if (e.target.checked) { if (picks.length >= MAX) { e.target.checked = false; toast('Up to ' + MAX + ' songs in one file.'); return; } picks.push(id); } else picks = picks.filter(x => x !== id);
    keepPicks(); bar();
  });
  $('tlList').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.again) { state = ''; draw(); get(); } else openSong(byId(b.dataset.key));
  });
  $('tlFresh').onclick = e => busy(e.currentTarget, 'Looking…', async () => { const err = await get(true); toast(err || plural(songs.length, 'song') + ' in the folder.'); });
  $('tlClear').onclick = () => { picks = []; keepPicks(); draw(); };

  /* ---------- order and make ---------- */
  const nextSunday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + (7 - d.getDay()) % 7); return d; };
  function step(make) {
    $('tlPick').hidden = make; $('tlMake').hidden = !make; if (!make) { list(); bar(); }
    if (make) { if (!named) name = 'Sunday Worship, ' + fmt(nextSunday(), { month: 'long', day: 'numeric' }); $('tlName').value = name; order(); }
    scrollTo(0, 0);
  }
  $('tlNext').onclick = () => { step(true); $('tlBack').focus({ preventScroll: true }); };
  $('tlBack').onclick = () => step(false);
  $('tlName').oninput = e => { name = e.target.value; named = !!name.trim(); stale(); };
  // a finished file no longer matches once something changes
  function stale() { made = null; $('tlDone').hidden = true; $('tlErr').textContent = ''; }
  function order() {
    $('tlOrder').innerHTML = picks.map(byId).filter(Boolean).map((s, i) => `<li data-id="${esc(s.id)}"><i>${i + 1}</i><b>${esc(s.n)}</b><small>${esc(s.k)}</small>` +
      `<button type="button" class="tlmv" aria-label="Move ${esc(s.n)}. Use the up and down arrow keys."></button><button type="button" class="tlx" aria-label="Take out ${esc(s.n)}"></button></li>`).join('');
    $('tlPage').setAttribute('aria-pressed', String(!flow)); $('tlFlow').setAttribute('aria-pressed', String(flow)); $('tlFlowTip').hidden = !flow;
  }
  const take = () => { picks = [...$('tlOrder').children].map(l => l.dataset.id); [...$('tlOrder').children].forEach((l, i) => { l.querySelector('i').textContent = i + 1; }); keepPicks(); stale(); };
  $('tlOrder').addEventListener('click', e => { const b = e.target.closest('.tlx'); if (!b) return; b.closest('li').remove(); take(); if (!picks.length) step(false); });
  $('tlOrder').addEventListener('keydown', e => {
    if (!e.target.matches('.tlmv') || !/^Arrow(Up|Down)$/.test(e.key)) return; e.preventDefault();
    const li = e.target.closest('li'), to = e.key === 'ArrowUp' ? li.previousElementSibling : li.nextElementSibling; if (!to) return;
    if (e.key === 'ArrowUp') to.before(li); else to.after(li); take(); e.target.focus();
  });
  $('tlOrder').addEventListener('pointerdown', e => {
    const h = e.target.closest('.tlmv'); if (!h || e.button) return; e.preventDefault(); h.focus({ preventScroll: true });
    const li = h.closest('li'); let moved = false; li.classList.add('drag');
    const move = v => {
      if (v.pointerId !== e.pointerId) return;
      const over = [...$('tlOrder').children].find(x => { const r = x.getBoundingClientRect(); return v.clientY >= r.top && v.clientY < r.bottom; });
      if (over && over !== li) { const r = over.getBoundingClientRect(), down = li.compareDocumentPosition(over) & Node.DOCUMENT_POSITION_FOLLOWING;
        // past the middle, so rows of different height don't jump back and forth
        if (down ? v.clientY > r.top + r.height / 2 : v.clientY < r.top + r.height / 2) { if (down) over.after(li); else over.before(li); moved = true; } }
      if (v.clientY < 90) scrollBy(0, -10); else if (v.clientY > innerHeight - 110) scrollBy(0, 10);
    };
    const up = v => { if (v.pointerId !== e.pointerId) return; removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); li.classList.remove('drag'); if (moved) take(); };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });
  const setFlow = v => { flow = v; keepPicks(); stale(); order(); };
  $('tlPage').onclick = () => setFlow(false); $('tlFlow').onclick = () => setFlow(true);

  const un64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  async function engine() { if (!window.SONGFILE) await lib('js/songfile.js', () => window.SONGFILE); await SONGFILE.load(); }
  // the Word files of these songs, from memory where they were loaded before
  async function fetchAll(list) {
    const need = () => list.filter(s => { const f = files.get(s.id); return !f || f.m !== s.m; });
    for (let left = need(); left.length;) {
      let j; try { j = await BHBC.call('songfiles', { ids: left.map(s => s.id) }); } catch (e) { throw fail('The songs could not be loaded. Check the connection and try again.'); }
      if (!j.ok) throw fail(j.error || 'The songs could not be loaded.');
      left.forEach(s => { if (j.files[s.id]) files.set(s.id, { m: s.m, bytes: un64(j.files[s.id]) }); });
      const gone = left.find(s => s.id in j.files && !j.files[s.id]); if (gone) throw fail(gone.n + ' could not be opened. It may have been removed from the Worship Songs folder.');
      const now = need(); if (now.length === left.length) throw fail('The songs could not be loaded. Please try again.'); left = now;
    }
    return list.map(s => files.get(s.id).bytes);
  }
  const canShare = f => !!(navigator.canShare && navigator.canShare({ files: [f] }));
  async function make(kind, btn) {
    stale(); const list = picks.map(byId).filter(Boolean), mark = [picks.join(), flow, name].join('|');
    await busy(btn, 'Making…', async () => {
      const [bytes] = await Promise.all([fetchAll(list), engine()]);
      let out; try { out = await SONGFILE.make(bytes, kind, flow); } catch (e) { throw e.userMessage ? e : fail('The file could not be made. Try again, or leave out the song you added last.'); }
      const file = safeName(name || 'Songs') + '.' + kind;
      saveFile(file, out.blob);
      if (mark !== [picks.join(), flow, name].join('|')) return; // changed while it was being made
      made = new File([out.blob], file, { type: out.blob.type });
      const loose = list.filter((s, i) => out.loose[i]).map(s => s.n);
      $('tlDone').innerHTML = `<p><b>${esc(file)}</b> is downloaded: ${plural(list.length, 'song')}${kind === 'pdf' ? ', ' + plural(out.pages, 'page') : ''}.</p>` +
        (loose.length ? `<p class="sub">Check the chords in ${esc(loose.join(', '))}. ${loose.length === 1 ? 'It uses a font' : 'They use fonts'} the PDF doesn’t have. The Word file keeps ${loose.length === 1 ? 'it' : 'them'}.</p>` : '') +
        (canShare(made) ? '<button type="button" id="tlShare">Share file</button>' : '');
      $('tlDone').hidden = false; $('tlDone').scrollIntoView({ block: 'nearest' });
    }, $('tlErr'));
  }
  $('tlPdf').onclick = e => make('pdf', e.currentTarget);
  $('tlDocx').onclick = e => make('docx', e.currentTarget);

  /* ---------- preview ---------- */
  let V = null, eye = null; // V: { pages, starts, loose, list }
  async function look(btn, msg) {
    const list = picks.map(byId).filter(Boolean); if (!list.length) return false;
    return busy(btn, 'Opening…', async () => {
      const [bytes] = await Promise.all([fetchAll(list), engine()]);
      let p; try { p = await SONGFILE.preview(bytes, flow); } catch (e) { throw e.userMessage ? e : fail('The preview could not be made. Try again, or leave out the song you added last.'); }
      V = Object.assign(p, { list }); pages(); return true;
    }, msg);
  }
  // pages near the screen are drawn, the others are let go, so long files don't fill the phone's memory
  function pages() {
    const box = $('tlPages'), n = V.pages.length; if (eye) eye.disconnect();
    $('tlPvN').textContent = plural(V.list.length, 'song') + ', ' + plural(n, 'page');
    $('tlPvPage').setAttribute('aria-pressed', String(!flow)); $('tlPvFlow').setAttribute('aria-pressed', String(flow));
    let last = 0;
    box.innerHTML = V.pages.map((p, i) => {
      const on = V.list.map((s, k) => k).filter(k => V.starts[k] === i + 1), name = on.length ? on.map(k => V.list[k].n).join(', ') : V.list[last].n + ', continued', odd = on.filter(k => V.loose[k]);
      if (on.length) last = on[on.length - 1];
      return `<figure><figcaption><b>${i + 1}</b> <span>${esc(name)}</span></figcaption>${odd.length ? `<p class="tlodd">Check this page. ${odd.length < on.length ? esc(odd.map(k => V.list[k].n).join(', ')) + ' uses' : 'This song uses'} a font the PDF doesn’t have, so the Word file is safer.</p>` : ''}` +
        `<canvas data-i="${i}" role="img" aria-label="Page ${i + 1}: ${esc(name)}" width="0" height="0" style="aspect-ratio:${p.w}/${p.h}"></canvas></figure>`; }).join('');
    eye = new IntersectionObserver(es => es.forEach(e => { const c = e.target; if (e.isIntersecting) paint(c); else { c.width = c.height = 0; } }), { root: box, rootMargin: '60% 0px' });
    box.querySelectorAll('canvas').forEach(c => eye.observe(c));
  }
  const paint = c => V.pages[+c.dataset.i].paint(c, Math.min(2400, c.clientWidth * Math.max(2, devicePixelRatio || 1)));
  function zoom(on, c, fx, fy) {
    const box = $('tlPages'); box.classList.toggle('big', on); $('tlPvZ').textContent = on ? 'Zoom out' : 'Zoom in'; $('tlPvZ').setAttribute('aria-pressed', String(on));
    if (c) { const r = c.getBoundingClientRect(), b = box.getBoundingClientRect(); box.scrollBy(r.left + r.width * fx - (b.left + b.width / 2), r.top + r.height * fy - (b.top + b.height / 2)); }
    box.querySelectorAll('canvas').forEach(x => { if (x.width) paint(x); });
  }
  const isBig = () => $('tlPages').classList.contains('big');
  $('tlPages').addEventListener('click', e => { const c = e.target.closest('canvas'); if (!c) return; const r = c.getBoundingClientRect(); zoom(!isBig(), c, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); });
  $('tlPvZ').onclick = () => { // keeps the page in the middle of the screen
    const b = $('tlPages').getBoundingClientRect(), mid = b.top + b.height / 2, c = [...$('tlPages').querySelectorAll('canvas')].find(x => x.getBoundingClientRect().bottom > mid) || null, r = c && c.getBoundingClientRect();
    zoom(!isBig(), c, isBig() ? .5 : .25, r ? Math.max(0, (mid - r.top) / r.height) : 0); };
  $('tlSee').onclick = async e => { const b = e.currentTarget; $('tlErr').textContent = '';
    if (!(await look(b, $('tlErr'))) || $('tlMake').hidden || document.body.dataset.view !== 'tools') return;
    zoom(false); openModal('tlView', 'tlPvX'); $('tlPages').scrollTo(0, 0); };
  const again = async (v, b) => { if (v === flow) return; setFlow(v); if (await look(b, $('tlPvN'))) $('tlPages').scrollTo(0, 0); };
  $('tlPvPage').onclick = e => again(false, e.currentTarget); $('tlPvFlow').onclick = e => again(true, e.currentTarget);
  $('tlPvX').onclick = () => closeModal('tlView');
  $('tlPvPdf').onclick = () => { closeModal('tlView'); $('tlPdf').click(); }; $('tlPvDocx').onclick = () => { closeModal('tlView'); $('tlDocx').click(); };

  $('tlDone').addEventListener('click', async e => {
    if (e.target.id !== 'tlShare' || !made) return;
    try { await navigator.share({ files: [made], title: made.name.replace(/\.\w+$/, '') }); } catch (er) { if (!er || er.name !== 'AbortError') toast('The file could not be shared. It is in your downloads.'); }
  });

  /* ---------- add a song, or change a key ---------- */
  let F = null; // { id (changing the key), key, data, pics }
  function openSong(s) {
    F = { id: s ? s.id : '', key: s ? s.k : '', data: null };
    $('tlTitle').textContent = s ? s.n : 'Add a song'; $('tlFileBox').hidden = $('tlSongBox').hidden = !!s;
    $('tlFileRow').hidden = true; $('tlPickT').textContent = 'Choose file'; $('tlSong').value = ''; $('tlSErr').textContent = ''; $('tlSave').textContent = s ? 'Save key' : 'Add song';
    hint(); keys(); openModal('tlModal', 'tlCancel');
  }
  const hint = m => { $('tlHint').textContent = m || (F.id ? '' : 'Saved in the Worship Songs folder in Drive.'); };
  function keys() { const l = F.key && !KEYS.includes(F.key) ? KEYS.concat(F.key) : KEYS; $('tlKey').innerHTML = l.map(k => `<button type="button" data-k="${esc(k)}" aria-pressed="${k === F.key}">${esc(k)}</button>`).join(''); }
  $('tlAdd').onclick = () => openSong(null);
  $('tlCancel').onclick = () => closeModal('tlModal');
  $('tlKey').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; const k = b.dataset.k; F.key = F.key === k ? '' : k; keys(); const n = [...$('tlKey').children].find(x => x.dataset.k === k); if (n) n.focus(); };
  $('tlPickF').addEventListener('change', async e => {
    const f = e.target.files[0], form = F; e.target.value = ''; if (!f) return; $('tlSErr').textContent = '';
    const no = m => { if (form === F) $('tlSErr').textContent = m; };
    if (!/\.docx$/i.test(f.name)) return no('Use a Word file that ends in .docx. In Word, choose Save As to change an older file or a PDF.');
    if (f.size > MAX_MB * 1048576) return no(f.name + ' is over ' + MAX_MB + ' MB.');
    try {
      const bytes = new Uint8Array(await f.arrayBuffer()); await engine(); const s = await SONGFILE.open(bytes), g = SONGFILE.guess(s, f.name);
      if (form !== F) return;
      F.data = bytes; F.key = g.key || ''; $('tlSong').value = g.title.slice(0, 100); $('tlFile').textContent = f.name; $('tlFileRow').hidden = false; $('tlPickT').textContent = 'Change file';
      hint((g.key ? 'The key is worked out from the chords. Please check it.' : 'No key was found. Choose one.') + (s.pictures ? ' Pictures in this file are left out when songs are combined.' : '')); keys();
    } catch (er) { no(er.userMessage || 'That file could not be read. Please try again.'); }
  });
  const to64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };
  $('tlSave').onclick = e => {
    const err = $('tlSErr'), title = $('tlSong').value.trim(); err.textContent = '';
    if (!F.id && !F.data) { err.textContent = 'Choose the Word file.'; return; }
    if (!F.id && !title) { err.textContent = 'Give the song a title.'; $('tlSong').focus(); return; }
    const form = F;
    return busy(e.currentTarget, F.id ? 'Saving…' : 'Adding…', async () => {
      const j = await BHBC.call('songsave', form.id ? { id: form.id, key: form.key } : { name: title, key: form.key, data: to64(form.data) });
      if (!j.ok) throw fail(j.error || 'Not saved. Please try again.');
      if (form.data) files.set(j.song.id, { m: j.song.m, bytes: form.data });
      songs = songs.filter(s => s.id !== j.song.id).concat(j.song).sort((a, b) => a.n.localeCompare(b.n)); store(LKEY, { me: me(), songs });
      closeModal('tlModal'); if (!form.id) { fil = ''; $('tlSearch').value = ''; } draw(); toast(form.id ? 'Key saved.' : 'Song added.');
      if (!form.id) { const r = [...$('tlList').querySelectorAll('input')].find(x => x.value === j.song.id); if (r) r.closest('.tlrow').scrollIntoView({ block: 'center' }); }
    }, err);
  };

  const show = () => { if (document.body.dataset.view !== 'tools' || !me()) return; const was = who; mine(); if (was !== who) { $('tlPick').hidden = false; $('tlMake').hidden = true; } draw(); if (!asked) get(); };
  document.addEventListener('viewchange', show); document.addEventListener('bhbcdata', () => { if (who !== me()) show(); });
  show();
})();
