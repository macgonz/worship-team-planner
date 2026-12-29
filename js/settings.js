/* Settings: a short list; most items open their own page in the same window. What is typed is saved by each page's own button (common.js). */
'use strict';
window.BHBC_SET = (function () {
  const box = $('settings'), pages = [...box.querySelectorAll('.stpg')]; let from = null, at = '';
  function page(k) {
    at = k; $('setMain').hidden = !!k; $('setBack').hidden = !k; let t = 'Settings';
    pages.forEach(p => { p.hidden = p.dataset.page !== k; if (!p.hidden) t = p.dataset.title; });
    $('setTitle').textContent = t; box.querySelector('.sheet').scrollTop = 0; box.scrollTop = 0; notif(); who();
    if (box.hidden) return;
    if (k) $('setTitle').focus(); else if (from) { from.focus(); from = null; }
  }
  $('setMain').addEventListener('click', e => { const b = e.target.closest('[data-pg]'); if (b) { fillSettings(); from = b; page(b.dataset.pg); } });
  $('setBack').onclick = () => page('');
  ['setPwOld', 'setPwNew'].forEach(i => $(i).addEventListener('keydown', e => { if (e.key === 'Enter') $('setPwGo').click(); }));
  const who = () => { if (BHBC.online && BHBC.me && window.BHBC_AV) $('setAv').innerHTML = BHBC_AV(BHBC.me.name); };

  /* ---------- Notifications ---------- */
  const news = () => '<ul>' + (BHBC.me && BHBC.me.access === 'student' ? ['New lessons', 'Class news'] : ['Announcements', 'Preacher’s Corner posts', 'Surveys', 'Comments on your posts', 'Birthdays and wedding anniversaries']).map(x => '<li>' + x + '</li>').join('') + '</ul>';
  function notif() {
    if (!BHBC.online || !BHBC.me || !window.BHBC_PUSH) return;
    const view = !!BHBC.me.viewAs, s = BHBC_PUSH.state(); $('stNt').hidden = view;
    $('stNtV').textContent = { on: 'On', off: 'Off', blocked: 'Blocked', home: 'Off', wait: '', none: 'Not available' }[s];
    $('stNtOn').hidden = s !== 'off' || view; $('stNtOff').hidden = s !== 'on' || view;
    let h;
    if (s === 'on') h = '<p class="stlead">Notifications are on for this device.</p><p>You will know right away about:</p>' + news();
    else if (s === 'off') h = '<p class="stlead">Notifications are off on this device.</p><p>Turn them on to know right away about:</p>' + news();
    else if (s === 'blocked' || s === 'home') { const t = BHBC_PUSH.help(s); h = '<p class="stlead">' + t[0] + '</p>' + t[1]; }
    else if (s === 'wait') h = '<p class="stlead">Not ready yet.</p><p>Check your internet connection, then open Settings again.</p>';
    else h = '<p class="stlead">This browser can’t show notifications.</p><p>You can still see everything new on the Notifications page.</p>';
    if ($('stNtBody').innerHTML !== h) $('stNtBody').innerHTML = h;
  }
  const act = (id, word, fn, done) => { $(id).onclick = () => { $('stNtMsg').textContent = ''; if (!navigator.onLine) { $('stNtMsg').textContent = 'You need internet to do this.'; return; }
    busy($(id), word, async () => { const y = await fn(); notif(); if (y !== false) { toast(done); $('setTitle').focus(); } }, $('stNtMsg')); }; };
  act('stNtOn', 'Turning on…', () => BHBC_PUSH.turnOn(), 'Notifications are on for this device.');
  act('stNtOff', 'Turning off…', () => BHBC_PUSH.turnOff(), 'Notifications are off on this device.');
  document.addEventListener('pushchange', notif); document.addEventListener('bhbcdata', () => setTimeout(notif, 0));
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !box.hidden) notif(); });
  if (BHBC.online) BHBC.ready().then(() => { notif(); who(); });
  return { page, get at() { return at; } };
})();
