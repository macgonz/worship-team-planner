/* Hopefuls tab: Tools. Pick songs, lyrics only or with chords, choose the key each is played in, set the order, and get them as one Word or PDF file in two columns.
   The files are put together on this device by js/songfile.js. The Worship Team and admins can use it; the script checks too. */
'use strict';
(function () {
  const LKEY = 'bhbc-songs', PKEY = 'bhbc-tools', MAX = 30, MAX_MB = 10;
  const KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const me = () => (BHBC.me && BHBC.me.name) || '';
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, '');
  const fail = m => Object.assign(new Error(m), { userMessage: m });

  // two sets, each with its own list and picks: type 'l' lyrics only, 'c' with chords
  let type = 'c', all = {}, sets = {}, states = {}, asked = {};
  let songs = null, state = '', fil = ''; // of the type on screen; state: '' ok, 'old' script, 'fail'
  let to = {}; // song id -> the key it is played in, when that isn't the key it is written in; kept on this device
  let alone = {}; // song id -> { name of a part: the key only that part is played in }, for the files made on this device
  let cuts = {}; // song id -> { m, n: names of the parts left out, x: their numbers }, for the file as it was then; on this device too
  let picks = [], name = '', named = false, who = null, made = null;
  const files = new Map(); // song id -> { m, bytes }, kept while the app is open
  // another person on this phone starts with an empty list
  function mine() {
    if (who === me()) return;
    who = me(); asked = {}; states = {}; files.clear(); made = null; fil = '';
    // before v3.57 there was one list, with chords
    const c = load(LKEY), p = load(PKEY), was = (o, k) => o && o.me === who && o[k] ? Array.isArray(o[k]) ? { c: o[k] } : o[k] : {};
    all = was(c, 'songs'); sets = was(p, 'picks'); type = p && p.me === who && p.type === 'l' ? 'l' : 'c'; to = p && p.me === who && p.keys || {}; cuts = p && p.me === who && p.cuts || {}; alone = p && p.me === who && p.alone || {}; oldCuts(); use();
  }
  const use = () => { songs = all[type] || null; picks = sets[type] || []; state = states[type] || ''; };
  // before v4.39 a part could be called Verse 3 (Soft), (Loud) or by its first words
  const oldCuts = () => Object.keys(cuts).forEach(id => { const c = cuts[id], n = [...new Set((c.n || []).map(x => x.replace(/\s*\((?!\d+(?:st|nd|rd|th)\)).*?\)/g, '').trim()).filter(x => /^[A-Z]/.test(x) && !/^(Time|Chords)\b/.test(x)))]; if (!n.length) delete cuts[id]; else Object.assign(c, { n, x: n.map((_, i) => i) }); });
  const keepPicks = () => { sets[type] = picks; store(PKEY, { me: me(), type, picks: sets, keys: to, cuts, alone }); };
  const minor = k => /m$/.test(k), keyOf = s => { const k = to[s.id]; return k && s.k && minor(k) === minor(s.k) ? k : s.k; };
  const PEN = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.5 20H21"/><path d="M16.6 3.9a2.1 2.1 0 0 1 3 3L7.5 19 3.5 20l1-4z"/></svg>';
  const editBtn = s => { const k = type === 'c' ? keyOf(s) : ''; return `<button type="button" class="tlk" data-key="${esc(s.id)}" aria-label="Change ${esc(s.n)}${k ? '. Key of ' + esc(k) : ''}">${PEN}</button>`; };
  const cutOf = s => { const c = cuts[s.id]; return c && c.m === s.m ? c : { x: [], n: [] }; }, without = c => c.x.length > 2 ? c.x.length + ' parts left out' : 'Without ' + c.n.join(' and ');
  // what was changed for this song, under its title
  // the parts of a song with a key of their own, without those left out: [[name, key]]
  const aloneOf = s => type !== 'c' || !s.k ? [] : Object.entries(alone[s.id] || {}).filter(([n, k]) => minor(k) === minor(s.k) && !cutOf(s).n.includes(n));
  const partsIn = l => { const one = l.length > 1 && l.every(x => x[1] === l[0][1]); return l.length > 2 ? l.length + ' parts in ' + (one ? l[0][1] : 'other keys') : one ? l[0][0] + ' and ' + l[1][0] + ' in ' + l[0][1] : l.map(([n, k]) => n + ' in ' + k).join(' and '); };
  const notes = s => { const k = type === 'c' ? keyOf(s) : s.k, c = cutOf(s); return (k !== s.k ? `<small>Key of ${esc(k)}</small>` : '') + (aloneOf(s).length ? `<small>${esc(partsIn(aloneOf(s)))}</small>` : '') + (c.x.length ? `<small>${esc(without(c))}</small>` : ''); };
  const keepSongs = () => { all[type] = songs; store(LKEY, { me: me(), songs: all }); };
  const byId = id => (songs || []).find(s => s.id === id);

  async function get() {
    const t = type, by = me(); asked[t] = true;
    const end = (st, err) => { if (by !== who) return err; states[t] = st; if (st) asked[t] = false; if (t === type) { state = st; draw(); } return err; };
    try {
      const j = await BHBC.call('songs', { type: t });
      if (!j.ok) return end(/unknown action/i.test(j.error || '') ? 'old' : 'fail', j.error);
      if (t === 'l' && j.type !== 'l') return end('old', 'Lyrics are not switched on yet.'); // a script from before v3.57 answers with the chords
      if (by !== who) return '';
      all[t] = j.songs; store(LKEY, { me: by, songs: all });
      let moved = false; j.songs.forEach(s => (s.p || []).forEach(o => { if ((sets[t] || []).includes(o) || to[o] || cuts[o] || alone[o]) { follow(o, s); moved = true; } })); // its words were changed on another phone
      const ids = new Set(j.songs.map(s => s.id)), had = sets[t] || [], now = had.filter(id => ids.has(id)); sets[t] = now;
      if (t === type) use(); if (moved || now.length !== had.length) store(PKEY, { me: by, type, picks: sets, keys: to, cuts, alone });
      return end('', '');
    } catch (e) { return end('fail', 'No connection. Please try again.'); }
  }

  /* ---------- pick ---------- */
  // wide screens: the songs and the file stand beside each other, so there is no second step
  const wide = matchMedia('(min-width:1000px)');
  function both() {
    const w = wide.matches; $('tlNone').hidden = !w || !!picks.length;
    if (w) { $('tlPick').hidden = $('tlMake').hidden = false; first(); } else if (!$('tlPick').hidden) $('tlMake').hidden = true;
  }
  const first = () => { if (!named) name = 'Sunday Worship, ' + fmt(nextSunday(), { month: 'long', day: 'numeric' }); if ($('tlName').value !== name && document.activeElement !== $('tlName')) $('tlName').value = name; };
  wide.addEventListener('change', () => { if (!wide.matches) $('tlPick').hidden = false; draw(); });
  function draw() {
    const usable = !!songs && state !== 'old', L = type === 'l';
    $('tlTypeL').setAttribute('aria-pressed', String(L)); $('tlTypeC').setAttribute('aria-pressed', String(!L));
    $('tlAdd').hidden = !usable; $('tlSearch').disabled = !usable;
    $('tlSearch').placeholder = usable ? 'Search ' + plural(songs.length, 'song') : 'Search songs';
    const have = KEYS.filter(k => usable && songs.some(s => s.k === k)).concat(usable ? [...new Set(songs.map(s => s.k))].filter(k => k && !KEYS.includes(k)).sort() : []);
    if (fil && !have.includes(fil)) fil = '';
    $('tlKeys').innerHTML = have.length ? ['', ...have].map(k => `<button type="button" data-k="${esc(k)}" aria-pressed="${k === fil}">${k ? esc(k) : 'All keys'}</button>`).join('') : '';
    $('tlKeys').hidden = !have.length; list(); bar(); both(); if (!held) order();
  }
  function setType(t) { if (t === type) return; type = t; use(); keepPicks(); fil = ''; stale(); draw(); if (!asked[t]) get(); }
  $('tlTypeL').onclick = () => setType('l'); $('tlTypeC').onclick = () => setType('c');
  function list() {
    const box = $('tlList'), say = (a, b) => { box.innerHTML = `<div class="card pad mnempty"><p>${a}</p>${b ? `<p class="sub">${b}</p>` : ''}</div>`; };
    if (state === 'old') { box.innerHTML = oldScript(type === 'l' ? 'Lyrics are' : 'Worship Team Tools are'); return; }
    if (!songs) { if (state !== 'fail') return say('Getting the songs…'); say('The songs could not be loaded.'); box.firstChild.insertAdjacentHTML('beforeend', '<button type="button" data-again="1">Try again</button>'); return; }
    const words = plain($('tlSearch').value).split(' ').filter(Boolean);
    const rows = songs.filter(s => (!fil || s.k === fil) && words.every(w => plain(s.n).includes(w)));
    if (!rows.length) return say(songs.length ? 'No song matches.' : 'No songs yet.', songs.length ? type === 'l' ? 'Try fewer letters.' : 'Try fewer letters or another key.' : 'Tap Add song to add the first one.');
    box.innerHTML = '<div class="card">' + rows.map(s => `<div class="tlrow"><label><input type="checkbox" value="${esc(s.id)}"${picks.includes(s.id) ? ' checked' : ''}><span>${esc(s.n)}${notes(s)}</span></label>` +
      editBtn(s) + '</div>').join('') + '</div>';
  }
  function bar() { $('tlBar').hidden = !picks.length || wide.matches; $('tlNone').hidden = !wide.matches || !!picks.length; $('tlCount').textContent = plural(picks.length, 'song') + ' picked'; }
  $('tlSearch').oninput = list;
  $('tlKeys').onclick = e => { const b = e.target.closest('[data-k]'); if (b) { fil = b.dataset.k; draw(); const n = [...$('tlKeys').children].find(x => x.dataset.k === fil); if (n) n.focus(); } };
  $('tlList').addEventListener('change', e => {
    const id = e.target.value;
    if (e.target.checked) { if (picks.length >= MAX) { e.target.checked = false; toast('Up to ' + MAX + ' songs in one file.'); return; } picks.push(id); } else picks = picks.filter(x => x !== id);
    keepPicks(); bar(); if (wide.matches) { stale(); order(); }
  });
  $('tlList').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.again) { state = ''; draw(); get(); } else if (b.dataset.key) askKey(byId(b.dataset.key));
  });
  $('tlClear').onclick = () => { picks = []; keepPicks(); draw(); };

  /* ---------- order and make ---------- */
  const nextSunday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + (7 - d.getDay()) % 7); return d; };
  function step(make) {
    if (wide.matches) { list(); bar(); order(); return; }
    $('tlPick').hidden = make; $('tlMake').hidden = !make; if (!make) { list(); bar(); }
    if (make) { first(); $('tlName').value = name; order(); }
    scrollTo(0, 0);
  }
  $('tlNext').onclick = () => { step(true); $('tlBack').focus({ preventScroll: true }); };
  $('tlBack').onclick = () => step(false);
  $('tlName').oninput = e => { name = e.target.value; named = !!name.trim(); stale(); };
  // a finished file no longer matches once something changes
  function stale() { made = null; $('tlDone').hidden = true; $('tlErr').textContent = ''; }
  let open = '', held = null; // the song whose places are shown; the song being dragged
  const still = matchMedia('(prefers-reduced-motion:reduce)');
  function order() {
    const l = picks.map(byId).filter(Boolean); if (!l.some(s => s.id === open)) open = '';
    $('tlOrdH').hidden = l.length < 2; $('tlOrdK').textContent = type === 'l' ? ' Tap the pencil to leave out verses.' : ' Tap the pencil to change its key or leave out verses.';
    $('tlOrder').innerHTML = l.map((s, i) => `<li data-id="${esc(s.id)}"${s.id === open ? ' class="open"' : ''}><div class="tlo"><button type="button" class="tlot" aria-expanded="${s.id === open}"><i>${i + 1}</i><b>${esc(s.n)}${notes(s)}</b></button>${editBtn(s)}` +
      `<button type="button" class="tlmv" aria-label="Move ${esc(s.n)}. Use the up and down arrow keys."></button>${X(s, i)}</div>` +
      (s.id === open && l.length > 1 ? `<div class="tlto">${'<p>Move to</p><div role="group" aria-label="Move to">' + l.map((x, n) => `<button type="button" data-to="${n}"${n === i ? ' aria-current="true" disabled' : ''}>${n + 1}</button>`).join('') + '</div>'}</div>` : '') + '</li>').join('');
  }
  const X = (s, n) => `<button type="button" class="tlx" data-x="${esc(s.id)}" aria-label="Remove ${esc(s.n)}"></button>`;
  // take a song out, with a way back
  function remove(id, after) {
    const at = picks.indexOf(id), t = type, s = byId(id); if (at < 0) return;
    reorder(() => { picks = picks.filter(x => x !== id); }); if (!picks.length) step(false); else if (wide.matches) list(); after();
    toastAction(s.n + ' removed.', 'Undo', () => {
      if (t !== type || picks.includes(id) || picks.length >= MAX) return;
      reorder(() => { picks.splice(Math.min(at, picks.length), 0, id); }); if (!$('tlPick').hidden) { list(); bar(); } after();
    });
  }
  const rows = () => [...$('tlOrder').children], rowOf = id => rows().find(l => l.dataset.id === id);
  // change the list; every song slides from its old place to the new one
  function reorder(change) {
    const was = new Map(rows().map(l => [l.dataset.id, l.getBoundingClientRect().top]));
    change(); keepPicks(); stale(); order();
    if (!still.matches) rows().forEach(l => { const d = was.has(l.dataset.id) ? was.get(l.dataset.id) - l.getBoundingClientRect().top : 0; if (d) l.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 200, easing: 'cubic-bezier(.2,.7,.3,1)' }); });
  }
  function moveTo(id, to) {
    const from = picks.indexOf(id); if (from < 0 || to < 0 || to >= picks.length || to === from) return false;
    reorder(() => { picks.splice(from, 1); picks.splice(to, 0, id); }); $('tlSay').textContent = byId(id).n + ' is now number ' + (to + 1) + '.'; return true;
  }
  let dropped = 0;
  $('tlOrder').addEventListener('click', e => {
    const b = e.target.closest('button'), li = e.target.closest('li'); if (!b || !li || Date.now() - dropped < 350) return; const id = li.dataset.id;
    if (b.dataset.key) askKey(byId(id));
    else if (b.dataset.to) { open = ''; moveTo(id, +b.dataset.to); const r = rowOf(id); r.querySelector('.tlot').focus({ preventScroll: true }); r.scrollIntoView({ block: 'nearest' }); }
    else if (b.matches('.tlx')) remove(id, () => { const f = $('tlOrder').querySelector('.tlot'); if (f && !$('tlMake').hidden) f.focus({ preventScroll: true }); });
    else if (b.matches('.tlot')) { open = open === id ? '' : id; order(); const r = rowOf(id); r.querySelector('.tlot').focus({ preventScroll: true }); if (open) r.scrollIntoView({ block: 'nearest' }); }
  });
  $('tlOrder').addEventListener('keydown', e => {
    if (!e.target.matches('.tlmv,.tlot') || !/^Arrow(Up|Down)$/.test(e.key)) return; e.preventDefault();
    const c = e.target.matches('.tlmv') ? '.tlmv' : '.tlot', id = e.target.closest('li').dataset.id; open = '';
    if (moveTo(id, picks.indexOf(id) + (e.key === 'ArrowUp' ? -1 : 1))) rowOf(id).querySelector(c).focus();
  });
  // Dragging: at once from the handle or with a mouse; on a phone, hold the song for a moment first, so the page can still be scrolled.
  $('tlOrder').addEventListener('pointerdown', e => {
    const top = e.target.closest('.tlo'); if (!top || e.button || held || picks.length < 2 || e.target.closest('.tlx,.tlk')) return;
    const id = top.closest('li').dataset.id, grip = !!e.target.closest('.tlmv'), touch = e.pointerType !== 'mouse', y0 = e.clientY, x0 = e.clientX;
    let y = y0, timer = 0, li, all, from, to, tops, hs, s0, raf = 0;
    const lift = () => {
      if (open) { open = ''; order(); }
      li = rowOf(id); all = rows(); from = to = all.indexOf(li); s0 = scrollY; held = id;
      tops = all.map(l => l.offsetTop); hs = all.map(l => l.offsetHeight);
      li.classList.add('drag'); $('tlOrder').classList.add('moving'); if (touch && navigator.vibrate) navigator.vibrate(12);
      // the row may have moved when the open one closed: keep it under the finger
      const r = li.getBoundingClientRect(); y1 = y < r.top || y > r.bottom ? r.top + r.height / 2 : y; go(); tick();
    };
    let y1 = y0;
    const go = () => {
      const d = Math.max(-tops[from], Math.min(tops[all.length - 1] + hs[all.length - 1] - tops[from] - hs[from], y - y1 + scrollY - s0)), mid = tops[from] + d + hs[from] / 2;
      li.style.transform = `translateY(${d}px)`;
      const n = all.filter((l, i) => i !== from && tops[i] + hs[i] / 2 < mid + (i < from ? 0 : hs[from] / 2) - (i < from ? hs[from] / 2 : 0)).length;
      to = n; all.forEach((l, i) => { if (i !== from) l.style.transform = i > from && i <= to ? `translateY(${-hs[from]}px)` : i < from && i >= to ? `translateY(${hs[from]}px)` : ''; });
      all.forEach((l, i) => { l.querySelector('i').textContent = 1 + (i === from ? to : i > from && i <= to ? i - 1 : i < from && i >= to ? i + 1 : i); });
    };
    // scrolls near an edge, when moving toward it
    const tick = () => { const v = wide.matches ? 0 : y < 120 && y < y1 - 12 ? -(120 - y) / 8 : y > innerHeight - 130 && y > y1 + 12 ? (y - innerHeight + 130) / 8 : 0; if (v) { const b = scrollY; scrollBy(0, v); if (scrollY !== b) go(); } raf = requestAnimationFrame(tick); };
    const move = v => {
      if (v.pointerId !== e.pointerId) return; y = v.clientY;
      if (held) return go();
      const far = Math.hypot(v.clientX - x0, y - y0);
      if (!touch && far > 4) lift(); else if (touch && far > 9) end(v); // that was a scroll
    };
    const hold = v => { if (held && v.cancelable) v.preventDefault(); };
    const end = v => {
      if (v.pointerId !== undefined && v.pointerId !== e.pointerId) return;
      clearTimeout(timer); cancelAnimationFrame(raf); removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); removeEventListener('touchmove', hold);
      if (!held) return; held = null; dropped = Date.now(); $('tlOrder').classList.remove('moving');
      const at = v.type === 'pointercancel' ? from : to;
      const seen = new Map(all.map(l => [l, l.getBoundingClientRect().top])); all.forEach(l => { l.style.transform = ''; }); li.classList.remove('drag');
      if (at !== from) { const ref = all.filter(l => l !== li)[at] || null; $('tlOrder').insertBefore(li, ref); picks.splice(picks.indexOf(id), 1); picks.splice(at, 0, id); keepPicks(); stale(); $('tlSay').textContent = byId(id).n + ' is now number ' + (at + 1) + '.'; }
      rows().forEach((l, i) => { l.querySelector('i').textContent = i + 1; });
      if (!still.matches) { const d = seen.get(li) - li.getBoundingClientRect().top; if (d) li.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 160, easing: 'ease-out' }); }
    };
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end); addEventListener('touchmove', hold, { passive: false });
    if (grip) { if (touch) e.preventDefault(); lift(); } else if (touch) timer = setTimeout(lift, 260);
  });
  $('tlOrder').addEventListener('contextmenu', e => { if (e.target.closest('.tlo')) e.preventDefault(); });

  const un64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  async function engine() { if (!window.SONGFILE) await lib('js/songfile.js', () => window.SONGFILE); await SONGFILE.load(); }
  // the Word files of these songs, from memory where they were loaded before
  async function fetchAll(list) {
    const kind = type;
    const need = () => list.filter(s => { const f = files.get(s.id); return !f || f.m !== s.m; });
    for (let left = need(); left.length;) {
      let j; try { j = await BHBC.call('songfiles', { type: kind, ids: left.map(s => s.id) }); } catch (e) { throw fail('The songs could not be loaded. Check the connection and try again.'); }
      if (!j.ok) throw fail(j.error || 'The songs could not be loaded.');
      left.forEach(s => { if (j.files[s.id]) files.set(s.id, { m: s.m, bytes: un64(j.files[s.id]) }); });
      const gone = left.find(s => s.id in j.files && !j.files[s.id]); if (gone) throw fail(gone.n + ' could not be opened. It may have been removed from the songs folder in Drive.');
      const now = need(); if (now.length === left.length) throw fail('The songs could not be loaded. Please try again.'); left = now;
    }
    return list.map(s => files.get(s.id).bytes);
  }
  // what the file maker needs for each song
  const forFile = (list, bytes) => list.map((s, i) => { const k = type === 'c' ? keyOf(s) : ''; return { bytes: bytes[i], name: s.n, was: s.o || '', from: s.k, to: k !== s.k ? k : '', skip: cutOf(s).n, keys: aloneOf(s) }; });
  const mix = () => picks.map(id => { const s = byId(id); return id + (s ? (type === 'c' ? keyOf(s) : '') + '/' + cutOf(s).n.join() + '/' + aloneOf(s).join() : ''); }).join();
  const canShare = f => !!(navigator.canShare && navigator.canShare({ files: [f] }));
  async function make(kind, btn) {
    stale(); const list = picks.map(byId).filter(Boolean), sort = type, now = () => [type, mix(), name].join('|'), mark = now();
    await busy(btn, 'Making…', async () => {
      const [bytes] = await Promise.all([fetchAll(list), engine()]);
      let out; try { out = await SONGFILE.make(forFile(list, bytes), kind, sort); } catch (e) { throw e.userMessage ? e : fail('The file could not be made. Try again, or leave out the song you added last.'); }
      const file = safeName(name || 'Songs') + '.' + kind;
      saveFile(file, out.blob);
      if (mark !== now()) return; // changed while it was being made
      made = new File([out.blob], file, { type: out.blob.type });
      const loose = list.filter((s, i) => out.loose[i]).map(s => s.n);
      $('tlDone').innerHTML = `<p><b>${esc(file)}</b> is downloaded: ${plural(list.length, 'song')}${', ' + plural(out.pages, 'page')}.</p>` +
        (loose.length ? `<p class="sub">Check the chords in ${esc(loose.join(', '))}. ${loose.length === 1 ? 'It uses a font' : 'They use fonts'} the app doesn’t have, so a chord may sit a little off its word.</p>` : '') +
        (canShare(made) ? '<button type="button" id="tlShare">Share file</button>' : '');
      $('tlDone').hidden = false; $('tlDone').scrollIntoView({ block: 'nearest' });
    }, $('tlErr'));
  }
  // the PDF goes to a Sunday of the Worship Team (js/teamsongs.js)
  $('tlTeam').onclick = () => {
    const list = picks.map(byId).filter(Boolean), sort = type; if (!list.length) return; $('tlErr').textContent = '';
    const one = async () => { const [bytes] = await Promise.all([fetchAll(list), engine()]); return SONGFILE.make(want(bytes), 'pdf', sort); };
    const want = (now => bytes => forFile(list, bytes).map((f, i) => Object.assign(f, now[i])))(forFile(list, []).map(f => ({ to: f.to, skip: f.skip, keys: f.keys }))); // the keys and verses as they are now
    BHBC_TS.choose({ name: named ? safeName(name) : '', build: one }); // no name typed: it is named after the Sunday chosen
  };
  $('tlPdf').onclick = e => make('pdf', e.currentTarget);
  $('tlDocx').onclick = e => make('docx', e.currentTarget);

  /* ---------- preview ---------- */
  let V = null, eye = null; // V: { pages, starts, loose, list }
  async function build() {
      const list = picks.map(byId).filter(Boolean), sort = type, mark = mix();
      const [bytes] = await Promise.all([fetchAll(list), engine()]);
      let p; try { p = await SONGFILE.preview(forFile(list, bytes), sort); } catch (e) { throw e.userMessage ? e : fail('The preview could not be made. Try again, or leave out the song you added last.'); }
      if (mark !== mix() || sort !== type) return build(); // a song was taken out meanwhile
      V = Object.assign(p, { list }); pages(); return true;
  }
  const look = (btn, msg) => picks.length ? busy(btn, 'Opening…', build, msg) : false;
  // after a song was removed (or put back) in the preview: the same place in the new pages
  async function again() {
    if ($('tlView').hidden) return; if (!picks.length) return closeModal('tlView');
    const box = $('tlPages'), y = box.scrollTop; box.classList.add('wait'); $('tlPvN').textContent = 'Updating…';
    try { await build(); box.scrollTop = y; } catch (e) { closeModal('tlView'); $('tlErr').textContent = e.userMessage || 'The preview could not be made. Please try again.'; } finally { box.classList.remove('wait'); }
  }
  // pages near the screen are drawn, the others are let go, so long files don't fill the phone's memory
  function pages() {
    const box = $('tlPages'), n = V.pages.length; if (eye) eye.disconnect();
    $('tlPvN').textContent = plural(V.list.length, 'song') + ', ' + plural(n, 'page');
    let last = 0;
    box.innerHTML = V.pages.map((p, i) => {
      const on = V.list.map((s, k) => k).filter(k => V.starts[k] === i + 1), name = on.length ? on.map(k => V.list[k].n).join(', ') : V.list[last].n + ', continued', odd = on.filter(k => V.loose[k]);
      if (on.length) last = on[on.length - 1];
      return `<figure><figcaption><b>${i + 1}</b> ${on.length ? on.map(k => `<span class="tlpvn"><span>${esc(V.list[k].n)}</span>${X(V.list[k])}</span>`).join('') : `<span>${esc(name)}</span>`}</figcaption>${odd.length ? `<p class="tlodd">Check the chords in ${esc(odd.map(k => V.list[k].n).join(', '))}. A chord may sit a little off its word.</p>` : ''}` +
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
  $('tlPages').addEventListener('click', e => { const x = e.target.closest('.tlx'); if (x) return remove(x.dataset.x, again); const c = e.target.closest('canvas'); if (!c) return; const r = c.getBoundingClientRect(); zoom(!isBig(), c, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); });
  $('tlPvZ').onclick = () => { // keeps the page in the middle of the screen
    const b = $('tlPages').getBoundingClientRect(), mid = b.top + b.height / 2, c = [...$('tlPages').querySelectorAll('canvas')].find(x => x.getBoundingClientRect().bottom > mid) || null, r = c && c.getBoundingClientRect();
    zoom(!isBig(), c, isBig() ? .5 : .25, r ? Math.max(0, (mid - r.top) / r.height) : 0); };
  $('tlSee').onclick = async e => { const b = e.currentTarget; $('tlErr').textContent = '';
    if (!(await look(b, $('tlErr'))) || $('tlMake').hidden || document.body.dataset.view !== 'tools') return;
    zoom(false); openModal('tlView', 'tlPvX'); $('tlPages').scrollTo(0, 0); };
  $('tlPvX').onclick = () => closeModal('tlView');
  $('tlPvPdf').onclick = () => { closeModal('tlView'); $('tlPdf').click(); }; $('tlPvDocx').onclick = () => { closeModal('tlView'); $('tlDocx').click(); };

  $('tlDone').addEventListener('click', async e => {
    if (e.target.id !== 'tlShare' || !made) return;
    try { await navigator.share({ files: [made], title: made.name.replace(/\.\w+$/, '') }); } catch (er) { if (!er || er.name !== 'AbortError') toast('The file could not be shared. It is in your downloads.'); }
  });

  /* ---------- add a song, or change a key ---------- */
  let F = null; // { id (an existing song), key, data, type, play: choosing the key to play it in }
  const MINOR = ['Am', 'Bbm', 'Bm', 'Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m'];
  // the key to play a song in, and the verses to leave out: for the files made on this device only. Nothing changes in Drive
  function askKey(s) {
    if (!s) return; openSong(s); F.play = true; F.key = type === 'c' ? keyOf(s) : ''; $('tlSave').textContent = 'Save'; hint('');
    if (type === 'c') { $('tlFix').textContent = 'Not written in ' + s.k + '? Correct it'; keys(); if (s.k) say(); }
    $('tlKeyBox').classList.add('play'); $('tlPartK').hidden = type !== 'c' || !s.k; whole(); $('tlPartH').textContent = '';
    $('tlParts').hidden = $('tlDel').hidden = $('tlRen').hidden = $('tlWords').hidden = false; $('tlWords').innerHTML = '<span>' + (type === 'l' ? 'Edit words' : 'Edit words and chords') + '</span>' + NEXT; verses(s);
  }
  /* the words and chords themselves, for everyone. Each chord is in brackets before the letter it is played on: that way it stays with its word */
  const NEXT = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
  let E = null; const drafts = new Map(); // E: { s, type, title, was: the text as it was }; drafts: text that was not saved yet, while the app is open
  const edErr = m => { $('tlEdErr').textContent = m || ''; if (m) $('tlEdErr').scrollIntoView({ block: 'nearest' }); };
  async function loadOther() { // the other list may not have been opened yet
    const t = other(), by = me(); if (all[t]) return;
    try { const j = await BHBC.call('songs', { type: t }); if (j.ok && by === me() && (j.type || 'c') === t) { all[t] = j.songs; store(LKEY, { me: by, songs: all }); } } catch (e) { console.error(e); }
  }
  $('tlWords').onclick = e => { const s = byId(F.id), t = type; if (!s) return; $('tlSErr').textContent = '';
    return busy(e.currentTarget, 'Opening…', async () => {
      const [[bytes]] = await Promise.all([fetchAll([s]), engine()]), x = await SONGFILE.textOf(bytes, s.n, s.o); if (!F || F.id !== s.id || $('tlModal').hidden) return;
      E = { s, type: t, title: x.title, was: x.text }; const d = drafts.get(s.id), old = d && d.m === s.m && d.text !== x.text;
      closeModal('tlModal'); $('tlEdT').textContent = s.n; $('tlEdX').value = old ? d.text : x.text; $('tlEdL').textContent = t === 'l' ? 'Words' : 'Words and chords'; $('tlEdTwin').checked = false; $('tlEdTw').hidden = true; edErr(''); side(false);
      $('tlEdH').innerHTML = (t === 'l' ? '' : 'Each chord is in <b>[ ]</b>, right before the letter where it is played. To add one, tap the place in the words, then tap the chord.<br>') + 'A name alone, like <b>Chorus</b>, repeats its words.';
      if (t === 'c' && keyOf(s) !== s.k) $('tlEdH').innerHTML += '<br>This is the song in ' + esc(s.k) + ', as it is in Drive. Your files are still made in ' + esc(keyOf(s)) + '.';
      chips(); openModal('tlEdit', 'tlEdW'); $('tlEdX').scrollTop = 0; $('tlEdX').setSelectionRange(0, 0); if (old) toast('Your changes that were not saved are still here.');
      if (t === 'c') { const now = E; await loadOther(); if (E === now) $('tlEdTw').hidden = !twin(s); }
    }, $('tlSErr')); };
  // the chords of this song, to tap: on a phone the brackets are hard to find
  function chips() {
    const box = $('tlEdC'); box.hidden = E.type === 'l'; if (box.hidden) return; const n = new Map(); $('tlEdX').value.replace(/\[([^\[\]\s]+)\]/g, (_, c) => n.set(c, (n.get(c) || 0) + 1));
    const l = [...n].sort((a, b) => b[1] - a[1]).map(x => x[0]).filter(c => /^[A-G]/.test(c)).slice(0, 14); box.innerHTML = l.map(c => `<button type="button" data-c="${esc(c)}" aria-label="Add the chord ${esc(c)}">${esc(c)}</button>`).join('') + '<button type="button" data-c="">Other</button>';
  }
  $('tlEdC').addEventListener('pointerdown', e => { if (e.target.closest('button')) e.preventDefault(); }); // the keyboard and the place in the words stay
  $('tlEdC').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const x = $('tlEdX'), c = b.dataset.c, i = x.selectionStart, top = x.scrollTop; x.focus({ preventScroll: true });
    x.setRangeText('[' + c + ']', i, x.selectionEnd, 'end'); if (!c) x.setSelectionRange(i + 1, i + 1); x.scrollTop = top; x.dispatchEvent(new Event('input'));
  };
  $('tlEdX').addEventListener('input', () => { edErr(''); if (E) drafts.set(E.s.id, { m: E.s.m, text: $('tlEdX').value }); });
  // what is wrong with the text, in words; '' = fine. The line with the mistake is selected
  function amiss() {
    const t = $('tlEdX').value; if (!t.trim()) return 'The song has no words yet.'; if (E.type === 'l') return '';
    const w = SONGFILE.wrong(t)[0], ls = t.split('\n'), half = ls.findIndex(l => (l.match(/\[/g) || []).length !== (l.match(/\]/g) || []).length), empty = ls.findIndex(l => /\[\s*\]/.test(l)), n = w ? w.n - 1 : half >= 0 ? half : empty; if (n < 0) return '';
    side(false); const at = ls.slice(0, n).join('\n').length + (n ? 1 : 0), x = $('tlEdX'); x.focus(); x.setSelectionRange(at, at + ls[n].length);
    return w ? '“' + w.t + '” is not a chord. Please check line ' + (n + 1) + '.' : half >= 0 ? 'A bracket is missing in line ' + (n + 1) + '. A chord looks like [G].' : 'The brackets in line ' + (n + 1) + ' are empty. Type the chord between them.';
  }
  const side = v => { $('tlEdW').setAttribute('aria-pressed', String(!v)); $('tlEdP').setAttribute('aria-pressed', String(v)); $('tlEdBox').hidden = v; $('tlEdV').hidden = !v; $('tlEdV').classList.remove('big'); if (!v) $('tlEdV').innerHTML = ''; };
  $('tlEdW').onclick = () => side(false);
  $('tlEdP').onclick = async () => {
    const m = amiss(); edErr(m); if (m) return; const now = E, text = $('tlEdX').value, box = $('tlEdV'); side(true); box.innerHTML = '<p class="hint" role="status">Making the preview…</p>';
    try {
      const p = await SONGFILE.preview([{ bytes: await SONGFILE.fromTyped(E.title, text, E.type), name: E.s.n }], E.type); if (E !== now || box.hidden) return;
      box.innerHTML = p.pages.map((q, i) => `<canvas role="img" aria-label="Page ${i + 1}" width="0" height="0" style="aspect-ratio:${q.w}/${q.h}"></canvas>`).join('');
      box.querySelectorAll('canvas').forEach((c, i) => p.pages[i].paint(c, Math.min(2000, c.clientWidth * Math.max(2, devicePixelRatio || 1))));
    } catch (er) { console.error(er); if (E === now) { side(false); edErr(er.userMessage || 'The preview could not be made. Please try again.'); } }
  };
  $('tlEdV').addEventListener('click', e => { const c = e.target.closest('canvas'), b = $('tlEdV'); if (!c) return; const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; b.classList.toggle('big'); const n = c.getBoundingClientRect(), o = b.getBoundingClientRect(); b.scrollBy(n.left + n.width * x - (o.left + o.width / 2), n.top + n.height * y - (o.top + o.height / 2)); });
  $('tlEdNo').onclick = () => { if ($('tlEdX').value !== E.was && !confirm('Leave without saving? Your changes to this song will be lost.')) return; drafts.delete(E.s.id); closeModal('tlEdit'); };
  // a song that was changed is a new file in Drive: what was chosen for it on this device goes with it
  function follow(old, s, names) {
    Object.values(sets).concat([picks]).forEach(l => { const i = (l || []).indexOf(old); if (i >= 0) l[i] = s.id; });
    [to, cuts, alone].forEach(o => { if (o[old]) { o[s.id] = o[old]; if (s.id !== old) delete o[old]; } });
    const c = cuts[s.id]; if (c) { c.m = s.m; if (names) { c.n = c.n.filter(n => names.includes(n)); c.x = c.n.map(n => names.indexOf(n)); if (!c.n.length || c.n.length === names.length) delete cuts[s.id]; } }
    if (names && alone[s.id]) { Object.keys(alone[s.id]).forEach(n => { if (!names.includes(n)) delete alone[s.id][n]; }); if (!Object.keys(alone[s.id]).length) delete alone[s.id]; }
  }
  async function rewrite(s, t, title, text, was) {
    const by = me(), data = await SONGFILE.fromTyped(title, text, t), send = m => BHBC.call('songedit', { type: t, id: s.id, m, data: to64(data) }); let j = await send(s.m);
    if (!j.ok && j.now) { // changed since: only its title, key or date? Then the words are still the ones that were opened, and it can be saved
      const g = await BHBC.call('songfiles', { type: t, ids: [s.id] }), b = g.ok && g.files[s.id]; if (b && (was == null || (await SONGFILE.textOf(un64(b), j.now.n, j.now.o)).text === was)) j = await send(j.now.m); }
    if (!j.ok && /someone else/.test(j.error || '') && by === me()) { asked[t] = false; if (t === type) get(); } // the newest list, for when the song is opened again
    if (!j.ok) throw fail(/unknown action/i.test(j.error || '') ? 'Changing a song needs the new script. Ask the administrator to install it. Your text is kept until you close the app.' : j.error || 'Not saved. Please try again.');
    if (by !== me()) return null; files.delete(s.id); files.set(j.song.id, { m: j.song.m, bytes: data }); follow(s.id, j.song, await SONGFILE.parts(data, j.song.n));
    all[t] = (all[t] || []).filter(x => x.id !== s.id && x.id !== j.song.id).concat(j.song).sort(byName); if (t === type) songs = all[t]; store(LKEY, { me: by, songs: all }); return { song: j.song, data };
  }
  $('tlEdGo').onclick = e => {
    const m = amiss(); edErr(m); if (m) return; const now = E, text = $('tlEdX').value, same = text === E.was, w = !$('tlEdTw').hidden && $('tlEdTwin').checked && twin(E.s); if (same && !w) { drafts.delete(E.s.id); closeModal('tlEdit'); return; }
    return busy(e.currentTarget, 'Saving…', async () => {
      const r = same ? { song: now.s, data: await SONGFILE.fromTyped(now.title, text, now.type) } : await rewrite(now.s, now.type, now.title, text, now.was); if (!r) return; drafts.delete(now.s.id);
      let miss = ''; if (w) try { const l = await SONGFILE.lyricsOf(r.data, now.title); if (!l) throw fail('No words were found.'); await rewrite(w, 'l', w.n.replace(/\s*\(.*?\)/g, '').trim() || w.n, l); } catch (er) { console.error(er); miss = er.userMessage || 'No connection.'; }
      keepPicks(); stale(); if (E === now) { E = null; closeModal('tlEdit'); } draw(); toast(miss ? 'Saved with chords, but not under Lyrics only. ' + miss : 'Saved' + (w ? ', also under Lyrics only' : '') + '.');
    }, $('tlEdErr'));
  };
  /* another title, for everyone: the file in Drive gets it too. The same song in the other list can be renamed with it */
  const other = () => type === 'l' ? 'c' : 'l', twin = s => (all[other()] || []).find(x => x.n.toLowerCase() === s.n.toLowerCase());
  const both2 = s => { const t = twin(s); $('tlTwinBox').hidden = !t; $('tlTwinT').textContent = 'Also rename it under ' + (type === 'l' ? 'With chords' : 'Lyrics only'); };
  $('tlRen').innerHTML = PEN;
  $('tlRen').onclick = async () => {
    const s = byId(F.id), form = F; if (!s) return; F.ren = true; $('tlTitle').hidden = $('tlRen').hidden = true; $('tlRenBox').hidden = false; $('tlNew').value = s.n; $('tlTwin').checked = true; both2(s); $('tlNew').focus(); $('tlNew').setSelectionRange(s.n.length, s.n.length);
    if (!all[other()]) { await loadOther(); if (form === F) both2(s); }
  };
  $('tlNew').addEventListener('input', () => { $('tlSErr').textContent = ''; });
  $('tlNew').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('tlSave').click(); } });
  const byName = (a, b) => a.n.localeCompare(b.n);
  async function rename(s, t, name) {
    const by = me(), j = await BHBC.call('songname', { type: t, id: s.id, name });
    if (!j.ok) throw fail(/unknown action/i.test(j.error || '') ? 'Renaming needs the new script. Ask the administrator to install it.' : j.error || 'Not saved. Please try again.');
    if (by !== me()) return false; const c = cuts[s.id], f = files.get(s.id); if (c && c.m === s.m) c.m = j.song.m; if (f && f.m === s.m) f.m = j.song.m; // only its title changed, the words are the same
    all[t] = (all[t] || []).filter(x => x.id !== s.id).concat(j.song).sort(byName); if (t === type) songs = all[t]; store(LKEY, { me: by, songs: all }); return true;
  }
  // a song no longer needed: out of the folder in Drive, for everyone
  $('tlDel').onclick = e => {
    const s = byId(F.id), t = type, by = me(), form = F; $('tlSErr').textContent = ''; if (!s) return;
    if (!confirm('Delete “' + s.n + '” from ' + (t === 'l' ? 'Lyrics only' : 'With chords') + '? It is deleted for everyone. It stays in the Google Drive trash for 30 days.')) return;
    return busy(e.currentTarget, 'Deleting…', async () => {
      const j = await BHBC.call('songdel', { type: t, id: s.id }); if (!j.ok) throw fail(/unknown action/i.test(j.error || '') ? 'Deleting needs the new script. Ask the administrator to install it.' : j.error);
      if (by !== me()) return;
      all[t] = (all[t] || []).filter(x => x.id !== s.id); sets[t] = (sets[t] || []).filter(x => x !== s.id); delete to[s.id]; delete cuts[s.id]; delete alone[s.id]; files.delete(s.id); store(LKEY, { me: by, songs: all });
      if (t === type) { songs = all[t]; picks = sets[t]; stale(); } keepPicks(); if (form === F) closeModal('tlModal');
      if (t === type) { if (!picks.length && !$('tlMake').hidden) step(false); draw(); } toast(s.n + ' was deleted.');
    }, $('tlSErr'));
  };
  async function verses(s) {
    const form = F, box = $('tlPartL'); box.innerHTML = '<p class="hint" role="status">Getting the verses…</p>';
    try {
      const [[bytes]] = await Promise.all([fetchAll([s]), engine()]), l = await SONGFILE.parts(bytes, s.n, s.o); if (form !== F) return;
      const no = cutOf(s).n; F.parts = l; F.cut = new Set(l.map((n, i) => i).filter(i => no.includes(l[i]))); const s0 = type === 'c' && s.k; F.alone = s0 ? Object.fromEntries(Object.entries(alone[s.id] || {}).filter(([n, k]) => l.includes(n) && minor(k) === minor(s.k))) : null;
      box.innerHTML = F.parts.map((n, i) => `<div class="tlpr"><label class="tlpt"><input type="checkbox" value="${i}"${F.cut.has(i) ? '' : ' checked'}><span>${esc(n)}</span></label>${s0 ? `<button type="button" class="tlpk" data-pk="${i}" aria-expanded="false"></button>` : ''}</div>`).join('') || '<p class="hint">No verses were found in this song.</p>'; count(); partKeys();
    } catch (er) { console.error(er); if (form === F) box.innerHTML = `<p class="hint" role="alert">${esc(er.userMessage || 'The verses could not be loaded.')}</p><button type="button" class="tlfix" data-again="1">Try again</button>`; }
  }
  /* one verse in a key of its own: tap the key beside it */
  const usual = i => F.parts.key[i] ? SONGFILE.moveKey(byId(F.id).k, F.key, F.parts.key[i]) : F.key; // the song's key, or the one the file gives this part
  function partKeys() {
    if (!F.alone) return; F.parts.forEach((n, i) => { if (F.alone[n] === usual(i)) delete F.alone[n]; });
    $('tlPartL').querySelectorAll('.tlpk').forEach(b => { const i = +b.dataset.pk, n = F.parts[i], own = F.alone[n], k = own || usual(i); b.innerHTML = esc(k) + DOWN; b.classList.toggle('on', !!own); b.hidden = F.cut.has(i); b.setAttribute('aria-expanded', String(F.at === i)); b.setAttribute('aria-label', 'Key of ' + n + ': ' + k + (own ? ', its own key' : '') + '. Change'); });
    const old = $('tlPartL').querySelector('.tlpp'), i = F.at; if (old) old.remove(); if (i == null || F.cut.has(i)) { F.at = null; return; }
    const n = F.parts[i], k = F.alone[n] || usual(i), u = usual(i), l = [...new Set((minor(u) ? MINOR : KEYS).concat(u, k))], p = document.createElement('div');
    p.className = 'tlpp'; p.setAttribute('role', 'group'); p.setAttribute('aria-label', 'Key of ' + n);
    p.innerHTML = `<div class="anchips wrap">${l.map(x => `<button type="button" data-k="${esc(x)}" aria-pressed="${x === k}">${esc(x)}</button>`).join('')}</div>` +
      (i < F.parts.length - 1 ? `<div class="tlspan" role="group" aria-label="How far">${[['Only ' + n, ''], [n + ' to the end', '1']].map(([t, v]) => `<button type="button" data-span="${v}" aria-pressed="${!!v === F.span}">${esc(t)}</button>`).join('')}</div>` : '') +
      (F.parts.bare[i] ? '<p class="hint">No chords are written in this part, so only its name will show the key.</p>' : '');
    const row = $('tlPartL').querySelectorAll('.tlpr');
    row[i].after(p);
  }
  // opens the keys under one verse. Was it changed to the end already? Then that is how it is changed again
  function openPart(i) {
    F.at = i; F.wide = false; whole(); if (i == null) return partKeys();
    const k = F.alone[F.parts[i]], rest = F.parts.slice(i); F.span = !!k && rest.length > 1 && rest.every((n, x) => F.alone[n] === k || F.cut.has(i + x));
    F.was = Object.assign({}, F.alone); if (F.span) rest.forEach(n => delete F.was[n]); else delete F.was[F.parts[i]]; partKeys();
  }
  function setPart(k) { F.alone = Object.assign({}, F.was); (F.span ? F.parts.slice(F.at) : [F.parts[F.at]]).forEach(n => { F.alone[n] = k; }); partKeys(); }
  const DOWN = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  // the key of the whole song: one row; its keys open under it
  function whole() {
    const s = byId(F.id), b = $('tlWhole'), keyed = type === 'c' && !!s.k; b.hidden = type !== 'c'; b.setAttribute('aria-expanded', String(!!F.wide));
    b.innerHTML = `<span>Whole song<small>${s.k ? 'Written in ' + esc(s.k) : 'No key yet'}</small></span><b>${s.k ? esc(F.key) + DOWN : 'Set key'}</b>`;
    $('tlKeyT').hidden = true; $('tlKey').hidden = $('tlHint').hidden = $('tlFix').hidden = !(keyed && F.wide);
  }
  $('tlWhole').onclick = () => { if (!byId(F.id).k) return $('tlFix').click(); F.wide = !F.wide; F.at = null; whole(); if (F.parts) partKeys(); };
  const count = () => { const n = F.cut.size; $('tlPartH').textContent = n ? plural(n, 'part') + ' left out' : type === 'l' ? 'Tick what you will sing' : 'Tick what you will play'; };
  $('tlPartL').addEventListener('change', e => { const i = +e.target.value; if (e.target.checked) F.cut.delete(i); else F.cut.add(i); $('tlSErr').textContent = ''; count(); partKeys(); });
  $('tlPartL').addEventListener('click', e => {
    if (e.target.dataset.again) return verses(byId(F.id)); const b = e.target.closest('button'); if (!b || !F.alone) return;
    if (b.dataset.pk) { openPart(F.at === +b.dataset.pk ? null : +b.dataset.pk); const p = $('tlPartL').querySelector('.tlpp'); if (p) p.scrollIntoView({ block: 'nearest' }); return; }
    const at = b.dataset.k ? '[data-k="' + b.dataset.k + '"]' : '[data-span="' + b.dataset.span + '"]', k = b.dataset.k || F.alone[F.parts[F.at]] || usual(F.at);
    if (!b.dataset.k) F.span = !!b.dataset.span; setPart(k); const n = $('tlPartL').querySelector('.tlpp ' + at); if (n) n.focus({ preventScroll: true });
  });
  const say = () => { const s = byId(F.id); hint(F.key === s.k ? 'Written in ' + s.k + '. No chords are changed.' : 'All chords move from ' + s.k + ' to ' + F.key + ' in the files you make. The song in Drive stays in ' + s.k + '.'); };
  function openSong(s) {
    $('tlWords').hidden = true; F = { id: s ? s.id : '', key: s ? s.k : '', data: null, type }; $('tlFix').hidden = $('tlParts').hidden = $('tlDel').hidden = true; $('tlPartL').innerHTML = ''; $('tlKeyBox').classList.remove('play'); $('tlWhole').hidden = true; $('tlHint').hidden = false; $('tlKeyT').textContent = s ? 'Written in' : 'Key'; $('tlKeyT').hidden = $('tlKey').hidden = type === 'l';
    $('tlRenBox').hidden = $('tlRen').hidden = true; $('tlTitle').hidden = false; $('tlTitle').textContent = s ? s.n : type === 'l' ? 'Add lyrics' : 'Add a song'; $('tlSongBox').hidden = $('tlHow').hidden = !!s;
    $('tlFileRow').hidden = true; $('tlPickT').textContent = 'Choose file'; $('tlSong').value = ''; $('tlSErr').textContent = ''; $('tlSave').textContent = s ? 'Save key' : 'Add song';
    $('tlText').value = ''; $('tlTextL').textContent = type === 'l' ? 'Words' : 'Words and chords'; how(''); if (s) $('tlFileBox').hidden = true;
    hint(); keys(); openModal('tlModal', 'tlCancel');
  }
  /* from the web: the person looks the song up, copies the words and pastes them here. '' = from a Word file */
  function how(w) {
    F.web = w; $('tlHowF').setAttribute('aria-pressed', String(!w)); $('tlHowW').setAttribute('aria-pressed', String(!!w)); $('tlFileBox').hidden = !!w; $('tlWeb').hidden = !w; $('tlSErr').textContent = ''; if (F.id) return;
    const l = F.type === 'l'; $('tlFound').textContent = 'Type the title and search. Copy the ' + (l ? 'words' : 'words and chords') + ' from the page, then paste them here. Use only songs your church may copy.'; goo();
    $('tlSave').textContent = l ? 'Add lyrics' : 'Add song'; hint(w ? webHint() : '');
  }
  const goo = () => { $('tlGoo').href = 'https://www.google.com/search?q=' + encodeURIComponent(($('tlSong').value.trim() + (F && F.type === 'l' ? ' lyrics' : ' chords and lyrics')).trim()); };
  $('tlSong').addEventListener('input', goo);
  $('tlGoo').onclick = e => { goo(); if (!$('tlSong').value.trim()) { e.preventDefault(); $('tlSErr').textContent = 'Type the song title first.'; $('tlSong').focus(); } else $('tlSErr').textContent = ''; };
  const webHint = () => F.type === 'l' ? 'Saved in the Songs Lyrics folder in Drive.' : 'Saved in Drive, with a copy under Lyrics only. Tick it in the list, then tap the pencil to play it in any of the 12 keys.';
  const swap = w => { if (!!F.web === !!w) return; F.data = null; F.key = ''; F.own = false; $('tlFileRow').hidden = true; $('tlPickT').textContent = 'Choose file'; keys(); how(w); if (w && $('tlText').value.trim()) readKey().catch(e => console.error(e)); };
  $('tlHowF').onclick = () => swap(''); $('tlHowW').onclick = () => swap('text');
  // the key, from the chords, unless the person chose one
  let wait = 0;
  async function readKey() {
    const form = F; if (F.type === 'l' || F.own) return; await engine(); const t = $('tlText').value, g = t.trim() ? SONGFILE.guess(await SONGFILE.open(await SONGFILE.fromText(t, 'c')), $('tlSong').value.trim() + '.docx') : { key: '' };
    if (form !== F || !F.web || F.own || t !== $('tlText').value) return; F.key = g.key || ''; keys(); hint(t.trim() ? (g.key ? 'The key is worked out from the chords. Please check it. ' : 'No chords were found. ') + (g.key ? webHint() : 'Choose the key, or add this under Lyrics only.') : '');
  }
  $('tlText').addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(() => readKey().catch(e => console.error(e)), 400); });
  const hint = m => { $('tlHint').textContent = m || (F.id ? '' : 'Saved in the ' + (F.type === 'l' ? 'Songs Lyrics' : 'Worship Songs') + ' folder in Drive' + (F.type === 'l' ? '.' : ', with a copy under Lyrics only.')); };
  function keys() { const s = F.play && byId(F.id), base = s && minor(s.k) ? MINOR : KEYS, l = [...new Set(base.concat(s ? s.k : [], F.key || []))]; $('tlKey').innerHTML = l.map(k => `<button type="button" data-k="${esc(k)}" aria-pressed="${k === F.key}">${esc(k)}</button>`).join(''); }
  $('tlAdd').onclick = () => openSong(null);
  $('tlCancel').onclick = () => closeModal('tlModal');
  $('tlFix').onclick = () => { const s = byId(F.id); openSong(s); hint('Choose the key the song is written in. This is saved for everyone.'); };
  $('tlKey').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; const k = b.dataset.k; F.key = F.key === k && !F.play ? '' : k; F.own = !!F.key; keys(); if (F.play) { say(); whole(); if (F.parts) partKeys(); } const n = [...$('tlKey').children].find(x => x.dataset.k === k); if (n) n.focus(); };
  $('tlPickF').addEventListener('change', async e => {
    const f = e.target.files[0], form = F; e.target.value = ''; if (!f) return; $('tlSErr').textContent = '';
    const no = m => { if (form === F) $('tlSErr').textContent = m; };
    if (!/\.docx$/i.test(f.name)) return no('Use a Word file that ends in .docx. In Word, choose Save As to change an older file or a PDF.');
    if (f.size > MAX_MB * 1048576) return no(f.name + ' is over ' + MAX_MB + ' MB.');
    try {
      const bytes = new Uint8Array(await f.arrayBuffer()); await engine(); const s = await SONGFILE.open(bytes), g = SONGFILE.guess(s, f.name);
      if (form !== F) return;
      F.data = bytes; F.key = g.key || ''; $('tlSong').value = g.title.slice(0, 100); $('tlFile').textContent = f.name; $('tlFileRow').hidden = false; $('tlPickT').textContent = 'Change file';
      const l = F.type === 'l'; if (l) F.key = '';
      hint((l ? g.key ? 'This file seems to have chords. Add it under With chords if it does.' : 'Saved in the Songs Lyrics folder in Drive.' : (g.key ? 'The key is worked out from the chords. Please check it.' : 'No key was found. Choose one.') + ' A copy without chords goes under Lyrics only.') + (s.pictures ? ' Pictures in this file are left out when songs are combined.' : '')); keys();
    } catch (er) { no(er.userMessage || 'That file could not be read. Please try again.'); }
  });
  // a song added with chords also goes under Lyrics only. Returns what to say; lyrics that are there already are left as they are
  async function alsoLyrics(bytes, title) {
    const name = title.replace(/\s*[([]\s*key of [A-G][#b]?m?\s*[)\]]/i, '').trim() || title, by = me();
    try {
      await engine(); const text = await SONGFILE.lyricsOf(bytes, title); if (!text) return 'Song added. It has no words for Lyrics only.';
      const data = await SONGFILE.fromText(text, 'l'), j = await BHBC.call('songsave', { type: 'l', name, key: '', data: to64(data) });
      if (!j.ok) { if (/already a song/i.test(j.error || '')) return 'Song added. Its lyrics were already there.'; throw fail(j.error); }
      if (by === me()) { files.set(j.song.id, { m: j.song.m, bytes: data }); if (all.l) { all.l = all.l.filter(s => s.id !== j.song.id).concat(j.song).sort((a, b) => a.n.localeCompare(b.n)); if (type === 'l') songs = all.l; store(LKEY, { me: by, songs: all }); } }
      return 'Song added, with chords and as lyrics only.';
    } catch (er) { console.error(er); return ''; }
  }
  const sayLyrics = (m, bytes, title) => m ? toast(m) : toastAction('Song added with chords. The lyrics were not saved.', 'Try again', async () => sayLyrics(await alsoLyrics(bytes, title), bytes, title), 12000);
  const to64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };
  // the key and the verses, for the files made on this device: nothing to save in Drive
  function saved(err, quiet) {
    const s = byId(F.id), was = cutOf(s).n.join(), k0 = keyOf(s), a0 = partsIn(aloneOf(s));
    if (F.cut) { const x = [...F.cut].sort((a, b) => a - b); if (x.length && x.length === F.parts.length) { err.textContent = 'Keep at least one verse.'; return; }
      if (x.length) cuts[s.id] = { m: s.m, x, n: x.map(i => F.parts[i]) }; else delete cuts[s.id]; }
    if (type === 'c') { if (F.key === s.k) delete to[s.id]; else to[s.id] = F.key; if (F.alone) { F.cut.forEach(i => delete F.alone[F.parts[i]]); if (Object.keys(F.alone).length) alone[s.id] = F.alone; else delete alone[s.id]; } }
    const c = cutOf(s), a = partsIn(aloneOf(s)), said = [type === 'c' && F.key !== k0 ? 'now in ' + F.key : '', a !== a0 ? a ? 'with ' + a : 'all in one key' : '', c.n.join() !== was ? c.x.length ? without(c).replace(/^W/, 'w').replace(/^\d+ parts/, m => 'with ' + m) : 'whole again' : ''].filter(Boolean);
    keepPicks(); stale(); closeModal('tlModal'); list(); order(); if (said.length && !quiet) toast(s.n + ' is ' + said.join(', ') + '.');
    const b = [...document.querySelectorAll('#p-tools .tlk')].find(x => x.dataset.key === s.id && x.offsetParent); if (b) b.focus({ preventScroll: true }); return;
  }
  $('tlSave').onclick = e => {
    const err = $('tlSErr'), title = $('tlSong').value.trim(); err.textContent = '';
    if (F.web && !$('tlText').value.trim()) { err.textContent = F.type === 'l' ? 'Paste the words first.' : 'Paste the words and chords first.'; $('tlText').focus(); return; }
    if (!F.id && !F.web && !F.data) { err.textContent = 'Choose the Word file.'; return; }
    if (!F.id && !title) { err.textContent = 'Give the song a title.'; $('tlSong').focus(); return; }
    const name = F.ren ? $('tlNew').value.trim().replace(/\s+/g, ' ') : '', s1 = F.ren && byId(F.id);
    if (F.ren && !name) { err.textContent = 'Give the song a title.'; $('tlNew').focus(); return; }
    if (F.ren && F.cut && F.parts.length && F.cut.size === F.parts.length) { err.textContent = 'Keep at least one verse.'; return; }
    if (s1 && name !== s1.n) {
      const form = F, t = type, o = other(), w = $('tlTwin').checked && twin(s1);
      return busy(e.currentTarget, 'Saving…', async () => {
        if (!(await rename(s1, t, name))) return; let miss = ''; if (w) try { await rename(w, o, name); } catch (er) { console.error(er); miss = (er && er.userMessage) || 'No connection.'; }
        if (form === F) { F.ren = false; saved(err, true); } const where = o === 'l' ? 'Lyrics only' : 'With chords';
        $('tlSearch').value = ''; stale(); draw(); toast(miss ? 'Renamed here, but not under ' + where + '. ' + miss : 'Renamed to ' + byId(s1.id).n + (w ? ', also under ' + where : '') + '.');
      }, err);
    }
    if (F.play) return saved(err);
    const form = F;
    return busy(e.currentTarget, F.id ? 'Saving…' : 'Adding…', async () => {
      if (form.web) { await engine(); form.data = await SONGFILE.fromText($('tlText').value, form.type); }
      const j = await BHBC.call('songsave', form.id ? { id: form.id, key: form.key } : { type: form.type, name: title, key: form.key, data: to64(form.data) });
      if (!j.ok) throw fail(j.error || 'Not saved. Please try again.');
      if (form.id) { const o = byId(form.id), c = cuts[form.id], f = files.get(form.id); if (o && c && c.m === o.m) c.m = j.song.m; if (o && f && f.m === o.m) f.m = j.song.m; } // only its key changed, the words are the same
      if (form.data) files.set(j.song.id, { m: j.song.m, bytes: form.data });
      songs = songs.filter(s => s.id !== j.song.id).concat(j.song).sort((a, b) => a.n.localeCompare(b.n)); keepSongs();
      const more = !form.id && form.type === 'c' ? await alsoLyrics(form.data, title) : null;
      closeModal('tlModal'); if (!form.id) { fil = ''; $('tlSearch').value = ''; } if (to[j.song.id] === j.song.k) delete to[j.song.id]; keepPicks(); stale(); draw(); if (more === null) toast(form.id ? 'Key saved.' : 'Song added.'); else sayLyrics(more, form.data, title);
      if (!form.id) { const r = [...$('tlList').querySelectorAll('input')].find(x => x.value === j.song.id); if (r) r.closest('.tlrow').scrollIntoView({ block: 'center' }); }
    }, err);
  };

  const show = () => { if (document.body.dataset.view !== 'tools' || !me()) return; const was = who; mine(); if (was !== who) { $('tlPick').hidden = false; $('tlMake').hidden = true; } draw(); if (!asked[type]) get(); };
  document.addEventListener('viewchange', show); document.addEventListener('bhbcdata', () => { if (who !== me()) show(); });
  show();
})();
