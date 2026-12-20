/* Me tab, the home page: My schedule (my next 2 times serving, View all for every planned date: Speaker, Worship, Teaching, Ushers, Prayer Meeting), surveys to answer, then everything coming up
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
  let weeks = 4, raf = 0, rows = [], msItems = [], msAll = false;

  // The greeting shows the full display name on one line: the type shrinks (30px down to 20px) until it fits, then wraps if the name is still too long.
  function fitHi() {
    const h = $('meHi'); if (!h || h.offsetParent === null) return;
    h.style.whiteSpace = 'nowrap';
    let sz = 30; h.style.fontSize = sz + 'px';
    while (sz > 20 && h.scrollWidth > h.clientWidth) { sz -= 1; h.style.fontSize = sz + 'px'; }
    if (h.scrollWidth > h.clientWidth) h.style.whiteSpace = 'normal';
  }
  window.addEventListener('resize', fitHi);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitHi);

  const render = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); };
  document.addEventListener('bhbcdata', render);
  document.addEventListener('viewchange', e => { if (e.detail === 'me') render(); });


  function draw() {
    const who = me(); if (!who || !window.BHBC_ME) return;
    const t = today0(), ro = BHBC_ME.readOnly;
    const hr = new Date().getHours();
    $('meHi').textContent = (hr < 12 ? 'Good morning, ' : hr < 18 ? 'Good afternoon, ' : 'Good evening, ') + who.trim();
    fitHi();
    // my schedule: everything planned from the start of this month on, every group I serve in. Folded, it shows only the next 2.
    const a = new Date(t.getFullYear(), t.getMonth(), 1), b = new Date(t.getFullYear() + 3, 0, 0);
    const G = { s: 'Speaker', w: 'Worship', t: 'Teaching', u: 'Ushers', p: 'Prayer' }, GO = 'swtup', inMs = k => { const d = dOf(k); return d >= a && d <= b; };
    const its = [];
    (BHBC_ME.days ? BHBC_ME.days(a, b) : []).forEach(s => {
      [...new Set(s.roles.map(r => r.g))].forEach(g => its.push({ k: s.k, g, i: s.i, out: s.out, why: s.why, mates: s.mates,
        what: s.roles.filter(r => r.g === g).map(r => r.one).join(', ') }));
    });
    (window.BHBC_PM ? BHBC_PM.mine(who) : []).filter(x => x.parts.length && inMs(x.k)).forEach(x => its.push({ k: x.k, g: 'p', what: x.parts.join(', '), note: x.note, focus: x.focus }));
    its.sort((x, y) => dOf(x.k) - dOf(y.k) || GO.indexOf(x.g) - GO.indexOf(y.g));
    const ahead = its.filter(o => dOf(o.k) >= t && !o.out), nextI = its.indexOf(ahead[0]);
    const lastD = its.length ? dOf(its[its.length - 1].k) : t, thisM = d => d.getMonth() === t.getMonth() && d.getFullYear() === t.getFullYear();
    const endM = fmt(lastD, lastD.getFullYear() === t.getFullYear() ? { month: 'long' } : { month: 'long', year: 'numeric' });
    $('meSub').textContent = ahead.length ? 'You serve ' + plural(ahead.length, 'more time') + (thisM(lastD) ? ' this month.' : ' through ' + endM + '.') : 'You’re not on an upcoming schedule yet.';
    const svc = window.BHBC_SUN ? BHBC_SUN.time() : '9:00 AM';
    const soon = k => { const n = Math.round((dOf(k) - t) / 864e5); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n < 7 ? 'In ' + n + ' days' : n < 14 ? 'Next week' : n <= 112 ? 'In ' + Math.round(n / 7) + ' weeks' : 'In ' + Math.round(n / 30.4) + ' months'; };
    const subOf = o => o.g === 'w' || o.g === 's' ? 'Sunday service, ' + svc : o.g === 't' ? 'Sunday school' : o.g === 'u' ? (o.mates.length ? 'With ' + o.mates.join(' and ') : 'Sunday service, ' + svc)
      : linesOf(o).join(' · ');
    // every detail on its own line, e.g. "Prayer meeting" then "Prayer focus: Lacsi Family"
    const linesOf = o => o.g === 'p' ? ['Prayer meeting', o.note, o.focus && !/^none$/i.test(o.focus) ? 'Prayer focus: ' + o.focus : ''].filter(Boolean)
      : o.g === 'u' && o.mates && o.mates.length ? ['Sunday service, ' + svc, 'With ' + o.mates.join(' and ')] : [subOf(o)];
    msItems = its;
    const heroHtml = o => {
      const d = dOf(o.k), ro2 = BHBC_ME.readOnly;
      let go = '';
      if (o.g === 'w' && o.i != null) go = `<button class="herogo" data-go="${o.i}">View schedule</button>`;
      else if (o.g === 't' || o.g === 'u' || o.g === 's') go = `<button class="herogo" data-duty="${o.g}" data-k="${o.k}">View schedule</button>`;
      else if (o.g === 'p') go = canSched() ? '<a class="herogo" href="#prayer">View schedule</a>' : '';
      const cant = o.g !== 'p' && !ro2 ? `<button class="herocant" data-cantk="${o.k}">Can’t make it</button>` : '';
      return `<section class="hero" aria-label="Your next serving"><p class="herolbl">Your next serving</p><div class="herotop">` +
        `<span class="herodate"><i>${esc(fmt(d, { month: 'short' }))}</i><b>${d.getDate()}</b><small>${esc(fmt(d, { weekday: 'short' }))}</small></span>` +
        `<div class="herox"><h3>${esc(o.what)}</h3>${[soon(o.k), ...linesOf(o)].map(l => `<p>${esc(l)}</p>`).join('')}</div></div>${go}${cant}</section>`;
    };
    const row = (o, n) => {
      const d = dOf(o.k), past = d < t, isNext = !hero && n === nextI, sn = isNext ? soon(o.k) : '';
      const pill = o.out ? '<span class="mspill warn">Can’t make it</span>' : `<span class="mschip">${G[o.g]}</span>`;
      let acts = '';
      if (!past) {
        if (o.g === 'w' && o.i != null) acts += `<button class="dark" data-go="${o.i}">See line-up</button>`;
        if (o.g === 't' || o.g === 'u' || o.g === 's') acts += `<button class="dark" data-duty="${o.g}" data-k="${o.k}">See the month</button>`;
        if (o.g === 'p') acts += canSched() ? '<a class="btnlink" href="#prayer">See the schedule</a>' : `<button data-pmk="${n}">Details</button>`;
        if (o.g !== 'p' && !ro) acts += o.out ? `<button data-back="${o.k}">I can make it after all</button>` : `<button data-cantk="${o.k}">Can’t make it</button>`;
      }
      return `<div class="msi g-${o.g}${past ? ' past' : ''}${o.out ? ' out' : ''}${isNext ? ' open nx' : ''}${o.k === kOf(t) ? ' today' : ''}">` +
        `<button class="msrow" data-ms="${n}"${past ? ' disabled' : ''} aria-expanded="${isNext}"><i class="msbar"></i><span class="msd cal"><span class="vh">${esc(fmt(d, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }))}</span><i aria-hidden="true">${esc(fmt(d, { month: 'short' }))}</i><b aria-hidden="true">${d.getDate()}</b><small aria-hidden="true">${esc(fmt(d, { weekday: 'short' }))}</small></span>` +
        `<span class="msx"><b>${esc(o.what)}</b>${(o.out && o.why ? ['You wrote: ' + o.why] : [...(sn ? [sn] : []), ...linesOf(o)]).map(l => `<small>${esc(l)}</small>`).join('')}</span>${pill}</button>` +
        (acts ? `<div class="msa">${acts}</div>` : '') + '</div>';
    };
    const hero = ahead[0] || null;
    const up = its.map((o, n) => [o, n]).filter(([o]) => dOf(o.k) >= t && o !== hero), few = up.slice(0, 2), more = its.length > few.length + (hero ? 1 : 0);
    if (!more) msAll = false;
    let h;
    if (!msAll) {
      h = (hero ? heroHtml(hero) : '') + (few.length || !hero ? `<h3 class="sech mehd msh3" id="msHead">${hero ? 'Also serving' : 'My schedule'}<small>${few.length && !hero ? 'Next ' + (few.length === 1 ? 'one' : few.length) : ''}</small></h3>` : '<span id="msHead"></span>') +
        (few.length || more || !hero ? '<div class="card mslist">' : '<div class="card mslist" hidden>') +
        (few.length ? few.map(([o, n]) => row(o, n)).join('') : hero ? '' : '<p class="msnone first">Nothing planned for you yet.</p>') +
        (more ? `<button class="msmore" id="msAll" aria-expanded="false">View all${ahead.length > 2 ? ' ' + ahead.length + ' times' : ''}<span aria-hidden="true">⌄</span></button>` : '');
    } else {
      const span = thisM(lastD) ? fmt(a, { month: 'long' }) : fmt(a, lastD.getFullYear() === t.getFullYear() ? { month: 'long' } : { month: 'long', year: 'numeric' }) + ' – ' + endM;
      h = (hero ? heroHtml(hero) : '') + `<h3 class="sech mehd msh3" id="msHead">My schedule<small>${esc(span)}</small></h3><div class="card mslist">`;
      for (let md = new Date(a); md <= lastD || thisM(md); md = new Date(md.getFullYear(), md.getMonth() + 1, 1)) {
        const list = its.map((o, n) => [o, n]).filter(([o]) => { const d = dOf(o.k); return d.getMonth() === md.getMonth() && d.getFullYear() === md.getFullYear(); });
        if (!list.length && !thisM(md)) continue;
        h += `<div class="msmon"><b>${esc(fmt(md, { month: 'long', year: 'numeric' }))}</b><small>${list.length ? plural(list.length, 'time') : ''}</small></div>`;
        if (!list.length) h += '<p class="msnone">Nothing this month.</p>';
        list.forEach(([o, n]) => { h += row(o, n); });
      }
      h += '<button class="msmore" id="msAll" aria-expanded="true">Show less<span aria-hidden="true">⌃</span></button>';
    }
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
        return mh + `<button class="meli${first ? ' first' : ''}${o.k === kOf(t) ? ' today' : ''}" data-n="${n}"${o.kind === 'sun' && o.i != null ? ` data-go="${o.i}"` : ''}><span class="mld">${first ? `<i>${esc(fmt(d, { month: 'short' }))}</i><b>${d.getDate()}</b><small>${esc(fmt(d, { weekday: 'short' }))}</small>` : ''}</span>` +
          `<i class="clbar k-${o.kind}"${o.color ? ` style="background:${o.color}"` : ''}></i><span class="mlx">${esc(o.title)}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}${badge}</span></button>`;
      }).join('') + '</div>';
    $('meMore').hidden = weeks >= 26;
  }

  $('p-me').addEventListener('click', e => {
    const c = e.target.closest('[data-cant]'); if (c) { BHBC_ME.cant(+c.dataset.cant); return; }
    const ck = e.target.closest('[data-cantk]'); if (ck) { BHBC_ME.cantK(ck.dataset.cantk); return; }
    const du = e.target.closest('[data-duty]'); if (du) { BHBC_ME.goDuty(du.dataset.duty, du.dataset.k); return; }
    const pk = e.target.closest('[data-pmk]'); if (pk) { const o = msItems[+pk.dataset.pmk]; if (o && window.BHBC_CAL) BHBC_CAL.open({ kind: 'pm', t: 'Wednesday prayer meeting', k0: o.k, k1: o.k, s: '', e: '', p: '', n: o.note || '', mine: [o.what] }); return; }
    if (e.target.closest('#msAll')) { msAll = !msAll; draw(); if (!msAll) { const hd = $('msHead'); if (hd && hd.getBoundingClientRect().top < 0) hd.scrollIntoView({ block: 'start' }); } $('msAll').focus({ preventScroll: true }); return; }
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
