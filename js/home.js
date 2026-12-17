/* Me tab, the home page: the next time I serve, surveys to answer, then everything coming up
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
  let weeks = 4, raf = 0, rows = [];

  const render = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); };
  document.addEventListener('bhbcdata', render);
  document.addEventListener('viewchange', e => { if (e.detail === 'me') render(); });

  function mySundays() { return window.BHBC_ME ? BHBC_ME.sundays().filter(s => s.roles.length && dOf(s.k) >= today0()) : []; }
  function myWednesdays() { return window.BHBC_PM ? BHBC_PM.mine(me()).filter(x => x.parts.length && dOf(x.k) >= today0()) : []; }

  function draw() {
    const who = me(); if (!who || !window.BHBC_ME) return;
    const t = today0(), sun = mySundays(), wed = myWednesdays(), ro = BHBC_ME.readOnly;
    $('meHi').textContent = 'Hi, ' + who.split(' ')[0];
    const thisMonth = sun.filter(s => { const d = dOf(s.k); return d.getMonth() === t.getMonth() && d.getFullYear() === t.getFullYear() && !s.out; }).length;
    $('meSub').textContent = thisMonth ? 'You serve on ' + plural(thisMonth, 'more Sunday') + ' this month.'
      : sun.length ? 'Your next Sunday is ' + fmt(dOf(sun[0].k), { month: 'long', day: 'numeric' }) + '.' : wed.length ? 'You’re not on a Sunday yet.' : 'You’re not on the schedule yet.';

    // the next time I serve
    const next = [...sun.map(s => ({ kind: 'sun', k: s.k, s })), ...wed.map(w => ({ kind: 'pm', k: w.k, w }))].sort((a, b) => dOf(a.k) - dOf(b.k) || (a.kind === 'pm') - (b.kind === 'pm'))[0];
    if (!next) $('meNext').innerHTML = '';
    else {
      const d = dOf(next.k), when = next.k === kOf(t) ? 'today' : 'next';
      let h = `<div class="card menext${next.kind === 'sun' && next.s.out ? ' out' : ''}"><div class="mnd"><b>${d.getDate()}</b><small>${esc(fmt(d, { weekday: 'short' }) + ', ' + fmt(d, { month: 'short' }))}</small></div><div class="mnw">`;
      if (next.kind === 'sun') {
        const s = next.s;
        h += s.out ? `<p class="mnk warn">You said you can’t make it</p>` : `<p class="mnk">You’re serving ${when}</p>`;
        h += `<p class="mnr">${s.roles.map(r => esc(r.one)).join(', ')}</p><p class="mns">Sunday service, ${esc(window.BHBC_SUN ? BHBC_SUN.time() : '9:00 AM')}${s.out && s.why ? '. You wrote: ' + esc(s.why) : ''}</p>`;
        h += '<div class="mna">' + `<button class="dark" data-go="${s.i}">See line-up</button>` +
          (ro ? '' : s.out ? `<button data-back="${s.k}">I can make it after all</button>` : `<button data-cant="${s.i}">Can’t make it</button>`) + '</div>';
      } else {
        const w = next.w;
        h += `<p class="mnk">You’re serving ${when}</p><p class="mnr">${esc(w.parts.join(', '))}</p>` +
          `<p class="mns">Wednesday prayer meeting${w.note ? '. ' + esc(w.note) : ''}</p>` +
          (canSched() ? '<div class="mna"><a class="btnlink" href="#prayer">See the schedule</a></div>' : '');
      }
      $('meNext').innerHTML = h + '</div></div>';
    }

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
