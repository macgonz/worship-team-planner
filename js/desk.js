/* Wide screens (1000px and up): what stands beside the main column. Phones never see or draw these.
   Me: who I serve with, a small month and the latest news. Worship Team, Sunday: the other Sundays of the month and my next turns.
   Announcement: the titles and the coming church events. */
'use strict';
(function () {
  if (!(window.BHBC && BHBC.online)) return;
  const wide = matchMedia('(min-width:1000px)');
  const kOf = d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  const dOf = k => { const [y, m, d] = String(k).split('-').map(Number); return new Date(y, m - 1, d); };
  const today0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const soon = k => window.BHBC_HOME ? BHBC_HOME.soon(k) : '';
  const long = k => fmt(dOf(k), { weekday: 'long', month: 'long', day: 'numeric' });
  // draw again without losing the keyboard's place
  function put(el, html) {
    const a = el.contains(document.activeElement) ? document.activeElement : null, sel = a && a.dataset.f;
    el.innerHTML = html;
    if (sel) { const n = el.querySelector(`[data-f="${CSS.escape(sel)}"]`); if (n) n.focus({ preventScroll: true }); }
  }

  /* ---------- Me ---------- */
  let last = null, mon = null;
  function teamCard(h) {
    const who = new Map(); (h ? h.team : []).forEach(x => x.ps.forEach(p => who.set(p, (who.get(p) || []).concat(x.one || x.role))));
    if (!who.size) return '';
    return `<section class="card dteam"><div class="dh"><h3>Serving with you</h3><p>${esc(long(h.k))}</p></div><ul>` +
      [...who].map(([p, r]) => `<li>${BHBC_AV(p)}<span><b>${esc(p)}</b><small>${esc(r.map((x, i) => i ? x.toLowerCase() : x).join(', '))}</small></span></li>`).join('') + '</ul></section>';
  }
  function monthCard(its) {
    const t = today0(); if (!mon) mon = new Date(t.getFullYear(), t.getMonth(), 1);
    const mine = new Map(); its.filter(o => !o.out).forEach(o => mine.set(o.k, (mine.get(o.k) || []).concat(o.what)));
    const end = new Date(mon.getFullYear(), mon.getMonth() + 1, 0).getDate(), name = fmt(mon, { month: 'long', year: 'numeric' });
    let c = '<span></span>'.repeat(mon.getDay());
    for (let n = 1; n <= end; n++) {
      const d = new Date(mon.getFullYear(), mon.getMonth(), n), k = kOf(d), my = mine.get(k);
      c += `<button type="button" data-day="${k}" class="${my ? 'mine' : ''}${+d === +t ? ' today' : ''}"${+d === +t ? ' aria-current="date"' : ''} aria-label="${esc(long(k) + (my ? '. You serve: ' + my.join(', ') : ''))}">${n}</button>`;
    }
    return `<section class="card dcal"><div class="dh"><h3>${esc(name)}</h3><button type="button" class="arr" data-f="p" data-mv="-1" aria-label="Previous month">‹</button><button type="button" class="arr" data-f="n" data-mv="1" aria-label="Next month">›</button></div>` +
      `<div class="dgrid"><i aria-hidden="true">S</i><i aria-hidden="true">M</i><i aria-hidden="true">T</i><i aria-hidden="true">W</i><i aria-hidden="true">T</i><i aria-hidden="true">F</i><i aria-hidden="true">S</i>${c}</div>` +
      ([...mine.keys()].some(k => { const d = dOf(k); return d.getMonth() === mon.getMonth() && d.getFullYear() === mon.getFullYear(); }) ? '<p class="dkey"><i></i>You serve</p>' : '') + '</section>';
  }
  function newsCard() {
    const l = window.BHBC_ANN ? BHBC_ANN.news.slice(0, 2) : []; if (!l.length) return '';
    return '<section class="card dnews"><div class="dh"><h3>Latest news</h3><a href="#announce">See all</a></div>' +
      l.map(a => `<button type="button" data-ann="${esc(a.id)}"><b>${esc(a.title)}</b><small>${esc(a.by)}, ${esc(BHBC_POST.low(BHBC_POST.when(a.at)))}</small>${a.msg ? `<span>${esc(a.msg)}</span>` : ''}</button>`).join('') + '</section>';
  }
  function me(hero, its) {
    last = [hero, its]; if (!wide.matches) { $('meSide').textContent = ''; return; }
    // four people or more get their own column; one or two stand above the month
    const t = teamCard(hero), few = (t.match(/<li>/g) || []).length < 4; $('p-me').classList.toggle('noteam', few);
    put($('meSide'), (few ? '' : t) + '<div class="dside">' + (few ? t : '') + monthCard(its) + newsCard() + '</div>');
  }
  $('meSide').addEventListener('click', e => {
    const m = e.target.closest('[data-mv]'); if (m) { mon = new Date(mon.getFullYear(), mon.getMonth() + +m.dataset.mv, 1); me(...last); return; }
    const d = e.target.closest('[data-day]'); if (d && window.BHBC_CAL) { BHBC_CAL.goTo(d.dataset.day); scrollTo(0, 0); return; }
    const a = e.target.closest('[data-ann]'); if (a) BHBC_ANN.show(a.dataset.ann);
  });

  /* ---------- Worship Team, Sunday ---------- */
  function sun() {
    const el = $('sunSide'); if (!wide.matches) { el.textContent = ''; return; }
    const l = BHBC_SUN.month(), t = today0(); if (!l.length) { el.textContent = ''; return; }
    const mine = BHBC_ME.days(t, new Date(t.getFullYear() + 3, 0, 0)).filter(x => !x.out && x.i != null && x.roles.some(r => r.g === 'w')).slice(0, 4);
    put(el, `<section class="card dsun"><div class="dh"><h3>Sundays in ${esc(fmt(dOf(l[0].k), { month: 'long' }))}</h3></div>` + l.map(o =>
      `<button type="button" data-sun="${o.i}" data-f="s${o.i}"${o.on ? ' aria-current="true"' : ''} class="${o.past ? 'past' : ''}"><b>${esc(fmt(dOf(o.k), { month: 'short', day: 'numeric' }))}</b><span><small>Worship leader</small>${o.lead ? esc(o.lead === BHBC.me.name ? 'You' : o.lead) : '<em>Open</em>'}</span>` +
      (o.fix ? `<em>${o.fix} to fix</em>` : o.you ? '<strong>You serve</strong>' : '') + '</button>').join('') + '</section>' +
      (mine.length ? '<section class="card dturn"><div class="dh"><h3>Your turns</h3></div>' + mine.map(x => { const tag = BHBC_ME.sees(x.i) ? 'button' : 'div'; // members see their own month only
        return `<${tag}${tag === 'button' ? ` type="button" data-sun="${x.i}" data-f="t${x.i}"` : ' class="drow"'}><span class="dday"><b>${dOf(x.k).getDate()}</b><small>${esc(fmt(dOf(x.k), { month: 'short' }))}</small></span><span><b>${esc(x.roles.filter(r => r.g === 'w').map(r => r.one).join(', '))}</b><small>${esc(soon(x.k))}</small></span></${tag}>`; }).join('') + '</section>' : ''));
  }
  $('sunSide').addEventListener('click', e => { const b = e.target.closest('[data-sun]'); if (b) BHBC_SUN.go(+b.dataset.sun); });

  /* ---------- Announcement: the other titles while one is open, and what is coming in the church ---------- */
  let anns = [];
  function ann(rows) {
    if (rows) anns = rows; const el = $('anSide'); if (!wide.matches) { el.textContent = ''; return; }
    const t = today0(), to = new Date(t); to.setDate(to.getDate() + 60); const had = new Set();
    const ev = window.BHBC_CAL ? BHBC_CAL.between(t, to).filter(o => (o.kind === 'church' || o.kind === 'aft' || o.kind === 'feed') && dOf(o.k0) >= t).sort((a, b) => dOf(a.k0) - dOf(b.k0) || (a.s < b.s ? -1 : 1)).filter(o => !had.has(o.t) && had.add(o.t)).slice(0, 5) : [];
    put(el, (window.BHBC_ANN && BHBC_ANN.cur && anns.length > 1 ? '<section class="card dann"><div class="dh"><h3>Other announcements</h3></div>' + anns.filter(a => a.id !== BHBC_ANN.cur).slice(0, 12).map(a => `<button type="button" data-ann="${esc(a.id)}" data-f="a${esc(a.id)}"><span><b>${esc(a.title)}</b><small>${esc(a.st === 'draft' ? 'Draft' : BHBC_POST.when(a.at))}</small></span></button>`).join('') + '</section>' : '') +
      (ev.length ? '<section class="card dturn"><div class="dh"><h3>Coming in the church</h3><a href="#calendar">Calendar</a></div>' + ev.map((o, i) => `<button type="button" data-day="${o.k0}" data-f="e${i}"><span class="dday"><b>${dOf(o.k0).getDate()}</b><small>${esc(fmt(dOf(o.k0), { month: 'short' }))}</small></span><span><b>${esc(o.t)}</b><small>${esc(soon(o.k0))}</small></span></button>`).join('') + '</section>' : ''));
  }
  $('anSide').addEventListener('click', e => {
    const a = e.target.closest('[data-ann]'); if (a) { BHBC_ANN.show(a.dataset.ann); return; }
    const d = e.target.closest('[data-day]'); if (d) { BHBC_CAL.goTo(d.dataset.day); scrollTo(0, 0); }
  });
  document.addEventListener('bhbcdata', () => setTimeout(ann));

  window.BHBC_DESK = { me, sun, ann };
  const again = () => { ann(); if (window.BHBC_HOME) BHBC_HOME.render(); try { sun(); } catch (e) { /* no schedule yet */ } };
  wide.addEventListener('change', again); again();
})();
