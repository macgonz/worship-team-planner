/* The Notifications page and the bell. Each part of the app (announcements, Preachers' Corner, Sunday School, minutes, surveys)
   hands over its own list with BHBC_NOTE.set(name, items, mark); this file puts them together. Likes and comments on one's own
   posts come from the spreadsheet's script and are kept here.
   An item: { id, at, fresh, t (title), s: [lines], by (whose photo) or ic (icon), act (orange word), go, btns: [[word, fn]], op (which save marks it read) } */
'use strict';
window.BHBC_NOTE = (function () {
  const parts = {}, marks = {}, all = () => Object.values(parts).flat(), count = () => all().filter(x => x.fresh).length;
  function update() {
    const n = count(), tab = $('t-me'), b = $('bell');
    $('bellN').textContent = n > 99 ? '99+' : n; $('bellN').hidden = !n; b.setAttribute('aria-label', n ? 'Notifications, ' + n + ' new' : 'Notifications');
    tab.classList.toggle('svdot', n > 0); tab.setAttribute('aria-label', n ? 'Me, ' + n + ' new notification' + (n === 1 ? '' : 's') : 'Me');
    try { if (n && navigator.setAppBadge) navigator.setAppBadge(n).catch(() => {}); else if (navigator.clearAppBadge) navigator.clearAppBadge().catch(() => {}); } catch (e) { /* no badges here */ }
    draw();
  }
  let html = '';
  const IC = {
    occ: '<path d="M4 21h16v-8.500A1.5 1.5 0 0 0 18.500 11h-13A1.5 1.5 0 0 0 4 12.500zM4 16c1.300 1.300 2.700 1.300 4 0s2.700-1.300 4 0 2.700 1.300 4 0 2.700-1.300 4 0M12 11V7.500M12 4.500v-1"/>',
    prn: '<path d="M7 8V3h10v5M7 17H4V9.5A1.5 1.5 0 0 1 5.5 8h13A1.5 1.5 0 0 1 20 9.5V17h-3"/><path d="M7 14h10v7H7z"/>',
    ann: '<path d="M4 10v4h3l8 4V6l-8 4zM18.5 9a4 4 0 0 1 0 6"/>', pc: '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v18H6.5A1.5 1.5 0 0 1 5 19.5zM12 7v8M9 10h6"/>',
    min: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>', surv: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="m8 9 1.5 1.5L12 8M15 9.5h2M8 15l1.5 1.5L12 14M15 15.5h2"/>',
    ss: '<circle cx="8" cy="7" r="3"/><circle cx="17" cy="10" r="2.4"/><path d="M2.5 20v-1.5a5.5 5.5 0 0 1 11 0V20M16 15.2a4.2 4.2 0 0 1 5.5 4V20"/>'
  };
  const round = k => `<i class="ntic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${IC[k]}</svg></i>`;
  const row = x => `<li class="ntrow${x.fresh ? ' new' : ''}"><button type="button" class="ntgo" data-nt="${esc(x.k + '|' + x.id)}">${x.by && window.BHBC_AV ? BHBC_AV(x.by) : round(x.ic || x.k)}<span class="ntb"><b>${esc(x.t)}</b>${x.s.filter(Boolean).map(l => `<small>${esc(l)}</small>`).join('')}</span>` +
    `${x.act ? `<span class="ntact">${esc(x.act)}</span>` : ''}${x.fresh ? '<i class="andot" role="img" aria-label="New"></i>' : ''}</button>${x.btns && x.btns.length ? `<div class="ntbtns">${x.btns.map((b, i) => `<button type="button" class="linkb" data-ntb="${i}" data-of="${esc(x.k + '|' + x.id)}">${esc(b[0])}</button>`).join('')}</div>` : ''}</li>`;
  const sec = (name, l) => l.length ? `<section><h3 class="nthd">${name}</h3><ul class="card ntlist">${l.map(row).join('')}</ul></section>` : '';
  function draw() {
    if (document.body.dataset.view !== 'notes') return;
    const l = all().sort((a, b) => b.at - a.at), now = l.filter(x => x.fresh), old = l.filter(x => !x.fresh).slice(0, 60);
    const h = l.length ? (now.length ? '' : '<p class="sub ntnone">Nothing new.</p>') + sec('New', now) + sec('Earlier', old) : '<div class="card pad ntempty"><p>No notifications yet.</p><p class="sub">Announcements, posts, surveys and comments will show here.</p></div>';
    if (h !== html || !$('noBody').firstChild) $('noBody').innerHTML = html = h;
    $('ntAll').hidden = !now.length || document.body.classList.contains('viewas');
  }
  const find = s => all().find(x => x.k + '|' + x.id === s);
  $('noBody').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.nt) { const x = find(b.dataset.nt); if (x) x.go(); return; }
    const x = find(b.dataset.of); if (x) x.btns[+b.dataset.ntb][1]();
  });
  // one save for everything
  $('ntAll').onclick = () => {
    if (!BHBC.online) { toast('You need internet to do this.'); return; }
    const ops = {}; Object.keys(parts).forEach(k => { const ids = parts[k].filter(x => x.fresh).map(x => x.id); if (!ids.length) return; const op = parts[k].find(x => x.fresh).op || 'annseen'; ops[op] = (ops[op] || []).concat(ids); marks[k](ids); });
    if (Object.keys(ops).length) BHBC.call('save', { ops: Object.keys(ops).map(t => ({ t, ids: ops[t] })) }).catch(() => {});
  };
  $('ntBack').onclick = () => { location.hash = '#me'; };
  document.addEventListener('viewchange', e => { if (e.detail === 'notes') { draw(); $('bell').setAttribute('aria-current', 'page'); } else { $('bell').removeAttribute('aria-current'); } });

  return {
    set(k, items, mark) { parts[k] = items.map(x => Object.assign({ k, at: 0, s: [] }, x)); if (mark) marks[k] = mark; update(); },
    get total() { return count(); }
  };
})();

