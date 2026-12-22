/* Wednesday prayer meeting.
   Schedules tab: people with "Schedules" in the Access tab's Extra tabs column (and the Super User) plan the meetings.
   Every Wednesday of the month is there already: pick one to set it up, or see the month at a glance.
   Auto assign fills a month, a quarter or a year, fairly and without clashes.
   Me tab: everyone sees the Wednesdays they have a part in.
   Data: the "Prayer Meeting Schedule" tab; who can do each part comes from the "Prayer Meeting" tab. */
'use strict';
(function () {
  if (!(window.BHBC && BHBC.online)) return;
  const PMKEY = 'bhbc-pm';
  const kOf = d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  const dOf = k => { const [y, m, d] = String(k).split('-').map(Number); return new Date(y, m - 1, d); };
  const today0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const byDate = (a, b) => dOf(a) - dOf(b);
  const isNone = v => String(v || '').trim().toUpperCase() === 'NONE';
  const blank = v => !String(v || '').trim();
  const me = () => (BHBC.me && BHBC.me.name) || '';
  const canEdit = () => !!pm.edit && !!window.hasTab && hasTab('schedules');
  const PARTS = { speaker: 'PM speaker', focus: 'Prayer focus', song: 'Song leader', leaders: 'Prayer leader' };
  const onLeave = (p, d) => !!(window.BHBC_AWAY && BHBC_AWAY(p, d));
  const outsOn = k => window.BHBC_ME ? BHBC_ME.outs(k) : []; // people who said they can’t make it
  const away = (p, d) => onLeave(p, d) || outsOn(kOf(d)).some(o => o.n === p);
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const short = d => fmt(d, { month: 'short', day: 'numeric' });

  let pm = { days: {}, n: 3, edit: false, lists: { focus: [], song: [], leaders: [], speaker: [] } };
  let mon = null;     // first day of the month shown
  let selK = null;    // the Wednesday open in One Wednesday
  let view = 'day';   // 'day' or 'month'
  const c0 = load(PMKEY);
  if (c0 && c0.me === me() && c0.pm) pm = c0.pm;
  norm();

  function norm() {
    pm.n = Math.max(1, Math.min(8, +pm.n || 3));
    pm.lists = Object.assign({ focus: [], song: [], leaders: [], speaker: [] }, pm.lists || {});
    for (const k in pm.days) normDay(pm.days[k]);
  }
  function normDay(d) {
    d.leaders = (d.leaders || []).slice(0, pm.n);
    while (d.leaders.length < pm.n) d.leaders.push('');
    ['note', 'speaker', 'focus', 'song'].forEach(f => { d[f] = d[f] || ''; });
    return d;
  }
  const keys = () => Object.keys(pm.days).sort(byDate);
  const fresh = () => ({ note: '', speaker: '', focus: '', song: '', leaders: Array(pm.n).fill('') });
  const get = k => pm.days[k] || fresh();
  const hasSpeaker = () => pm.lists.speaker.filter(p => !isNone(p)).length > 0;

  // Every Wednesday of a month. A week that already has a meeting on another day
  // (like Good Friday in place of Wednesday) keeps that day instead.
  function slotsOf(y, m) {
    const out = new Set(), stored = keys();
    for (let d = new Date(y, m, 1); d.getMonth() === m; d.setDate(d.getDate() + 1)) {
      if (d.getDay() !== 3) continue;
      const sun = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 3), sat = new Date(sun.getFullYear(), sun.getMonth(), sun.getDate() + 7);
      const inWeek = stored.filter(k => { const x = dOf(k); return x >= sun && x < sat; });
      if (inWeek.length) inWeek.forEach(k => out.add(k)); else out.add(kOf(d));
    }
    stored.forEach(k => { const x = dOf(k); if (x.getFullYear() === y && x.getMonth() === m) out.add(k); });
    return [...out].sort(byDate);
  }
  const monthSlots = () => slotsOf(mon.getFullYear(), mon.getMonth());
  function partsOf(day, who) {
    const out = [];
    if (day.speaker === who) out.push(PARTS.speaker);
    if (day.song === who) out.push(PARTS.song);
    if ((day.leaders || []).includes(who)) out.push(PARTS.leaders);
    return out;
  }
  // the people in a meeting (not NONE, not empty), to spot someone on twice
  const namesIn = day => [day.speaker, day.song, ...day.leaders].filter(p => !blank(p) && !isNone(p));
  const noneLead = day => day.leaders.some(isNone);
  const openIn = day => ['speaker', 'focus', 'song'].filter(f => blank(day[f]) && !(f === 'speaker' && !hasSpeaker())).length
    + (noneLead(day) ? 0 : day.leaders.filter(blank).length);
  const twiceIn = day => { const n = namesIn(day); return [...new Set(n.filter((p, i) => n.indexOf(p) !== i))]; };

  /* ---------- saving (one change per meeting; the newest wins) ---------- */
  const pending = new Map(); let nPending = null, sending = false, retryT = null;
  function queue(k, op) { pending.set(k, Object.assign({ k }, op)); flush(); }
  async function flush() {
    if (sending || (!pending.size && nPending == null)) return;
    sending = true; clearTimeout(retryT); retryT = null;
    const days = [...pending.values()], n = nPending; pending.clear(); nPending = null;
    try {
      const j = await BHBC.call('save', { ops: [Object.assign({ t: 'pm', days }, n ? { n } : {})] });
      if (!j.ok) throw new Error(j.error || 'Not saved.');
      if (j.rejected) toast('Your account can’t change the prayer meeting schedule.');
      store(PMKEY, { me: me(), pm });
    } catch (e) {
      // put them back (unless changed again meanwhile) and try again soon
      days.forEach(d => { if (!pending.has(d.k)) pending.set(d.k, d); });
      if (n && nPending == null) nPending = n;
      toast('Not saved to the spreadsheet yet. Trying again…');
      retryT = setTimeout(flush, 10000);
    } finally { sending = false; if ((pending.size || nPending != null) && !retryT) flush(); }
  }
  const opOf = k => Object.assign({}, pm.days[k], { leaders: pm.days[k].leaders.slice() });
  // a change to a Wednesday that isn't in the sheet yet adds it
  function touch(k) { if (!pm.days[k]) pm.days[k] = fresh(); return pm.days[k]; }
  function saveDay(k) { queue(k, opOf(k)); }

  /* ---------- data from the spreadsheet ---------- */
  let renderLater = false;
  document.addEventListener('bhbcdata', e => {
    const d = e.detail || {};
    if (!d.pm) return;
    if (pending.size || sending) return; // our own changes are still on the way
    pm = d.pm; norm(); store(PMKEY, { me: me(), pm });
    renderMe();
    if (editing() || !$('pmPick').hidden || !$('pmAutoM').hidden) renderLater = true; else if (shown()) render();
  });
  const shown = () => document.body.dataset.view === 'prayer';
  const editing = () => { const a = document.activeElement; return !!(a && a.closest && a.closest('#p-prayer') && a.matches('input,select')); };
  const later = () => setTimeout(() => { if (renderLater && !editing() && $('pmPick').hidden && $('pmAutoM').hidden) { renderLater = false; render(); } }, 0);
  $('p-prayer').addEventListener('focusout', later);

  /* ---------- Me tab: my Wednesdays ---------- */
  function renderMe() { if (window.BHBC_HOME) BHBC_HOME.render(); }

  /* ---------- Schedules tab ---------- */
  function pickMonth() {
    const t = today0(), next = keys().find(k => dOf(k) >= t);
    const d = next ? dOf(next) : t;
    mon = new Date(d.getFullYear(), d.getMonth(), 1);
  }
  function pickDay(ks) {
    if (selK && ks.includes(selK)) return;
    const t = today0(); selK = ks.find(k => dOf(k) >= t) || ks[0] || null;
  }
  function render() {
    if (!mon) pickMonth();
    const ks = monthSlots(), t = today0();
    pickDay(ks);
    $('pmMon').textContent = fmt(mon, { month: 'long', year: 'numeric' });
    $('pmN').innerHTML = [1, 2, 3, 4, 5, 6].map(i => `<option value="${i}"${i === pm.n ? ' selected' : ''}>${i}</option>`).join('');
    $('dl-pm-focus').innerHTML = [...new Set([...pm.lists.focus, 'NONE'])].map(n => `<option value="${esc(n)}"></option>`).join('');
    $('pmVDay').setAttribute('aria-pressed', view === 'day'); $('pmVMon').setAttribute('aria-pressed', view === 'month');
    $('pmDayV').hidden = view !== 'day'; $('pmMonV').hidden = view !== 'month';
    if (view === 'day') renderDay(ks); else renderMonth(ks);
  }
  function goMonth(n) { mon = new Date(mon.getFullYear(), mon.getMonth() + n, 1); selK = null; render(); }
  $('pmPrev').onclick = () => goMonth(-1); $('pmNext').onclick = () => goMonth(1);
  $('pmVDay').onclick = () => { view = 'day'; render(); };
  $('pmVMon').onclick = () => { view = 'month'; render(); };

  // the row of Wednesdays, then the open one
  function renderDay(ks) {
    const t = today0();
    $('pmStrip').style.setProperty('--n', ks.length);
    $('pmStrip').innerHTML = ks.map(k => {
      const d = dOf(k), day = get(k), o = openIn(day), dup = twiceIn(day).length + outsOn(k).filter(x => namesIn(day).includes(x.n)).length;
      const dot = isNone(day.song) && noneLead(day) ? 'no' : dup || o ? 'am' : 'ok';
      return `<button class="pmd${k === selK ? ' on' : ''}${d < t ? ' past' : ''}" data-k="${k}" aria-pressed="${k === selK}" aria-label="${esc(fmt(d, { weekday: 'long', month: 'long', day: 'numeric' }))}${o ? ', ' + plural(o, 'open spot') : ''}">` +
        `<small>${esc(fmt(d, { weekday: 'short' }))}</small><b>${d.getDate()}</b><i class="${dot}"></i></button>`;
    }).join('');
    $('pmDay').innerHTML = selK ? dayCard(selK) : '';
  }
  function who(day, f, i) { return f === 'leaders' ? day.leaders[i] : day[f]; }
  function roleRow(day, f, i, icon, label) {
    const v = who(day, f, i), off = f === 'leaders' && noneLead(day) && blank(v);
    const twice = twiceIn(day).includes(v);
    const name = isNone(v) ? '<b class="none">Not needed</b>' : blank(v) ? (off ? '<b class="none">Not needed</b>' : '<b class="open">Pick someone</b>') : `<b${twice ? ' class="dup"' : ''}>${esc(v)}</b>`;
    return `<button class="pmrole" data-f="${f}"${i != null ? ` data-i="${i}"` : ''}><span class="pmic" aria-hidden="true">${icon}</span>` +
      `<span class="pmt"><small>${esc(label)}</small>${name}</span><span class="pmchg">${blank(v) && !off ? 'Pick' : 'Change'}</span></button>`;
  }
  // a day marked as no meeting has no link
  const joinNote = day => isNone(day.song) && noneLead(day) ? 'No meeting' : day.note;
  function dayCard(k) {
    const d = dOf(k), day = get(k), o = openIn(day), tw = twiceIn(day), past = d < today0();
    const aw = namesIn(day).filter(p => onLeave(p, d)), cant = outsOn(k).filter(o => namesIn(day).includes(o.n));
    return `<div class="card pmone${past ? ' past' : ''}" data-k="${k}">` +
      `<div class="pmh"><h3>${esc(fmt(d, { weekday: 'long', month: 'long', day: 'numeric' }))}</h3><button class="linkb" id="pmMoveB">Change date</button></div>` +
      `<input type="text" class="pmnote" value="${esc(day.note)}" placeholder="Add a note, e.g. Good Friday" aria-label="Note" maxlength="80">` +
      (hasSpeaker() || !blank(day.speaker) ? roleRow(day, 'speaker', null, '🎤', 'PM speaker') : '') +
      roleRow(day, 'song', null, '🎵', 'Song leader') +
      `<label class="pmrole pmfoc"><span class="pmic" aria-hidden="true">🙏</span><span class="pmt"><small>Prayer focus</small>` +
      `<input type="text" class="pmfocus" list="dl-pm-focus" value="${esc(day.focus)}" placeholder="Type or pick" autocomplete="off" aria-label="Prayer focus"></span></label>` +
      day.leaders.map((p, i) => roleRow(day, 'leaders', i, i + 1, 'Prayer leader ' + (i + 1))).join('') +
      (tw.length ? `<p class="why pmwhy">${esc(tw.join(', '))} ${tw.length > 1 ? 'have' : 'has'} two parts this day.</p>` : '') +
      (aw.length ? `<p class="why pmwhy">${esc(aw.join(', '))} ${aw.length > 1 ? 'are' : 'is'} away on this date (Team list).</p>` : '') +
      (cant.length ? `<p class="why pmwhy pmcant">Can’t make it: ${cant.map(o => esc(o.n) + (o.why ? ' (' + esc(o.why) + ')' : '')).join(', ')}. Tap the name to pick someone else.</p>` : '') +
      (past ? '' : BHBC_JOIN.btn(joinNote(day), d.getTime() === today0().getTime() ? 'now' : '')) +
      `<div class="pmfoot"><button class="linkb" id="pmNoMeet">${isNone(day.song) && noneLead(day) ? 'There is a meeting after all' : 'No meeting this day'}</button></div></div>`;
  }
  $('pmStrip').addEventListener('click', e => { const b = e.target.closest('.pmd'); if (!b) return; selK = b.dataset.k; render(); });
  $('pmDay').addEventListener('click', e => {
    const r = e.target.closest('button.pmrole'); if (r) { openPick(selK, r.dataset.f, r.dataset.i != null ? +r.dataset.i : null); return; }
    if (e.target.closest('#pmMoveB')) { openMove(selK); return; }
    if (e.target.closest('#pmNoMeet')) {
      const k = selK, was = JSON.stringify(get(k)), day = touch(k), off = isNone(day.song) && noneLead(day);
      if (off) { ['speaker', 'song', 'focus'].forEach(f => { if (isNone(day[f])) day[f] = ''; }); day.leaders = day.leaders.map(p => isNone(p) ? '' : p); }
      else { if (hasSpeaker() || day.speaker) day.speaker = 'NONE'; day.song = 'NONE'; day.focus = 'NONE'; day.leaders = day.leaders.map((p, i) => i ? '' : 'NONE'); }
      saveDay(k); render();
      toastAction(off ? 'The meeting is back. Pick the people.' : 'Marked as no meeting.', 'Undo', () => { pm.days[k] = JSON.parse(was); saveDay(k); render(); }, 8000);
    }
  });
  $('pmDay').addEventListener('change', e => {
    const t = e.target, k = selK; if (!k) return;
    if (t.matches('.pmnote')) { touch(k).note = t.value.replace(/\s+/g, ' ').trim(); saveDay(k); }
    else if (t.matches('.pmfocus')) { let v = t.value.replace(/\s+/g, ' ').trim(); if (isNone(v)) v = 'NONE'; touch(k).focus = v; saveDay(k); render(); }
  });

  /* ---------- moving a meeting to another date (like Thursday after an outing) ---------- */
  let moveK = null;
  const isoOf = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  function openMove(k) {
    moveK = k; const d = dOf(k);
    $('pmvEye').textContent = 'Prayer meeting · ' + fmt(d, { weekday: 'long', month: 'long', day: 'numeric' });
    $('pmvDate').value = isoOf(d); $('pmvMsg').textContent = '';
    openModal('pmMove', 'pmvDate');
  }
  // moves the meeting on k to the date to (keys); saves it as one change
  function moveDay(k, to) {
    const day = Object.assign(fresh(), get(k)); day.leaders = day.leaders.slice();
    delete pm.days[k]; pm.days[to] = day;
    queue(to, Object.assign({ was: k }, opOf(to)));
    const td = dOf(to); mon = new Date(td.getFullYear(), td.getMonth(), 1); selK = to; render();
  }
  $('pmvCancel').onclick = () => closeModal('pmMove');
  $('pmvOk').onclick = () => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec($('pmvDate').value);
    if (!m) { $('pmvMsg').textContent = 'Pick a date.'; return; }
    const to = kOf(new Date(+m[1], +m[2] - 1, +m[3])), k = moveK;
    if (to === k) { closeModal('pmMove'); return; }
    if (pm.days[to]) { $('pmvMsg').textContent = 'There is already a meeting on ' + fmt(dOf(to), { weekday: 'long', month: 'long', day: 'numeric' }) + '. Pick another date, or change that one.'; return; }
    closeModal('pmMove'); moveDay(k, to);
    toastAction('Moved to ' + fmt(dOf(to), { weekday: 'long', month: 'long', day: 'numeric' }) + '.', 'Undo', () => { if (!pm.days[k]) moveDay(to, k); }, 8000);
  };

  // the month at a glance
  function renderMonth(ks) {
    const t = today0(), fut = ks.filter(k => dOf(k) >= t);
    const open = fut.reduce((a, k) => a + openIn(get(k)), 0);
    const ppl = new Set(); ks.forEach(k => namesIn(get(k)).forEach(p => ppl.add(p)));
    $('pmSum').innerHTML = `<div><b>${ks.length}</b><small>${ks.length === 1 ? 'Wednesday' : 'Wednesdays'}</small></div>` +
      `<div class="${open ? 'am' : ''}"><b>${open}</b><small>${open === 1 ? 'spot open' : 'spots open'}</small></div>` +
      `<div><b>${ppl.size}</b><small>people serving</small></div>`;
    const nm = v => isNone(v) ? '<span class="mute">Not needed</span>' : blank(v) ? '<b class="open">open</b>' : `<b>${esc(v)}</b>`;
    $('pmList').innerHTML = ks.map(k => {
      const d = dOf(k), day = get(k), o = openIn(day), tw = twiceIn(day), cant = outsOn(k).filter(x => namesIn(day).includes(x.n));
      const L = noneLead(day) && day.leaders.every(p => blank(p) || isNone(p)) ? '<span class="mute">Not needed</span>'
        : day.leaders.map(p => isNone(p) ? '' : nm(p)).filter(Boolean).join(' · ');
      return `<div class="card pmwk${d < t ? ' past' : ''}${(o && d >= t) || tw.length ? ' gap' : ''}" data-k="${k}">` +
        `<div class="pmwh"><div class="pmdt"><small>${esc(fmt(d, { weekday: 'short' }))}</small><b>${d.getDate()}</b></div>` +
        `<div class="pmwf"><small>Prayer focus</small><b>${blank(day.focus) ? '<span class="open">open</span>' : isNone(day.focus) ? '<span class="mute">None</span>' : esc(day.focus)}</b>` +
        `${day.note ? `<span class="pmnt">${esc(day.note)}</span>` : ''}</div><button class="linkb pmedit" data-k="${k}">Edit</button></div>` +
        `<div class="pmgr">${hasSpeaker() || !blank(day.speaker) ? `<span>Speaker</span>${nm(day.speaker)}` : ''}<span>Song leader</span>${nm(day.song)}<span>Prayer leaders</span><div>${L}</div></div>` +
        (tw.length ? `<p class="why">${esc(tw.join(', '))} ${tw.length > 1 ? 'have' : 'has'} two parts this day.</p>` : '') +
        (cant.length ? `<p class="why">Can’t make it: ${cant.map(x => esc(x.n)).join(', ')}</p>` : '') + (d < t ? '' : BHBC_JOIN.btn(joinNote(day), d.getTime() === t.getTime() ? 'now' : '')) + `</div>`;
    }).join('');
  }
  $('pmList').addEventListener('click', e => { const b = e.target.closest('.pmedit'); if (!b) return; selK = b.dataset.k; view = 'day'; render(); window.scrollTo({ top: 0 }); });

  $('pmN').onchange = e => {
    const n = +e.target.value, cut = keys().filter(k => pm.days[k].leaders.slice(n).some(p => !blank(p)));
    if (n < pm.n && cut.length && !confirm('Some meetings have more than ' + n + ' prayer leaders. The extra names will be removed. Continue?')) { e.target.value = pm.n; return; }
    pm.n = n; norm(); nPending = n; flush(); render(); toast(plural(n, 'prayer leader') + ' a meeting.');
  };

  /* ---------- pick a name ---------- */
  // how many times someone did a part this year, and when last (before a day)
  const yearKeys = y => keys().filter(k => dOf(k).getFullYear() === y);
  const did = (day, f, p) => f === 'leaders' ? day.leaders.includes(p) : day[f] === p;
  let pk = null; // { k, f, i }
  function openPick(k, f, i) {
    pk = { k, f, i };
    const d = dOf(k);
    $('ppTitle').textContent = (f === 'leaders' ? 'Prayer leader ' + (i + 1) : PARTS[f]) + ' · ' + short(d);
    $('ppSearch').value = ''; drawPick(); openModal('pmPick', 'ppSearch');
  }
  function drawPick() {
    const { k, f, i } = pk, d = dOf(k), day = get(k), q = $('ppSearch').value.trim().toLowerCase();
    const cur = who(day, f, i), list = [...new Set(pm.lists[f].filter(p => !isNone(p) && !blank(p)))];
    const others = f === 'speaker' ? [] : [...new Set((window.teamPeople ? teamPeople() : []))].filter(p => !list.includes(p)).sort((a, b) => a.localeCompare(b));
    const ys = yearKeys(d.getFullYear()), mk = monthSlots().filter(x => x !== k);
    const info = p => {
      let n = 0, last = null; ys.forEach(x => { if (x !== k && did(pm.days[x], f, p)) { n++; if (dOf(x) < d && (!last || dOf(x) > last)) last = dOf(x); } });
      const also = mk.filter(x => pm.days[x] && namesIn(pm.days[x]).includes(p)).map(x => short(dOf(x)));
      const here = p !== cur && namesIn(day).includes(p) ? partsOf(day, p)[0] : '';
      const warn = here ? 'Already ' + here.toLowerCase() + ' this day' : away(p, d) ? 'Away on this date' : '';
      const txt = warn || [(last ? 'Last ' + short(last) : 'Not yet this year'), plural(n, 'time') + ' in ' + d.getFullYear(), ...(also.length ? ['also on ' + also.join(', ')] : [])].join(' · ');
      return { p, n, last: last ? +last : -Infinity, warn, txt };
    };
    const rank = a => a.map(info).sort((x, y) => (!!x.warn - !!y.warn) || x.n - y.n || x.last - y.last || x.p.localeCompare(y.p));
    const row = (o, best) => `<button class="pprow${best ? ' best' : ''}${o.p === cur ? ' cur' : ''}" data-p="${esc(o.p)}"><span class="adav" aria-hidden="true">${esc(o.p.charAt(0).toUpperCase())}</span>` +
      `<span class="adx2"><b>${esc(o.p)}${o.p === cur ? ' <span class="mute">(now)</span>' : ''}</b><small${o.warn ? ' class="w"' : ''}>${esc(o.txt)}</small></span></button>`;
    const match = p => !q || p.toLowerCase().includes(q);
    const A = rank(list.filter(match)), B = q ? rank(others.filter(match)) : [];
    let h = A.map((o, j) => row(o, j === 0 && !o.warn && !q)).join('');
    if (!list.length) h += `<p class="sub pppad">No names in the ${esc(PARTS[f])} column of the Prayer Meeting tab yet.</p>`;
    if (B.length) h += `<p class="pplab">Everyone else</p>` + B.slice(0, 30).map(o => row(o)).join('');
    else if (f !== 'speaker' && !q && others.length) h += `<p class="sub pppad">Type to search everyone on the team.</p>`;
    const typed = $('ppSearch').value.replace(/\s+/g, ' ').trim();
    if (typed && ![...list, ...others].some(p => p.toLowerCase() === typed.toLowerCase()) && !isNone(typed)) h += `<button class="pprow" data-p="${esc(typed)}"><span class="adav" aria-hidden="true">+</span><span class="adx2"><b>Use “${esc(typed)}”</b><small>A name that isn’t on the lists</small></span></button>`;
    h += `<button class="pprow ppnone" data-p="NONE"><span class="adx2"><b>Not needed this day</b><small>Saved as NONE</small></span></button>`;
    if (!blank(cur)) h += `<button class="pprow ppnone" data-p=""><span class="adx2"><b>Leave it open</b><small>Removes ${esc(isNone(cur) ? 'NONE' : cur)}</small></span></button>`;
    $('ppList').innerHTML = h;
  }
  $('ppSearch').addEventListener('input', drawPick);
  $('ppList').addEventListener('click', e => {
    const b = e.target.closest('.pprow'); if (!b || !pk) return;
    const { k, f, i } = pk, day = touch(k), v = b.dataset.p;
    if (f === 'leaders') day.leaders[i] = v; else day[f] = v;
    saveDay(k); closeModal('pmPick'); pk = null; render(); later();
  });
  $('ppClose').onclick = () => { closeModal('pmPick'); pk = null; later(); };

  /* ---------- auto assign: a month, a quarter or a year ---------- */
  // Rules: no one has two parts in one meeting; no one is picked when away (Team list);
  // turns in each part are shared evenly over the whole period; no one serves two weeks in a row
  // when someone else can do it without breaking the balance; the prayer focus goes in turn.
  // Notes are never changed, nor days already past, nor parts marked NONE.
  let aa = { r: 'm', m: 'empty', plan: null };
  function rangeMonths(r) {
    const y = mon.getFullYear(), m = mon.getMonth();
    const from = r === 'y' ? 0 : r === 'q' ? Math.floor(m / 3) * 3 : m, n = r === 'y' ? 12 : r === 'q' ? 3 : 1;
    return Array.from({ length: n }, (_, j) => new Date(y, from + j, 1));
  }
  const rangeName = r => { const ms = rangeMonths(r), a = ms[0], b = ms[ms.length - 1];
    return r === 'm' ? fmt(a, { month: 'long', year: 'numeric' }) : r === 'y' ? String(a.getFullYear()) : fmt(a, { month: 'short' }) + '–' + fmt(b, { month: 'short', year: 'numeric' }); };
  const rangeSlots = r => rangeMonths(r).flatMap(d => slotsOf(d.getFullYear(), d.getMonth()));
  function drawAutoSet() {
    const t = today0();
    $('paRange').innerHTML = ['m', 'q', 'y'].map(r => {
      const n = rangeSlots(r).filter(k => dOf(k) >= t).length;
      return `<button data-r="${r}" aria-pressed="${aa.r === r}"><b>${r === 'm' ? 'Month' : r === 'q' ? 'Quarter' : 'Year'}</b><small>${esc(rangeName(r))} · ${n} to plan</small></button>`;
    }).join('');
    $('paMode').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === aa.m));
  }
  $('pmAuto').onclick = () => {
    if (!pm.lists.song.length && !pm.lists.leaders.length) { toast('The Prayer Meeting tab has no names to pick from yet.'); return; }
    $('paSet').hidden = false; $('paRes').hidden = true; drawAutoSet(); openModal('pmAutoM', 'paGo');
  };
  $('paRange').addEventListener('click', e => { const b = e.target.closest('button[data-r]'); if (b) { aa.r = b.dataset.r; drawAutoSet(); } });
  $('paMode').addEventListener('click', e => { const b = e.target.closest('button[data-m]'); if (b) { aa.m = b.dataset.m; drawAutoSet(); } });
  const closeAuto = () => { closeModal('pmAutoM'); aa.plan = null; later(); };
  $('paCancel').onclick = closeAuto;
  $('paBack').onclick = () => { $('paSet').hidden = false; $('paRes').hidden = true; aa.plan = null; drawAutoSet(); };

  function plan(r, mode) {
    const t = today0(), ks = rangeSlots(r), todo = ks.filter(k => dOf(k) >= t);
    const days = {}; ks.forEach(k => { days[k] = normDay(JSON.parse(JSON.stringify(get(k)))); });
    if (mode === 'all') todo.forEach(k => { const d = days[k];
      ['speaker', 'song', 'focus'].forEach(f => { if (!isNone(d[f])) d[f] = ''; });
      if (!noneLead(d)) d.leaders = d.leaders.map(() => ''); });
    const before = {}; todo.forEach(k => { before[k] = JSON.stringify(days[k]); });
    const all = keys().filter(k => !days[k]).concat(ks).sort(byDate), dayOf = k => days[k] || pm.days[k];
    const tie = {}, rnd = p => tie[p] == null ? (tie[p] = Math.random()) : tie[p];
    const cnt = { speaker: {}, song: {}, leaders: {} };
    const add = (f, p) => { cnt[f][p] = (cnt[f][p] || 0) + 1; };
    ks.forEach(k => { const d = days[k]; ['speaker', 'song'].forEach(f => { if (!blank(d[f]) && !isNone(d[f])) add(f, d[f]); }); d.leaders.forEach(p => { if (!blank(p) && !isNone(p)) add('leaders', p); }); });
    // the last time someone did this part before the period (to break ties fairly)
    const hist = (f, p) => { let l = -Infinity; keys().forEach(k => { if (!days[k] && did(pm.days[k], f, p)) l = Math.max(l, +dOf(k)); }); return l; };
    const H = {}; const histOf = (f, p) => (H[f + '|' + p] != null ? H[f + '|' + p] : (H[f + '|' + p] = hist(f, p)));
    const unfilled = [];
    todo.forEach(k => {
      const d = days[k], dt = dOf(k), i = all.indexOf(k), prev = i > 0 ? namesIn(dayOf(all[i - 1])) : [];
      const used = new Set(namesIn(d));
      const pick = (f, label) => {
        const c = [...new Set(pm.lists[f])].filter(p => !blank(p) && !isNone(p) && !used.has(p) && !away(p, dt));
        if (!c.length) { unfilled.push(short(dt) + ' ' + label); return ''; }
        c.sort((a, b) => (cnt[f][a] || 0) - (cnt[f][b] || 0) || prev.includes(a) - prev.includes(b) || histOf(f, a) - histOf(f, b) || rnd(a) - rnd(b));
        let p = c[0];
        if (prev.includes(p)) { const lo = cnt[f][p] || 0, alt = c.find(x => !prev.includes(x) && (cnt[f][x] || 0) <= lo + 1); if (alt) p = alt; }
        used.add(p); add(f, p); return p;
      };
      if (blank(d.speaker) && hasSpeaker()) d.speaker = pick('speaker', 'PM speaker');
      if (blank(d.song)) d.song = pick('song', 'song leader');
      if (!noneLead(d)) d.leaders = d.leaders.map((p, j) => blank(p) ? pick('leaders', 'prayer leader ' + (j + 1)) : p);
      if (blank(d.focus)) {
        const F = [...new Set(pm.lists.focus)].filter(p => !blank(p) && !isNone(p));
        const lastF = p => { let l = -Infinity; all.forEach(x => { if (dOf(x) < dt && dayOf(x).focus === p) l = Math.max(l, +dOf(x)); }); return l; };
        F.sort((a, b) => lastF(a) - lastF(b) || pm.lists.focus.indexOf(a) - pm.lists.focus.indexOf(b));
        if (F.length) d.focus = F[0];
      }
    });
    const changed = todo.filter(k => JSON.stringify(days[k]) !== before[k] || !pm.days[k]);
    const filled = todo.reduce((a, k) => { const o = JSON.parse(before[k]), d = days[k];
      return a + ['speaker', 'song', 'focus'].filter(f => blank(o[f]) && !blank(d[f])).length + d.leaders.filter((p, j) => blank(o.leaders[j]) && !blank(p)).length; }, 0);
    const clashes = []; todo.forEach(k => { const d = days[k], dt = dOf(k);
      twiceIn(d).forEach(p => clashes.push(p + ' has two parts on ' + short(dt)));
      namesIn(d).filter(p => away(p, dt)).forEach(p => clashes.push(p + ' is away on ' + short(dt))); });
    return { r, mode, ks, todo, days, changed, filled, unfilled, clashes };
  }
  function drawResult() {
    const P = aa.plan;
    $('paRTitle').textContent = rangeName(P.r) + ' · result';
    $('paSum').innerHTML = `<div><b>${P.todo.length}</b><small>${P.todo.length === 1 ? 'Wednesday' : 'Wednesdays'}</small></div>` +
      `<div><b>${P.filled}</b><small>spots filled</small></div><div class="${P.clashes.length ? 'am' : 'g'}"><b>${P.clashes.length}</b><small>${P.clashes.length === 1 ? 'conflict' : 'conflicts'}</small></div>`;
    const notes = [];
    if (P.clashes.length) notes.push('<b>Names already there that clash:</b> ' + esc(P.clashes.slice(0, 6).join('; ')) + (P.clashes.length > 6 ? '…' : '') + '. Choose Start over to fix them, or change them by hand.');
    if (P.unfilled.length) notes.push('<b>Not enough people for:</b> ' + esc(P.unfilled.slice(0, 6).join(', ')) + (P.unfilled.length > 6 ? '…' : '') + '. Add names to the Prayer Meeting tab, or leave them open.');
    // balance for each part over the whole period
    const parts = [...(hasSpeaker() ? [['speaker', 'Speaker']] : []), ['song', 'Song leader'], ['leaders', 'Prayer leaders']];
    let spread = 0, awayNote = [];
    const bal = parts.map(([f, lab]) => {
      const c = {}; [...new Set(pm.lists[f])].filter(p => !blank(p) && !isNone(p)).forEach(p => { c[p] = 0; });
      P.ks.forEach(k => { const d = P.days[k]; (f === 'leaders' ? d.leaders : [d[f]]).forEach(p => { if (!blank(p) && !isNone(p)) c[p] = (c[p] || 0) + 1; }); });
      const rows = Object.entries(c).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
      if (!rows.length) return '';
      const max = rows[0][1] || 1, tot = rows.reduce((a, x) => a + x[1], 0), lo = rows[rows.length - 1][1];
      spread = Math.max(spread, max - lo);
      rows.filter(([p, n]) => n < max - 1 && P.todo.some(k => away(p, dOf(k)))).forEach(([p]) => { if (!awayNote.includes(p)) awayNote.push(p); });
      return `<div class="pabal"><p class="parh">${esc(lab)} <span>${plural(tot, 'turn')} · ${plural(rows.length, 'person').replace('persons', 'people')}</span></p>` +
        rows.map(([p, n]) => `<div class="pabar"><span>${esc(p)}</span><u style="width:${Math.max(2, n / max * 100).toFixed(0)}%"></u><em>${n}</em></div>`).join('') + `</div>`;
    }).join('');
    notes.unshift(spread <= 1 ? 'Every part is shared evenly: no one has more than one turn above anyone else.'
      : 'Turns are as even as the names allow' + (awayNote.length ? ': ' + esc(awayNote.join(', ')) + ' ' + (awayNote.length > 1 ? 'are' : 'is') + ' away for some of it.' : '. Names already there count too; Start over evens them out.'));
    $('paNote').innerHTML = notes.join('<br>');
    $('paBal').innerHTML = bal;
    $('paSave').textContent = P.changed.length ? 'Save ' + plural(P.changed.length, 'Wednesday') : 'Nothing to save';
    $('paSave').disabled = !P.changed.length;
  }
  const runPlan = () => { aa.plan = plan(aa.r, aa.m); $('paSet').hidden = true; $('paRes').hidden = false; drawResult(); $('pmAutoM').querySelector('.sheet').scrollTop = 0; };
  $('paGo').onclick = runPlan;
  $('paShuffle').onclick = runPlan;
  $('paSave').onclick = () => {
    const P = aa.plan; if (!P || !P.changed.length) return;
    const snap = {}; P.changed.forEach(k => { snap[k] = pm.days[k] ? JSON.parse(JSON.stringify(pm.days[k])) : null; });
    P.changed.forEach(k => { pm.days[k] = P.days[k]; saveDay(k); });
    closeAuto(); render();
    toastAction('Saved ' + plural(P.changed.length, 'Wednesday') + '.', 'Undo', () => {
      P.changed.forEach(k => { if (snap[k]) { pm.days[k] = snap[k]; saveDay(k); } else { delete pm.days[k]; pending.delete(k); queue(k, { del: true }); } }); render();
    }, 10000);
  };


  /* ---------- share: picture of the month (like the printed schedules) ---------- */
  // a different colour for each month: header pills stay the same, the cells change
  const PW = 1754, PH = 1240;
  let logo = null;
  const getLogo = () => logo || (logo = new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = 'img/logo-mark.png'; }));
  // modern worship style, like the Schedules reports: deep navy, a warm glow, rounded cards
  async function draw() {
    try { await Promise.all(['400 30px Outfit', '500 30px Outfit', '600 30px Outfit'].map(f => document.fonts.load(f))); } catch (e) { /* system font */ }
    const im = await getLogo(), ks = monthSlots();
    const cv = document.createElement('canvas'); cv.width = PW; cv.height = PH; const c = cv.getContext('2d');
    const F = (w, s) => w + ' ' + s + 'px Outfit, system-ui, sans-serif', M = 70;
    const ls = v => { if ('letterSpacing' in c) c.letterSpacing = v + 'px'; };
    const rr = (x, y, w, h, r) => { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); };
    // background: navy, light rays and a warm glow from the top right
    const bg = c.createLinearGradient(0, 0, 0, PH); bg.addColorStop(0, '#101c36'); bg.addColorStop(1, '#070d1a'); c.fillStyle = bg; c.fillRect(0, 0, PW, PH);
    const LX = PW - 150, LY = 115; c.fillStyle = 'rgba(248,179,128,.05)';
    for (let i = 0; i < 10; i++) { const a = Math.PI * (.5 + (i + .5) / 10), a2 = a + Math.PI / 10 * .4; c.beginPath(); c.moveTo(LX, LY); c.lineTo(LX + 3000 * Math.cos(a), LY + 3000 * Math.sin(a)); c.lineTo(LX + 3000 * Math.cos(a2), LY + 3000 * Math.sin(a2)); c.closePath(); c.fill(); }
    const gl = c.createRadialGradient(LX, LY, 0, LX, LY, 700); gl.addColorStop(0, 'rgba(248,154,84,.42)'); gl.addColorStop(.5, 'rgba(232,105,58,.12)'); gl.addColorStop(1, 'rgba(232,105,58,0)'); c.fillStyle = gl; c.fillRect(0, 0, PW, PH);
    // church, title, month chip, logo
    c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    ls(2); c.fillStyle = '#f8b380'; c.font = F('500', 24); c.fillText(settings.name || 'Beacon of Hope Baptist Church', M, 82); ls(0);
    ls(-1.5); c.fillStyle = '#fff'; c.font = F('600', 64); c.fillText('Wednesday Prayer Meeting', M - 3, 156); ls(0);
    const mt = fmt(mon, { month: 'long', year: 'numeric' }); c.font = F('500', 24); const mw = c.measureText(mt).width + 44;
    rr(M, 178, mw, 46, 23); c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = 2; c.stroke(); c.fillStyle = '#e9e4de'; c.fillText(mt, M + 22, 209);
    if (im) { c.save(); c.beginPath(); c.arc(LX, LY, 66, 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill(); c.clip(); c.drawImage(im, LX - 62, LY - 62, 124, 124); c.restore(); }
    // columns
    const withSp = ks.some(k => !blank(get(k).speaker));
    const cols = [['date', 'Date', 1], ...(withSp ? [['speaker', 'PM Speaker', 1]] : []), ['focus', 'Prayer Focus', 1.15], ['song', 'Song Leader', 1], ['leaders', 'Prayer Leaders', 1.9]];
    const gap = 16, tot = cols.reduce((a, x) => a + x[2], 0), avail = PW - 2 * M - gap * (cols.length - 1);
    let x = M; cols.forEach(col => { col.x = x; col.w = avail * col[2] / tot; x += col.w + gap; });
    const HY = 262, HH = 52;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    cols.forEach(col => { rr(col.x, HY, col.w, HH, 26); c.fillStyle = 'rgba(255,255,255,.08)'; c.fill(); ls(1); c.fillStyle = '#f8b380'; c.font = F('500', 24); c.fillText(col[1], col.x + col.w / 2, HY + HH / 2 + 1); ls(0); });
    // rows
    const top = HY + HH + 16, bottom = PH - 80, n = Math.max(ks.length, 1);
    const rh = Math.min(150, (bottom - top - (n - 1) * 14) / n);
    const fit = (t, w, size, min, weight) => { for (let z = size; z >= min; z -= 1) { c.font = F(weight, z); if (c.measureText(t).width <= w - 28) return z; } return min; };
    const wrapText = (t, w, size) => { // up to two lines
      c.font = F('600', size); if (c.measureText(t).width <= w - 28) return [t];
      const words = t.split(' '); let a = ''; const out = [];
      words.forEach(wd => { const tt = a ? a + ' ' + wd : wd; if (c.measureText(tt).width > w - 28 && a) { out.push(a); a = wd; } else a = tt; });
      out.push(a); return out.slice(0, 2);
    };
    ks.forEach((k, i) => {
      const d = dOf(k), day = get(k), y = top + i * (rh + 14);
      cols.forEach(col => {
        const isDate = col[0] === 'date';
        rr(col.x, y, col.w, rh, 20);
        if (isDate) { const g = c.createLinearGradient(col.x, y, col.x + col.w, y + rh); g.addColorStop(0, '#f8b380'); g.addColorStop(1, '#e8693a'); c.fillStyle = g; c.fill(); }
        else { c.fillStyle = 'rgba(255,255,255,.055)'; c.fill(); c.strokeStyle = 'rgba(255,255,255,.09)'; c.lineWidth = 1.5; c.stroke(); }
        let main, sub = '';
        if (isDate) { main = fmt(d, { month: 'long', day: 'numeric' }); sub = day.note || (d.getDay() !== 3 ? fmt(d, { weekday: 'long' }) : ''); }
        else if (col[0] === 'leaders') { const L = day.leaders.filter(p => !blank(p)); main = L.length && L.every(isNone) ? 'NONE' : L.filter(p => !isNone(p)).join(', '); }
        else main = day[col[0]];
        main = blank(main) ? '—' : String(main).trim();
        c.fillStyle = isDate ? '#0b1426' : '#fff';
        const size = Math.min(38, rh * .31);
        if (col[0] === 'leaders') {
          const lines = wrapText(main, col.w, size), lh = size * 1.2;
          lines.forEach((ln, li) => { c.font = F('600', fit(ln, col.w, size, 20, '600')); c.fillText(ln, col.x + col.w / 2, y + rh / 2 + (li - (lines.length - 1) / 2) * lh); });
        } else {
          c.font = F('600', fit(main, col.w, size, 20, '600'));
          c.fillText(main, col.x + col.w / 2, y + rh / 2 - (sub ? size * .35 : 0));
          if (sub) { c.font = F('500', Math.min(24, size * .62)); c.fillStyle = 'rgba(11,20,38,.72)'; c.fillText(sub, col.x + col.w / 2, y + rh / 2 + size * .62); }
        }
      });
    });
    c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = '#93a0b8'; c.font = F('400', 22);
    c.fillText('“Pray without ceasing.” 1 Thessalonians 5:17', M, PH - 34);
    c.textAlign = 'right'; c.fillText('Made ' + fmt(new Date(), { month: 'short', day: 'numeric', year: 'numeric' }), PW - M, PH - 34);
    return cv;
  }
  let tok = 0;
  function preview() {
    const t = ++tok; $('pmXMon').textContent = fmt(mon, { month: 'long', year: 'numeric' });
    draw().then(cv => { if (t !== tok) return; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Prayer meeting schedule for ' + fmt(mon, { month: 'long', year: 'numeric' })); $('pmPage').replaceChildren(cv); });
  }
  const fileName = () => safe((settings.name || 'BHBC') + ' prayer meeting ' + fmt(mon, { month: 'long', year: 'numeric' }));
  const safe = s => s.replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim();
  async function jpg() { const cv = await draw(); return new Promise(res => cv.toBlob(res, 'image/jpeg', .92)); }
  async function pdf() {
    const cv = await draw(); await loadPdf(); const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'landscape' }), W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
    doc.addImage(cv.toDataURL('image/jpeg', .92), 'JPEG', 0, 0, W, H); return doc.output('blob');
  }
  function text() {
    const L = ['Wednesday Prayer Meeting · ' + fmt(mon, { month: 'long', year: 'numeric' }), ''];
    monthSlots().forEach(k => {
      const d = dOf(k), day = get(k), ld = day.leaders.filter(p => !blank(p));
      L.push(fmt(d, { weekday: 'short', month: 'short', day: 'numeric' }) + (day.note ? ' (' + day.note + ')' : ''));
      if (!blank(day.speaker)) L.push('  PM speaker: ' + day.speaker);
      L.push('  Prayer focus: ' + (day.focus || '—'), '  Song leader: ' + (day.song || '—'), '  Prayer leaders: ' + (ld.length ? (ld.every(isNone) ? 'NONE' : ld.filter(p => !isNone(p)).join(', ')) : '—'), '');
    });
    return L.join('\n').trim();
  }
  $('pmShare').onclick = () => { preview(); openModal('pmModal', 'pmClose'); };
  $('pmClose').onclick = () => closeModal('pmModal');
  $('pmXPrev').onclick = () => { goMonth(-1); preview(); };
  $('pmXNext').onclick = () => { goMonth(1); preview(); };
  $('pmCopy').onclick = async () => { toast(await copyText(text()) ? 'Copied. Paste it into your group chat.' : 'Your browser blocked copying.'); };
  $('pmJpg').onclick = e => busy(e.currentTarget, 'Making JPG…', async () => { saveFile(fileName() + '.jpg', await jpg()); toast('JPG downloaded.'); });
  $('pmPdf').onclick = e => busy(e.currentTarget, 'Making PDF…', async () => { saveFile(fileName() + '.pdf', await pdf()); toast('PDF downloaded.'); });

  // for tests and the console
  window.BHBC_PM = { canEdit, get data() { return pm; }, render, plan, slots: monthSlots, mine: who => keys().map(k => ({ k, parts: partsOf(pm.days[k], who), note: pm.days[k].note, focus: pm.days[k].focus })) };

  document.addEventListener('viewchange', e => { if (e.detail === 'prayer' && canEdit()) render(); if (e.detail === 'me') renderMe(); });
  renderMe();
})();
