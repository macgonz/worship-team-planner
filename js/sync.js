/* Connection to the spreadsheet (through the Apps Script web app): log-in, session, calls, files.
   With no web app address set, the app works on its own, saved in this browser, like before. */
'use strict';
(function () {
  const SKEY = 'bhbc-session';
  const apiUrl = () => (settings.api || window.BHBC_API || '').trim();
  let session = load(SKEY);

  let early = null; // the data that came with the log-in: the first loading uses it instead of asking again
  async function call(action, data) {
    const url = apiUrl();
    if (!url) throw new Error('No data source set.');
    if (action === 'load' && early) { const d = early; early = null; return d; }
    const r = await fetch(url, { method: 'POST', body: JSON.stringify(Object.assign({ action, token: session && session.token }, data || {})) });
    if (!r.ok) throw new Error('The spreadsheet did not answer (' + r.status + ').');
    const j = await r.json();
    if (!j.ok && j.error === 'login') { logout(true); throw new Error(j.message || 'Please log in again.'); }
    return j;
  }

  function blobTo64(blob) {
    return new Promise((res, rej) => { const f = new FileReader(); f.onload = () => res(String(f.result).split(',')[1] || ''); f.onerror = rej; f.readAsDataURL(blob); });
  }
  async function saveToDrive(folder, name, blob) {
    const j = await call('file', { folder, name, mime: blob.type || 'application/octet-stream', data: await blobTo64(blob) });
    if (!j.ok) throw new Error(j.error || 'Could not save to Drive.');
    return j;
  }

  /* ---------- log-in screen ---------- */
  let waiters = [], resetCode = ''; // a one-time code from the Admin tab, kept until the new password is saved
  const L = id => $(id);
  const LASTUSER = 'bhbc-user';
  function showLogin(msg) {
    document.body.classList.add('locked');
    L('login').hidden = false; L('lgNew').hidden = true; resetCode = ''; L('lgPw').value = ''; L('lgPw2').value = '';
    L('lgGo').textContent = 'Log in'; L('lgMsg').textContent = msg || ''; L('lgRetry').hidden = true;
    if (!L('lgName').value) L('lgName').value = localStorage.getItem(LASTUSER) || '';
    call('ver', { warm: 1 }).catch(() => {}); // wakes the spreadsheet while the person types
    setTimeout(() => (L('lgName').value ? L('lgPw') : L('lgName')).focus(), 50);
  }
  function hideLogin() { L('login').hidden = true; document.body.classList.remove('locked'); }

  // for the Login History in Admin: only the kind of device
  function device() {
    const u = navigator.userAgent, touch = navigator.maxTouchPoints > 1;
    return /iPhone|iPod/.test(u) ? 'iPhone' : /iPad/.test(u) || (/Macintosh/.test(u) && touch) ? 'iPad' : /Android/.test(u) ? (/Mobile/.test(u) ? 'Android phone' : 'Android tablet') : /Windows/.test(u) ? 'Windows computer' : /Macintosh/.test(u) ? 'Mac computer' : 'Computer';
  }

  async function submit(e) {
    e.preventDefault();
    const user = L('lgName').value.trim(), pw = L('lgPw').value, creating = !L('lgNew').hidden;
    if (!user) { L('lgMsg').textContent = 'Type your user name.'; L('lgName').focus(); return; }
    if (!pw) { L('lgMsg').textContent = creating ? 'Make a password.' : 'Type your password.'; L('lgPw').focus(); return; }
    if (creating && pw !== L('lgPw2').value) { L('lgMsg').textContent = 'The two passwords don’t match.'; L('lgPw2').focus(); return; }
    if (creating && pw.length < 4) { L('lgMsg').textContent = 'Use at least 4 characters.'; L('lgPw').focus(); return; }
    L('lgGo').disabled = true; L('lgMsg').textContent = creating ? 'Saving your password…' : 'Logging in…';
    try {
      const j = await call('login', Object.assign({ user, password: pw, create: creating, load: 1, dev: device() }, creating && resetCode ? { code: resetCode } : {}));
      if (j.needNew) {
        if (j.code && !creating) resetCode = pw;
        L('lgNew').hidden = false; L('lgGo').textContent = 'Save password and log in';
        L('lgMsg').textContent = j.error || 'First time here. Make a password you’ll remember, then type it again.';
        L('lgPw').value = ''; L('lgPw').focus(); return;
      }
      if (!j.ok) { L('lgMsg').textContent = j.error || 'Could not log in.'; L('lgPw').select(); return; }
      session = { token: j.token, name: j.name, access: j.access, tabs: j.tabs || [] };
      store(SKEY, session); try { localStorage.setItem(LASTUSER, user); } catch (e2) { /* storage off */ }
      hideLogin();
      if (j.data) { early = waiters.length ? j.data : null; setTimeout(() => { if (session && session.token === j.token) call('seen').catch(() => {}); }, 1500); }
      // every log-in starts on the Me tab
      if (location.hash !== '#me') history.replaceState(null, '', location.pathname + location.search + '#me');
      const w = waiters; waiters = [];
      if (!w.length) { location.reload(); return; } // logged in again after the session ended
      w.forEach(f => f(session));
    } catch (err) {
      L('lgMsg').textContent = 'Can’t reach the spreadsheet. Check your internet connection, then try again.';
    } finally { L('lgGo').disabled = false; }
  }

  const clearCaches = () => { try { if (window.caches) ['bhbc-ss', 'bhbc-prn'].forEach(k => caches.delete(k).catch(() => {})); } catch (e) { /* no cache storage */ } ['bhbc-ss', 'bhbc-cache', 'bhbc-pm', 'bhbc-fin', 'bhbc-surv', 'bhbc-cal', 'bhbc-ann', 'bhbc-pc', 'bhbc-pc-open', 'bhbc-act', 'bhbc-find', 'bhbc-prn', 'bhbc-songs', 'bhbc-pics', 'bhbc-picd', 'bhbc-mypic'].forEach(k => localStorage.removeItem(k)); };

  /* ---------- Admin: view the app as someone else (view only, 2 hours) ---------- */
  const AKEY = 'bhbc-admin-session';
  async function viewAs(user) {
    const j = await call('admin', { op: 'viewas', user });
    if (!j.ok) throw new Error(j.error || 'Could not open the view.');
    store(AKEY, session);
    session = { token: j.token, name: j.name, access: j.access, tabs: j.tabs || [], viewAs: true };
    store(SKEY, session); clearCaches();
    history.replaceState(null, '', location.pathname + location.search + '#me'); location.reload();
  }
  function endView() {
    const back = load(AKEY), t = session && session.token;
    if (t) call('logout', { token: t }).catch(() => {});
    clearCaches(); localStorage.removeItem(AKEY);
    if (back) { session = back; store(SKEY, session); history.replaceState(null, '', location.pathname + location.search + '#admin'); location.reload(); }
    else { session = null; localStorage.removeItem(SKEY); location.reload(); }
  }
  function viewBar() {
    if (!(session && session.viewAs)) return;
    document.body.classList.add('viewas');
    const bar = document.createElement('div'); bar.id = 'viewBar'; bar.setAttribute('role', 'status');
    bar.innerHTML = '<span>Viewing as <b></b> · view only</span><button type="button">Back to my account</button>';
    bar.querySelector('b').textContent = session.name; bar.querySelector('button').onclick = endView;
    document.body.insertBefore(bar, document.body.firstChild);
  }

  function logout(expired) {
    if (session && session.viewAs) { endView(); return; }
    const t = session && session.token;
    session = null; localStorage.removeItem(SKEY); clearCaches();
    const ep = localStorage.getItem('bhbc-push-ep'); localStorage.removeItem('bhbc-push-who');
    try { if (window.caches) caches.delete('bhbc-auth'); } catch (e) { /* no cache storage */ }
    if (t && !expired) call('logout', Object.assign({ token: t }, ep ? { endpoint: ep } : {})).catch(() => {});
    if (expired) showLogin('Please log in again.'); else location.reload();
  }

  // resolves once someone is logged in
  function ready() {
    return new Promise(res => { if (session && session.token) res(session); else { waiters.push(res); showLogin(); } });
  }

  window.BHBC = {
    get online() { return !!apiUrl(); },
    get apiUrl() { return apiUrl(); },
    get me() { return session; },
    call, ready, logout, saveToDrive, showLogin, viewAs, endView,
    setMe(m) { if (session && m) { session.name = m.name; session.access = m.access; session.tabs = m.tabs || []; store(SKEY, session); } }
  };

  if (apiUrl()) {
    document.body.dataset.mode = 'online'; viewBar();
    L('lgForm').addEventListener('submit', submit);
    L('lgName').oninput = () => { if (!L('lgNew').hidden) { L('lgNew').hidden = true; resetCode = ''; L('lgGo').textContent = 'Log in'; L('lgMsg').textContent = ''; } };
  } else document.body.dataset.mode = 'local';
})();
