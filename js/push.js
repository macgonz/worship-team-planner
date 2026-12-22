/* Phone notices. A one-time card on the Me tab asks to turn them on. The phone's notice service gives an address
   (endpoint) that is sent to the spreadsheet's script; when something new comes in for this person (a new announcement,
   new minutes, a new survey) the script pushes to it, and sw.js shows the notice. Opening the Me tab clears the notices. */
'use strict';
(function () {
  const EP = 'bhbc-push-ep', WHO = 'bhbc-push-who', NO = 'bhbc-push-no';
  const me = () => (BHBC.me && BHBC.me.name) || '';
  const can = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && window.isSecureContext;
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  let vapid = '', authKept = '';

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
    localStorage.setItem(EP, sub.endpoint); localStorage.setItem(WHO, who);
    return true;
  }

  function render() {
    const box = $('mePush');
    const off = !BHBC.online || !me() || !vapid || localStorage.getItem(NO) === me();
    let html = '';
    if (!off && can() && Notification.permission === 'default') {
      html = `<div class="card svnote"><div class="svnb"><p class="eyebrow">Notifications</p><b>Get a notice on this phone</b><p class="sub">When a new announcement, minutes or survey comes in.</p></div>` +
        `<div class="mnnb"><button class="pri" id="pushOn">Turn on</button><button class="linkb pushx" id="pushNo">Not now</button></div></div>`;
    } else if (!off && ios && !standalone() && !can()) {
      html = `<div class="card svnote"><div class="svnb"><p class="eyebrow">Notifications</p><b>Get notices on your iPhone</b><p class="sub">In Safari, tap Share, then Add to Home Screen. Open BHBC Portal from the Home Screen and turn notices on there.</p></div>` +
        `<div class="mnnb"><button class="linkb pushx" id="pushNo">Not now</button></div></div>`;
    }
    box.innerHTML = html;
  }
  $('mePush').addEventListener('click', async e => {
    const btn = e.target.closest('button'); if (!btn) return;
    if (btn.id === 'pushNo') { localStorage.setItem(NO, me()); render(); return; }
    if (btn.id !== 'pushOn') return;
    await busy(btn, 'Turning on…', async () => {
      const p = await Notification.requestPermission();
      if (p !== 'granted') { toast('Notices are off. You can allow them later in the phone’s settings for BHBC Portal.'); return; }
      if (await ensure(true)) toast('Notices are on for this phone.');
    });
    render();
  });

  // opening the Me tab clears the notices in the phone's notification list (and the dot on the app icon)
  function clearShown() {
    if (document.body.dataset.view !== 'me' || document.hidden || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.getRegistration().then(r => r && r.getNotifications()).then(ns => (ns || []).forEach(n => n.close())).catch(() => {});
  }
  window.addEventListener('hashchange', () => setTimeout(clearShown, 300));
  document.addEventListener('visibilitychange', clearShown);

  document.addEventListener('bhbcdata', e => {
    const d = e.detail || {};
    if (d.vapid) vapid = d.vapid;
    keepAuth(); render(); clearShown();
    if (vapid && can() && Notification.permission === 'granted') ensure(false).catch(() => {});
  });
})();
