/* Wednesday prayer meeting.
   Schedules tab: people with "Schedules" in the Access tab's Extra tabs column (and the Super User) plan the meetings.
   Me tab: everyone sees the Wednesdays they have a part in.
   Data: the "Prayer Meeting Schedule" tab; who can do each part comes from the "Prayer Meeting" tab. */
'use strict';
(function () {
  if (!(window.BHBC && BHBC.online)) return;
  const PMKEY = 'bhbc-pm';
  const kOf = d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  const dOf = k => { const [y, m, d] = String(k).split('-').map(Number); return new Date(y, m - 1, d); };
  const isoOf = k => { const d = dOf(k); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); };
  const today0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const byDate = (a, b) => dOf(a) - dOf(b);
  const isNone = v => String(v || '').trim().toUpperCase() === 'NONE';
  const blank = v => !String(v || '').trim();
  const me = () => (BHBC.me && BHBC.me.name) || '';
  const canEdit = () => !!pm.edit && !!window.hasTab && hasTab('schedules');
  const PARTS = { speaker: 'PM speaker', focus: 'Prayer focus', song: 'Song leader', leaders: 'Prayer leader' };

  let pm = { days: {}, n: 3, edit: false, lists: { focus: [], song: [], leaders: [], speaker: [] } };
  let mon = null; // first day of the month shown on the Schedules tab
  const c0 = load(PMKEY);
  if (c0 && c0.me === me() && c0.pm) pm = c0.pm;
  norm();

  function norm() {
    pm.n = Math.max(1, Math.min(8, +pm.n || 3));
    pm.lists = Object.assign({ focus: [], song: [], leaders: [], speaker: [] }, pm.lists || {});
    for (const k in pm.days) {
      const d = pm.days[k];
      d.leaders = (d.leaders || []).slice(0, pm.n);
      while (d.leaders.length < pm.n) d.leaders.push('');
      ['note', 'speaker', 'focus', 'song'].forEach(f => { d[f] = d[f] || ''; });
    }
  }
  const keys = () => Object.keys(pm.days).sort(byDate);
  const monthKeys = () => keys().filter(k => { const d = dOf(k); return d.getFullYear() === mon.getFullYear() && d.getMonth() === mon.getMonth(); });
  const fresh = () => ({ note: '', speaker: '', focus: '', song: '', leaders: Array(pm.n).fill('') });
  function partsOf(day, who) {
    const out = [];
    if (day.speaker === who) out.push(PARTS.speaker);
    if (day.song === who) out.push(PARTS.song);
    if ((day.leaders || []).includes(who)) out.push(PARTS.leaders);
    return out;
  }
  // the people in a meeting (not NONE, not empty), to spot someone on twice
  const namesIn = day => [day.speaker, day.song, ...day.leaders].filter(p => !blank(p) && !isNone(p));
  const openIn = day => ['speaker', 'focus', 'song'].filter(f => blank(day[f]) && !(f === 'speaker' && !pm.lists.speaker.length && !day.speaker)).length
    + (day.leaders.some(isNone) ? 0 : day.leaders.filter(blank).length);

  /* ---------- saving (one change per meeting; the newest wins) ---------- */
  const pending = new Map(); let nPending = null, sending = false, retryT = null;
  function queue(k, op) { pending.set(k, Object.assign({ k }, op)); flush(); }
  async function flush() {
    if (sending || (!pending.size && nPending == null)) return;
    sending = true; clearTimeout(retryT); retryT = null;
    const days = [...pending.values()], n = nPending; pending.clear(); nPending = null;
    try {
      const j = await BHBC.call('save', { ops: [Object.assign({ t: 'pm', days }, n ? { n } : {})] });
      if (!j.ok) throw new Error(j.error || 'Not saved.');
      if (j.rejected) toast('Your account can’t change the prayer meeting schedule.');
      store(PMKEY, { me: me(), pm });
    } catch (e) {
      // put them back (unless changed again meanwhile) and try again soon
      days.forEach(d => { if (!pending.has(d.k)) pending.set(d.k, d); });
      if (n && nPending == null) nPending = n;
      toast('Not saved to the spreadsheet yet. Trying again…');
      retryT = setTimeout(flush, 10000);
    } finally { sending = false; if ((pending.size || nPending != null) && !retryT) flush(); }
  }
  const opOf = k => Object.assign({}, pm.days[k], { leaders: pm.days[k].leaders.slice() });

  /* ---------- data from the spreadsheet ---------- */
  let renderLater = false;
  document.addEventListener('bhbcdata', e => {
    const d = e.detail || {};
    if (!d.pm) return;
    if (pending.size || sending) return; // our own changes are still on the way
    pm = d.pm; norm(); store(PMKEY, { me: me(), pm });
    renderMe();
    if (editing()) renderLater = true; else render();
  });
  const editing = () => { const a = document.activeElement; return !!(a && a.closest && a.closest('#pmList') && a.matches('input,select')); };
  $('pmList').addEventListener('focusout', () => setTimeout(() => { if (renderLater && !editing()) { renderLater = false; render(); } }, 0));

  /* ---------- Me tab: my Wednesdays ---------- */
  function renderMe() {
    const who = me(), box = $('mePm');
    if (!who) { box.innerHTML = ''; return; }
    const mine = keys().filter(k => dOf(k) >= today0() && partsOf(pm.days[k], who).length).slice(0, 4);
    if (!mine.length) { box.innerHTML = ''; return; }
    box.innerHTML = '<h3 class="sech">Wednesday prayer meeting</h3>' + mine.map(k => {
      const d = dOf(k), day = pm.days[k];
      const extra = [day.note, !blank(day.focus) && !isNone(day.focus) ? 'Prayer focus: ' + day.focus : ''].filter(Boolean).join(' · ');
      return `<div class="card mecard"><div class="medate"><small>${fmt(d, { weekday: 'short' }).toUpperCase()}</small><b>${d.getDate()}</b><small>${fmt(d, { month: 'short' })}</small></div><div class="mebody">` +
        `<div class="meroles">${partsOf(day, who).map(p => `<span class="merole">${esc(p)}</span>`).join('')}</div>` +
        (extra ? `<p class="sub pmextra">${esc(extra)}</p>` : '') + '</div></div>';
    }).join('');
  }

  /* ---------- Schedules tab ---------- */
  function pickMonth() {
    const t = today0(), next = keys().find(k => dOf(k) >= t);
    const d = next ? dOf(next) : t;
    mon = new Date(d.getFullYear(), d.getMonth(), 1);
  }
  function fillLists() {
    const ppl = (window.teamPeople ? teamPeople() : []);
    const opts = a => [...new Set(a)].map(n => `<option value="${esc(n)}"></option>`).join('');
    $('dl-pm-speaker').innerHTML = opts([...pm.lists.speaker, 'NONE']);
    $('dl-pm-focus').innerHTML = opts([...pm.lists.focus, 'NONE']);
    $('dl-pm-song').innerHTML = opts([...pm.lists.song, ...ppl, 'NONE']);
    $('dl-pm-leaders').innerHTML = opts([...pm.lists.leaders, ...ppl, 'NONE']);
    $('pmN').innerHTML = [1, 2, 3, 4, 5, 6].map(i => `<option value="${i}"${i === pm.n ? ' selected' : ''}>${i}</option>`).join('');
  }
  function field(k, f, i, label, val) {
    return `<label><span>${esc(label)}</span><input type="text" data-f="${f}"${i != null ? ` data-i="${i}"` : ''} list="dl-pm-${f}" value="${esc(val)}" autocomplete="off" aria-label="${esc(label)}, ${esc(fmt(dOf(k), { month: 'long', day: 'numeric' }))}"></label>`;
  }
  function dayCard(k) {
    const d = dOf(k), day = pm.days[k], notWed = d.getDay() !== 3, past = d < today0();
    return `<div class="card pmday${past ? ' past' : ''}" data-k="${k}">` +
      `<div class="pmtop"><div class="pmwhen"><b>${esc(fmt(d, { weekday: 'long' }))}</b>${notWed ? '<span class="pill w">Not a Wednesday</span>' : ''}</div>` +
      `<input type="date" class="pmdate" value="${isoOf(k)}" aria-label="Date">` +
      `<input type="text" class="pmnote" value="${esc(day.note)}" placeholder="Note, e.g. Good Friday" aria-label="Note">` +
      `<button class="linkb ghostwarn pmdel">Remove</button></div>` +
      `<div class="pmgrid">` +
      (pm.lists.speaker.length || day.speaker ? field(k, 'speaker', null, PARTS.speaker, day.speaker) : '') +
      field(k, 'focus', null, PARTS.focus, day.focus) + field(k, 'song', null, PARTS.song, day.song) +
      day.leaders.map((p, i) => field(k, 'leaders', i, PARTS.leaders + ' ' + (i + 1), p)).join('') +
      `</div><p class="why pmwhy" hidden></p></div>`;
  }
  // red outline for an empty part; a warning when someone is on twice in one meeting
  function mark(card) {
    const k = card.dataset.k, day = pm.days[k]; if (!day) return;
    const names = namesIn(day), twice = names.filter((p, i) => names.indexOf(p) !== i), noneLead = day.leaders.some(isNone);
    card.querySelectorAll('input[data-f]').forEach(inp => {
      const v = inp.value.trim();
      inp.classList.toggle('open', !v && !(inp.dataset.f === 'leaders' && noneLead));
      inp.classList.toggle('dup', !!v && twice.includes(v));
    });
    const w = card.querySelector('.pmwhy');
    w.hidden = !twice.length; w.textContent = twice.length ? [...new Set(twice)].join(', ') + ' has two parts in this meeting.' : '';
  }
  function render() {
    if (!mon) pickMonth();
    fillLists();
    const ks = monthKeys(), open = ks.filter(k => dOf(k) >= today0()).reduce((a, k) => a + openIn(pm.days[k]), 0);
    $('pmMon').textContent = fmt(mon, { month: 'long', year: 'numeric' });
    $('pmSub').textContent = ks.length ? plural(ks.length, 'meeting') + ' this month · ' + (open ? plural(open, 'open spot') : 'all set') : 'No meetings this month yet.';
    $('pmList').innerHTML = ks.length ? ks.map(dayCard).join('')
      : `<div class="card pad"><p><b>No meetings in ${esc(fmt(mon, { month: 'long' }))} yet.</b></p><p class="sub">Tap <b>Add the Wednesdays</b>, then <b>Fill empty spots</b>.</p></div>`;
    $('pmList').querySelectorAll('.pmday').forEach(mark);
    $('pmShare').disabled = !ks.length; $('pmFill').disabled = !ks.length || !open;
  }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function goMonth(n) { mon = new Date(mon.getFullYear(), mon.getMonth() + n, 1); render(); }
  $('pmPrev').onclick = () => goMonth(-1); $('pmNext').onclick = () => goMonth(1);

  const list = $('pmList');
  list.addEventListener('input', e => { const card = e.target.closest('.pmday'); const inp = e.target.closest('input[data-f]');
    if (card && inp) { const day = pm.days[card.dataset.k]; if (!day) return; setF(day, inp, inp.value); mark(card); } });
  function setF(day, inp, v) { if (inp.dataset.f === 'leaders') day.leaders[+inp.dataset.i] = v; else day[inp.dataset.f] = v; }
  list.addEventListener('change', e => {
    const card = e.target.closest('.pmday'); if (!card) return;
    const k = card.dataset.k, day = pm.days[k]; if (!day) return;
    const t = e.target;
    if (t.matches('input[data-f]')) {
      let v = t.value.replace(/\s+/g, ' ').trim(); if (isNone(v)) v = 'NONE';
      t.value = v; setF(day, t, v); mark(card); queue(k, opOf(k)); updateSub();
    } else if (t.matches('.pmnote')) { day.note = t.value.trim(); queue(k, opOf(k)); }
    else if (t.matches('.pmdate')) {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t.value);
      if (!m) { t.value = isoOf(k); return; }
      const nk = kOf(new Date(+m[1], +m[2] - 1, +m[3]));
      if (nk === k) return;
      if (pm.days[nk]) { toast('There’s already a meeting on that date.'); t.value = isoOf(k); return; }
      pm.days[nk] = day; delete pm.days[k];
      pending.delete(k); queue(nk, Object.assign(opOf(nk), { was: k }));
      mon = new Date(dOf(nk).getFullYear(), dOf(nk).getMonth(), 1);
      render(); toast('Moved to ' + fmt(dOf(nk), { weekday: 'long', month: 'long', day: 'numeric' }) + '.');
    }
  });
  function updateSub() { const ks = monthKeys(), open = ks.filter(k => dOf(k) >= today0()).reduce((a, k) => a + openIn(pm.days[k]), 0);
    $('pmSub').textContent = ks.length ? plural(ks.length, 'meeting') + ' this month · ' + (open ? plural(open, 'open spot') : 'all set') : 'No meetings this month yet.';
    $('pmFill').disabled = !ks.length || !open; }
  list.addEventListener('click', e => {
    const b = e.target.closest('.pmdel'); if (!b) return;
    const k = b.closest('.pmday').dataset.k, was = pm.days[k];
    delete pm.days[k]; queue(k, { del: true }); render();
    toastAction('Removed ' + fmt(dOf(k), { month: 'long', day: 'numeric' }) + '.', 'Undo', () => { pm.days[k] = was; queue(k, opOf(k)); render(); }, 8000);
  });

  // every Wednesday of the month, except a week that already has a meeting (like Good Friday in place of Wednesday)
  $('pmWeds').onclick = () => {
    const y = mon.getFullYear(), m = mon.getMonth(), add = [];
    for (let d = new Date(y, m, 1); d.getMonth() === m; d.setDate(d.getDate() + 1)) {
      if (d.getDay() !== 3) continue;
      const sun = new Date(d); sun.setDate(d.getDate() - 3);
      const taken = keys().some(k => { const x = dOf(k); return x >= sun && x < new Date(sun.getFullYear(), sun.getMonth(), sun.getDate() + 7); });
      if (!taken) add.push(kOf(d));
    }
    if (!add.length) { toast('Every week of this month already has a meeting.'); return; }
    add.forEach(k => { pm.days[k] = fresh(); queue(k, opOf(k)); });
    render(); toast('Added ' + plural(add.length, 'Wednesday') + '. Tap Fill empty spots to fill them.');
  };
  $('pmAdd').onclick = () => {
    const t = prompt('Date of the meeting, e.g. ' + fmt(new Date(mon.getFullYear(), mon.getMonth(), 26), { month: 'short', day: 'numeric' }) + ' or ' + mon.getFullYear() + '-' + pad2(mon.getMonth() + 1) + '-26');
    if (!t) return;
    let d = /^\d{4}-\d{1,2}-\d{1,2}$/.test(t.trim()) ? dOf(t.trim()) : new Date(/\d{4}/.test(t) ? t : t + ' ' + mon.getFullYear());
    if (isNaN(d)) { toast('Can’t read that date. Try ' + mon.getFullYear() + '-' + pad2(mon.getMonth() + 1) + '-26.'); return; }
    const k = kOf(d);
    if (pm.days[k]) { toast('There’s already a meeting on that date.'); return; }
    pm.days[k] = fresh(); queue(k, opOf(k));
    mon = new Date(d.getFullYear(), d.getMonth(), 1); render();
    toast('Added ' + fmt(d, { weekday: 'long', month: 'long', day: 'numeric' }) + '.');
  };
  $('pmN').onchange = e => {
    const n = +e.target.value, cut = keys().filter(k => pm.days[k].leaders.slice(n).some(p => !blank(p)));
    if (n < pm.n && cut.length && !confirm('Some meetings have more than ' + n + ' prayer leaders. The extra names will be removed. Continue?')) { e.target.value = pm.n; return; }
    pm.n = n; norm(); nPending = n; flush(); render(); toast(plural(n, 'prayer leader') + ' a meeting.');
  };

  /* ---------- fill empty spots ---------- */
  // Each empty part gets the person from that part's list on the Prayer Meeting tab who has done it the
  // fewest times, then the one who did it longest ago. Prayer focus goes in turn: the one prayed for longest ago.
  function fillMonth() {
    const all = keys(), t = today0(), changed = [];
    const count = (f, p) => all.reduce((a, k) => a + (f === 'leaders' ? pm.days[k].leaders.filter(x => x === p).length : pm.days[k][f] === p ? 1 : 0), 0);
    const lastUse = (f, p, before) => { let l = -Infinity; all.forEach(k => { const d = dOf(k), day = pm.days[k];
      if (d < before && (f === 'leaders' ? day.leaders.includes(p) : day[f] === p)) l = Math.max(l, +d); }); return l; };
    monthKeys().forEach(k => {
      const d = dOf(k), day = pm.days[k]; if (d < t) return;
      let did = false;
      const used = new Set(namesIn(day));
      const pick = (f, cands) => {
        const c = cands.filter(p => !used.has(p) && !isNone(p));
        if (!c.length) return '';
        c.sort((a, b) => count(f, a) - count(f, b) || lastUse(f, a, d) - lastUse(f, b, d) || cands.indexOf(a) - cands.indexOf(b));
        used.add(c[0]); did = true; return c[0];
      };
      if (blank(day.speaker) && pm.lists.speaker.length) day.speaker = pick('speaker', pm.lists.speaker);
      if (blank(day.song)) day.song = pick('song', pm.lists.song);
      if (!day.leaders.some(isNone)) day.leaders = day.leaders.map(p => blank(p) ? pick('leaders', pm.lists.leaders) : p);
      if (blank(day.focus) && pm.lists.focus.length) {
        const F = pm.lists.focus.filter(p => !isNone(p)).slice().sort((a, b) => lastUse('focus', a, d) - lastUse('focus', b, d) || pm.lists.focus.indexOf(a) - pm.lists.focus.indexOf(b));
        if (F.length) { day.focus = F[0]; did = true; }
      }
      if (did) changed.push(k);
    });
    return changed;
  }
  $('pmFill').onclick = () => {
    const snap = JSON.stringify(pm.days), ch = fillMonth();
    if (!ch.length) { toast(pm.lists.song.length || pm.lists.leaders.length ? 'Nothing to fill.' : 'The Prayer Meeting tab has no names to pick from yet.'); return; }
    ch.forEach(k => queue(k, opOf(k))); render();
    toastAction('Filled ' + plural(ch.length, 'meeting') + '.', 'Undo', () => { const old = JSON.parse(snap); ch.forEach(k => { pm.days[k] = old[k]; queue(k, opOf(k)); }); render(); }, 8000);
  };

  /* ---------- share: picture of the month (like the printed schedules) ---------- */
  // a different colour for each month: header pills stay the same, the cells change
  const MCOL = ['#f8c08a', '#f6b0a6', '#a9dcae', '#a9c7f3', '#f7e08e', '#c3b5e6', '#a6dcd6', '#f9cfa3', '#e2b2c8', '#bfe0a9', '#c9d8f5', '#f0a8a8'];
  const PILL = { date: '#2f6fd6', speaker: '#1e3257', focus: '#12928f', song: '#7a46c4', leaders: '#d23f3f' };
  const PW = 1754, PH = 1240;
  let logo = null;
  const getLogo = () => logo || (logo = new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = 'img/logo-mark.png'; }));
  async function draw() {
    try { await Promise.all(['400 30px Outfit', '600 30px Outfit', '700 60px Outfit'].map(f => document.fonts.load(f))); } catch (e) { /* system font */ }
    const im = await getLogo(), ks = monthKeys();
    const cv = document.createElement('canvas'); cv.width = PW; cv.height = PH; const c = cv.getContext('2d');
    const F = (w, s) => w + ' ' + s + 'px Outfit, system-ui, sans-serif', M = 70;
    c.fillStyle = '#fff'; c.fillRect(0, 0, PW, PH);
    // title, underlined, logo at the top right
    const title = fmt(mon, { month: 'long', year: 'numeric' }).toUpperCase();
    c.fillStyle = '#1e2a40'; c.font = F('700', 66); c.textBaseline = 'alphabetic'; c.fillText(title, M, 120);
    const tw = c.measureText(title).width; c.fillRect(M, 134, tw, 6);
    c.fillStyle = '#56647a'; c.font = F('600', 28); c.fillText('Wednesday Prayer Meeting · ' + (settings.name || 'Beacon of Hope Baptist Church'), M, 186);
    if (im) c.drawImage(im, PW - M - 150, 40, 150, 150);
    // columns
    const withSp = ks.some(k => !blank(pm.days[k].speaker));
    const cols = [['date', 'Date', 1], ...(withSp ? [['speaker', 'PM Speaker', 1]] : []), ['focus', 'Prayer Focus', 1.15], ['song', 'Song Leader', 1], ['leaders', 'Prayer Leaders', 1.9]];
    const gap = 16, tot = cols.reduce((a, x) => a + x[2], 0), avail = PW - 2 * M - gap * (cols.length - 1);
    let x = M; cols.forEach(col => { col.x = x; col.w = avail * col[2] / tot; x += col.w + gap; });
    const rr = (x, y, w, h, r) => { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); };
    const HY = 226, HH = 64;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    cols.forEach(col => { c.fillStyle = PILL[col[0]]; rr(col.x, HY, col.w, HH, 32); c.fill(); c.fillStyle = '#fff'; c.font = F('700', 30); c.fillText(col[1], col.x + col.w / 2, HY + HH / 2 + 1); });
    // rows
    const top = HY + HH + 18, bottom = PH - 70, n = Math.max(ks.length, 1);
    const rh = Math.min(150, (bottom - top - (n - 1) * 14) / n), bg = MCOL[mon.getMonth()];
    const fit = (t, w, size, min, weight) => { for (let z = size; z >= min; z -= 1) { c.font = F(weight, z); if (c.measureText(t).width <= w - 28) return z; } return min; };
    const wrapText = (t, w, size) => { // up to two lines
      c.font = F('600', size); if (c.measureText(t).width <= w - 28) return [t];
      const words = t.split(' '); let a = ''; const out = [];
      words.forEach(wd => { const tt = a ? a + ' ' + wd : wd; if (c.measureText(tt).width > w - 28 && a) { out.push(a); a = wd; } else a = tt; });
      out.push(a); return out.slice(0, 2);
    };
    ks.forEach((k, i) => {
      const d = dOf(k), day = pm.days[k], y = top + i * (rh + 14);
      cols.forEach(col => {
        c.fillStyle = bg; rr(col.x, y, col.w, rh, 18); c.fill();
        let main, sub = '';
        if (col[0] === 'date') { main = fmt(d, { month: 'long', day: 'numeric' }); sub = day.note || (d.getDay() !== 3 ? fmt(d, { weekday: 'long' }) : ''); }
        else if (col[0] === 'leaders') { const L = day.leaders.filter(p => !blank(p)); main = L.length && L.every(isNone) ? 'NONE' : L.filter(p => !isNone(p)).join(', '); }
        else main = day[col[0]];
        main = blank(main) ? '—' : String(main).trim();
        c.fillStyle = '#1e2a40';
        const size = Math.min(40, rh * .32);
        if (col[0] === 'leaders') {
          const lines = wrapText(main, col.w, size), lh = size * 1.2;
          lines.forEach((ln, li) => { c.font = F('600', fit(ln, col.w, size, 20, '600')); c.fillText(ln, col.x + col.w / 2, y + rh / 2 + (li - (lines.length - 1) / 2) * lh); });
        } else {
          c.font = F(col[0] === 'date' ? '700' : '600', fit(main, col.w, size, 20, col[0] === 'date' ? '700' : '600'));
          c.fillText(main, col.x + col.w / 2, y + rh / 2 - (sub ? size * .35 : 0));
          if (sub) { c.font = F('600', Math.min(26, size * .65)); c.fillStyle = '#5b2a10'; c.fillText(sub, col.x + col.w / 2, y + rh / 2 + size * .62); }
        }
      });
    });
    c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = '#56647a'; c.font = F('400', 22);
    c.fillText(settings.name || 'Beacon of Hope Baptist Church', M, PH - 30);
    c.textAlign = 'right'; c.fillText('Made ' + fmt(new Date(), { month: 'short', day: 'numeric', year: 'numeric' }), PW - M, PH - 30);
    return cv;
  }
  let tok = 0;
  function preview() {
    const t = ++tok; $('pmXMon').textContent = fmt(mon, { month: 'long', year: 'numeric' });
    draw().then(cv => { if (t !== tok) return; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Prayer meeting schedule for ' + fmt(mon, { month: 'long', year: 'numeric' })); $('pmPage').replaceChildren(cv); });
  }
  const fileName = () => safe((settings.name || 'BHBC') + ' prayer meeting ' + fmt(mon, { month: 'long', year: 'numeric' }));
  const safe = s => s.replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim();
  async function jpg() { const cv = await draw(); return new Promise(res => cv.toBlob(res, 'image/jpeg', .92)); }
  async function pdf() {
    const cv = await draw(); await loadPdf(); const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'landscape' }), W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
    doc.addImage(cv.toDataURL('image/jpeg', .92), 'JPEG', 0, 0, W, H); return doc.output('blob');
  }
  function text() {
    const L = ['Wednesday Prayer Meeting · ' + fmt(mon, { month: 'long', year: 'numeric' }), ''];
    monthKeys().forEach(k => {
      const d = dOf(k), day = pm.days[k], ld = day.leaders.filter(p => !blank(p));
      L.push(fmt(d, { weekday: 'short', month: 'short', day: 'numeric' }) + (day.note ? ' (' + day.note + ')' : ''));
      if (!blank(day.speaker)) L.push('  PM speaker: ' + day.speaker);
      L.push('  Prayer focus: ' + (day.focus || '—'), '  Song leader: ' + (day.song || '—'), '  Prayer leaders: ' + (ld.length ? (ld.every(isNone) ? 'NONE' : ld.filter(p => !isNone(p)).join(', ')) : '—'), '');
    });
    return L.join('\n').trim();
  }
  $('pmShare').onclick = () => { preview(); openModal('pmModal', 'pmClose'); };
  $('pmClose').onclick = () => closeModal('pmModal');
  $('pmXPrev').onclick = () => { goMonth(-1); preview(); };
  $('pmXNext').onclick = () => { goMonth(1); preview(); };
  $('pmCopy').onclick = async () => { toast(await copyText(text()) ? 'Copied. Paste it into your group chat.' : 'Your browser blocked copying.'); };
  $('pmJpg').onclick = e => busy(e.currentTarget, 'Making JPG…', async () => { saveFile(fileName() + '.jpg', await jpg()); toast('JPG downloaded.'); });
  $('pmPdf').onclick = e => busy(e.currentTarget, 'Making PDF…', async () => { saveFile(fileName() + '.pdf', await pdf()); toast('PDF downloaded.'); });
  $('pmDrive').onclick = e => busy(e.currentTarget, 'Saving to Drive…', async () => {
    const n = fileName(); await BHBC.saveToDrive('lineups', n + '.pdf', await pdf()); await BHBC.saveToDrive('lineups', n + '.jpg', await jpg());
    toast('Saved the PDF and JPG in the Line-ups folder.');
  });

  // for tests and the console
  window.BHBC_PM = { get data() { return pm; }, render, fillMonth };

  document.addEventListener('viewchange', e => { if (e.detail === 'prayer' && canEdit()) render(); if (e.detail === 'me') renderMe(); });
  renderMe();
})();
