/* Me tab, the home page: a card for my next serving with who I serve with, surveys to answer, then one list, Coming up.
   Mine shows every date I serve (Speaker, Worship, Teaching, Ushers, Prayer Meeting); Everything shows Sundays, Wednesday prayer
   meetings, church events and linked calendars in date order, with my part marked.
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
  const canPrayer = () => !!(window.BHBC_PM && BHBC_PM.canEdit());
  let weeks = 4, raf = 0, rows = [], msItems = [], msAll = false, mode = '', teamOpen = false, pick = '';

  // what I do in church, from the Team lists and the prayer meeting
  const ROLE = { lead: 'Worship leader', guitar: 'Guitar', bass: 'Bass', piano: 'Piano', cajon: 'Cajon', singers: 'Singer', rehearsal: 'Rehearsal leader', kids: 'Kids teacher', juniors: 'Juniors teacher', ushers: 'Usher', speaker: 'Speaker' };
  const PMR = { speaker: 'Prayer meeting speaker', song: 'Song leader', leaders: 'Prayer leader' };
  const rolesOfMe = () => BHBC_ME.roles().map(id => ROLE[id]).concat(BHBC_PIC.pmr.map(l => PMR[l])).filter(Boolean);
  // "lead,guitar,pm.song" as words, for the search
  const roles = s => String(s || '').split(',').map(r => r.startsWith('pm.') ? PMR[r.slice(3)] : ROLE[r]).filter(Boolean).join(', ');
  const soon = k => { const n = Math.round((dOf(k) - today0()) / 864e5); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n < 14 ? 'In ' + n + ' days' : n <= 112 ? 'In ' + Math.round(n / 7) + ' weeks' : 'In ' + Math.round(n / 30.4) + ' months'; };

  const render = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); };
  document.addEventListener('bhbcdata', render);
  document.addEventListener('viewchange', e => { if (e.detail === 'me') render(); });


  function draw() {
    const who = me(); if (!who || !window.BHBC_ME) return;
    const t = today0(), ro = BHBC_ME.readOnly;
    const hr = new Date().getHours();
    $('meGr').textContent = hr < 12 ? 'Good morning,' : hr < 18 ? 'Good afternoon,' : 'Good evening,';
    $('meHi').textContent = who.trim(); BHBC_PIC.draw();
    // my schedule: everything planned from the start of this month on, every group I serve in. Folded, it shows only the next 2.
    const a = new Date(t.getFullYear(), t.getMonth(), 1), b = new Date(t.getFullYear() + 3, 0, 0);
    const GO = 'swtup', inMs = k => { const d = dOf(k); return d >= a && d <= b; };
    const its = [];
    (BHBC_ME.days ? BHBC_ME.days(a, b) : []).forEach(s => {
      [...new Set(s.roles.map(r => r.g))].forEach(g => its.push({ k: s.k, g, i: s.i, out: s.out, why: s.why, mates: s.mates, team: s.team(g),
        what: s.roles.filter(r => r.g === g).map(r => r.one).join(', ') }));
    });
    (window.BHBC_PM ? BHBC_PM.mine(who) : []).filter(x => x.parts.length && inMs(x.k)).forEach(x => { const o = BHBC_ME.outs(x.k).find(z => z.n === who); its.push({ k: x.k, g: 'p', what: x.parts.join(', '), note: x.note, focus: x.focus, team: [], out: !!o, why: o ? o.why : '' }); });
    its.sort((x, y) => dOf(x.k) - dOf(y.k) || GO.indexOf(x.g) - GO.indexOf(y.g));
    const ahead = its.filter(o => dOf(o.k) >= t && !o.out), heroN = its.indexOf(ahead[0]);
    $('meRoles').textContent = rolesOfMe().map(r => r.replace(/ /g, '\u00a0')).join(', ');
    const svc = window.BHBC_SUN ? BHBC_SUN.time() : '9:00 AM';
    const subOf = o => o.g === 'w' || o.g === 's' ? 'Sunday service, ' + svc : o.g === 't' ? 'Sunday school' : o.g === 'u' ? (o.mates.length ? 'With ' + o.mates.join(' and ') : 'Sunday service, ' + svc)
      : linesOf(o).join(' · ');
    // every detail on its own line, e.g. "Prayer meeting" then "Prayer focus: Lacsi Family"
    const linesOf = o => o.g === 'p' ? ['Prayer meeting', o.note, o.focus && !/^none$/i.test(o.focus) ? 'Prayer focus: ' + o.focus : ''].filter(Boolean)
      : o.g === 'u' && o.mates && o.mates.length ? ['Sunday service, ' + svc, 'With ' + o.mates.join(' and ')] : [subOf(o)];
    msItems = its;
    // who I serve with: names on the card, everyone by role when tapped
    const teamHtml = o => {
      const ps = [...new Set(o.team.flatMap(x => x.ps))]; if (!ps.length) return '';
      const more = ps.length > 2, two = ps.slice(0, 2), txt = '<span class="htx"><small>Serving with</small>' + esc(more && teamOpen ? ps.length + ' people' : two.join(more ? ', ' : ' and ')) + (more && !teamOpen ? ` <span aria-hidden="true">+${ps.length - 2}</span><span class="vh">and ${ps.length - 2} more</span>` : '') + '</span>';
      const in2 = `<span class="hav">${two.map(p => BHBC_ME.av(p)).join('')}</span>${txt}`;
      return !more ? `<div class="heroteam">${in2}</div>` : `<button type="button" class="heroteam" id="heroTeam" aria-expanded="${teamOpen}">${in2}<i class="mechev${teamOpen ? ' up' : ''}"></i></button>` +
        (teamOpen ? `<dl class="herolist">${o.team.map(x => `<div><dt>${esc(x.role)}</dt><dd>${esc(x.ps.join(', '))}</dd></div>`).join('')}</dl>` : '');
    };
    const heroHtml = (o, n) => {
      const d = dOf(o.k);
      const go = o.g === 'w' && o.i != null ? `<button class="herogo" data-go="${o.i}">View schedule</button>`
        : o.g === 't' || o.g === 'u' || o.g === 's' ? `<button class="herogo" data-duty="${o.g}" data-k="${o.k}">View schedule</button>`
        : o.g === 'p' ? (canPrayer() ? '<a class="herogo" href="#prayer">View schedule</a>' : `<button class="herogo" data-pmk="${n}">View details</button>`) : '';
      const cant = !ro && o.out ? `<button class="herogo" data-back="${o.k}">I can make it after all</button>` : !ro ? `<button class="herocant" data-cantk="${o.k}">Can’t make it</button>` : '';
      return `<section class="hero" aria-label="${esc(o.what)}"><p class="herolbl"><span>${esc(fmt(d, { weekday: 'long', month: 'long', day: 'numeric' }))}</span><b>${o.out ? 'Can’t make it' : esc(soon(o.k))}</b></p><div class="herotop">` +
        `<div class="herox"><h3>${esc(o.what)}</h3>${(o.out && o.why ? ['You wrote: ' + o.why] : o.g === 'u' ? ['Sunday service, ' + svc] : linesOf(o)).map(l => `<p>${esc(l)}</p>`).join('')}</div></div>${teamHtml(o)}<div class="herobt">${o.g === 'p' ? BHBC_JOIN.btn(o.note, o.k === kOf(t) ? 'now' : '') : ''}${go}${cant}</div></section>`;
    };
    const row = (o, n) => {
      const d = dOf(o.k), past = d < t;
      const pill = o.out ? '<span class="mspill warn">Can’t make it</span>' : past ? '' : '<i class="mechev"></i>';
      let acts = '';
      if (!past) {
        if (o.g === 'w' && o.i != null) acts += `<button class="dark" data-go="${o.i}">See line-up</button>`;
        if (o.g === 't' || o.g === 'u' || o.g === 's') acts += `<button class="dark" data-duty="${o.g}" data-k="${o.k}">See the month</button>`;
        if (o.g === 'p') acts += (canPrayer() ? '<a class="btnlink" href="#prayer">See the schedule</a>' : `<button data-pmk="${n}">Details</button>`);
        if (!ro) acts += o.out ? `<button data-back="${o.k}">I can make it after all</button>` : `<button data-cantk="${o.k}">Can’t make it</button>`;
      }
      const join = o.g === 'p' && !past && !o.out ? BHBC_JOIN.btn(o.note, o.k === kOf(t) ? 'now' : '') : '';
      return `<div class="msi g-${o.g}${join ? ' hasj' : ''}${past ? ' past' : ''}${o.out ? ' out' : ''}${o.k === kOf(t) ? ' today' : ''}">` +
        `<button class="msrow" data-ms="${n}"${past ? ' disabled' : ''} aria-expanded="false"><i class="msbar"></i><span class="msd cal"><span class="vh">${esc(fmt(d, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }))}</span><i aria-hidden="true">${esc(fmt(d, { month: 'short' }))}</i><b aria-hidden="true">${d.getDate()}</b><small aria-hidden="true">${esc(fmt(d, { weekday: 'short' }))}</small></span>` +
        `<span class="msx"><b>${esc(o.what)}</b>${(o.out && o.why ? ['You wrote: ' + o.why] : linesOf(o)).map(l => `<small>${esc(l)}</small>`).join('')}</span>${pill}</button>${join}` +
        (acts ? `<div class="msa">${acts}</div>` : '') + '</div>';
    };
    const hero = ahead[0] || null, idOf = o => o.k + o.g;
    // numbers: days to the next serving, how many times ahead, how many in that month, new notifications
    if (hero) {
      const mon = ahead.filter(o => o.k.split('-').slice(0, 2).join('-') === hero.k.split('-').slice(0, 2).join('-')).length;
      $('meStats').innerHTML = [[soon(hero.k).replace(/^In /, ''), 'Next serving'], [ahead.length, 'Coming up'], [mon, 'In ' + fmt(dOf(hero.k), { month: 'long' })]].map(([b, s]) => `<div><b>${esc(String(b))}</b><small>${esc(s)}</small></div>`).join('') + `<a href="#notes"><b id="meNew">${$('bellN').hidden ? 0 : esc($('bellN').textContent)}</b><small>New</small></a>`;
    }
    $('meStats').hidden = !hero;
    // my next times as picture cards; the one tapped is shown in full below them
    const cards = its.map((o, n) => [o, n]).filter(([o]) => dOf(o.k) >= t).slice(0, 8);
    const sel = cards.find(([o]) => idOf(o) === pick) || cards.find(([o]) => o === hero) || cards[0] || null, at = $('meTiles').scrollLeft;
    $('meTiles').innerHTML = cards.map(([o, n]) => { const d = dOf(o.k), on = sel && sel[1] === n;
      return `<button type="button" class="mtile g-${o.g}${o.out ? ' out' : ''}" data-tile="${n}" aria-pressed="${on}"><span class="mtp"><i>${o.out ? 'Can’t make it' : esc(soon(o.k))}</i><b>${esc(fmt(d, { month: 'short', day: 'numeric' }))}</b></span><small>${o.g === 'p' ? 'Prayer meeting' : o.g === 't' ? 'Sunday school' : 'Sunday service'}</small><strong>${esc(o.what)}</strong><span class="mtf"><span>${esc(fmt(d, { weekday: 'long' }))}</span>${on ? '' : '<em>View</em>'}</span></button>`; }).join('');
    $('meTiles').scrollLeft = at;
    $('meNext').innerHTML = sel ? heroHtml(sel[0], sel[1]) : '';

    // Mine: the next few dates, or every planned date from the start of this month
    const more = its.length > cards.length || cards.length > 2;
    if (!more) msAll = false;
    const list = msAll ? its.map((o, n) => [o, n]) : [];
    let h = '', hm = '';
    list.forEach(([o, n]) => {
      const m = o.k.split('-').slice(0, 2).join('-');
      if (m !== hm) { const c = msAll ? list.filter(([x]) => x.k.split('-').slice(0, 2).join('-') === m).length : 0; h += `<div class="msmon"><b>${esc(fmt(dOf(o.k), { month: 'long', year: 'numeric' }))}</b>${c ? `<small>${plural(c, 'time')}</small>` : ''}</div>`; hm = m; }
      h += row(o, n);
    });
    if (!cards.length && !list.length) h = '<p class="msnone first">Nothing planned for you yet.</p>';
    if (more) h += `<button class="msmore" id="msAll" aria-expanded="${msAll}">${msAll ? 'Show less' : 'Show all ' + plural(ahead.length, 'time')}<i class="mechev${msAll ? ' up' : ''}"></i></button>`;
    $('meMy').innerHTML = h ? '<div class="card mslist' + (list.length || !more ? '' : ' only') + '">' + h + '</div>' : '';
    const mine = (mode || (its.some(o => dOf(o.k) >= t) ? 'mine' : 'all')) === 'mine';
    $('meMine').setAttribute('aria-pressed', mine); $('meAll').setAttribute('aria-pressed', !mine);
    $('meMy').hidden = $('meTiles').hidden = $('meNext').hidden = !mine; $('meList').hidden = mine; $('meMoreRow').hidden = mine;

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
    if (window.BHBC_CAL) BHBC_CAL.between(t, addDays(end, -1)).filter(o => o.kind !== 'sun' && o.kind !== 'pm').forEach(o => {
      if (dOf(o.k0) < t) return; // started before today: it is on the calendar
      items.push({ kind: o.kind, k: o.k0, s: o.s || '', title: o.t, sub: [o.s ? t12(o.s) : o.k0 !== o.k1 ? 'Until ' + fmt(dOf(o.k1), { month: 'short', day: 'numeric' }) : o.kind === 'bday' || o.kind === 'anniv' ? '' : 'All day', o.p].filter(Boolean).join(', '), color: o.color, ev: o });
    });
    items.sort((a, b) => dOf(a.k) - dOf(b.k) || (a.s || '00:00').localeCompare(b.s || '00:00'));
    rows = items;
    let last = '', lastM = '';
    $('meList').innerHTML = !items.length ? `<div class="card pad"><p class="sub">Nothing on the calendar for the next ${weeks} weeks.</p></div>` :
      '<div class="card melist">' + items.map((o, n) => {
        const d = dOf(o.k), first = o.k !== last; last = o.k;
        const m = o.k.slice(0, 7), mh = m !== lastM ? `<div class="memon">${esc(fmt(d, d.getFullYear() === t.getFullYear() ? { month: 'long' } : { month: 'long', year: 'numeric' }))}</div>` : ''; lastM = m;
        const badge = o.out ? '<span class="mebadge warn">Can’t make it</span>' : o.you ? `<span class="mebadge">You: ${esc(o.you)}</span>` : '';
        const join = o.kind === 'pm' ? BHBC_JOIN.btn(o.pmNote, o.k === kOf(t) ? 'now' : '') : '';
        return mh + (join ? `<div class="mepm${first ? ' first' : ''}">` : '') + `<button class="meli${first ? ' first' : ''}${o.k === kOf(t) ? ' today' : ''}" data-n="${n}"${o.kind === 'sun' && o.i != null ? ` data-go="${o.i}"` : ''}><span class="mld">${first ? `<i>${esc(fmt(d, { month: 'short' }))}</i><b>${d.getDate()}</b><small>${esc(fmt(d, { weekday: 'short' }))}</small>` : ''}</span>` +
          `<i class="clbar k-${o.kind}"${o.color ? ` style="background:${o.color}"` : ''}></i><span class="mlx">${esc(o.title)}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}${badge}</span></button>` + (join ? join + '</div>' : '');
      }).join('') + '</div>';
    $('meMore').hidden = weeks >= 26;
  }

  $('p-me').addEventListener('click', e => {
    const c = e.target.closest('[data-cant]'); if (c) { BHBC_ME.cant(+c.dataset.cant); return; }
    const ck = e.target.closest('[data-cantk]'); if (ck) { BHBC_ME.cantK(ck.dataset.cantk); return; }
    const du = e.target.closest('[data-duty]'); if (du) { BHBC_ME.goDuty(du.dataset.duty, du.dataset.k); return; }
    const pk = e.target.closest('[data-pmk]'); if (pk) { const o = msItems[+pk.dataset.pmk]; if (o && window.BHBC_CAL) BHBC_CAL.open({ kind: 'pm', t: 'Wednesday prayer meeting', k0: o.k, k1: o.k, s: '', e: '', p: '', n: o.note || '', mine: [o.what] }); return; }
    const ti = e.target.closest('[data-tile]'); if (ti) {
      const o = msItems[+ti.dataset.tile]; pick = o.k + o.g; teamOpen = false; draw(); const b = $('meTiles').querySelector('[aria-pressed=true]'); b.focus({ preventScroll: true });
      const r = b.getBoundingClientRect(), w = $('meTiles').getBoundingClientRect(), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
      if (r.left < w.left + 16 || r.right > w.right - 16) $('meTiles').scrollBy({ left: r.left - w.left - 18, behavior: calm ? 'auto' : 'smooth' }); return;
    }
    if (e.target.closest('#heroTeam')) { teamOpen = !teamOpen; draw(); $('heroTeam').focus({ preventScroll: true }); return; }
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
  $('meMine').onclick = () => { mode = 'mine'; draw(); };
  $('meAll').onclick = () => { mode = 'all'; draw(); };
  $('meMore').onclick = () => { weeks = Math.min(26, weeks + 4); draw(); };

  new MutationObserver(() => { const n = $('meNew'); if (n) n.textContent = $('bellN').hidden ? 0 : $('bellN').textContent; }).observe($('bellN'), { attributes: true, childList: true });
  window.BHBC_HOME = { render, roles, soon };
  render();
})();
