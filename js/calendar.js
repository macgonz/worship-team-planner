/* Calendar: every church schedule in one place, for everyone who logs in.
   Sundays (from the worship schedule), Wednesday prayer meetings (from the Prayer Meeting Schedule tab),
   church events (the "Calendar" tab) and linked calendars (iCal links on the "Calendar Links" tab).
   Full Access admins and the Super User add events, link calendars and import .ics files. */
'use strict';
(function () {
  if (!(window.BHBC && BHBC.online)) return;
  const CKEY = 'bhbc-cal', FKEY = 'bhbc-calf';
  const me = () => (BHBC.me && BHBC.me.name) || '';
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
  const KINDS = { sun: 'Sunday service', pm: 'Prayer meeting', church: 'Church event' };

  let cal = { can: false, events: [], pm: [], feeds: [] };
  const c0 = load(CKEY);
  if (c0 && c0.me === me() && c0.cal) cal = c0.cal;
  const hidden = new Set(load(FKEY) || []);
  let mon = new Date(today0().getFullYear(), today0().getMonth(), 1), sel = '', busyNow = 0;

  document.addEventListener('bhbcdata', e => {
    const d = e.detail || {};
    if (!d.cal || busyNow) return;
    cal = d.cal; store(CKEY, { me: me(), cal });
    render(); if (!$('clLinkModal').hidden) drawLinks();
    if (window.BHBC_HOME) BHBC_HOME.render();
  });
  const refresh = () => { if (typeof window.pull === 'function') window.pull(); };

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
      ss.forEach(d => add({ kind: 'church', src: 'church', id: e.id, ev: e, t: e.t, k0: kOf(d), k1: kOf(addDays(d, span)), s: e.s, e: e.e, p: e.p, n: e.n, rep: e.rep }));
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
    : o.s ? t12(o.s) + (o.e ? ' – ' + t12(o.e) : '') : 'All day';

  /* ---------- page ---------- */
  function drawFilters() {
    const chips = [['sun', 'Sundays'], ['pm', 'Prayer meetings'], ['church', 'Church events']].concat(cal.feeds.map((f, i) => ['f:' + f.id, f.name, FEEDC[i % FEEDC.length]]));
    $('clFilt').innerHTML = chips.map(([v, l, c]) => `<button class="chip clchip" data-src="${esc(v)}" aria-pressed="${!hidden.has(v)}"><i class="cldot k-${v.startsWith('f:') ? 'feed' : v}"${c ? ` style="background:${c}"` : ''}></i><span>${esc(l)}</span></button>`).join('');
  }
  $('clFilt').addEventListener('click', e => {
    const b = e.target.closest('[data-src]'); if (!b) return;
    const v = b.dataset.src; if (hidden.has(v)) hidden.delete(v); else hidden.add(v);
    store(FKEY, [...hidden]); render();
  });
  function render() {
    $('clAdmin').hidden = !cal.can;
    $('clMon').textContent = fmt(mon, { month: 'long', year: 'numeric' });
    drawFilters();
    const a = new Date(mon), b = new Date(mon.getFullYear(), mon.getMonth() + 1, 0), map = byDay(a, b), t = kOf(today0());
    // grid
    let h = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => `<div class="clwd" aria-hidden="true">${d}</div>`).join('');
    for (let i = 0; i < a.getDay(); i++) h += '<div class="clday blank"></div>';
    for (let d = new Date(a); d <= b; d = addDays(d, 1)) {
      const k = kOf(d), l = map[k] || [];
      const label = fmt(d, { weekday: 'long', month: 'long', day: 'numeric' }) + (l.length ? ', ' + l.length + (l.length === 1 ? ' event' : ' events') : '');
      h += `<button class="clday${k === t ? ' today' : ''}${k === sel ? ' sel' : ''}${d < today0() ? ' past' : ''}" data-k="${k}" aria-label="${esc(label)}"><b>${d.getDate()}</b>` +
        `<span class="cldots">${l.slice(0, 4).map(o => `<i class="cldot k-${o.kind}"${colorOf(o) ? ` style="background:${colorOf(o)}"` : ''}></i>`).join('')}</span>` +
        `<span class="clmini">${l.slice(0, 2).map(o => `<span class="k-${o.kind}"${colorOf(o) ? ` style="--c:${colorOf(o)}"` : ''}>${esc(o.short || o.t)}</span>`).join('')}${l.length > 2 ? `<small>+${l.length - 2} more</small>` : ''}</span></button>`;
    }
    $('clGrid').innerHTML = h;
    // list
    const ks = Object.keys(map).sort((x, y) => dOf(x) - dOf(y));
    $('clSub').textContent = (matchMedia('(pointer: coarse)').matches ? 'Swipe the calendar to change month. ' : '') + (ks.length ? 'Tap a day or an event to see more.' : 'Sundays, prayer meetings and church events.');
    $('clList').innerHTML = !ks.length ? `<div class="card pad"><p class="sub">Nothing on the calendar for ${esc(fmt(mon, { month: 'long' }))}${hidden.size ? ' (some calendars are hidden above)' : ''}.</p></div>` :
      ks.map(k => {
        const d = dOf(k);
        return `<h3 class="sech clh${k === t ? ' today' : ''}${d < today0() ? ' past' : ''}" id="cl-${k}">${esc(fmt(d, { weekday: 'long', month: 'short', day: 'numeric' }))}${k === t ? ' · Today' : ''}</h3><div class="card clrows">` +
          map[k].map((o, i) => `<button class="clrow" data-k="${k}" data-i="${i}"><i class="clbar k-${o.kind}"${colorOf(o) ? ` style="background:${colorOf(o)}"` : ''}></i>` +
            `<span class="clwhen">${esc(whenOf(o))}</span><span class="clwhat"><b>${esc(o.t)}</b>` +
            `<small>${esc([o.kind === 'feed' ? o.feed : '', o.p, o.kind === 'pm' ? o.n : ''].filter(Boolean).join(' · '))}</small>` +
            (o.mine && o.mine.length ? `<span class="meroles">${o.mine.map(r => `<span class="merole">You: ${esc(r)}</span>`).join('')}</span>` : '') + '</span></button>').join('') + '</div>';
      }).join('');
    render.map = map;
  }
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const move = n => {
    mon = new Date(mon.getFullYear(), mon.getMonth() + n, 1); sel = ''; render();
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
  $('clToday').onclick = () => { const t = today0(); mon = new Date(t.getFullYear(), t.getMonth(), 1); sel = kOf(t); render(); const h = $('cl-' + sel); if (h) h.scrollIntoView({ block: 'start', behavior: 'smooth' }); };
  $('clGrid').addEventListener('click', e => {
    if ($('clGrid').dataset.swiped) return;
    const b = e.target.closest('[data-k]'); if (!b) return;
    sel = b.dataset.k; render();
    const h = $('cl-' + sel);
    if (h) h.scrollIntoView({ block: 'start', behavior: 'smooth' });
    else if (cal.can) openEdit(null, sel);
    else toast('Nothing on ' + fmt(dOf(sel), { weekday: 'long', month: 'short', day: 'numeric' }) + '.');
  });
  $('clList').addEventListener('click', e => { const b = e.target.closest('.clrow'); if (b) openView(render.map[b.dataset.k][+b.dataset.i]); });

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
      (o.kind === 'sun' ? '<p class="hint">See the line-up in the Worship tab.</p>' : o.kind === 'pm' ? '<p class="hint">See who leads in the Schedules tab (if you have it) or on your Me tab.</p>' : '');
    $('clVEdit').hidden = !(cal.can && o.kind === 'church');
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
      if (o.p) L.push('LOCATION:' + txt(o.p));
      if (o.n || (o.kind === 'feed' && o.feed)) L.push('DESCRIPTION:' + txt([o.n, o.kind === 'feed' ? 'From ' + o.feed : ''].filter(Boolean).join('\n')));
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
  function timesShown() { const all = $('clAll').checked; $('clS').closest('label').hidden = all; $('clE').closest('label').hidden = all; }
  function openEdit(e, k) {
    E = e || null;
    $('clETitle').textContent = e ? 'Change event' : 'New event';
    $('clT').value = e ? e.t : ''; $('clD').value = isoOf(e ? dOf(e.k) : k ? dOf(k) : today0()); $('clED').value = e && e.ek ? isoOf(dOf(e.ek)) : '';
    $('clAll').checked = e ? !e.s : false; $('clS').value = e ? e.s : ''; $('clE').value = e ? e.e : '';
    $('clRep').value = e ? e.rep : ''; $('clUntil').value = e && e.until ? isoOf(dOf(e.until)) : ''; $('clUntilL').hidden = !$('clRep').value;
    $('clP').value = e ? e.p : ''; $('clN').value = e ? e.n : '';
    $('clEDel').hidden = !e; $('clEMsg').textContent = '';
    timesShown(); openModal('clEdit', 'clT');
  }
  $('clAll').onchange = timesShown;
  $('clRep').onchange = () => { $('clUntilL').hidden = !$('clRep').value; };
  $('clAdd').onclick = () => openEdit(null, sel);
  $('clECancel').onclick = () => closeModal('clEdit');
  $('clESave').onclick = async ev => {
    const msg = t => { $('clEMsg').textContent = t; };
    const t = $('clT').value.trim(), d = $('clD').value, ed = $('clED').value, all = $('clAll').checked, s = all ? '' : $('clS').value, en = all ? '' : $('clE').value;
    if (!t) { msg('Type the event’s name.'); $('clT').focus(); return; }
    if (!d) { msg('Pick the date.'); return; }
    if (ed && ed < d) { msg('The end date is before the start date.'); return; }
    if (!all && !s) { msg('Pick a start time, or tick All day.'); return; }
    if (en && s && en <= s && (!ed || ed === d)) { msg('The end time is before the start time.'); return; }
    const rep = $('clRep').value, un = rep ? $('clUntil').value : '';
    if (un && un < d) { msg('“Until” is before the first date.'); return; }
    const put = { id: E ? E.id : newId(), k: kIso(d), ek: ed && ed !== d ? kIso(ed) : '', s, e: en, t, p: $('clP').value.trim(), n: $('clN').value.trim(), rep, until: un ? kIso(un) : '' };
    if (!(await op({ t: 'cal', put }, ev.currentTarget, 'Saving…'))) return;
    const was = cal.events.find(x => x.id === put.id);
    if (was) Object.assign(was, put); else cal.events.push(Object.assign({ by: me() }, put));
    closeModal('clEdit'); mon = new Date(dOf(put.k).getFullYear(), dOf(put.k).getMonth(), 1); sel = put.k; saved();
    toast((was ? 'Saved ' : 'Added ') + t + '.');
  };
  $('clEDel').onclick = async ev => {
    if (!E || !confirm('Delete “' + E.t + '”' + (E.rep ? ' and all its repeats' : '') + '?')) return;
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
  $('clLinks').onclick = () => { drawLinks(); $('clLMsg').textContent = ''; openModal('clLinkModal', 'clLClose'); };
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
  window.BHBC_CAL = { get data() { return cal; }, between: (a, b) => eventsIn(a, b), open: o => openView(o) };
})();
