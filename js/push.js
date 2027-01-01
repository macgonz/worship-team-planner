/* Phone notices. A pop-up asks to turn them on each time the app starts, until they are on. The phone's notice service gives an address
   (endpoint) that is sent to the spreadsheet's script; when something new comes in for this person (a new announcement,
   new minutes, a new survey) the script pushes to it, and sw.js shows the notice. Opening the Me tab clears the notices. */
'use strict';
(function () {
  const EP = 'bhbc-push-ep', WHO = 'bhbc-push-who', KEY = 'bhbc-push-key', OFF = 'bhbc-push-off'; // OFF: whoever turned them off on this device, in Settings
  const me = () => (BHBC.me && BHBC.me.name) || '';
  const can = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && window.isSecureContext;
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  let vapid = localStorage.getItem(KEY) || '', authKept = '';

  const keyBytes = b64 => { const s = b64.replace(/-/g, '+').replace(/_/g, '/'), p = s + '='.repeat((4 - s.length % 4) % 4); return Uint8Array.from(atob(p), c => c.charCodeAt(0)); };
  async function reg() {
    if (!(await navigator.serviceWorker.getRegistration())) await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    return navigator.serviceWorker.ready;
  }
  // the service worker asks the script what is new, with this person's log-in
  function keepAuth() {
    const api = BHBC.apiUrl, t = BHBC.me && BHBC.me.token, k = api + '|' + t;
    if (!window.caches || !api || !t || k === authKept) return;
    authKept = k;
    caches.open('bhbc-auth').then(c => c.put('auth', new Response(JSON.stringify({ api, token: t })))).catch(() => {});
  }
  // make sure this phone's address is with the script, under the person logged in now
  async function ensure(loud) {
    const r = await reg();
    let sub = await r.pushManager.getSubscription();
    if (sub && sub.options && sub.options.applicationServerKey) {
      const a = new Uint8Array(sub.options.applicationServerKey), b = keyBytes(vapid);
      if (a.length !== b.length || a.some((x, i) => x !== b[i])) { await sub.unsubscribe(); sub = null; } // the script's key changed
    }
    if (!sub) sub = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapid) });
    const who = me() + '|' + sub.endpoint;
    if (localStorage.getItem(WHO) === who) return true;
    const j = await BHBC.call('pushsub', { endpoint: sub.endpoint });
    if (!j.ok) { if (loud) toast(j.error || 'Notices could not be turned on.'); return false; }
    localStorage.setItem(EP, sub.endpoint); localStorage.setItem(WHO, who); changed();
    return true;
  }

  const off = () => localStorage.getItem(OFF) === me(), changed = () => document.dispatchEvent(new CustomEvent('pushchange'));
  // for Settings: on, off, blocked (in the phone's settings), home (iPhone: Home Screen first), wait (not known yet) or none (this browser can't)
  function state() {
    const k = kind(); if (k === 'blocked' || k === 'home') return k;
    if (!can()) return 'none'; if (!vapid) return 'wait';
    return Notification.permission === 'granted' && !off() && (localStorage.getItem(WHO) || '').startsWith(me() + '|') ? 'on' : 'off';
  }
  async function turnOn() {
    const p = await Notification.requestPermission(); if (p !== 'granted') { changed(); return false; }
    localStorage.removeItem(OFF); return ensure(true);
  }
  async function turnOff() {
    const g = await navigator.serviceWorker.getRegistration(), sub = g && await g.pushManager.getSubscription(), ep = sub ? sub.endpoint : localStorage.getItem(EP);
    if (ep) { const j = await BHBC.call('pushunsub', { endpoint: ep }); if (!j.ok) throw Object.assign(new Error(j.error), { userMessage: j.error || 'Notifications could not be turned off.' }); }
    localStorage.setItem(OFF, me()); localStorage.removeItem(EP); localStorage.removeItem(WHO); changed();
    if (sub) await sub.unsubscribe().catch(() => {});
  }
  window.BHBC_PUSH = { state, turnOn, turnOff, help: k => TEXT[k]() };

  /* The pop-up: every time the app is started, until notices are on. "Not now" closes it for this time only. */
  const ASK = 'bhbc-push-ask', AWAY = 30 * 60e3; // coming back after half an hour counts as starting the app again
  const kind = () => {
    if (!BHBC.online || !me() || BHBC.me.viewAs || !vapid) return '';
    if (can()) return Notification.permission === 'default' ? 'ask' : Notification.permission === 'denied' ? 'blocked' : '';
    return ios && !standalone() ? 'home' : '';
  };
  const steps = l => '<ol>' + l.map(s => '<li>' + s + '</li>').join('') + '</ol>';
  const TEXT = {
    ask: () => ['Turn on notifications', '<p>Know right away when there is a new announcement, Preachers’ Corner post or survey.</p>', 'Turn on'],
    blocked: () => ['Notifications are blocked', '<p>To turn them on:</p>' + steps(ios ? ['Open the <b>Settings</b> app.', 'Tap <b>Notifications</b>, then <b>BHBC Portal</b>.', 'Turn on <b>Allow Notifications</b>, then come back here.']
      : /Android/.test(navigator.userAgent) ? ['Open your phone’s <b>Settings</b>, then <b>Apps</b>.', 'Tap <b>BHBC Portal</b>. If it is not there, tap <b>Chrome</b>.', 'Tap <b>Notifications</b> and allow them, then come back here.']
      : ['Click the icon at the left of the web address.', 'Allow <b>Notifications</b>.', 'Load the page again.']), ''],
    home: () => ['Get notifications on your iPhone', '<p>First put the app on your Home Screen:</p>' + steps(['In Safari, tap <b>Share</b>.', 'Tap <b>Add to Home Screen</b>.', 'Open <b>BHBC Portal</b> from there and tap <b>Turn on</b>.']), ''],
  };
  const shut = () => { if (!$('ntModal').hidden) closeModal('ntModal'); };
  function ask() {
    const k = kind(); if (!k) { shut(); return; }
    if (!$('ntModal').hidden || sessionStorage.getItem(ASK) || !$('login').hidden || document.hidden || navigator.onLine === false) return;
    if (k === 'home' && sessionStorage.getItem('bhbc-get-seen')) return; // the same steps were just shown (getapp.js)
    if (document.querySelector('.modal:not([hidden]),#getApp')) { setTimeout(ask, 3000); return; } // after the window that is open now
    const [title, body, on] = TEXT[k]();
    $('ntTitle').textContent = title; $('ntBody').innerHTML = body; $('ntOn').hidden = !on; $('ntErr').textContent = '';
    sessionStorage.setItem(ASK, '1'); openModal('ntModal', on ? 'ntOn' : 'ntNo');
  }
  $('ntNo').onclick = shut;
  $('ntOn').onclick = () => busy($('ntOn'), 'Turning on…', async () => {
    const p = await Notification.requestPermission();
    if (p === 'denied') { shut(); sessionStorage.removeItem(ASK); ask(); return; } // now with the way to allow them
    if (p !== 'granted') return;
    localStorage.removeItem(OFF);
    if (await ensure(true)) { shut(); toast('Notifications are on for this device.'); }
  }, $('ntErr'));
  let left = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { left = Date.now(); return; }
    if (left && Date.now() - left > AWAY) sessionStorage.removeItem(ASK);
    // allowed in the phone's settings meanwhile
    if (vapid && me() && can() && Notification.permission === 'granted' && !$('ntModal').hidden) { shut(); ensure(true).then(y => { if (y) toast('Notifications are on for this device.'); }).catch(() => {}); return; }
    ask();
  });
  if (!me()) sessionStorage.removeItem(ASK); // logged out: ask again after the next log-in
  BHBC.ready().then(() => setTimeout(ask, 600)); // the key is known from last time, so there is no need to wait for the spreadsheet

  // opening Me or Notifications clears the notices in the phone's notification list (and the dot on the app icon)
  function clearShown() {
    if (!['me', 'notes'].includes(document.body.dataset.view) || document.hidden || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.getRegistration().then(r => r && r.getNotifications()).then(ns => (ns || []).forEach(n => n.close())).catch(() => {});
  }
  window.addEventListener('hashchange', () => setTimeout(clearShown, 300));
  document.addEventListener('visibilitychange', clearShown);

  document.addEventListener('bhbcdata', e => {
    const d = e.detail || {};
    if (d.vapid && d.vapid !== vapid) { vapid = d.vapid; try { localStorage.setItem(KEY, vapid); } catch (e2) { /* storage off */ } }
    keepAuth(); ask(); clearShown();
    if (vapid && can() && !BHBC.me?.viewAs && !off() && Notification.permission === 'granted') ensure(false).catch(() => {});
  });
})();