/* ---------- likes and comments on my own posts ---------- */
(function () {
  const KEY = 'bhbc-act', me = () => (BHBC.me && BHBC.me.name) || '', c0 = load(KEY); let list = [], seen = new Set();
  if (c0 && c0.me === me() && Array.isArray(c0.list)) { list = c0.list; seen = new Set(c0.seen || []); }
  const keep = () => store(KEY, { me: me(), list, seen: [...seen] });
  const read = ids => { ids.forEach(id => seen.add(id)); keep(); draw(); };
  function open(x) {
    if (!x.seen && !seen.has(x.id)) { read([x.id]); if (BHBC.online) BHBC.call('save', { ops: [{ t: 'annseen', ids: [x.id] }] }).catch(() => {}); }
    if (x.w === 'lv') location.hash = x.k === 'lvnew' ? '#person?n=' + encodeURIComponent(x.by) : '#me'; else if (x.w === 'pc') location.hash = '#pastor?p=' + encodeURIComponent(x.p); else if (window.BHBC_ANN) BHBC_ANN.show(x.p, x.k === 'cm');
  }
  function draw() {
    BHBC_NOTE.set('act', (me() ? list : []).map(x => ({ id: x.id, at: x.at, fresh: !x.seen && !seen.has(x.id), by: x.by, go: () => open(x),
      t: x.k === 'cm' ? x.by + ' commented on your post' : x.k === 'lvnew' ? x.by + ' has a new life verse' : x.by + (x.n > 1 ? ' and ' + (x.n - 1) + (x.n === 2 ? ' other' : ' others') : '') + (x.w === 'lv' ? ' liked your life verse' : ' liked your post'),
      s: [x.title, x.k === 'cm' || x.k === 'lvnew' ? '“' + x.text + '”' : '', BHBC_POST.when(x.at)] })), read);
  }
  document.addEventListener('bhbcdata', e => { const d = e.detail || {}; if (!d.me && !d.act) return; list = d.act || []; const on = new Set(list.map(x => x.id)); seen.forEach(id => { if (!on.has(id)) seen.delete(id); }); keep(); draw(); });
  BHBC.ready().then(draw);
})();
