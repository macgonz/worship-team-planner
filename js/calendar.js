/* Calendar: every church schedule in one place, for everyone who logs in.
   Sundays (from the worship schedule), Wednesday prayer meetings (from the Prayer Meeting Schedule tab),
   church events (the "Calendar" tab) and linked calendars (iCal links on the "Calendar Links" tab).
   Full Access admins and the Super User add events, link calendars and import .ics files. */
'use strict';
(function () {
  if (!(window.BHBC && BHBC.online)) return;
  const CKEY = 'bhbc-cal', FKEY = 'bhbc-calf';
  const me = () => (BHBC.me && BHBC.me.name) || '';
  // Full Access changes everything; someone with the Calendar section adds events, and changes only the ones they added
  const mayAdd = () => !!(cal.can || cal.add), mayEdit = e => !!(cal.can || (cal.add && e.by === me()));
  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  const kOf = d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  const dOf = k => { const [y, m, d] = String(k).split('-').map(Number); return new Date(y, m - 1, d); };
  const isoOf = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  const kIso = iso => iso ? kOf(dOf(iso)) : '';
  const today0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const days = (a, b) => Math.round((b - a) / 86400000);
  const t12 = hm => { if (!hm) return ''; const [h, m] = hm.split(':').map(Number); return (h % 12 || 12) + ':' + pad2(m) + (h < 12 ? ' AM' : ' PM'); };
  const hm24 = t => { const m = String(t || '').trim().toLowerCase().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/); if (!m) return ''; let h = +m[1]; if (m[3]) { if (h === 12) h = 0; if (m[3] === 'pm') h += 12; } return pad2(h) + ':' + (m[2] || '00'); };
  const FEEDC = ['#7c4dff', '#0f8b8d', '#c2185b', '#8d6e63', '#5c6bc0', '#2e7d32'];
  const KINDS = { sun: 'Sunday service', pm: 'Prayer meeting', church: 'Church event', aft: 'Sunday afternoon', bday: 'Birthday', anniv: 'Wedding anniversary' };
  // an all-day event named "…'s birthday" or "… wedding anniversary" gets its own colour and its own on/off button
  // one saved as "Sunday Afternoon: name" is a Sunday afternoon event; the app shows only its name
  const AFT = 'Sunday Afternoon: ', AFTR = /^sunday afternoon\s*:\s*(?=\S)/i;
  const titleOf = e => e.t.replace(AFTR, ''), isEv = k => k === 'church' || k === 'aft';
  const kindOf = e => AFTR.test(e.t) ? 'aft' : e.s ? 'church' : /\bbirthday$/i.test(e.t) ? 'bday' : /\bwedding anniversary$/i.test(e.t) ? 'anniv' : 'church';

  let cal = { can: false, events: [], pm: [], feeds: [] };
  const c0 = load(CKEY);
  if (c0 && c0.me === me() && c0.cal) cal = c0.cal;
  const hidden = new Set(load(FKEY) || []);
  let mon = new Date(today0().getFullYear(), today0().getMonth(), 1), sel = '', busyNow = 0;

  document.addEventListener('bhbcdata', e => {
    const d = e.detail || {};
    if (!d.cal || busyNow) return;
    cal = d.cal; store(CKEY, { me: me(), cal });
    render(); occNotes(); if (!$('clLinkModal').hidden) drawLinks();
    if (window.BHBC_HOME) BHBC_HOME.render();
  });
  const refresh = () => { if (typeof window.pull === 'function') window.pull(); };

  /* ---------- Notifications: birthdays and weddings of today, from 7 AM; the last week's stay under Earlier ---------- */
  const occSeen = new Set(((load('bhbc-occ') || {}).me === me() && load('bhbc-occ').ids) || []), occRead = ids => { ids.forEach(i => occSeen.add(i)); store('bhbc-occ', { me: me(), ids: [...occSeen].slice(-10) }); occNotes(); };
  function occNotes() {
    const out = [], now = new Date(), t0 = today0();
    if (me() && cal.oc != null) for (let n = 0; n < 7; n++) { // an older script doesn't know these notices
      const d = addDays(t0, -n), at = d.getTime() + 7 * 36e5; if (now < at) continue;
      const l = k => yearlyIn(k, d, d).map(o => o.name.replace(/[’']s$/, '')), b = l('bday'), w = l('anniv'), k = kOf(d), id = 'oc.' + k; if (!b.length && !w.length) continue;
      out.push({ id, at, ic: 'occ', fresh: !n && cal.oc !== id && !occSeen.has(id), t: [b.length ? (b.length > 1 ? 'Birthdays' : 'Birthday') : '', w.length ? (b.length ? 'wedding ' : 'Wedding ') + (w.length > 1 ? 'anniversaries' : 'anniversary') : ''].filter(Boolean).join(' and ') + (n ? '' : ' today'),
        s: b.concat(w, fmt(d, { weekday: 'long', month: 'long', day: 'numeric' })), go: () => { if (!n && cal.oc !== id && !occSeen.has(id)) { occRead([id]); if (BHBC.online && !BHBC.me.viewAs) BHBC.call('save', { ops: [{ t: 'annseen', ids: [id] }] }).catch(() => {}); } BHBC_CAL.goTo(k); } });
    }
    BHBC_NOTE.set('occ', out, occRead);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) occNotes(); });
  document.addEventListener('viewchange', e => { if (e.detail === 'notes') occNotes(); });
  if (window.BHBC && BHBC.online) BHBC.ready().then(() => occNotes());

  /* ---------- the events of a month ---------- */
  // church events that repeat: the start dates between a and b
  function starts(e, a, b) {
    const s0 = dOf(e.k), span = e.ek ? Math.max(0, days(s0, dOf(e.ek))) : 0, until = e.until ? dOf(e.until) : null, out = [];
    const keep = d => { if (addDays(d, span) >= a && d <= b) out.push(d); };
    if (!e.rep) { keep(s0); return { out, span }; }
    const nth = Math.ceil(s0.getDate() / 7), wd = s0.getDay();
    for (let i = 0, d = s0; i < 600; i++) {
      if (e.rep === 'Weekly') d = addDays(s0, 7 * i);
      else if (e.rep === 'Every 2 weeks') d = addDays(s0, 14 * i);
      else if (e.rep === 'Monthly') { d = new Date(s0.getFullYear(), s0.getMonth() + i, s0.getDate()); if (d.getDate() !== s0.getDate()) { if (new Date(s0.getFullYear(), s0.getMonth() + i, 1) > b) break; continue; } }
      else if (e.rep === 'Monthly (same weekday)') {
        const f = new Date(s0.getFullYear(), s0.getMonth() + i, 1), dim = new Date(f.getFullYear(), f.getMonth() + 1, 0).getDate();
        let day = 1 + ((wd - f.getDay() + 7) % 7) + 7 * (nth - 1); if (day > dim) day -= 7; // a 5th week becomes the last one
        d = new Date(f.getFullYear(), f.getMonth(), day);
      } else if (e.rep === 'Yearly') { d = new Date(s0.getFullYear() + i, s0.getMonth(), s0.getDate()); if (d.getMonth() !== s0.getMonth()) continue; }
      else break;
      if (d > b || (until && d > until)) break;
      keep(d);
    }
    return { out, span };
  }
  // every event that touches [a, b], as {kind, src, color, t, k (this occurrence), k0, k1 (first/last day), s, e, p, n, ...}
  function eventsIn(a, b) {
    const out = [], add = o => { if (!hidden.has(o.src)) out.push(o); };
    for (let d = new Date(a); d <= b; d = addDays(d, 1)) if (d.getDay() === 0) {
      const k = kOf(d), mine = window.BHBC_SUN ? BHBC_SUN.mine(k) : [];
      add({ kind: 'sun', src: 'sun', t: 'Sunday worship service', short: 'Sunday service', k0: k, k1: k, s: hm24(window.BHBC_SUN ? BHBC_SUN.time() : '9:00 AM'), e: '', p: '', n: '', mine });
    }
    cal.pm.forEach(x => { const d = dOf(x.k); if (d >= a && d <= b) add({ kind: 'pm', src: 'pm', t: 'Wednesday prayer meeting', short: 'Prayer meeting', k0: x.k, k1: x.k, s: '', e: '', p: '', n: x.note || '' }); });
    cal.events.forEach(e => {
      const { out: ss, span } = starts(e, a, b);
      const kind = kindOf(e);
      ss.forEach(d => add({ kind, src: kind, id: e.id, ev: e, t: titleOf(e), k0: kOf(d), k1: kOf(addDays(d, span)), s: e.s, e: e.e, p: e.p, n: e.n, rep: e.rep }));
    });
    cal.feeds.forEach((f, i) => (f.ev || []).forEach(e => {
      const s = dOf(e.k), en = e.ek ? dOf(e.ek) : s; if (en < a || s > b) return;
      add({ kind: 'feed', src: 'f:' + f.id, color: FEEDC[i % FEEDC.length], feed: f.name, t: e.t, k0: e.k, k1: e.ek || e.k, s: e.s, e: e.e, p: e.p, n: e.n });
    }));
    return out;
  }
  // the events on each day of [a, b]
  function byDay(a, b) {
    const map = {};
    eventsIn(a, b).forEach(o => {
      for (let d = dOf(o.k0), last = dOf(o.k1), i = 0; d <= last && i < 62; d = addDays(d, 1), i++) {
        if (d < a || d > b) continue;
        (map[kOf(d)] = map[kOf(d)] || []).push(Object.assign({}, o, { k: kOf(d), dayN: i + 1, dayOf: days(dOf(o.k0), last) + 1 }));
      }
    });
    Object.values(map).forEach(l => l.sort((x, y) => (x.dayN > 1) - (y.dayN > 1) || (!x.s) - (!y.s) || (x.s < y.s ? -1 : x.s > y.s ? 1 : 0)));
    return map;
  }
  const colorOf = o => o.color || '';
  const whenOf = o => o.dayOf > 1 ? (o.dayN > 1 ? 'Day ' + o.dayN + ' of ' + o.dayOf : 'Until ' + fmt(dOf(o.k1), { month: 'short', day: 'numeric' })) + (o.s && o.dayN === 1 ? ' · ' + t12(o.s) : '')
    : o.s ? t12(o.s) + (o.e ? ' – ' + t12(o.e) : '') : o.kind === 'pm' ? '' : 'All day'; // the time of a prayer meeting is not kept

  /* ---------- page ---------- */
  function drawFilters() {
    const chips = [['sun', 'Sundays'], ['pm', 'Prayer meetings'], ['church', 'Church events']].concat([['aft', 'Sunday afternoons'], ['bday', 'Birthdays'], ['anniv', 'Weddings']].filter(([v]) => cal.events.some(e => kindOf(e) === v)), cal.feeds.map((f, i) => ['f:' + f.id, f.name, FEEDC[i % FEEDC.length]]));
    $('clFilt').innerHTML = chips.map(([v, l, c]) => `<button class="chip clchip" data-src="${esc(v)}" aria-pressed="${!hidden.has(v)}"><i class="cldot k-${v.startsWith('f:') ? 'feed' : v}"${c ? ` style="background:${c}"` : ''}></i><span>${esc(l)}</span></button>`).join('');
  }
  $('clFilt').addEventListener('click', e => {
    const b = e.target.closest('[data-src]'); if (!b) return;
    const v = b.dataset.src; if (hidden.has(v)) hidden.delete(v); else hidden.add(v);
    store(FKEY, [...hidden]); render();
  });
  // a small picture for each kind: the initials for a birthday, an icon for the rest
  const ICO = { sun: '<path d="M12 3v18M7 8h10"/>', pm: '<path d="M12 21c-5-3-8-6-8-10a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 4-3 7-8 10z"/>', church: '<path d="M4 6h16v14H4zM4 10h16M9 3v5M15 3v5"/>', aft: '<path d="M3 18h18M7 18a5 5 0 0 1 10 0M12 6v3M4.5 10.5l2 2M19.5 10.5l-2 2M8 21.5h8"/>', anniv: '<circle cx="9" cy="13" r="5"/><circle cx="15" cy="13" r="5"/>' };
  const inits = n => { const w = n.split(/\s+/).filter(Boolean); return (w.length > 1 ? w[0][0] + w[w.length - 1][0] : n.slice(0, 2)).toUpperCase(); };
  const faceOf = o => `<span class="clface k-${o.kind}"${colorOf(o) ? ` style="--tc:${colorOf(o)}"` : ''} aria-hidden="true">${o.kind === 'bday' ? esc(inits(nameOf(o.ev))) : `<svg viewBox="0 0 24 24">${ICO[o.kind] || ICO.church}</svg>`}</span>`;
  const away = d => { const n = days(today0(), d); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : n > 0 ? 'In ' + n + ' days' : -n + ' days ago'; };
  const rolesOf = o => o.mine && o.mine.length ? `<span class="meroles">${o.mine.map(r => `<span class="merole">You: ${esc(r)}</span>`).join('')}</span>` : '';
  const joinOf = (o, k) => o.kind === 'pm' && dOf(k) >= today0() ? BHBC_JOIN.btn(o.n, dOf(k) - today0() === 0 ? 'now' : '') : '';
  // the open day: a band across the month, right under its week
  function dayBand(k, l, anim) {
    const d = dOf(k);
    return `<div class="clband${anim ? ' anim' : ''}" id="clBand"><div><div class="clin"><h4>${esc(fmt(d, { weekday: 'long', month: 'long', day: 'numeric' }))}<small>${away(d)}</small></h4>` +
      (l.length ? `<div class="clevs">${l.map((o, i) => `<div class="clev"><button type="button" class="clrow2" data-ok="${k}" data-i="${i}">${faceOf(o)}<span class="clwhat"><b>${esc(o.t)}</b>` +
        [whenOf(o), o.kind === 'feed' ? o.feed : '', o.p, o.kind === 'pm' ? o.n : ''].filter(Boolean).map(x => `<small>${esc(x)}</small>`).join('') + rolesOf(o) + `</span></button>${joinOf(o, k)}</div>`).join('')}</div>` : '<p>Nothing on this day.</p>') +
      (mayAdd() ? '<button type="button" class="linkb" id="clAddDay">Add something on this day</button>' : '') + '</div></div></div>';
  }
  const shortOf = o => o.kind === 'anniv' ? o.t.replace(/\s*wedding anniversary$/i, ' anniversary') : o.short || o.t;
  const wide = matchMedia('(min-width:1180px)'); // the open day and the month's list stand beside the month
  let first = true; // today opens by itself when there is something on it
  let early = false; // the days before today are open in the list
  function render(anim) {
    $('clAdd').hidden = !mayAdd(); $('setCal').hidden = !cal.can;
    $('clMon').innerHTML = `${esc(fmt(mon, { month: 'long' }))} <small>${mon.getFullYear()}</small>`;
    drawFilters();
    const a = new Date(mon), b = new Date(mon.getFullYear(), mon.getMonth() + 1, 0), map = byDay(a, b), t = kOf(today0());
    if (first && (map[t] || []).length) { sel = t; first = false; }
    const cnt = {}; eventsIn(a, b).forEach(o => { cnt[o.kind] = (cnt[o.kind] || 0) + 1; });
    $('clCnt').textContent = [['bday', 'birthday', 'birthdays'], ['anniv', 'anniversary', 'anniversaries'], ['aft', 'Sunday afternoon', 'Sunday afternoons'], ['church', 'church event', 'church events']].filter(x => cnt[x[0]]).map(x => cnt[x[0]] + ' ' + x[cnt[x[0]] > 1 ? 2 : 1]).join(', ');
    // grid
    let h = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => `<div class="clwd" aria-hidden="true">${d}</div>`).join('');
    let band = '', side = '';
    for (let i = 0; i < a.getDay(); i++) h += '<div class="clday blank"></div>';
    for (let d = new Date(a); d <= b; d = addDays(d, 1)) {
      const k = kOf(d), l = map[k] || [];
      const label = fmt(d, { weekday: 'long', month: 'long', day: 'numeric' }) + (l.length ? ': ' + l.map(o => o.t).join(', ') : '');
      h += `<button class="clday${k === t ? ' today' : ''}${k === sel ? ' sel' : ''}${d < today0() ? ' past' : ''}" data-k="${k}" aria-expanded="${k === sel}" aria-label="${esc(label)}"><b>${d.getDate()}</b>` +
        `<span class="cldots">${l.slice(0, 4).map(o => `<i class="cldot k-${o.kind}"${colorOf(o) ? ` style="background:${colorOf(o)}"` : ''}></i>`).join('')}</span>` +
        `<span class="clmini">${l.slice(0, 3).map(o => `<span class="k-${o.kind}"${colorOf(o) ? ` style="--tc:${colorOf(o)}"` : ''}>${esc(shortOf(o))}</span>`).join('')}${l.length > 3 ? `<small>+${l.length - 3} more</small>` : ''}</span></button>`;
      if (k === sel) { if (wide.matches) side = dayBand(k, l); else band = dayBand(k, l, anim); }
      // the end of a week (or of the month): its open day goes here
      if (d.getDay() === 6 || +d === +b) { for (let i = d.getDay(); i < 6; i++) h += '<div class="clday blank"></div>'; h += band; band = ''; }
    }
    $('clGrid').innerHTML = h; if ($('clSide').html !== side) $('clSide').innerHTML = $('clSide').html = side;
    // list
    // this month starts at today; the days before it wait behind one button
    const all = Object.keys(map).sort((x, y) => dOf(x) - dOf(y)), old = all.filter(k => dOf(k) < today0());
    const fold = !early && old.length && b >= today0(), ks = fold ? all.slice(old.length) : all;
    if (wide.matches) { $('clList').innerHTML = sideList(map, ks, fold, t); render.map = map; return; }
    $('clList').innerHTML = (fold ? `<button type="button" class="linkb clearly" id="clEarly">Show earlier this month</button>` : '') + (!ks.length ? `<div class="card pad"><p class="sub">${fold ? 'Nothing more on the calendar this month' : 'Nothing on the calendar for ' + esc(fmt(mon, { month: 'long' }))}${hidden.size ? ' (some calendars are hidden above)' : ''}.</p></div>` :
      ks.map(k => {
        const d = dOf(k);
        return `<h3 class="sech clh${k === t ? ' today' : ''}${d < today0() ? ' past' : ''}" id="cl-${k}">${esc(fmt(d, { weekday: 'long', month: 'short', day: 'numeric' }))}${k === t ? ' · Today' : ''}</h3><div class="card clrows">` +
          map[k].map((o, i) => { const join = joinOf(o, k);
            return (join ? '<div class="clpm">' : '') + `<button class="clrow" data-k="${k}" data-i="${i}"><i class="clbar k-${o.kind}"${colorOf(o) ? ` style="background:${colorOf(o)}"` : ''}></i>` +
            `<span class="clwhen">${esc(whenOf(o))}</span><span class="clwhat"><b>${esc(o.t)}</b>` +
            `<small>${esc([o.kind === 'feed' ? o.feed : '', o.p, o.kind === 'pm' ? o.n : ''].filter(Boolean).join(' · '))}</small>` +
            rolesOf(o) + '</span></button>' + (join ? join + '</div>' : ''); }).join('') + '</div>';
      }).join(''));
    render.map = map;
  }
  // wide screens: the month's days as one short list
  function sideList(map, ks, fold, t) {
    const name = fmt(mon, { month: 'long' }), day = k => fmt(dOf(k), { weekday: 'short' });
    return `<section class="card clmonth"><h3>${esc((dOf(t).getMonth() === mon.getMonth() && dOf(t).getFullYear() === mon.getFullYear() && !early ? 'Coming in ' : 'All of ') + name)}</h3>` + (fold ? '<button type="button" class="linkb clearly" id="clEarly">Show earlier this month</button>' : '') +
      (ks.length ? ks.map(k => map[k].map((o, i) => `<button type="button" class="clrow${dOf(k) < today0() ? ' past' : ''}" data-k="${k}" data-i="${i}"><span class="cldt"><b>${dOf(k).getDate()}</b><small>${day(k)}</small></span><span class="clwhat"><b>${esc(o.t)}</b><small>${esc(whenOf(o))}</small>${o.p ? `<small>${esc(o.p)}</small>` : ''}${rolesOf(o)}</span></button>`).join('')).join('') :
        `<p>${fold ? 'Nothing more this month' : 'Nothing on the calendar'}${hidden.size ? ' (some calendars are hidden)' : ''}.</p>`) + '</section>';
  }
  wide.addEventListener('change', () => render());
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const move = n => {
    mon = new Date(mon.getFullYear(), mon.getMonth() + n, 1); sel = ''; first = false; early = false; render();
    const g = $('clGrid'); g.style.transform = '';
    if (!calm() && g.animate) g.animate([{ transform: `translateX(${n * 48}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'ease-out' });
  };
  // swipe the month grid left for next month, right for the one before
  (() => {
    const g = $('clGrid'); let x0 = 0, y0 = 0, t0 = 0, dx = 0, on = false, horiz = null;
    g.addEventListener('touchstart', e => { if (e.touches.length !== 1) { on = false; return; } const p = e.touches[0]; x0 = p.clientX; y0 = p.clientY; t0 = Date.now(); dx = 0; on = true; horiz = null; }, { passive: true });
    g.addEventListener('touchmove', e => {
      if (!on) return; const p = e.touches[0]; dx = p.clientX - x0; const dy = p.clientY - y0;
      if (horiz === null && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) horiz = Math.abs(dx) > Math.abs(dy) * 1.2;
      if (horiz && !calm()) { g.style.transition = 'none'; g.style.transform = `translateX(${dx * 0.5}px)`; g.style.opacity = String(1 - Math.min(Math.abs(dx) / 600, .4)); }
    }, { passive: true });
    const end = () => {
      if (!on) return; on = false; g.style.opacity = '';
      const fast = Date.now() - t0 < 600;
      if (horiz && (Math.abs(dx) > 70 || (fast && Math.abs(dx) > 40))) { g.dataset.swiped = '1'; setTimeout(() => { delete g.dataset.swiped; }, 350); move(dx < 0 ? 1 : -1); }
      else { g.style.transition = 'transform .18s ease-out'; g.style.transform = ''; }
    };
    g.addEventListener('touchend', end); g.addEventListener('touchcancel', end);
  })();
  $('clPrev').onclick = () => move(-1); $('clNext').onclick = () => move(1);
  $('clToday').onclick = () => { const t = today0(); mon = new Date(t.getFullYear(), t.getMonth(), 1); sel = kOf(t); render(true); showBand(); };
  const inDay = e => { // a tap inside the open day
    if (e.target.closest('#clAddDay')) { openEdit(null, sel); return true; }
    const r = e.target.closest('.clrow2'); if (r) openView(render.map[r.dataset.ok][+r.dataset.i]); return !!r;
  };
  $('clSide').addEventListener('click', inDay);
  $('clGrid').addEventListener('click', e => {
    if ($('clGrid').dataset.swiped || inDay(e)) return;
    const b = e.target.closest('[data-k]'); if (!b) return;
    const k = b.dataset.k, y = b.getBoundingClientRect().top;
    first = false; sel = sel === k ? '' : k; render(true);
    const n = $('clGrid').querySelector(`[data-k="${k}"]`); n.focus({ preventScroll: true });
    const dy = n.getBoundingClientRect().top - y; if (Math.abs(dy) > 1) scrollBy(0, dy); // the day stays under the finger when a band above it closes
    showBand();
  });
  // bring the open day into view, without pushing its week off the top
  function showBand() {
    if (!sel || wide.matches) return;
    setTimeout(() => {
      const b = $('clBand'), d = $('clGrid').querySelector('.clday.sel'); if (!b || !d) return;
      const top = d.getBoundingClientRect().top - 70, low = b.getBoundingClientRect().bottom - (innerHeight - (innerWidth < 1000 ? 96 : 20));
      const by = top < 0 ? top : Math.min(low, top); if (by > 0 || top < 0) scrollBy({ top: by, behavior: calm() ? 'auto' : 'smooth' });
    }, calm() ? 0 : 270);
  }
  $('clGrid').addEventListener('keydown', e => {
    const n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key], b = e.target.closest('.clday'); if (!n || !b) return;
    const x = $('clGrid').querySelector(`[data-k="${kOf(addDays(dOf(b.dataset.k), n))}"]`); e.preventDefault(); if (x) x.focus();
  });
  $('clList').addEventListener('click', e => { if (e.target.closest('#clEarly')) { early = true; render(); return; } const b = e.target.closest('.clrow'); if (b) openView(render.map[b.dataset.k][+b.dataset.i]); });

  /* ---------- one event ---------- */
  let V = null;
  function openView(o) {
    V = o;
    $('clVKind').textContent = o.kind === 'feed' ? o.feed : KINDS[o.kind];
    $('clVTitle').textContent = o.t;
    const d0 = dOf(o.k0), d1 = dOf(o.k1), long = { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' };
    const date = o.k0 === o.k1 ? fmt(d0, long) : fmt(d0, { weekday: 'short', month: 'long', day: 'numeric' }) + ' – ' + fmt(d1, long);
    const rows = [['When', date + (o.s ? ' · ' + t12(o.s) + (o.e ? ' – ' + t12(o.e) : '') : o.kind === 'sun' || o.kind === 'pm' ? '' : ' · All day')],
      ['Repeats', o.rep ? o.rep + (o.ev.until ? ' until ' + fmt(dOf(o.ev.until), { month: 'short', day: 'numeric', year: 'numeric' }) : '') : ''],
      ['Where', o.p], ['Notes', o.n], ['You', o.mine && o.mine.length ? o.mine.join(', ') : ''], ['Added by', o.ev && o.ev.by]];
    $('clVBody').innerHTML = '<dl class="cldl">' + rows.filter(r => r[1]).map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join('') + '</dl>' +
      (o.kind === 'sun' ? '<p class="hint">See the line-up in Schedules › Worship Team.</p>' : o.kind === 'pm' ? '<p class="hint">See who leads in the Schedules tab (if you have it) or on your Me tab.</p>' : '');
    $('clVJoin').innerHTML = o.kind === 'pm' && d0 >= today0() ? BHBC_JOIN.btn(o.n, 'now') : '';
    $('clVClose').classList.toggle('pri', !$('clVJoin').firstChild); // one orange button at a time
    $('clVEdit').hidden = !(o.ev && mayEdit(o.ev));
    openModal('clView', 'clVClose');
  }
  $('clVClose').onclick = () => closeModal('clView');
  $('clVEdit').onclick = () => { closeModal('clView'); openEdit(V.ev); };
  $('clVAdd').onclick = () => { saveFile(safeName(V.t) + '.ics', new Blob([ics([V])], { type: 'text/calendar' })); toast('Open the file to add it to your calendar.'); };

  /* ---------- for phone calendars (.ics) ---------- */
  function ics(list) {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const dt = (k, hm) => isoOf(dOf(k)).replace(/-/g, '') + (hm ? 'T' + hm.replace(':', '') + '00' : '');
    const txt = s => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, m => '\\' + m);
    const fold = l => { const o = []; while (l.length > 74) { o.push(l.slice(0, 74)); l = ' ' + l.slice(74); } o.push(l); return o.join('\r\n'); };
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BHBCapp//Calendar//EN', 'CALSCALE:GREGORIAN',
      'BEGIN:VTIMEZONE', 'TZID:Asia/Bangkok', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0700', 'TZOFFSETTO:+0700', 'TZNAME:ICT', 'END:STANDARD', 'END:VTIMEZONE'];
    list.forEach((o, i) => {
      L.push('BEGIN:VEVENT', 'UID:' + (o.id || o.src) + '-' + o.k0 + '-' + i + '@bhbcapp', 'DTSTAMP:' + stamp, 'SUMMARY:' + txt(o.t));
      if (o.s) {
        const end = o.e && o.e > o.s ? o.e : pad2(Math.min(23, +o.s.slice(0, 2) + 1)) + ':' + o.s.slice(3);
        L.push('DTSTART;TZID=Asia/Bangkok:' + dt(o.k0, o.s), 'DTEND;TZID=Asia/Bangkok:' + dt(o.k1, end));
      } else L.push('DTSTART;VALUE=DATE:' + dt(o.k0), 'DTEND;VALUE=DATE:' + dt(kOf(addDays(dOf(o.k1), 1))));
      const join = o.kind === 'pm' ? BHBC_JOIN.url(o.n) : '';
      if (o.p || join) L.push('LOCATION:' + txt(o.p || join)); if (join) L.push('URL:' + join);
      if (o.n || join || (o.kind === 'feed' && o.feed)) L.push('DESCRIPTION:' + txt([o.n, join ? 'Join online: ' + join : '', o.kind === 'feed' ? 'From ' + o.feed : ''].filter(Boolean).join('\n')));
      L.push('END:VEVENT');
    });
    L.push('END:VCALENDAR');
    return L.map(fold).join('\r\n') + '\r\n';
  }
  $('clIcs').onclick = () => {
    const a = new Date(mon), b = new Date(mon.getFullYear(), mon.getMonth() + 1, 0), list = eventsIn(a, b);
    if (!list.length) { toast('Nothing to add this month.'); return; }
    saveFile('BHBC calendar ' + fmt(mon, { month: 'long', year: 'numeric' }) + '.ics', new Blob([ics(list)], { type: 'text/calendar' }));
    toast(list.length + (list.length === 1 ? ' event' : ' events') + ' saved. Open the file to add them to your calendar.');
  };

  /* ---------- saving ---------- */
  async function op(o, btn, label) {
    busyNow++;
    try {
      return await busy(btn, label, async () => {
        const j = await BHBC.call('save', { ops: [o] });
        if (!j.ok) throw Object.assign(new Error(j.error), { userMessage: j.error || 'Not saved. Please try again.' });
        if (j.rejected) { toast('Your account can’t change the calendar.'); return null; }
        return j;
      });
    } finally { busyNow--; }
  }
  const saved = () => { store(CKEY, { me: me(), cal }); render(); refresh(); if (window.BHBC_HOME) BHBC_HOME.render(); };

  /* ---------- adding / changing an event ---------- */
  let E = null;
  // the form's four kinds: an event, a Sunday afternoon event, a birthday or a wedding anniversary (the last two only ask for a name and a date)
  const ENDS = { bday: ['’s birthday', /(?:[’']s)?\s*birthday$/i], anniv: [' wedding anniversary', /\s*wedding anniversary$/i] };
  const nameOf = e => { const k = kindOf(e); return isEv(k) ? titleOf(e) : e.t.replace(ENDS[k][1], '').trim() || e.t; };
  let kind = 'church';
  function kindShown(k) {
    kind = k; const ev = isEv(k);
    document.querySelectorAll('#clKind [data-kind]').forEach(b => b.setAttribute('aria-pressed', b.dataset.kind === k));
    document.querySelectorAll('#clEdit [data-ev]').forEach(x => { x.hidden = !ev; }); $('clYr').hidden = ev;
    $('clTL').textContent = ev ? 'Event' : k === 'bday' ? 'Name' : 'Couple or family name'; $('clT').placeholder = ev ? 'e.g. Youth fellowship' : k === 'bday' ? 'e.g. Anna' : 'e.g. Santos';
    $('clETitle').textContent = (E ? 'Change ' : 'New ') + (k === 'aft' ? 'Sunday afternoon' : ev ? 'event' : k === 'bday' ? 'birthday' : 'wedding anniversary');
    if (ev) { timesShown(); $('clUntilL').hidden = !$('clRep').value; } else { $('clS').closest('label').hidden = true; $('clE').closest('label').hidden = true; $('clUntilL').hidden = true; }
    $('clEMsg').textContent = '';
  }
  $('clKind').addEventListener('click', e => { const b = e.target.closest('[data-kind]'); if (b) kindShown(b.dataset.kind); });
  $('clT').oninput = () => { $('clEMsg').textContent = ''; };
  // the date without its year: this year's, or for February 29 the last leap year's
  function yearly(iso) { let y = today0().getFullYear(); const [, m, d] = iso.split('-').map(Number); while (new Date(y, m - 1, d).getMonth() !== m - 1) y--; return y + '-' + pad2(m) + '-' + pad2(d); }
  const nextOf = e => { const { out } = starts(e, today0(), addDays(today0(), 1500)); return out[0] || dOf(e.k); };
  function timesShown() { const all = $('clAll').checked; $('clS').closest('label').hidden = all; $('clE').closest('label').hidden = all; }
  function openEdit(e, k) {
    E = e || null;
    $('clT').value = e ? nameOf(e) : ''; $('clD').value = isoOf(e ? dOf(e.k) : k ? dOf(k) : today0()); $('clED').value = e && e.ek ? isoOf(dOf(e.ek)) : '';
    $('clAll').checked = e ? !e.s : false; $('clS').value = e ? e.s : ''; $('clE').value = e ? e.e : '';
    $('clRep').value = e ? e.rep : ''; $('clUntil').value = e && e.until ? isoOf(dOf(e.until)) : ''; $('clUntilL').hidden = !$('clRep').value;
    $('clP').value = e ? e.p : ''; $('clN').value = e ? e.n : '';
    $('clEDel').hidden = !e; $('clEMsg').textContent = '';
    kindShown(e ? kindOf(e) : 'church'); openModal('clEdit', 'clT');
  }
  $('clAll').onchange = timesShown;
  $('clRep').onchange = () => { $('clUntilL').hidden = !$('clRep').value; };
  $('clAdd').onclick = () => openEdit(null, sel);
  $('clECancel').onclick = () => closeModal('clEdit');
  $('clESave').onclick = async ev => {
    const msg = t => { $('clEMsg').textContent = t; };
    if (!isEv(kind)) return saveYearly(ev.currentTarget, msg);
    const aft = kind === 'aft', t = $('clT').value.trim().replace(AFTR, ''), d = $('clD').value, ed = $('clED').value, all = $('clAll').checked, s = all ? '' : $('clS').value, en = all ? '' : $('clE').value;
    if (!t) { msg('Type the event’s name.'); $('clT').focus(); return; }
    if (!d) { msg('Pick the date.'); return; }
    if (aft && dOf(d).getDay() !== 0) { msg('Pick a date that is a Sunday.'); return; }
    if (ed && ed < d) { msg('The end date is before the start date.'); return; }
    if (!all && !s) { msg('Pick a start time, or tick All day.'); return; }
    if (en && s && en <= s && (!ed || ed === d)) { msg('The end time is before the start time.'); return; }
    const rep = $('clRep').value, un = rep ? $('clUntil').value : '';
    if (un && un < d) { msg('“Until” is before the first date.'); return; }
    const put = { id: E ? E.id : newId(), k: kIso(d), ek: ed && ed !== d ? kIso(ed) : '', s, e: en, t: aft ? AFT + t.slice(0, 150 - AFT.length) : t, p: $('clP').value.trim(), n: $('clN').value.trim(), rep, until: un ? kIso(un) : '' };
    if (!(await op({ t: 'cal', put }, ev.currentTarget, 'Saving…'))) return;
    const was = cal.events.find(x => x.id === put.id);
    if (was) Object.assign(was, put); else cal.events.push(Object.assign({ by: me() }, put));
    hidden.delete(kind); store(FKEY, [...hidden]);
    closeModal('clEdit'); mon = new Date(dOf(put.k).getFullYear(), dOf(put.k).getMonth(), 1); sel = put.k; saved();
    toast((was ? 'Saved ' : 'Added ') + t + '.');
  };
  async function saveYearly(btn, msg) {
    // typing "Anna's birthday" in full is fine too
    const n = $('clT').value.replace(ENDS[kind][1], '').trim(), d = $('clD').value;
    if (!n) { msg(kind === 'bday' ? 'Type the person’s name.' : 'Type the couple’s or family’s name.'); $('clT').focus(); return; }
    if (!d) { msg('Pick the date.'); return; }
    const t = n.slice(0, 120) + ENDS[kind][0], k = kIso(yearly(d));
    const twin = cal.events.find(x => (!E || x.id !== E.id) && x.t.toLowerCase() === t.toLowerCase() && x.k.replace(/^\d+-/, '') === k.replace(/^\d+-/, ''));
    if (twin) { msg(t + ' is already on this date.'); return; }
    const put = { id: E ? E.id : newId(), k, ek: '', s: '', e: '', t, p: '', n: $('clN').value.trim(), rep: 'Yearly', until: '' };
    if (!(await op({ t: 'cal', put }, btn, 'Saving…'))) return;
    const was = cal.events.find(x => x.id === put.id);
    if (was) Object.assign(was, put); else cal.events.push(Object.assign({ by: me() }, put));
    hidden.delete(kind); store(FKEY, [...hidden]);
    const nx = nextOf(put); closeModal('clEdit'); mon = new Date(nx.getFullYear(), nx.getMonth(), 1); sel = kOf(nx); saved();
    toast((was ? 'Saved ' : 'Added ') + t + '.');
  }
  $('clEDel').onclick = async ev => {
    if (!E || !confirm('Delete “' + titleOf(E) + '”' + (E.rep ? ' and all its repeats' : '') + '?')) return;
    if (!(await op({ t: 'cal', del: E.id }, ev.currentTarget, 'Deleting…'))) return;
    cal.events = cal.events.filter(x => x.id !== E.id);
    closeModal('clEdit'); saved(); toast('Event deleted.');
  };

  /* ---------- linked calendars ---------- */
  function drawLinks() {
    $('clLList').innerHTML = !cal.feeds.length ? '<p class="sub">No linked calendars yet.</p>' : cal.feeds.map((f, i) =>
      `<div class="cllink" data-id="${esc(f.id)}"><i class="cldot" style="background:${FEEDC[i % FEEDC.length]}"></i><span class="clwhat"><b>${esc(f.name)}</b>` +
      `<small class="${f.err ? 'bad' : ''}">${esc(f.err ? f.err : (f.ev || []).length + ' events')}</small><small class="cllurl">${esc(f.url || '')}</small></span>` +
      `<button class="linkb ghostwarn" data-del="${esc(f.id)}">Remove</button></div>`).join('');
  }
  $('clLinks').onclick = () => { closeModal('settings'); drawLinks(); $('clLMsg').textContent = ''; openModal('clLinkModal', 'clLClose'); };
  $('clLClose').onclick = () => closeModal('clLinkModal');
  $('clLList').addEventListener('click', async e => {
    const b = e.target.closest('[data-del]'); if (!b) return;
    const f = cal.feeds.find(x => x.id === b.dataset.del); if (!f || !confirm('Stop showing “' + f.name + '”?')) return;
    if (!(await op({ t: 'callink', del: f.id }, b, 'Removing…'))) return;
    cal.feeds = cal.feeds.filter(x => x !== f); hidden.delete('f:' + f.id); drawLinks(); saved(); toast('Removed ' + f.name + '.');
  });
  $('clLAdd').onclick = async e => {
    const name = $('clLName').value.trim(), url = $('clLUrl').value.trim(), msg = t => { $('clLMsg').textContent = t; };
    if (!name) { msg('Give it a name, like “Church Google Calendar”.'); $('clLName').focus(); return; }
    if (!/^(https|webcals?):\/\/\S+$/i.test(url)) { msg('Paste the iCal link. It starts with https:// or webcal://'); $('clLUrl').focus(); return; }
    msg('');
    const id = newId(), j = await op({ t: 'callink', put: { id, name, url } }, e.currentTarget, 'Reading the calendar…');
    if (!j) return;
    const r = (j.info && j.info.feed) || { n: 0, err: '' };
    $('clLName').value = ''; $('clLUrl').value = '';
    cal.feeds.push({ id, name, url, ev: [], err: r.err });
    drawLinks(); saved();
    if (r.err) msg('Linked, but: ' + r.err); else toast('Linked ' + name + ': ' + r.n + (r.n === 1 ? ' event' : ' events') + ' found.');
  };
  $('clLRefresh').onclick = async e => { if (await op({ t: 'callink', refresh: true }, e.currentTarget, 'Refreshing…')) { refresh(); toast('Reading the linked calendars again…'); } };
  $('clImport').onclick = () => $('clFile').click();
  $('clFile').onchange = async () => {
    const f = $('clFile').files[0]; $('clFile').value = ''; if (!f) return;
    if (f.size > 3e6) { toast('That file is too big (over 3 MB).'); return; }
    const txt = await f.text();
    if (txt.indexOf('BEGIN:VCALENDAR') < 0) { toast('That is not a calendar (.ics) file.'); return; }
    if (!confirm('Add the events in “' + f.name + '” from today through the next 12 months (or to the end of next year) to the church calendar?')) return;
    const j = await op({ t: 'calimport', ics: txt }, $('clImport'), 'Importing…');
    if (!j) return;
    const a = (j.info && j.info.added) || 0, s = (j.info && j.info.skipped) || 0;
    toast(a ? 'Added ' + a + (a === 1 ? ' event' : ' events') + (s ? ' (' + s + ' already there)' : '') + '.' : 'Nothing new to add' + (s ? ': ' + s + ' already there' : '') + '.');
    refresh();
  };

  render();

  /* ---------- church events summary: a picture (JPG) in the logo's colours ---------- */
  const NAVY = '#1f325a', ORNG = '#f69a55', GREY = '#5d6b86';
  let cat = 'church', per = 'm', pAt = new Date(mon), evLogo = null;
  const evLogoP = () => evLogo || (evLogo = new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = 'img/logo-mark.png'; }));
  function perRange() {
    const y = pAt.getFullYear(), m = pAt.getMonth();
    if (per === 'y') return { a: new Date(y, 0, 1), b: new Date(y, 11, 31), label: String(y) };
    if (per === 'q') { const a = new Date(y, m - m % 3, 1), b = new Date(y, m - m % 3 + 3, 0); return { a, b, label: fmt(a, { month: 'long' }) + ' – ' + fmt(b, { month: 'long', year: 'numeric' }) }; }
    const a = new Date(y, m, 1); return { a, b: new Date(y, m + 1, 0), label: fmt(a, { month: 'long', year: 'numeric' }) };
  }
  function churchIn(a, b, k) {
    const out = [];
    cal.events.filter(e => kindOf(e) === k).forEach(e => { const { out: ss, span } = starts(e, a, b); ss.forEach(d => out.push({ t: titleOf(e) || 'Church event', d0: d, d1: addDays(d, span), s: e.s, e: e.e, p: e.p })); });
    return out.sort((x, y) => x.d0 - y.d0 || (x.s || '99').localeCompare(y.s || '99') || x.t.localeCompare(y.t));
  }
  // the Sunday afternoons of the period: one entry a Sunday, with everything on it in the order of the day
  function aftIn(a, b) {
    const by = new Map();
    churchIn(a, b, 'aft').forEach(o => { const k = kOf(o.d0); if (!by.has(k)) by.set(k, { d0: o.d0, d1: o.d0, items: [] }); by.get(k).items.push(o); });
    const l = [...by.values()]; l.forEach(g => g.items.sort((x, y) => (x.s || '').localeCompare(y.s || '') || x.t.localeCompare(y.t))); return l;
  }
  // All: events, Sunday afternoons, birthdays and weddings together, one entry a day (events of several days have their own)
  function allIn(a, b) {
    const by = new Map(), put = (o, n) => { const k = +o.d0 + '-' + +o.d1; if (!by.has(k)) by.set(k, { d0: o.d0, d1: o.d1, items: [] }); by.get(k).items.push(Object.assign({ n }, o)); };
    churchIn(a, b, 'church').concat(churchIn(a, b, 'aft')).forEach(o => put(o, 0));
    [['bday', 'Birthday'], ['anniv', 'Wedding anniversary']].forEach(([k, w], i) => yearlyIn(k, a, b).forEach(o => put({ d0: o.d, d1: o.d, t: o.name.replace(/[’']s$/, ''), w }, i + 1)));
    const l = [...by.values()].sort((x, y) => x.d0 - y.d0 || x.d1 - y.d1); l.forEach(g => g.items.sort((x, y) => x.n - y.n || (x.s || '').localeCompare(y.s || '') || x.t.localeCompare(y.t))); return l;
  }
  const up = d => fmt(d, { month: 'short' }).toUpperCase(), wk = d => fmt(d, { weekday: 'short' }).toUpperCase();
  // the birthdays or anniversaries of the period, by date
  function yearlyIn(k, a, b) {
    const out = [];
    cal.events.filter(e => kindOf(e) === k).forEach(e => starts(e, a, b).out.forEach(d => out.push({ d, name: nameOf(e), note: e.n })));
    return out.sort((x, y) => x.d - y.d || x.name.localeCompare(y.name));
  }
  async function drawOccasion() {
    const { a, b, label } = perRange(), list = yearlyIn(cat, a, b);
    const cv = await BHBC_OCC.draw({ kind: cat, per, list, label, church: 'Beacon of Hope Baptist Church', logo: await evLogoP() });
    cv._n = list.length; return cv;
  }
  async function drawSummary() {
    const all = cat === 'all', aft = cat === 'aft'; if (!all && !isEv(cat)) return drawOccasion();
    try { await Promise.all(['500 30px Outfit', '600 30px Outfit'].map(f => document.fonts.load(f))); } catch (e) { /* system font */ }
    const im = await evLogoP(), { a, b, label } = perRange(), list = all ? allIn(a, b) : aft ? aftIn(a, b) : churchIn(a, b, 'church');
    const W = 1080, M = 72, F = (w, s) => w + ' ' + s + 'px Outfit, system-ui, sans-serif';
    const meas = document.createElement('canvas').getContext('2d');
    const wrap = (t, w, font) => { meas.font = font; const words = String(t).split(/\s+/), L = []; let l = '';
      words.forEach(x => { const tt = l ? l + ' ' + x : x; if (meas.measureText(tt).width > w && l) { L.push(l); l = x; } else l = tt; }); L.push(l);
      if (L.length > 2) { let last = L.slice(1).join(' '); while (meas.measureText(last + '…').width > w && last.length > 1) last = last.slice(0, -1); return [L[0], last.trim() + '…']; }
      return L; };
    // lay out: month headings and rows
    const TX = M + 108 + 30, TW = W - M - TX, rows = [];
    let lastM = '';
    list.forEach(o => {
      const shown = o.d0 < a ? a : o.d0, mk = shown.getFullYear() + '-' + shown.getMonth();
      if (mk !== lastM) { rows.push({ head: fmt(shown, { month: 'long' }).toUpperCase() + (shown.getFullYear() !== b.getFullYear() || a.getFullYear() !== b.getFullYear() ? ' ' + shown.getFullYear() : ''), h: 92 }); lastM = mk; }
      const multi = o.d1 > o.d0, same = multi && o.d1.getMonth() === o.d0.getMonth() && o.d1.getFullYear() === o.d0.getFullYear();
      if (aft || all) { // a small timetable: the time, then what it is and where
        const it = o.items.map(x => { const tl = wrap(x.t, TW - 290, F('600', 30)), pl = x.p ? wrap(x.p, TW - 290, F('500', 24)) : []; return { w: x.w || (multi && !same ? 'Until ' + fmt(o.d1, { month: 'short', day: 'numeric' }) : x.s ? t12(x.s) + (x.e ? ' – ' + t12(x.e) : '') : multi ? 'All days' : 'All day'), tl, pl, h: tl.length * 38 + pl.length * 30 + 14 }; });
        rows.push({ o, it, num: same ? o.d0.getDate() + '–' + o.d1.getDate() : String(o.d0.getDate()), wd: same ? wk(o.d0) + '–' + wk(o.d1) : wk(o.d0), h: Math.max(160, 40 + it.reduce((s, x) => s + x.h, 0)) }); return;
      }
      const when = (multi && !same ? 'Until ' + fmt(o.d1, { month: 'short', day: 'numeric' }) + ' · ' : '') + (o.s ? t12(o.s) + (o.e ? ' – ' + t12(o.e) : '') + (multi ? ' each day' : '') : multi ? 'All days' : 'All day');
      const tl = wrap(o.t, TW, F('600', 34)), dl = wrap([when, o.p].filter(Boolean).join(' · '), TW, F('500', 25));
      rows.push({ o, num: same ? o.d0.getDate() + '–' + o.d1.getDate() : String(o.d0.getDate()), wd: same ? wk(o.d0) + '–' + wk(o.d1) : wk(o.d0), tl, dl, h: Math.max(160, 44 + tl.length * 42 + dl.length * 32 + 30) });
    });
    const HH = 360, FH = 96, body = rows.length ? rows.reduce((s, r) => s + r.h, 0) + 50 : 200, H = HH + body + FH;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
    const rr = (x, y, w, h, r) => { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); };
    const spaced = (t, x, y, sp, align) => { // letter-spaced capitals, like the logo
      let w = 0; for (const ch of t) w += c.measureText(ch).width + sp; w -= sp;
      let cx = align === 'right' ? x - w : x; c.textAlign = 'left'; for (const ch of t) { c.fillText(ch, cx, y); cx += c.measureText(ch).width + sp; } return w; };
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    // header: navy with beams from the lighthouse
    c.fillStyle = NAVY; c.fillRect(0, 0, W, HH);
    const bx = M + 75, by = 140; c.fillStyle = 'rgba(255,255,255,.06)';
    [[-8, 6], [16, 30], [40, 50]].forEach(([d0, d1]) => { c.beginPath(); c.moveTo(bx, by); [d0, d1].forEach(dg => { const r = dg * Math.PI / 180; c.lineTo(bx + Math.cos(r) * 2000, by + Math.sin(r) * 2000); }); c.closePath(); c.fill(); });
    if (im) c.drawImage(im, M, 65, 150, 150);
    c.textBaseline = 'alphabetic'; c.fillStyle = ORNG; c.font = F('500', 22);
    spaced((settings.name || 'Beacon of Hope Baptist Church').toUpperCase(), M + 178, 112, 6);
    c.fillStyle = '#fff'; c.font = F('600', 78); c.textAlign = 'left'; c.fillText(all ? 'Church Calendar' : aft ? 'Sunday Afternoon' : 'Church Events', M + 176, 192);
    c.font = F('600', 28); const pw = c.measureText(label).width + 56; c.fillStyle = ORNG; rr(M, 250, pw, 54, 27); c.fill();
    c.fillStyle = NAVY; c.textBaseline = 'middle'; c.fillText(label, M + 28, 278);
    c.textAlign = 'right'; c.textBaseline = 'alphabetic'; c.fillStyle = '#fff'; c.font = F('600', 64); const count = all ? list.reduce((s, g) => s + g.items.length, 0) : list.length; c.fillText(String(count), W - M, 268);
    c.fillStyle = '#c9d3e6'; c.font = F('500', 24); c.fillText((aft ? 'Sunday' : 'event') + (count === 1 ? '' : 's'), W - M, 300);
    // body
    let y = HH + 26;
    if (!rows.length) { c.textAlign = 'center'; c.fillStyle = GREY; c.font = F('500', 30); c.fillText((all ? 'Nothing on the calendar for ' : aft ? 'Nothing on Sunday afternoons in ' : 'No church events planned for ') + label + ' yet.', W / 2, y + 90); }
    rows.forEach((r, i) => {
      if (r.head) {
        c.fillStyle = NAVY; c.textBaseline = 'alphabetic'; c.font = F('600', 24); const hw = spaced(r.head, M, y + 60, 7);
        c.fillStyle = ORNG; rr(M + hw + 24, y + 51, W - M - (M + hw + 24), 3, 2); c.fill(); y += r.h; return;
      }
      const ty = y + (r.h - 124) / 2;
      c.fillStyle = '#e3e8f0'; rr(M, ty, 108, 124, 20); c.fill(); c.fillStyle = '#fff'; rr(M + 3, ty + 3, 102, 118, 17); c.fill();
      c.save(); rr(M + 3, ty + 3, 102, 118, 17); c.clip(); c.fillStyle = ORNG; c.fillRect(M, ty, 108, 36); c.restore();
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = NAVY; c.font = F('600', 20); c.fillText(up(r.o.d0), M + 54, ty + 21);
      let ns = 42; c.font = F('600', ns); while (c.measureText(r.num).width > 92 && ns > 22) { ns -= 2; c.font = F('600', ns); } c.fillText(r.num, M + 54, ty + 70);
      let ws = 17; c.font = F('500', ws); while (c.measureText(r.wd).width > 94 && ws > 11) { ws -= 1; c.font = F('500', ws); } c.fillStyle = '#6b7892'; c.fillText(r.wd, M + 54, ty + 104);
      if (r.it) {
        let iy = y + (r.h - r.it.reduce((s, x) => s + x.h, 0) + 14) / 2; c.textAlign = 'left'; c.textBaseline = 'top';
        r.it.forEach(x => { c.fillStyle = GREY; c.font = F('500', 24); c.fillText(x.w, TX, iy + 5); let ly = iy;
          c.fillStyle = NAVY; c.font = F('600', 30); x.tl.forEach(l => { c.fillText(l, TX + 290, ly); ly += 38; });
          c.fillStyle = GREY; c.font = F('500', 24); x.pl.forEach(l => { c.fillText(l, TX + 290, ly); ly += 30; }); iy += x.h; });
      } else {
      const blockH = r.tl.length * 42 + r.dl.length * 32 + 6; let ly = y + (r.h - blockH) / 2;
      c.textAlign = 'left'; c.textBaseline = 'top'; c.fillStyle = NAVY; c.font = F('600', 34); r.tl.forEach(l => { c.fillText(l, TX, ly); ly += 42; });
      ly += 6; c.fillStyle = GREY; c.font = F('500', 25); r.dl.forEach(l => { c.fillText(l, TX, ly); ly += 32; });
      }
      y += r.h;
      const nx = rows[i + 1]; if (nx && !nx.head) { c.fillStyle = '#edf0f5'; c.fillRect(M, y - 1, W - 2 * M, 2); }
    });
    // footer: orange, like the logo's disc
    c.fillStyle = ORNG; c.fillRect(0, H - FH, W, FH); c.textBaseline = 'middle'; c.fillStyle = NAVY;
    c.font = F('600', 21); spaced('BANGKOK · THAILAND', M, H - FH / 2, 5);
    c.font = F('500', 22); c.textAlign = 'right'; c.fillText('Everyone is welcome · 1 Timothy 4:10', W - M, H - FH / 2);
    cv._label = label; cv._n = count;
    return cv;
  }
  let sTok = 0;
  function sumPreview() {
    const noYear = isEv(cat) || cat === 'all'; if (noYear && per === 'y') per = 'm'; // a whole year is only for birthdays and weddings
    $('evsCat').value = cat;
    $('evsPer').innerHTML = [['m', 'Month'], ['q', 'Quarter']].concat(noYear ? [] : [['y', 'Year']]).map(([v, l]) => `<option value="${v}">${l}</option>`).join(''); $('evsPer').value = per;
    const t = ++sTok, { label } = perRange(); $('evsLbl').textContent = label;
    drawSummary().then(cv => { if (t !== sTok) return; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', CATS[cat][0] + ', ' + label + ': ' + cv._n); $('evsPage').replaceChildren(cv); });
  }
  const CATS = { church: ['Church events', ' church events '], aft: ['Sunday afternoons', ' Sunday afternoon '], bday: ['Birthdays', ' birthdays '], anniv: ['Wedding anniversaries', ' wedding anniversaries '], all: ['Church calendar', ' church calendar '] };
  const sumName = () => safeName((settings.name || 'BHBC') + CATS[cat][1] + perRange().label.replace('–', 'to'));
  const sumJpg = async () => { const cv = await drawSummary(); return new Promise(res => cv.toBlob(res, 'image/jpeg', .92)); };
  $('clSum').onclick = () => { pAt = new Date(mon); sumPreview(); openModal('evsModal', 'evsClose'); };
  $('evsClose').onclick = () => closeModal('evsModal');
  $('evsPer').onchange = e => { per = e.target.value; sumPreview(); };
  $('evsCat').onchange = e => { cat = e.target.value; sumPreview(); };
  const step = n => { pAt = new Date(pAt.getFullYear(), pAt.getMonth() + n * (per === 'y' ? 12 : per === 'q' ? 3 : 1), 1); sumPreview(); };
  $('evsPrev').onclick = () => step(-1); $('evsNext').onclick = () => step(1);
  $('evsJpg').onclick = e => busy(e.currentTarget, 'Making JPG…', async () => { saveFile(sumName() + '.jpg', await sumJpg()); toast('JPG downloaded.'); });
  $('evsShare').hidden = !(navigator.canShare && navigator.canShare({ files: [new File([''], 'x.jpg', { type: 'image/jpeg' })] }));
  $('evsShare').onclick = e => busy(e.currentTarget, 'Getting it ready…', async () => {
    const f = new File([await sumJpg()], sumName() + '.jpg', { type: 'image/jpeg' });
    try { await navigator.share({ files: [f], title: CATS[cat][0] }); } catch (er) { if (!er || er.name !== 'AbortError') throw er; }
  });

  window.BHBC_CAL = { goTo: k => { const t = dOf(k); mon = new Date(t.getFullYear(), t.getMonth(), 1); sel = k; first = false; early = false; render(); location.hash = '#calendar'; }, get data() { return cal; }, summary: drawSummary, between: (a, b) => eventsIn(a, b), open: o => openView(o), render };
})();
