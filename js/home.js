/* Me tab, the home page: My schedule (every time I serve this month and next: Worship, Teaching, Ushers, Prayer Meeting), surveys to answer, then everything coming up
   (Sundays, Wednesday prayer meetings, church events, linked calendars) in date order, with my part marked.
   Draws from schedule.js (BHBC_ME, BHBC_SUN), prayer.js (BHBC_PM) and calendar.js (BHBC_CAL). */
'use strict';
(function () {
  if (!(window.BHBC && BHBC.online)) return;
  const me = () => (BHBC.me && BHBC.me.name) || '';
  const kOf = d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  const dOf = k => { const [y, m, d] = String(k).split('-').map(Number); return new Date(y, m - 1, d); };
  const today0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const t12 = hm => { if (!hm) return ''; const [h, m] = hm.split(':').map(Number); return (h % 12 || 12) + ':' + pad2(m) + (h < 12 ? ' AM' : ' PM'); };
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const canSched = () => typeof window.hasTab === 'function' && hasTab('schedules');
  let weeks = 4, raf = 0, rows = [], msItems = [];

  const render = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); };
  document.addEventListener('bhbcdata', render);
  document.addEventListener('viewchange', e => { if (e.detail === 'me') render(); });


  function draw() {
    const who = me(); if (!who || !window.BHBC_ME) return;
    const t = today0(), ro = BHBC_ME.readOnly;
    $('meHi').textContent = 'Hi, ' + who.trim();
    // my schedule: this month and next, every group I serve in
    const a = new Date(t.getFullYear(), t.getMonth(), 1), b = new Date(t.getFullYear(), t.getMonth() + 2, 0);
    const G = { w: 'Worship', t: 'Teaching', u: 'Ushers', p: 'Prayer' }, GO = 'wtup', inMs = k => { const d = dOf(k); return d >= a && d <= b; };
    const its = [];
    (BHBC_ME.days ? BHBC_ME.days(a, b) : []).forEach(s => {
      [...new Set(s.roles.map(r => r.g))].forEach(g => its.push({ k: s.k, g, i: s.i, out: s.out, why: s.why, mates: s.mates,
        what: s.roles.filter(r => r.g === g).map(r => r.one).join(', ') }));
    });
    (window.BHBC_PM ? BHBC_PM.mine(who) : []).filter(x => x.parts.length && inMs(x.k)).forEach(x => its.push({ k: x.k, g: 'p', what: x.parts.join(', '), note: x.note, focus: x.focus }));
    its.sort((x, y) => dOf(x.k) - dOf(y.k) || GO.indexOf(x.g) - GO.indexOf(y.g));
    const ahead = its.filter(o => dOf(o.k) >= t && !o.out), nextI = its.indexOf(ahead[0]);
    const m0 = fmt(a, { month: 'long' }), m1 = fmt(new Date(t.getFullYear(), t.getMonth() + 1, 1), { month: 'long' });
    $('meSub').textContent = ahead.length ? 'You serve ' + plural(ahead.length, 'more time') + ' in ' + m0 + ' and ' + m1 + '.' : 'You’re not on a schedule in ' + m0 + ' or ' + m1 + ' yet.';
    const svc = window.BHBC_SUN ? BHBC_SUN.time() : '9:00 AM';
    const soon = k => { const n = Math.round((dOf(k) - t) / 864e5); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n < 7 ? 'In ' + n + ' days' : ''; };
    const subOf = o => o.g === 'w' ? 'Sunday service, ' + svc : o.g === 't' ? 'Sunday school' : o.g === 'u' ? (o.mates.length ? 'With ' + o.mates.join(' and ') : 'Sunday service, ' + svc)
      : ['Prayer meeting', o.note, o.focus && !/^none$/i.test(o.focus) ? 'Prayer focus: ' + o.focus : ''].filter(Boolean).join(' · ');
    msItems = its;
    let h = '<h3 class="sech mehd msh3">My schedule<small>' + esc(m0 + ' – ' + m1) + '</small></h3><div class="card mslist">';
    [a, new Date(t.getFullYear(), t.getMonth() + 1, 1)].forEach(md => {
      const list = its.map((o, n) => [o, n]).filter(([o]) => { const d = dOf(o.k); return d.getMonth() === md.getMonth() && d.getFullYear() === md.getFullYear(); });
      h += `<div class="msmon"><b>${esc(fmt(md, { month: 'long', year: 'numeric' }))}</b><small>${list.length ? plural(list.length, 'time') : ''}</small></div>`;
      if (!list.length) h += `<p class="msnone">Nothing ${md.getMonth() === t.getMonth() ? 'left this month' : 'yet'}.</p>`;
      list.forEach(([o, n]) => {
        const d = dOf(o.k), past = d < t, isNext = n === nextI, sn = isNext ? soon(o.k) : '';
        const pill = o.out ? '<span class="mspill warn">Can’t make it</span>' : `<span class="mschip">${G[o.g]}</span>`;
        let acts = '';
        if (!past) {
          if (o.g === 'w' && o.i != null) acts += `<button class="dark" data-go="${o.i}">See line-up</button>`;
          if (o.g === 't' || o.g === 'u') acts += `<button class="dark" data-duty="${o.g}" data-k="${o.k}">See the month</button>`;
          if (o.g === 'p') acts += canSched() ? '<a class="btnlink" href="#prayer">See the schedule</a>' : `<button data-pmk="${n}">Details</button>`;
          if (o.g !== 'p' && !ro) acts += o.out ? `<button data-back="${o.k}">I can make it after all</button>` : `<button data-cantk="${o.k}">Can’t make it</button>`;
        }
        h += `<div class="msi g-${o.g}${past ? ' past' : ''}${o.out ? ' out' : ''}${isNext ? ' open nx' : ''}${o.k === kOf(t) ? ' today' : ''}">` +
          `<button class="msrow" data-ms="${n}"${past ? ' disabled' : ''} aria-expanded="${isNext}"><i class="msbar"></i><span class="msd"><b>${d.getDate()}</b><small>${esc(fmt(d, { weekday: 'short' }))}</small></span>` +
          `<span class="msx"><b>${esc(o.what)}</b><small>${esc((sn ? sn + ' · ' : '') + (o.out && o.why ? 'You wrote: ' + o.why : subOf(o)))}</small></span>${pill}</button>` +
          (acts ? `<div class="msa">${acts}</div>` : '') + '</div>';
      });
    });
    $('meNext').innerHTML = h + '</div>';

    // coming up
    const end = addDays(t, weeks * 7), inRange = k => { const d = dOf(k); return d >= t && d < end; };
    const items = [];
    const byK = {}; BHBC_ME.sundays().forEach(s => { byK[s.k] = s; });
    for (let d = new Date(t); d < end; d = addDays(d, 1)) if (d.getDay() === 0) {
      const s = byK[kOf(d)] || { k: kOf(d), roles: [], out: false };
      items.push({ kind: 'sun', k: s.k, s: '09:00', title: 'Sunday service', sub: window.BHBC_SUN ? BHBC_SUN.time() : '', i: s.i,
        you: s.roles.map(r => r.one).join(', '), out: s.roles.length && s.out });
    }
    const myPm = {}; (window.BHBC_PM ? BHBC_PM.mine(who) : []).forEach(x => { myPm[x.k] = x; });
    const pmKeys = window.BHBC_CAL && BHBC_CAL.data.pm.length ? BHBC_CAL.data.pm.map(x => x.k) : Object.keys(myPm);
    const pmNote = {}; if (window.BHBC_CAL) BHBC_CAL.data.pm.forEach(x => { pmNote[x.k] = x.note; });
    [...new Set(pmKeys)].filter(inRange).forEach(k => {
      const m = myPm[k], note = (m && m.note) || pmNote[k] || '';
      items.push({ kind: 'pm', k, s: '19:00', title: 'Prayer meeting', sub: [note, m && m.focus && !/^none$/i.test(m.focus) ? 'Prayer focus: ' + m.focus : ''].filter(Boolean).join('. '), you: m ? m.parts.join(', ') : '', pmNote: note });
    });
    if (window.BHBC_CAL) BHBC_CAL.between(t, addDays(end, -1)).filter(o => o.kind === 'church' || o.kind === 'feed').forEach(o => {
      if (dOf(o.k0) < t) return; // started before today: it is on the calendar
      items.push({ kind: o.kind, k: o.k0, s: o.s || '', title: o.t, sub: [o.s ? t12(o.s) : o.k0 !== o.k1 ? 'Until ' + fmt(dOf(o.k1), { month: 'short', day: 'numeric' }) : 'All day', o.p].filter(Boolean).join(', '), color: o.color, ev: o });
    });
    items.sort((a, b) => dOf(a.k) - dOf(b.k) || (a.s || '00:00').localeCompare(b.s || '00:00'));
    rows = items;
    let last = '', lastM = '';
    $('meList').innerHTML = !items.length ? `<div class="card pad"><p class="sub">Nothing on the calendar for the next ${weeks} weeks.</p></div>` :
      '<div class="card melist">' + items.map((o, n) => {
        const d = dOf(o.k), first = o.k !== last; last = o.k;
        const m = o.k.slice(0, 7), mh = m !== lastM ? `<div class="memon">${esc(fmt(d, d.getFullYear() === t.getFullYear() ? { month: 'long' } : { month: 'long', year: 'numeric' }))}</div>` : ''; lastM = m;
        const badge = o.out ? '<span class="mebadge warn">Can’t make it</span>' : o.you ? `<span class="mebadge">You: ${esc(o.you)}</span>` : '';
        return mh + `<button class="meli${first ? ' first' : ''}${o.k === kOf(t) ? ' today' : ''}" data-n="${n}"${o.kind === 'sun' && o.i != null ? ` data-go="${o.i}"` : ''}><span class="mld">${first ? `<b>${d.getDate()}</b><small>${esc(fmt(d, { weekday: 'short' }))}</small>` : ''}</span>` +
          `<i class="clbar k-${o.kind}"${o.color ? ` style="background:${o.color}"` : ''}></i><span class="mlx">${esc(o.title)}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}${badge}</span></button>`;
      }).join('') + '</div>';
    $('meMore').hidden = weeks >= 26;
  }

  $('p-me').addEventListener('click', e => {
    const c = e.target.closest('[data-cant]'); if (c) { BHBC_ME.cant(+c.dataset.cant); return; }
    const ck = e.target.closest('[data-cantk]'); if (ck) { BHBC_ME.cantK(ck.dataset.cantk); return; }
    const du = e.target.closest('[data-duty]'); if (du) { BHBC_ME.goDuty(du.dataset.duty, du.dataset.k); return; }
    const pk = e.target.closest('[data-pmk]'); if (pk) { const o = msItems[+pk.dataset.pmk]; if (o && window.BHBC_CAL) BHBC_CAL.open({ kind: 'pm', t: 'Wednesday prayer meeting', k0: o.k, k1: o.k, s: '', e: '', p: '', n: o.note || '', mine: [o.what] }); return; }
    const ms = e.target.closest('.msrow'); if (ms) { const it = ms.parentElement, on = !it.classList.contains('open'); it.classList.toggle('open', on); ms.setAttribute('aria-expanded', on); return; }
    const b = e.target.closest('[data-back]'); if (b) { BHBC_ME.back(b.dataset.back); return; }
    const r = e.target.closest('.meli'); if (!r) return;
    const o = rows[+r.dataset.n]; if (!o) return;
    if (o.kind === 'sun') return; // data-go opens the line-up for that Sunday
    if (!window.BHBC_CAL) return;
    if (o.kind === 'pm') BHBC_CAL.open({ kind: 'pm', t: 'Wednesday prayer meeting', k0: o.k, k1: o.k, s: '', e: '', p: '', n: o.pmNote || '', mine: o.you ? [o.you] : [] });
    else BHBC_CAL.open(o.ev);
  });
  $('meMore').onclick = () => { weeks = Math.min(26, weeks + 4); draw(); };

  window.BHBC_HOME = { render };
  render();
})();
