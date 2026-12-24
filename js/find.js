/* Search (find a person who has a log-in), that person's page (view only), and one's own life verse on the Me tab.
   The names, ministries and life verses come with the data; the turns are asked for when a page is opened. The pages opened last are kept on the device. */
'use strict';
(function () {
  if (!(window.BHBC && BHBC.online)) return;
  const KEY = 'bhbc-find', me = () => (BHBC.me && BHBC.me.name) || '', c0 = load(KEY), old = c0 && c0.me === me() ? c0 : {};
  let ppl = old.ppl || null, mine = old.verse || null, on = !!old.on, cur = '', P = null, all = false, team = false, ask = 0; const got = new Map(old.pages || []), PAGES = 30;
  const dOf = k => { const [y, m, d] = String(k).split('-').map(Number); return new Date(y, m - 1, d); };
  const today0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const view = () => document.body.dataset.view, roles = r => BHBC_HOME.roles(r);

  /* ---------- life verse ---------- */
  const FONTS = [['classic', 'Classic'], ['simple', 'Simple'], ['elegant', 'Elegant'], ['hand', 'Handwriting'], ['script', 'Script']];
  const fontOf = f => FONTS.some(x => x[0] === f) ? f : 'classic';
  const verse = (v, foot, like) => `<p class="vtx vf-${fontOf(v.f)}">“${esc(v.x)}”</p>${v.r || foot || like ? `<div class="vft">${like || ''}<span class="vrf">${esc(v.r)}</span>${foot || ''}</div>` : ''}`;
  // the verse as LIKES knows it: by the person's name
  const likeable = (n, v) => { if (v) { v.id = 'v:' + n; v.title = n + '’s life verse'; } return v || null; };
  const verseOf = n => { const row = rowOf(n); return likeable(n, row && row.length > 2 ? row[2] : P && P.n === n ? P.verse : null); };
  const PEN = '<button type="button" class="lvpen" data-lv aria-label="Change your life verse" title="Change your life verse"><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg></button>';
  function drawMine() {
    const b = $('meVerse'), can = on && !BHBC.me.viewAs; b.hidden = !on || (!mine && !can); if (b.hidden) return;
    b.innerHTML = mine ? verse(mine, can ? PEN : '', LIKES.count(mine)) : '<button type="button" class="linkb" data-lv>Add your life verse</button>';
  }
  let font = 'classic';
  const drawFonts = () => { const x = $('lvText').value.trim().replace(/^["“”]+/, '').replace(/\s+/g, ' ') || 'The LORD is my shepherd', cut = x.length > 34 ? x.slice(0, 34).replace(/\s+\S*$/, '') + '…' : x;
    $('lvFonts').innerHTML = FONTS.map(([f, n]) => `<label class="lvf"><input type="radio" name="lvf" value="${f}"${f === font ? ' checked' : ''}><span class="vf-${f}">${esc(cut)}</span><small>${n}</small></label>`).join(''); };
  $('meVerse').addEventListener('click', e => {
    if (!e.target.closest('[data-lv]')) return;
    $('lvText').value = mine ? mine.x : ''; $('lvRef').value = mine ? mine.r : ''; font = fontOf(mine && mine.f); $('lvErr').textContent = ''; $('lvDel').hidden = !mine; drawFonts(); openModal('lvModal', 'lvText');
  });
  $('lvText').oninput = () => { $('lvErr').textContent = ''; drawFonts(); }; $('lvFonts').onchange = e => { font = e.target.value; };
  $('lvNo').onclick = () => closeModal('lvModal');
  const send = (b, word, body, done) => busy(b, word, async () => {
    const j = await BHBC.call('meverse', body).catch(() => ({ ok: false, error: 'No connection. Check your internet, then try again.' })); if (!j.ok) throw Object.assign(new Error(j.error), { userMessage: j.error || 'That didn’t work. Please try again.' });
    mine = j.verse; keep(); drawMine(); closeModal('lvModal'); toast(done); if (j.later) BHBC.call('ssnotify').catch(() => {});
  }, $('lvErr'));
  $('lvSave').onclick = () => {
    const x = $('lvText').value.trim().replace(/^["“”]+|["“”]+$/g, '').trim(); if (!x) { $('lvErr').textContent = 'Type the verse first.'; $('lvText').focus(); return; }
    send($('lvSave'), 'Saving…', { x, r: $('lvRef').value.trim(), f: font }, 'Your life verse is saved.');
  };
  $('lvDel').onclick = () => send($('lvDel'), 'Removing…', { del: true }, 'Your life verse is removed.');

  /* ---------- search ---------- */
  function drawList() {
    const words = $('fiQ').value.toLowerCase().split(/\s+/).filter(Boolean), hit = p => { const hay = (' ' + p[0] + ' ' + roles(p[1])).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' '); return words.every(w => hay.includes(' ' + w)); };
    const byName = p => words.length && (' ' + p[0].toLowerCase()).includes(' ' + words[0]) ? 0 : 1;
    const l = (ppl || []).filter(p => p[0] !== me() && hit(p)).sort((a, b) => byName(a) - byName(b) || a[0].localeCompare(b[0]));
    $('fiList').innerHTML = l.length ? '<ul class="card ntlist">' + l.map(p => `<li class="ntrow"><button type="button" class="ntgo" data-who="${esc(p[0])}">${BHBC_AV(p[0])}<span class="ntb"><b>${esc(p[0])}</b>${p[1] ? `<small>${esc(roles(p[1]))}</small>` : ''}</span></button></li>`).join('') + '</ul>' : `<p class="sub fino">No one found. Check the spelling.</p>`;
  }
  $('fiQ').oninput = drawList; $('fiForm').onsubmit = e => { e.preventDefault(); $('fiQ').blur(); };
  $('fiList').addEventListener('click', e => { const b = e.target.closest('[data-who]'); if (b) location.hash = '#person?n=' + encodeURIComponent(b.dataset.who); });
  $('fiBack').onclick = () => { location.hash = '#me'; }; $('peBack').onclick = () => { location.hash = '#find'; };

  /* ---------- a person's page ---------- */
  const ORDER = 'swtup';
  function turns(p) {
    const t = today0(), end = new Date(t.getFullYear() + 3, 0, 0), out = [], svc = 'Sunday service, ' + BHBC_SUN.time();
    BHBC_ME.daysOf(p.days, p.n, t, end).forEach(s => [...new Set(s.roles.map(r => r.g))].forEach(g => out.push({ k: s.k, g, i: s.i, team: s.team(g), what: s.roles.filter(r => r.g === g).map(r => r.one).join(', '), sub: [g === 't' ? 'Sunday school' : svc] })));
    p.pm.forEach(x => { if (dOf(x.k) >= t) out.push({ k: x.k, g: 'p', note: x.note, team: [], what: x.parts.join(', '), sub: ['Prayer meeting', x.note, x.focus && !/^none$/i.test(x.focus) ? 'Prayer focus: ' + x.focus : ''].filter(Boolean) }); });
    return out.sort((a, b) => dOf(a.k) - dOf(b.k) || ORDER.indexOf(a.g) - ORDER.indexOf(b.g));
  }
  // the same links as on the Me tab, without the ones that change something
  function go(o, cls, w1, w2) {
    if (o.g === 'w') return !BHBC_ME.sees(o.i) ? '' : `<button type="button" class="${cls}" data-go="${o.i}">${w1}</button>`;
    if (o.g !== 'p') return `<button type="button" class="${cls}" data-duty="${o.g}" data-k="${o.k}">${w2}</button>`;
    return window.BHBC_PM && BHBC_PM.canEdit() ? `<a class="${cls}" href="#prayer">View schedule</a>` : window.BHBC_CAL ? `<button type="button" class="${cls}" data-pmk="${o.k}">View details</button>` : '';
  }
  const small = l => l.map(x => `<small>${esc(x)}</small>`).join('');
  function hero(o) {
    const d = dOf(o.k), ps = [...new Set(o.team.flatMap(x => x.ps))], more = ps.length > 2, two = ps.slice(0, 2);
    const names = more && team ? ps.length + ' people' : two.join(more ? ', ' : ' and ') + (more ? ' +' + (ps.length - 2) : '');
    const links = go(o, 'herogo', 'View schedule', 'View schedule');
    const inn = `<span class="hav">${two.map(p => BHBC_AV(p)).join('')}</span><span class="htx"><small>Serving with</small>${esc(names)}</span>`;
    return `<section class="hero" aria-label="Next serving"><p class="herolbl"><span>Next serving</span><b>${esc(BHBC_HOME.soon(o.k))}</b></p><div class="herotop"><span class="herodate"><i>${esc(fmt(d, { month: 'short' }))}</i><b>${d.getDate()}</b><small>${esc(fmt(d, { weekday: 'short' }))}</small></span>` +
      `<div class="herox"><h3>${esc(o.what)}</h3>${o.sub.map(l => `<p>${esc(l)}</p>`).join('')}</div></div>` + (!ps.length ? '' : !more ? `<div class="heroteam">${inn}</div>` : `<button type="button" class="heroteam" id="peTeam" aria-expanded="${team}">${inn}<i class="mechev${team ? ' up' : ''}"></i></button>` +
      (team ? `<dl class="herolist">${o.team.map(x => `<div><dt>${esc(x.role)}</dt><dd>${esc(x.ps.join(', '))}</dd></div>`).join('')}</dl>` : '')) + (links ? `<div class="herobt">${links}</div>` : '') + '</section>';
  }
  function list(l) {
    let h = '', hm = '';
    l.forEach(o => { const d = dOf(o.k), m = fmt(d, { month: 'long', year: 'numeric' }); if (m !== hm) { h += `<div class="msmon"><b>${esc(m)}</b></div>`; hm = m; }
      const act = go(o, 'dark', 'See line-up', 'See the month'), tag = act ? 'button' : 'div';
      h += `<div class="msi g-${o.g}"><${tag} class="msrow"${act ? ' type="button" aria-expanded="false"' : ''}><span class="msd cal"><b>${d.getDate()}</b><small>${esc(fmt(d, { weekday: 'short' }))}</small></span><span class="msx"><b>${esc(o.what)}</b>${small(o.sub)}</span>${act ? '<i class="mechev"></i>' : ''}</${tag}>${act ? `<div class="msa">${act}</div>` : ''}</div>`; });
    return h;
  }
  const rowOf = n => (ppl || []).find(p => p[0] === n);
  function drawPerson(err) {
    if (view() !== 'person') return;
    const row = rowOf(cur), v = verseOf(cur), vs = v ? `<div class="verse">${verse(v, '', LIKES.btn(v))}</div>` : ''; $('peTitle').textContent = cur;
    const head = `<div class="mewho"><span class="ppic ro"><span class="ppin">${BHBC_AV(cur, 'me')}</span></span><div class="mewb"><h2>${esc(cur)}</h2><p>${esc(row ? roles(row[1]).split(', ').map(r => r.replace(/ /g, '\u00a0')).join(', ') : '')}</p></div></div>`;
    if (!P) { $('peBody').innerHTML = head + vs + (err ? `<div class="card pad"><p>${esc(err)}</p><button type="button" class="linkb" id="peAgain">Try again</button></div>` : '<h3 class="sech">Coming up</h3><div class="card mslist"><p class="msnone first">Loading…</p></div>'); return; }
    const its = turns(P), rest = its.slice(1), few = all ? rest : rest.slice(0, 5);
    $('peBody').innerHTML = head + vs + (its[0] ? hero(its[0]) : '') + '<h3 class="sech">Coming up</h3><div class="card mslist">' +
      (few.length ? list(few) : `<p class="msnone first">${its[0] ? 'Nothing else planned yet.' : 'Nothing planned yet.'}</p>`) + (rest.length > 5 ? `<button type="button" class="msmore" id="peAll" aria-expanded="${all}">${all ? 'Show less' : 'Show all ' + its.length + ' times'}<i class="mechev${all ? ' up' : ''}"></i></button>` : '') + '</div>';
  }
  async function getPerson() {
    const n = cur, k = ++ask; if (!P) drawPerson();
    try { const j = await BHBC.call('person', { n }); if (k !== ask) return; if (!j.ok) { P = null; got.delete(n); drawPerson(j.gone ? 'This person no longer has a log-in.' : j.error || 'This page can’t be opened.'); return; } got.delete(n); got.set(n, j); P = j; const row = rowOf(n); if (row && row.length > 2) row[2] = j.verse || 0; const v = verseOf(n); if (v) LIKES.fresh([v]); keep(); drawPerson(); }
    catch (e) { if (k === ask && !P) drawPerson('You need internet to open this page.'); }
  }
  function show(e) {
    ['find', 'person'].includes(e.detail) ? $('findBtn').setAttribute('aria-current', 'page') : $('findBtn').removeAttribute('aria-current');
    if (e.detail === 'find') { drawList(); if (matchMedia('(hover:hover)').matches || !$('fiQ').value) $('fiQ').focus({ preventScroll: true }); return; }
    if (e.detail !== 'person') return;
    const n = new URLSearchParams(location.hash.split('?')[1] || '').get('n') || ''; if (n === cur && P) { getPerson(); drawPerson(); return; }
    if (n === me()) { location.hash = '#me'; return; }
    cur = n; P = got.get(n) || null; all = team = false; drawPerson(); getPerson();
  }
  $('peBody').addEventListener('click', e => {
    const du = e.target.closest('[data-duty]'), pk = e.target.closest('[data-pmk]'), ms = e.target.closest('button.msrow');
    if (du) { BHBC_ME.goDuty(du.dataset.duty, du.dataset.k); return; }
    if (pk) { const o = turns(P).find(x => x.g === 'p' && x.k === pk.dataset.pmk); if (o) BHBC_CAL.open({ kind: 'pm', t: 'Wednesday prayer meeting', k0: o.k, k1: o.k, s: '', e: '', p: '', n: o.note || '', mine: [] }); return; }
    if (ms) { const v = ms.parentElement.classList.toggle('open'); ms.setAttribute('aria-expanded', v); return; }
    if (e.target.closest('#peAgain')) getPerson(); else if (e.target.closest('#peTeam')) { team = !team; drawPerson(); $('peTeam').focus({ preventScroll: true }); } else if (e.target.closest('#peAll')) { all = !all; drawPerson(); $('peAll').focus({ preventScroll: true }); }
  });
  document.addEventListener('viewchange', show);

  // a script from before the search sends no names: then there is no search icon and no verse
  const keep = () => store(KEY, { me: me(), ppl, verse: mine, on, pages: [...got].slice(-PAGES) });
  const drawAll = () => { $('findBtn').hidden = !ppl; if (me()) drawMine(); };
  document.addEventListener('bhbcdata', e => { const d = e.detail || {}; if (!d.me) return; ppl = d.ppl || null; on = !!d.ppl; mine = d.verse || null; LIKES.fresh((ppl || []).map(p => likeable(p[0], p[2])).filter(Boolean)); keep(); drawAll(); if (view() === 'find') drawList(); });
  LIKES.wire($('peBody'), id => verseOf(id.slice(2)), () => keep());
  BHBC.ready().then(drawAll);
  if (me() && ['find', 'person'].includes(view())) show({ detail: view() }); // after a refresh the page is already on screen
})();
