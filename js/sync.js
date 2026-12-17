/* Connection to the spreadsheet (through the Apps Script web app): log-in, session, calls, files.
   With no web app address set, the app works on its own, saved in this browser, like before. */
'use strict';
(function () {
  const SKEY = 'bhbc-session';
  const apiUrl = () => (settings.api || window.BHBC_API || '').trim();
  let session = load(SKEY);

  async function call(action, data) {
    const url = apiUrl();
    if (!url) throw new Error('No data source set.');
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
  let names = null, waiters = [];
  const L = id => $(id);
  async function fillNames() {
    if (names) return;
    try {
      const j = await call('names');
      names = (j.names || []).slice().sort((a, b) => a.localeCompare(b));
      L('lgName').innerHTML = '<option value="">Choose your name</option>' + names.map(n => `<option>${esc(n)}</option>`).join('');
      if (session && session.name) L('lgName').value = session.name;
      L('lgMsg').textContent = '';
    } catch (e) {
      L('lgMsg').textContent = 'Can’t reach the spreadsheet. Check your internet connection, then try again.';
      L('lgRetry').hidden = false;
    }
  }
  function showLogin(msg) {
    document.body.classList.add('locked');
    L('login').hidden = false; L('lgNew').hidden = true; L('lgPw').value = ''; L('lgPw2').value = '';
    L('lgGo').textContent = 'Log in'; L('lgMsg').textContent = msg || ''; L('lgRetry').hidden = true;
    fillNames();
    setTimeout(() => (L('lgName').value ? L('lgPw') : L('lgName')).focus(), 50);
  }
  function hideLogin() { L('login').hidden = true; document.body.classList.remove('locked'); }

  async function submit(e) {
    e.preventDefault();
    const name = L('lgName').value, pw = L('lgPw').value, creating = !L('lgNew').hidden;
    if (!name) { L('lgMsg').textContent = 'Choose your name.'; L('lgName').focus(); return; }
    if (!pw) { L('lgMsg').textContent = creating ? 'Make a password.' : 'Type your password.'; L('lgPw').focus(); return; }
    if (creating && pw !== L('lgPw2').value) { L('lgMsg').textContent = 'The two passwords don’t match.'; L('lgPw2').focus(); return; }
    if (creating && pw.length < 4) { L('lgMsg').textContent = 'Use at least 4 characters.'; L('lgPw').focus(); return; }
    L('lgGo').disabled = true; L('lgMsg').textContent = creating ? 'Saving your password…' : 'Checking…';
    try {
      const j = await call('login', { name, password: pw, create: creating });
      if (j.needNew) {
        L('lgNew').hidden = false; L('lgGo').textContent = 'Save password and log in';
        L('lgMsg').textContent = j.error || 'First time here. Make a password you’ll remember, then type it again.';
        L('lgPw').value = ''; L('lgPw').focus(); return;
      }
      if (!j.ok) { L('lgMsg').textContent = j.error || 'Could not log in.'; L('lgPw').select(); return; }
      session = { token: j.token, name: j.name, access: j.access };
      store(SKEY, session);
      hideLogin();
      const w = waiters; waiters = [];
      if (!w.length) { location.reload(); return; } // logged in again after the session ended
      w.forEach(f => f(session));
    } catch (err) {
      L('lgMsg').textContent = 'Can’t reach the spreadsheet. Check your internet connection, then try again.';
    } finally { L('lgGo').disabled = false; }
  }

  function logout(expired) {
    const t = session && session.token;
    session = null; localStorage.removeItem(SKEY); localStorage.removeItem('bhbc-cache');
    if (t && !expired) call('logout', { token: t }).catch(() => {});
    if (expired) showLogin('Please log in again.'); else location.reload();
  }

  // resolves once someone is logged in
  function ready() {
    return new Promise(res => { if (session && session.token) res(session); else { waiters.push(res); showLogin(); } });
  }

  window.BHBC = {
    get online() { return !!apiUrl(); },
    get me() { return session; },
    call, ready, logout, saveToDrive, showLogin,
    setMe(m) { if (session && m) { session.name = m.name; session.access = m.access; store(SKEY, session); } }
  };

  if (apiUrl()) {
    document.body.dataset.mode = 'online';
    L('lgForm').addEventListener('submit', submit);
    L('lgRetry').onclick = () => { names = null; L('lgRetry').hidden = true; L('lgMsg').textContent = 'Trying again…'; fillNames(); };
    L('lgName').onchange = () => { L('lgNew').hidden = true; L('lgGo').textContent = 'Log in'; L('lgMsg').textContent = ''; };
  } else document.body.dataset.mode = 'local';
})();
