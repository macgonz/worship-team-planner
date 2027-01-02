/* Getting the app on a phone. A link tapped in Messenger opens inside Messenger, where nothing can be installed: this page then opens itself
   in Chrome (Android) or Safari (iPhone), and there it asks to install the app. A phone never lets a page install without a tap,
   and an iPhone has no install window at all, so there the steps are shown. Runs first, before the rest of the page. */
'use strict';
(function () {
  const ua = navigator.userAgent, ios = /iP(hone|ad|od)/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), android = /Android/.test(ua);
  const inside = /FBAN|FBAV|FB_IAB|FBIOS|Instagram|\bLine\//.test(ua) || (android && /; wv\)/.test(ua));
  const LATER = 'bhbc-get-later', DONE = 'bhbc-get-done', WENT = 'bhbc-get-went', SEEN = 'bhbc-get-seen', WEEK = 7 * 864e5;
  const get = (s, k) => { try { return s.getItem(k); } catch (e) { return null; } }, put = (s, k, v) => { try { s.setItem(k, v); } catch (e) { /* storage off */ } };
  // the page that was asked for travels along as ?go=, and the address is made clean again before the app reads it
  const q = new URLSearchParams(location.search), sent = q.has('get');
  if (sent) { const go = q.get('go') || ''; history.replaceState(null, '', location.pathname + (/^[\w?=&%.-]+$/.test(go) ? '#' + go : location.hash)); }
  const own = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; // opened from its icon
  // The app lives at a new address. The old one still works, and says so each time it is opened.
  const NEW = 'https://bhbc.pages.dev/', moved = location.hostname === 'macgonz.github.io';
  if (!moved && (!(ios || android) || own)) return;

  const want = location.hash.slice(1); // before the app opens a page of its own
  let ask = null, box = null; // ask: Chrome's own install window, ready to be opened by a tap
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; put(localStorage, DONE, ''); if (box && /steps|have/.test(box.dataset.k)) draw('install'); });
  addEventListener('appinstalled', () => { put(localStorage, DONE, '1'); draw('done'); });

  const SHARE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Share"><path d="M12 15V3M8 6.500 12 2.500l4 4M7 10H5v11h14V10h-2"/></svg>';
  const there = ios ? 'Safari' : 'Chrome', ol = l => '<ol>' + l.map(x => '<li><span>' + x + '</span></li>').join('') + '</ol>';
  const VIEW = {
    moved: () => ['We have moved', '<p>BHBC Portal has a new address:<br><b>bhbc.pages.dev</b></p>' + ol(ios || android ? ['Open the new app and install it.', 'Log in with the same user name and password.', 'Turn on notifications.'].concat(own ? 'Delete this old app.' : 'Delete the old app, if you have it.')
      : ['Open the new app and save it as a bookmark.', 'Log in with the same user name and password.']) + '<p class="gahelp">Your schedules, songs and photos are already there.</p>', 'Open the new app', 'Not now', '<button type="button" class="galink" data-g="copy">Copy the link</button>'],
    jump: () => ['Opening ' + there + '…', '<p>The app can only be installed from ' + there + '.</p>', 'Open in ' + there, 'Stay here',
      '<p class="gahelp">Nothing happened? Tap <b>' + (ios ? '•••' : '⋮') + '</b> in the corner of this screen, then <b>Open in ' + there + '</b> or <b>Open in external browser</b>.</p><button type="button" class="galink" data-g="copy">Copy the link</button>'],
    install: () => ['Install BHBC Portal', '<p>Open it from your Home screen like any other app, and get notifications.</p>', 'Install', 'Not now', ''],
    steps: () => ios ? ['Install BHBC Portal', '<p>Your iPhone asks you to do this yourself. It takes three taps.</p>' + ol(['Tap <b>Share</b> ' + SHARE + '. If you don’t see it, tap <b>•••</b> first.', 'Scroll down and tap <b>Add to Home Screen</b>.', 'Tap <b>Add</b>.']) + '<p class="gahelp">Then open <b>BHBC Portal</b> from your Home Screen and log in there.</p>', '', 'Not now', '']
      : ['Install BHBC Portal', ol(['Tap <b>⋮</b> at the top right.', 'Tap <b>Add to Home screen</b> or <b>Install app</b>.', 'Tap <b>Install</b>.']) + '<p class="gahelp">Already installed? Open <b>BHBC Portal</b> from your Home screen.</p>', '', 'Not now', ''],
    have: () => ['You already have the app', '<p>Open <b>BHBC Portal</b> from your Home screen. Look for the lighthouse.</p>', '', 'Continue here', ''],
    done: () => ['Installed', '<p>Look for the lighthouse on your Home screen. From now on, open <b>BHBC Portal</b> from there.</p>', '', 'Continue here', '']
  };
  function draw(k) {
    if (!box) { box = document.createElement('div'); box.id = 'getApp'; box.className = 'getapp'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'gaT'); box.addEventListener('click', tap); document.body.prepend(box); document.documentElement.classList.add('getting'); }
    const [t, body, main, no, more] = VIEW[k](); box.dataset.k = k; put(sessionStorage, SEEN, '1');
    box.innerHTML = '<div class="gabox"><img src="img/icon-192.png" alt="" width="84" height="84"><h1 id="gaT">' + t + '</h1>' + body + (main ? '<button type="button" class="pri" data-g="main">' + main + '</button>' : '') + more + '<button type="button" class="galink" data-g="no">' + no + '</button></div>';
  }
  function close() { box.remove(); box = null; document.documentElement.classList.remove('getting'); }

  function leave(any) {
    const u = (moved ? NEW : location.origin + location.pathname) + '?get=1' + (want ? '&go=' + encodeURIComponent(want) : '');
    location.href = ios ? 'x-safari-' + u : 'intent://' + u.replace(/^https?:\/\//, '') + '#Intent;scheme=' + location.protocol.slice(0, -1) + (any ? '' : ';package=com.android.chrome') + ';end';
  }
  const stuck = () => { const h = box && box.dataset.k === 'jump' && document.getElementById('gaT'); if (h) h.textContent = 'Open this in ' + there; };
  async function tap(e) {
    const b = e.target.closest('[data-g]'); if (!b) return;
    if (b.dataset.g === 'no') { if (/install|steps/.test(box.dataset.k)) put(localStorage, LATER, String(Date.now())); close(); return; }
    if (b.dataset.g === 'copy') { const u = moved ? NEW : location.origin + location.pathname; let ok = false;
      try { await navigator.clipboard.writeText(u); ok = true; } catch (x) { const i = document.createElement('input'); i.value = u; b.after(i); i.select(); try { ok = document.execCommand('copy'); } catch (y) { /* shown below */ } i.remove(); }
      b.textContent = ok ? 'Copied. Paste it in ' + (ios || android ? there : 'your browser') + '.' : u; return; }
    if (box.dataset.k === 'moved') { // from its icon on Android: the whole of Chrome, where the app can be installed
      const u = NEW + (ios || android ? '?get=1' : '');
      if (android && own) location.href = 'intent://' + u.slice(8) + '#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(u) + ';end';
      else if (own) { if (!window.open(u, '_blank')) location.href = u; } else location.href = u;
      return; }
    if (box.dataset.k === 'jump') { leave(); if (android) setTimeout(() => { if (!document.hidden && box) leave(true); }, 1500); return; } // no Chrome on this phone: its own browser
    if (!ask) { b.disabled = true; for (let i = 0; i < 12 && !ask; i++) await new Promise(z => setTimeout(z, 100)); if (!box) return; if (!ask) { draw('steps'); return; } }
    const a = ask; ask = null; b.disabled = true; a.prompt(); // this window can be opened only once
    const r = await a.userChoice.catch(() => ({})); if (!box || box.dataset.k === 'done') return;
    if (r.outcome === 'accepted') { put(localStorage, DONE, '1'); draw('done'); } else { put(localStorage, LATER, String(Date.now())); close(); }
  }

  if (inside) {
    draw('jump');
    // by itself once; coming back to Messenger shows the button and does not jump again
    if (!get(sessionStorage, WENT)) { put(sessionStorage, WENT, '1'); document.addEventListener('DOMContentLoaded', () => { setTimeout(leave, 300); setTimeout(stuck, 3000); }); } else stuck(); // not before the page is whole: a jump that fails would leave half of it
  } else if (moved) { if (!get(sessionStorage, SEEN)) draw('moved');
  } else if (sent || !(get(localStorage, DONE) || Date.now() - (+get(localStorage, LATER) || 0) < WEEK || get(sessionStorage, SEEN))) {
    // Chrome's own window needs a moment to be ready; if it never comes, the button shows the steps
    draw(ios ? 'steps' : get(localStorage, DONE) ? 'have' : 'install');
  }
})();
