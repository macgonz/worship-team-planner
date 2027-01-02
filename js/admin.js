/* Admin tab (Super User only): the Access tab from the app.
   Who can log in, their access level and extra sections, password resets with a one-time code,
   and signing someone out on every device. The script checks every change again. */
'use strict';
(function () {
  if (!(window.BHBC && BHBC.online)) return;
  const LV = [['user', 'Member', 'Sees own schedule'], ['wt', 'Worship Team admin', 'Edits Worship'], ['ss', 'Teaching admin', 'Edits Teaching'],
    ['us', 'Usher admin', 'Edits Ushers'], ['full', 'Full Access', 'Edits everything'], ['super', 'Super User', 'Everything + Admin'], ['student', 'Junior student', 'Sees only the Juniors class']];
  const LVN = Object.fromEntries(LV.map(x => [x[0], x[1]]));
  const TABN = { schedules: 'Prayer Meeting', survey: 'Surveys', finance: 'Finance', meetings: 'Meetings', pastor: 'Preachers’ Corner (can post)', announce: 'Announcement (can post)', calendar: 'Calendar', dgroup: 'DGroup Leader' };
  const FIL = [['all', 'Everyone'], ['admins', 'Admins'], ['never', 'Never logged in'], ['locked', 'Locked out']];
  let people = [], team = [], fil = 'all', loaded = false, busy = false, cur = null, lvl = 'user', lastCode = null, nm = false, st = false, sv = false, ca = false; // sv: the script looks by itself if someone else changed the person
  const shown = t => t === 'calendar' ? ca : t === 'pastor' ? !(window.PASTOR && PASTOR.old) : t !== 'announce' || (window.ANNS && ANNS.tab); // the sections this script knows
  const isSuper = () => BHBC.me && BHBC.me.access === 'super';
  const meUser = () => (localStorage.getItem('bhbc-user') || '').trim().replace(/\s+/g, ' ').toLowerCase();
  const inTeam = n => team.some(t => t.toLowerCase() === n.toLowerCase());
  const when = iso => {
    if (!iso) return '';
    const d = new Date(iso), t = new Date(); t.setHours(0, 0, 0, 0);
    const d0 = new Date(d); d0.setHours(0, 0, 0, 0); const days = Math.round((t - d0) / 864e5);
    return days === 0 ? 'today' : days === 1 ? 'yesterday' : fmt(d, d.getFullYear() === t.getFullYear() ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' });
  };
  const match = (p, f) => f === 'admins' ? !['user', 'student'].includes(p.level) : f === 'never' ? !p.last : f === 'locked' ? p.locked : true;

  // The last lists are kept on this device: the pages open with them at once, and the newest ones come in behind.
  const AKEY = 'bhbc-adm', viewing = () => document.body.classList.contains('viewas'), errHtml = m => `<div class="card pad"><p>${esc(m)}</p></div>`;
  let both = false, hist = null, trip = null, at = 0, turn = 0, sure = false; // trip: the request under way, at: when the lists last came in, turn: goes up with each save, sure: the list on screen is the newest
  { const c = window.load(AKEY); if (c && isSuper() && c.me === BHBC.me.name && Array.isArray(c.people)) { people = c.people; team = c.team || []; nm = !!c.nm; st = !!c.st; ca = !!c.ca; sv = !!c.sv; hist = c.hist || null; loaded = true; } }
  const keep = () => store(AKEY, { me: BHBC.me.name, people, team, nm, st, ca, sv, hist });
  const drawOn = () => { if (document.body.dataset.view === 'admin') { follow(); draw(); } if (document.body.dataset.view === 'groups') drawAcc(); if (hist && document.body.dataset.view === 'logins') drawHist(); };
  // both lists in one trip; a script from before this answers with the people only, then the log-ins are asked for after it
  function fetchAll() {
    if (trip) return trip;
    const t = turn; sure = false;
    return trip = (async () => {
      const j = await BHBC.call('admin', { op: 'list', log: 1 }); if (!j.ok) throw new Error(j.error);
      const was = JSON.stringify([people, team, nm, st, ca, hist]);
      if (t === turn) { people = j.people; team = j.team || []; nm = !!j.nm; st = !!j.st; ca = !!j.ca; sv = !!j.sv; } // a save that came in between has newer ones
      if (j.log) hist = j.log;
      both = !!j.log; loaded = sure = true; at = Date.now(); keep(); if (JSON.stringify([people, team, nm, st, ca, hist]) !== was) drawOn();
      return !!j.log;
    })().finally(() => { trip = null; });
  }
  async function load() {
    if (!isSuper() || busy || viewing()) return;
    if (loaded) { follow(); draw(); } if (at && Date.now() - at < 3000) return;
    try { await fetchAll(); if (document.body.dataset.view === 'admin') draw(); }
    catch (e) { if (!loaded) $('adList').innerHTML = `<div class="card pad"><p class="sub">${esc(e.message || 'Could not load the Access tab.')}</p></div>`; }
  }
  /* on a wide screen the person's window stands beside the list instead of over it */
  const wide = matchMedia('(min-width:1000px)'), docked = () => $('admodal').classList.contains('docked');
  let was0 = '', isNew = false; // was0: what the form said when it was opened
  const formNow = () => JSON.stringify([$('adName').value.trim(), $('adUser').value.trim(), lvl, [...$('adTabs').querySelectorAll('input:checked')].map(i => i.value)]);
  const dirty = () => docked() && (cur || isNew) && formNow() !== was0;
  function dock() {
    const m = $('admodal'), s = m.querySelector('.sheet'), on = wide.matches; if (on === docked()) return;
    if (on) { const up = !m.hidden; $('adSide').append(m); m.classList.remove('modal'); m.classList.add('docked'); s.setAttribute('role', 'group'); s.removeAttribute('aria-modal'); if (!up) { cur = null; isNew = false; } m.hidden = !up; }
    else { document.body.append(m); m.classList.remove('docked'); m.classList.add('modal'); s.setAttribute('role', 'dialog'); s.setAttribute('aria-modal', 'true'); m.hidden = true; }
    lvOpen = false; drawLv(); side(); if (loaded) draw();
  }
  function side() {
    $('adNone').hidden = !docked() || !$('admodal').hidden; if ($('adNone').hidden) return;
    const t = new Date().toDateString(), seen = new Set(), l = (hist || []).filter(x => new Date(x.t).toDateString() === t && !seen.has(x.n) && seen.add(x.n));
    $('adNone').innerHTML = '<div class="card pad"><p><b>Choose a person</b></p><p class="sub">Their access shows here, and you can change it.</p></div>' +
      (l.length ? '<section class="card"><div class="dh"><h3>Logged in today</h3><a href="#logins">See all</a></div><ul>' + l.map(x => `<li>${BHBC_AV(x.n)}<b>${esc(x.n)}</b><small>${esc(new Date(x.t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))}</small></li>`).join('') + '</ul></section>' : '');
  }
  const leave = () => !dirty() || confirm('Leave without saving the changes to ' + (cur ? cur.name : 'the new person') + '?');
  // the window is done: on a wide screen it goes on with the same person as saved, or empties
  function done(user) {
    if (!docked()) { closeModal('admodal'); return; }
    const p = user && people.find(x => x.user === user.toLowerCase().replace(/\s+/g, ' '));
    if (p) open(p); else { cur = null; isNew = false; $('admodal').hidden = true; side(); draw(); }
  }
  // newer lists came in: the person shown follows, unless something is being changed
  function follow() {
    if (!docked()) return; side(); if (!cur || busy || dirty()) return;
    const p = people.find(x => x.user === cur.user); if (!p) done(); else if (p !== cur && JSON.stringify(p) !== JSON.stringify(cur)) open(p); else cur = p;
  }
  function draw() {
    const f = document.activeElement && $('adList').contains(document.activeElement) ? document.activeElement.dataset.u : null;
    $('adFil').innerHTML = FIL.map(([k, n]) => { const c = people.filter(p => match(p, k)).length; return (k === 'locked' && !c && fil !== k) ? '' : `<button type="button" data-f="${k}" aria-pressed="${k === fil}">${n} ${c}</button>`; }).join('');
    const q = $('adSearch').value.trim().toLowerCase();
    const list = people.filter(p => match(p, fil) && (!q || p.name.toLowerCase().includes(q) || p.user.includes(q)))
      .sort((a, b) => byName(a.name, b.name));
    $('adList').innerHTML = !list.length ? '<div class="card pad"><p class="sub">No one here.</p></div>' : '<div class="card adlist">' + list.map(p => {
      const note = p.locked ? '<small class="w">Locked out · too many wrong passwords</small>' : p.pw === 'code' ? '<small class="w">Reset code sent · not used yet</small>'
        : !p.last ? '<small class="w">Never logged in</small>' : `<small>${esc(p.user)} · ${esc(when(p.last))}</small>`;
      const tabs = p.level === 'super' ? [] : p.tabs;
      return `<button class="adp" type="button" data-u="${esc(p.user)}"${docked() && cur && cur.user === p.user ? ' aria-current="true"' : ''}>${BHBC_AVL(p.name)}<span class="adx2"><b>${esc(p.name)}</b>${note}` +
        (tabs.length ? `<span class="adtg">${tabs.map(t => `<i>${esc(TABN[t])}</i>`).join('')}</span>` : '') +
        (!inTeam(p.name) && team.length && p.level !== 'student' ? '<small class="w">Not on the Team tab</small>' : '') +
        `</span><span class="adlvl lv-${p.level}">${esc(LVN[p.level])}</span></button>`;
    }).join('') + '</div>';
    BHBC_PIC.rest($('adList')); drawAcc();
    if (f) { const b = $('adList').querySelector(`[data-u="${CSS.escape(f)}"]`); if (b) b.focus({ preventScroll: true }); }
  }

  /* ---------- Groups page, Access levels: who has which level and which extra section ---------- */
  const accOpen = new Set(); let accErr = '', goTo = '';
  function drawAcc() {
    const box = $('grAcc'); if (box.hidden) return;
    if (!loaded) { box.innerHTML = accErr ? errHtml(accErr) : '<div class="card pad mnempty"><p>Loading…</p></div>'; return; }
    const f = box.contains(document.activeElement) ? document.activeElement.id : '';
    const row = (k, name, note, l) => {
      l = l.sort((a, b) => byName(a.name, b.name)); const on = accOpen.has(k) && l.length, head = `<span><b>${esc(name)}</b><small class="acn">${l.length ? esc(l.map(p => p.name).join(', ')) : 'No one yet'}</small></span><em>${l.length}</em>`;
      return !l.length ? `<div class="grrow acr none">${head}</div>` : `<button type="button" class="grrow acr" id="ac-${k}" data-k="${k}" aria-expanded="${!!on}">${head}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>` +
        (on ? `<div class="acp"><p>${esc(note)}</p>${l.map((p, i) => `<button type="button" id="ac-${k}-${i}" data-u="${esc(p.user)}">${BHBC_AVL(p.name)}<b>${esc(p.name)}</b></button>`).join('')}</div>` : '');
    };
    const LN = { user: 'Sees own schedule', wt: 'Edits the Worship schedules and uses Worship Team Tools', ss: 'Edits the Teaching schedules', us: 'Edits the Ushers schedules', full: 'Edits the Worship, Teaching and Ushers schedules', super: 'Opens and edits everything, and the Admin tab', student: 'Sees only the Juniors class' };
    box.innerHTML = '<section><h3 class="sech">Access levels</h3><div class="card">' + ['super', 'full', 'wt', 'ss', 'us', 'user', 'student'].filter(k => k !== 'student' || st).map(k => row(k, LVN[k], LN[k], people.filter(p => p.level === k))).join('') + '</div></section>' +
      '<section><h3 class="sech">Extra sections</h3><p class="sub">Super Users have all of these too.</p><div class="card">' + Object.keys(TABN).filter(shown).map(t => row('x-' + t, TABN[t].replace(' (can post)', ''), t === 'dgroup' ? 'Sees everyone’s progress in Discipleship Groups' : t === 'calendar' ? 'Can add events, and change or delete the ones they added' : /can post/.test(TABN[t]) ? 'Can post here' : 'Can open and edit this section', people.filter(p => p.level !== 'super' && p.tabs.includes(t)))).join('') + '</div></section>';
    BHBC_PIC.rest(box); if (f && $(f)) $(f).focus({ preventScroll: true });
  }
  async function loadAcc() {
    if (!isSuper() || viewing()) return; accErr = ''; drawAcc(); if (at && Date.now() - at < 3000) return;
    try { await fetchAll(); } catch (e) { accErr = /fetch/i.test(e.message) ? 'You need internet to open this page.' : e.message || 'Could not load the access levels.'; } drawAcc();
  }
  $('grTabs').onclick = e => {
    const b = e.target.closest('[data-t]'); if (!b) return; const acc = b.dataset.t === 'access';
    $('grTabs').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); $('grList').hidden = acc; $('grAcc').hidden = !acc; $('grAdd').hidden = acc || !$('grList').querySelector('.sech'); topBar(); if (acc) loadAcc();
  };
  $('grAcc').onclick = e => {
    const k = e.target.closest('[data-k]'), u = e.target.closest('[data-u]');
    if (k) { if (!accOpen.delete(k.dataset.k)) accOpen.add(k.dataset.k); drawAcc(); return; }
    const p = u && people.find(x => x.user === u.dataset.u); if (!p) return;
    if (docked()) { goTo = p.user; location.hash = '#admin'; } else open(p); // on a wide screen the person's window is on the People page
  };
  let lvOpen = false; // on a phone the levels are behind one row that says the level of now
  function drawLv() {
    const now = LV.find(x => x[0] === lvl); $('adLvNow').innerHTML = `<span>${now[1]}<small>${now[2]}</small></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>`;
    $('adLvNow').hidden = docked(); $('adLvNow').setAttribute('aria-expanded', String(lvOpen)); $('adLv').hidden = !lvOpen && !docked();
    $('adLv').innerHTML = LV.filter(x => x[0] !== 'student' || st).map(([k, n, d]) => `<button type="button" role="radio" aria-checked="${k === lvl}" data-lv="${k}"><b>${n}</b><small>${d}</small></button>`).join('');
    $('adTabsBox').hidden = lvl === 'super' || lvl === 'student';
  }
  function nameWarn() {
    const n = $('adName').value.trim(), w = $('adNameWarn');
    const moved = nm && cur && n && n !== cur.name, back = nm && cur && team.find(t => t !== n && bareName(n) !== n && t.toLowerCase() === bareName(n).toLowerCase());
    w.classList.toggle('good', !!(moved || back)); w.hidden = lvl === 'student' || !n || !team.length || (inTeam(n) && !moved);
    w.textContent = moved ? 'Saving changes ' + cur.name + ' to ' + n + ' on every schedule and list too.' : back ? 'The schedules still say ' + back + '. Tap Save to change them to ' + n + '.' : 'Not on the Team tab. Schedules match people by this name, so use the same spelling as the Team tab.';
  }
  function open(p) {
    cur = p || null; isNew = !p; lvl = p ? p.level : 'user'; lvOpen = false;
    $('adTitle').textContent = p ? p.name : 'Add a person';
    $('adMeta').textContent = p ? (p.last ? 'Last log-in ' + new Date(p.last).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Never logged in') +
      '\n' + (p.pw === 'yes' ? 'Has a password' : p.pw === 'code' ? 'Reset code not used yet' : 'No password yet') : 'They make their own password the first time they log in with this user name.';
    $('adName').value = p ? p.name : ''; $('adUser').value = p ? p.userRaw || p.user : '';
    $('adTabs').innerHTML = Object.keys(TABN).filter(shown).map(t => `<label class="adc"><input type="checkbox" value="${t}"${p && p.tabs.includes(t) ? ' checked' : ''}><span>${TABN[t].replace(' (can post)', '')}${/can post/.test(TABN[t]) ? '<small>Can post</small>' : t === 'dgroup' ? '<small>Sees progress</small>' : t === 'calendar' ? '<small>Can add events</small>' : ''}</span></label>`).join('');
    const self = p && p.user === meUser();
    $('adX').hidden = !p; $('adDel').hidden = self; $('adView').hidden = !p || self; $('adDel').textContent = p ? 'Remove ' + p.name : 'Remove'; $('adView').textContent = p ? 'View as ' + p.name : 'View as';
    $('adMsg').textContent = self ? 'This is you. You can’t remove yourself or take away your own Super User.' : '';
    drawLv(); nameWarn(); $('adCancel').textContent = docked() && p ? 'Undo changes' : 'Cancel';
    if (!docked()) { openModal('admodal', p ? 'adTitle' : 'adName'); $('admodal').querySelector('.sheet').scrollTop = 0; return; }
    was0 = formNow(); $('admodal').hidden = false; side(); draw(); if (!p) $('adName').focus();
  }
  // the schedules and lists get the new name in the background; if this fails, the script does it with the next opening of the app
  // once for a few saves in a row; a list asked for before a newer save is not used
  let linkT = 0;
  function link(now) { clearTimeout(linkT); linkT = setTimeout(async () => { const t = turn; try { const j = await BHBC.call('admin', { op: 'link' }); if (j.ok && !busy && t === turn) { turn++; people = j.people; team = j.team; keep(); follow(); draw(); if (cur) nameWarn(); } } catch (e) { /* later */ } }, now ? 0 : 1200); }
  async function run(btn, label, data, after) {
    if (busy) return; busy = true; const was = btn.textContent; btn.disabled = true; btn.textContent = label; $('adMsg').textContent = '';
    try {
      const j = await BHBC.call('admin', data);
      if (j.changed) { turn++; people = j.people; keep(); draw(); const now = cur && people.find(p => p.user === cur.user); if (now) open(now); $('adMsg').textContent = j.error; return; }
      if (!j.ok) { $('adMsg').textContent = j.error || 'Not saved.'; return; }
      turn++; people = j.people || people; team = j.team || team; keep(); draw(); after(j);
    } catch (e) { $('adMsg').textContent = 'Can’t reach the spreadsheet. Check your internet connection, then try again.'; }
    finally { busy = false; btn.disabled = false; btn.textContent = was; }
  }

  new MutationObserver(() => { if (!docked() && $('adMsg').textContent && !$('admodal').hidden && !/^This is you/.test($('adMsg').textContent)) $('adMsg').scrollIntoView({ block: 'nearest' }); }).observe($('adMsg'), { childList: true });
  $('adAdd').onclick = () => { if (!busy && leave()) open(null); };
  $('adSearch').oninput = draw;
  $('adFil').onclick = e => { const b = e.target.closest('[data-f]'); if (b) { fil = b.dataset.f; draw(); } };
  $('adList').onclick = e => { const b = e.target.closest('[data-u]'); if (b && (!docked() || (!busy && leave()))) open(people.find(p => p.user === b.dataset.u)); };
  $('adLv').onclick = e => { const b = e.target.closest('[data-lv]'); if (!b) return; lvl = b.dataset.lv; lvOpen = false; drawLv(); nameWarn(); if (!docked()) $('adLvNow').focus({ preventScroll: true }); };
  $('adLvNow').onclick = () => { lvOpen = !lvOpen; drawLv(); };
  $('adName').oninput = nameWarn;
  $('adCancel').onclick = () => { if (!busy) done(cur && cur.user); };
  wide.addEventListener('change', dock); dock();
  const same = (a, b) => a && b && ['name', 'userRaw', 'level'].every(k => a[k] === b[k]) && a.tabs.slice().sort().join() === b.tabs.slice().sort().join();
  $('adSave').onclick = async () => {
    const name = $('adName').value.trim(), user = $('adUser').value.trim();
    if (!name) { $('adMsg').textContent = 'Type a display name.'; $('adName').focus(); return; }
    if (!user) { $('adMsg').textContent = 'Type a user name.'; $('adUser').focus(); return; }
    const tabs = [...$('adTabs').querySelectorAll('input:checked')].map(i => i.value);
    // the list may still be the copy from last time: look first if someone else changed this person since
    if (cur && !busy) {
      const b = $('adSave'), c = cur;
      if (!sure && !sv) {
        busy = b.disabled = true; b.textContent = 'Saving…';
        try { await fetchAll(); } catch (e) { /* no internet: saving says so */ }
        busy = b.disabled = false; b.textContent = 'Save';
      }
      if (cur !== c || $('admodal').hidden) return;
      const now = people.find(p => p.user === c.user);
      if (sure && !same(now, c)) { if (now) open(now); else if (docked()) { done(); toast('This person was just removed by someone else.'); return; } $('adMsg').textContent = now ? 'Someone else just changed this person. This is the newest. Make your change again.' : 'This person was just removed by someone else.'; return; }
    }
    const was = cur && cur.name, match = !!team.find(t => t !== name && bareName(name) !== name && t.toLowerCase() === bareName(name).toLowerCase()); // match: the schedules still have the name without its title
    run($('adSave'), 'Saving…', { op: 'put', person: { orig: cur ? cur.user : '', name, user, level: lvl, tabs, match, seen: cur && { name: cur.name, userRaw: cur.userRaw, level: cur.level, tabs: cur.tabs } } }, j => {
      const old = cur; done(user); toast(old ? 'Saved. ' + name + ' sees the change the next time the app opens.' : 'Added ' + name + '. They make their own password the first time they log in.');
      if (j.link) { if (was) team = team.map(t => t.toLowerCase() === was.toLowerCase() ? name : t); draw(); link(was !== name || match); }
    });
  };
  $('adDel').onclick = () => {
    if (!cur || !confirm('Remove ' + cur.name + ' from the Access tab? They won’t be able to log in. Their name stays on the Team tab and the schedules.')) return;
    const n = cur.name; run($('adDel'), 'Removing…', { op: 'del', user: cur.user }, () => { done(); toast('Removed ' + n + '.'); });
  };
  $('adOut').onclick = () => {
    if (!cur) return; const n = cur.name;
    run($('adOut'), 'Signing out…', { op: 'signout', user: cur.user }, j => { done(cur.user); toast(n + ' is signed out on ' + (j.n === 1 ? '1 device' : (j.n || 0) + ' devices') + '.'); });
  };
  $('adReset').onclick = () => {
    if (!cur || !confirm('Reset the password for ' + cur.name + '? Their old password stops working, and they’re signed out on every device.')) return;
    const p = cur;
    run($('adReset'), 'Resetting…', { op: 'reset', user: p.user }, j => {
      done(p.user); lastCode = { name: p.name, user: p.userRaw || p.user, code: j.code };
      $('acTitle').textContent = 'New code for ' + p.name;
      $('acSub').textContent = 'Send it to ' + p.name + ' privately. It works once, for 48 hours.';
      $('acCode').textContent = j.code.slice(0, 3) + ' ' + j.code.slice(3);
      $('acSteps').innerHTML = `<li>${esc(p.name)} logs in with user name <b>${esc(lastCode.user)}</b> and this code.</li><li>Then ${esc(p.name)} makes a new password.</li><li>${esc(p.name)} is signed out on every device, and any lock-out is cleared.</li>`;
      openModal('adcode', 'acCopy');
    });
  };
  $('adView').onclick = async () => {
    if (!cur || busy) return; const b = $('adView'), n = cur.name; busy = true; b.disabled = true; b.textContent = 'Opening…'; $('adMsg').textContent = '';
    try { await BHBC.viewAs(cur.user); }
    catch (e) { $('adMsg').textContent = e.message || 'Could not open the view.'; busy = false; b.disabled = false; b.textContent = 'View as ' + n; }
  };
  $('acDone').onclick = () => closeModal('adcode');
  $('acCopy').onclick = async () => {
    if (!lastCode) return;
    const m = `Hi ${lastCode.name}, your BHBC Portal log-in was reset. User name: ${lastCode.user}. One-time code: ${lastCode.code} (works for 48 hours). After logging in with it, make your own password. ${location.origin + location.pathname}`;
    try { if (navigator.share) await navigator.share({ text: m }); else { await navigator.clipboard.writeText(m); toast('Message copied. Paste it in a private chat.'); } }
    catch (e) { if (e && e.name !== 'AbortError') { try { await navigator.clipboard.writeText(m); toast('Message copied.'); } catch (e2) { prompt('Copy this message:', m); } } }
  };

  /* ---------- Login History: the last 50 log-ins, newest first, by day ---------- */
  let histAt = 0;
  async function askHist() { // from a script that doesn't send both lists together
    const j = await BHBC.call('admin', { op: 'logins' });
    if (!j.ok) throw new Error(j.error === 'Unknown admin action.' ? 'The Login History needs the newest script. Update the script first, then open this page again.' : j.error);
    hist = j.log; histAt = Date.now(); keep(); if (document.body.dataset.view === 'logins') drawHist();
  }
  async function loadHist() {
    if (!isSuper() || viewing()) return;
    if (hist) drawHist(); else $('lhList').innerHTML = '<div class="card pad"><p class="sub">Loading…</p></div>';
    if (Date.now() - histAt < 3000) return;
    try { if (both && !trip && Date.now() - at < 3000) return; if (both || trip) { if (await fetchAll()) { drawHist(); return; } } await askHist(); }
    catch (e) { if (!hist) $('lhList').innerHTML = errHtml(/fetch/i.test(e.message) ? 'You need internet to open this page.' : e.message || 'Could not load the Login History.'); }
  }
  function drawHist() {
    const t0 = new Date(); t0.setHours(0, 0, 0, 0); let h = '', dy = '';
    const day = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); const n = Math.round((t0 - x) / 864e5); return n === 0 ? 'Today' : n === 1 ? 'Yesterday' : fmt(d, Object.assign({ weekday: 'long', month: 'long', day: 'numeric' }, d.getFullYear() === t0.getFullYear() ? {} : { year: 'numeric' })); };
    hist.forEach(x => { const d = new Date(x.t), k = day(d); if (k !== dy) { h += (dy ? '</ul></section>' : '') + `<section class="lhday"><h3 class="nthd">${esc(k)}</h3><ul class="card ntlist">`; dy = k; }
      h += `<li class="ntrow new"><div class="lhr">${BHBC_AV(x.n)}<span class="ntb"><b>${esc(x.n)}</b></span><span class="lht">${esc(d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))}</span></div></li>`; });
    $('lhList').innerHTML = h ? h + '</ul></section>' : '<div class="card pad"><p>No log-ins yet.</p></div>';
  }

  // fetched ahead, a moment after the app has opened, so the pages are ready before anyone taps Admin
  const photos = () => { if (isSuper() && !viewing() && !document.hidden) BHBC_PIC.warm([...people].sort((a, b) => byName(a.name, b.name)).slice(0, 14).map(p => p.name)); }; // the first screen of People
  BHBC.ready().then(() => { setTimeout(photos, 900); setTimeout(photos, 4500); });
  BHBC.ready().then(() => setTimeout(async () => { if (!isSuper() || viewing() || document.hidden || at) return; try { if (!(await fetchAll()) && !histAt) await askHist(); } catch (e) { /* the page asks again */ } }, 2500));
  document.addEventListener('viewchange', e => { if (e.detail === 'admin') { load(); const p = goTo && people.find(x => x.user === goTo); goTo = ''; if (p && docked() && !busy && leave()) open(p); } if (e.detail === 'groups' && !$('grAcc').hidden) loadAcc(); if (e.detail === 'logins') loadHist(); });
  if (document.body.dataset.view === 'admin') load(); if (document.body.dataset.view === 'logins') loadHist();
})();
