/* Hopefuls tab: Children's Sunday School. Two classes, Kids and Juniors, each with news, lessons and (teachers only) the children.
   Teachers come from the Kids and Juniors lists; parents and Junior students see only their own class. The script decides what each
   person gets and checks every change. Files are private: they come through the script ('ssget') and are kept on this phone.
   Address: #sschool?c=kids&t=news|lessons|children&l=<lesson id> */
'use strict';
(function () {
  const SKEY = 'bhbc-ss', FILES = 'bhbc-ss', MAX = 10, MAX_MB = 10;
  const NAME = { kids: 'Kids', juniors: 'Juniors' }, AGES = { kids: 'Ages 4 to 7', juniors: 'Ages 8 to 12' };
  const { when, low, text: links, smaller, uploadAll, remove, gone } = BHBC_POST;
  const me = () => (BHBC.me && BHBC.me.name) || '';
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const today = () => { const t = new Date(); t.setHours(0, 0, 0, 0); return t; };
  const day = k => { const p = String(k).split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); };
  const days = k => Math.round((day(k) - today()) / 864e5);
  const iso = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  const long = k => fmt(day(k), { weekday: 'long', month: 'long', day: 'numeric' });
  const plural = (n, a, b) => n + ' ' + (n === 1 ? a : b || a + 's');
  const ytId = u => { const m = String(u || '').trim().match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})(?![\w-])/); return m ? m[1] : ''; };
  const isPic = f => /^image\//.test(f.mime);
  const kind = f => isPic(f) ? 'Photo' : /pdf/.test(f.mime) ? 'PDF' : /word/.test(f.mime) ? 'Word file' : /excel|sheet/.test(f.mime) ? 'Excel file' : /powerpoint|presentation/.test(f.mime) ? 'PowerPoint file' : 'File';
  const svg = p => `<svg class="ssi" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const CHEV = svg('<path d="M9 6l6 6-6 6"/>'), DOC = svg('<path d="M14 3H6v18h12V7zM14 3v4h4M9 13h6M9 17h6"/>'), PLAY = svg('<rect x="3" y="5" width="18" height="14" rx="1.500"/><path d="M10 9l5 3-5 3z"/>'), PEN = svg('<path d="M4 20h4L19 9l-4-4L4 16zM13.500 6.500l4 4"/>');
  const EMPTY = { cls: [], teach: [], t: {}, mine: [], les: [], news: [] };

  let d = EMPTY, seen = new Set(), saving = 0;
  const c0 = load(SKEY);
  if (c0 && c0.me === me() && c0.d && Array.isArray(c0.d.les)) { d = c0.d; seen = new Set(c0.seen || []); }
  const keep = () => store(SKEY, { me: me(), d, seen: [...seen] });
  const refresh = () => { if (typeof window.pull === 'function') window.pull(); };
  const teaches = c => d.teach.includes(c);
  const byDay = l => l.sort((a, b) => day(a.k) - day(b.k));
  window.SUNDAY = {
    // the page is there for teachers, for parents of a child in a class, and for the Junior students
    get on() { return !!me() && (d.cls.length > 0 || (!!d.old && BHBC.me.access === 'super') || BHBC.me.access === 'student'); }
  };

  document.addEventListener('bhbcdata', e => {
    const x = e.detail || {}; if (saving || !x.me) return;
    d = x.ss || Object.assign({ old: x.ss === undefined }, EMPTY);
    d.les = d.les.filter(l => !gone.has(l.id)); d.news = d.news.filter(n => !gone.has(n.id)); keep(); show(); renderMe();
  });

  /* ---------- files: private, so they are fetched through the script and kept on this phone ---------- */
  const mem = new Map(); // fid -> promise of a blob address
  function fileUrl(id, f) {
    if (mem.has(f.fid)) return mem.get(f.fid);
    const go = (async () => {
      const at = '/ss-file/' + encodeURIComponent(f.fid); let c = null, hit = null;
      try { c = await caches.open(FILES); hit = await c.match(at); } catch (e) { /* no storage: only in memory */ }
      if (hit) return URL.createObjectURL(await hit.blob());
      const j = await BHBC.call('ssget', { id, fid: f.fid }); if (!j.ok) throw Object.assign(new Error(j.error), { userMessage: j.error });
      const bin = atob(j.data), b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
      const blob = new Blob([b], { type: j.mime || f.mime });
      if (c && me()) c.put(at, new Response(blob, { headers: { 'Content-Type': blob.type } })).catch(() => {});
      return URL.createObjectURL(blob);
    })();
    mem.set(f.fid, go); go.catch(() => mem.delete(f.fid)); return go;
  }
  // the photos on the page fill in as they arrive
  function fill(box) {
    box.querySelectorAll('img[data-fid]:not([src])').forEach(im => {
      fileUrl(im.dataset.les, { fid: im.dataset.fid, mime: 'image/jpeg' }).then(u => { im.src = u; im.parentElement.classList.remove('wait'); }).catch(() => { const p = im.parentElement; p.classList.remove('wait'); p.classList.add('bad'); p.textContent = 'This photo could not be shown.'; });
    });
  }
  const photo = (l, f, alt) => `<img data-fid="${esc(f.fid)}" data-les="${esc(l.id)}" alt="${esc(alt || '')}">`;

  /* ---------- Me tab ---------- */
  const news = () => d.les.concat(d.news).filter(x => x.fresh && !seen.has(x.id)).sort((a, b) => !!a.k - !!b.k || (a.k ? day(a.k) - day(b.k) : b.at - a.at)); // news, then the lessons by date
  function renderMe() {
    const rows = me() ? news() : []; BHBC_NOTE.set('ss', rows.length);
    $('meSs').innerHTML = rows.slice(0, 4).map(x => `<div class="card svnote mnnew"><div class="svnb"><p class="eyebrow">${x.k ? 'New lesson in ' : 'News from '}${NAME[x.c]}</p><b>${esc(x.k ? x.title : cut(x.text, 90))}</b><p class="sub">${x.k ? esc(long(x.k)) : esc(x.by + ', ' + low(when(x.at)))}</p></div>` +
      `<div class="mnnb"><button class="pri" data-ssopen="${esc(x.id)}">Open</button><button class="linkb" data-ssx="${esc(x.id)}" aria-label="Dismiss ${esc(x.k ? x.title : 'class news')}">Dismiss</button></div></div>`).join('');
  }
  const cut = (s, n) => { s = String(s).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s; };
  $('meSs').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; if (b.dataset.ssx) { markSeen([b.dataset.ssx]); return; }
    const x = d.les.concat(d.news).find(y => y.id === b.dataset.ssopen); if (x) location.hash = x.k ? href(x.c, 'lessons', x.id) : href(x.c, 'news');
  });
  function markSeen(ids) {
    ids = ids.filter(id => news().some(x => x.id === id)); if (!ids.length || !BHBC.online || !me()) return;
    ids.forEach(id => seen.add(id)); keep(); renderMe();
    BHBC.call('save', { ops: [{ t: 'annseen', ids }] }).catch(() => {});
  }

  /* ---------- the page ---------- */
  const href = (c, t, l) => '#sschool' + (c ? '?c=' + c + (t ? '&t=' + t : '') + (l ? '&l=' + encodeURIComponent(l) : '') : '');
  function where() {
    const q = new URLSearchParams(location.hash.startsWith('#sschool') ? location.hash.split('?')[1] || '' : ''); let c = q.get('c'), t = q.get('t');
    if (!d.cls.includes(c)) c = d.cls.length === 1 ? d.cls[0] : ''; // with one class there is nothing to choose
    if (!['news', 'lessons'].includes(t) && !(t === 'children' && teaches(c))) t = 'lessons';
    return { c, t, l: c && t === 'lessons' ? q.get('l') || '' : '' };
  }
  let W = { c: '', t: 'lessons', l: '' }, last = '', listY = 0;
  function show() {
    const on = document.body.dataset.view === 'sschool'; if (!on) { if (last) $('scBody').innerHTML = ''; last = ''; return; }
    const was = W; W = where(); const at = [W.c, W.t, W.l].join('|'), moved = at !== last;
    if (moved && W.l && !was.l) listY = scrollY;
    $('ssAddL').hidden = !(W.c && W.t === 'lessons' && !W.l && teaches(W.c)); $('ssAddN').hidden = !(W.c && W.t === 'news' && teaches(W.c)); $('ssAddC').hidden = !(W.c && W.t === 'children' && teaches(W.c));
    const tt = $('secTitle').querySelector('b'); if (tt && W.c) tt.textContent = NAME[W.c];
    $('ssTabs').hidden = !W.c || !!W.l;
    $('ssTabs').innerHTML = !W.c ? '' : [['news', 'News'], ['lessons', 'Lessons']].concat(teaches(W.c) ? [['children', 'Children']] : []).map(x => `<button type="button" data-t="${x[0]}" aria-pressed="${x[0] === W.t}">${x[1]}</button>`).join('');
    $('ssOnly').hidden = !d.only || !!W.l;
    const many = d.cls.length > 1; $('ssBack').hidden = !(W.l || (W.c && many)); $('ssBack').textContent = W.l ? 'All lessons' : 'All classes';
    const html = d.old ? oldScript('Children’s Sunday School is') : !W.c ? drawHome() : W.l ? drawLesson() : W.t === 'news' ? drawNews() : W.t === 'children' ? drawKids() : drawLessons();
    // new data that changes nothing leaves the page alone, so a video that is playing goes on
    if (moved || $('scBody').html !== html) { $('scBody').innerHTML = html; $('scBody').html = html; fill($('scBody')); }
    if (moved && last) scrollTo(0, was.l && !W.l && W.t === 'lessons' ? listY : 0);
    last = at;
    if (W.l) markSeen([W.l]); else if (W.c && W.t === 'news') markSeen(d.news.filter(n => n.c === W.c).map(n => n.id));
  }
  document.addEventListener('viewchange', show);
  let view = ''; // the script may have been updated since
  document.addEventListener('viewchange', e => { const w = view; view = e.detail; if (view !== w && view === 'sschool' && d.old && BHBC.online && me()) refresh(); });
  $('ssSet').onclick = () => $('openSettings').click(); // Junior students have no other page to reach Settings from
  $('ssTabs').onclick = e => { const b = e.target.closest('[data-t]'); if (b) location.hash = href(W.c, b.dataset.t); };
  $('ssBack').onclick = () => { location.hash = W.l ? href(W.c, 'lessons') : href(); };

  const card = s => `<div class="card pad mnempty">${s}</div>`, head = (t, r) => `<div class="sshd"><h3>${t}</h3>${r ? `<span>${r}</span>` : ''}</div>`;
  const dot = x => x.fresh && !seen.has(x.id) ? '<i class="andot" role="img" aria-label="New"></i>' : '';
  const soon = k => { const n = days(k); return n === 0 ? 'Today' : n > 0 && n < 7 && day(k).getDay() === 0 ? 'This Sunday' : ''; };
  const row = (l, sub) => `<a class="ssrow" href="${href(l.c, 'lessons', l.id)}"><span class="ssdt">${fmt(day(l.k), { month: 'short' })}<b>${day(l.k).getDate()}</b></span><span class="sst"><b>${esc(l.title)}</b><small>${esc(sub)}</small></span>${dot(l)}${CHEV}</a>`;
  const coming = c => d.les.filter(l => l.c === c && days(l.k) >= 0), past = c => d.les.filter(l => l.c === c && days(l.k) < 0 && !l.draft).reverse();
  const tnames = c => (d.t[c] || []).join(', ');

  function drawHome() {
    if (!d.cls.length) return card('<p>Your class is not ready yet.</p><p class="sub">Please ask your teacher.</p>');
    return d.cls.map(c => {
      const next = coming(c).find(l => !l.draft), kids = d.mine.filter(k => k.c === c).map(k => k.n);
      return `<div class="card sscl"><a class="ssin" href="${href(c)}"><span class="ssch"><b>${NAME[c]}</b><small>${AGES[c]}</small></span><small>${esc(teaches(c) ? 'You teach this class' + (kids.length ? '. ' + kids.join(' and ') + ' is in it' : '') : kids.join(' and '))}</small></a>${next ? row(next, soon(next.k) || long(next.k)) : `<a class="ssrow" href="${href(c)}"><span class="sst"><small>No coming lesson yet</small></span>${CHEV}</a>`}</div>`;
    }).join('');
  }
  function drawLessons() {
    const up = coming(W.c), old = past(W.c), t = teaches(W.c); let out = '';
    if (!up.length && !old.length && !(t && d.les.some(l => l.c === W.c))) return card(`<p>No lessons yet.</p><p class="sub">${t ? 'Tap Add lesson to post the first one.' : 'New lessons show here.'}</p>`);
    const late = t ? d.les.filter(l => l.c === W.c && l.draft && days(l.k) < 0) : []; // a draft whose Sunday is over
    if (t) {
      if (late.length) out += head('Drafts') + `<div class="card">${late.map(l => row(l, 'Draft. Only teachers see it')).join('')}</div>`;
      if (up.length) out += head('Coming lessons') + `<div class="card">${up.map(l => row(l, l.draft ? 'Draft. Only teachers see it' : l.by)).join('')}</div>`;
    } else if (up.length) {
      const l = up[0], pic = l.files.find(isPic);
      out += head(soon(l.k) || 'Next lesson') + `<div class="card"><a class="ssnext" href="${href(l.c, 'lessons', l.id)}">${pic ? `<span class="sscover wait">${photo(l, pic)}</span>` : ''}<span class="ssin"><b class="ssttl">${esc(l.title)}${dot(l)}</b><small>${esc([long(l.k), l.pas].filter(Boolean).join('. '))}</small></span>${l.act ? `<span class="ssrow">${PEN}<span class="sst"><b>Activity at home</b><small>${l.due ? 'Due ' + esc(long(l.due)) : esc(cut(l.act, 60))}</small></span><em>Open</em></span>` : ''}</a></div>`;
      if (up.length > 1) out += head('Coming lessons') + `<div class="card">${up.slice(1).map(x => row(x, x.pas || x.by)).join('')}</div>`;
    }
    if (old.length) out += head('Past lessons') + `<div class="card">${old.map(l => row(l, l.pas || l.by)).join('')}</div>`;
    return out;
  }
  function drawLesson() {
    const l = d.les.find(x => x.id === W.l); if (!l) return card('<p>This lesson is no longer here.</p>');
    const pics = l.files.filter(isPic), docs = l.files.filter(f => !isPic(f)), t = teaches(l.c);
    return `<article class="card">${pics[0] ? `<button type="button" class="sscover wait" data-ph="0" aria-label="Open photo 1${pics.length > 1 ? ' of ' + pics.length : ''}">${photo(l, pics[0])}</button>` : ''}
      <div class="ssin"><h2>${esc(l.title)}</h2><small>${l.draft ? 'Draft. ' : ''}${esc([long(l.k), l.pas].filter(Boolean).join('. '))}</small>
      ${l.verse ? `<blockquote>${esc(l.verse)}<small>Memory verse</small></blockquote>` : ''}${l.text ? `<div class="sstext">${links(l.text)}</div>` : ''}</div>
      ${pics.length > 1 ? `<div class="sspics">${pics.slice(1).map((f, i) => `<button type="button" class="wait" data-ph="${i + 1}" aria-label="Open photo ${i + 2} of ${pics.length}">${photo(l, f)}</button>`).join('')}</div>` : ''}
      ${l.yt ? `<div class="svvf pcvid ssvid"><button type="button" data-play aria-label="Play the video"><img src="https://i.ytimg.com/vi/${encodeURIComponent(l.yt)}/hqdefault.jpg" alt=""><span class="pcplay" aria-hidden="true"></span></button></div>` : ''}
      ${docs.map((f, i) => `<button type="button" class="ssrow" data-doc="${i}">${DOC}<span class="sst"><b>${esc(f.name.replace(/\.\w{2,5}$/, ''))}</b><small>${kind(f)}</small></span><em>Download</em></button>`).join('')}
      <div class="ssby">Posted by ${esc(l.by)}</div></article>
      ${l.act ? `<div class="card ssin"><h3>Activity at home</h3>${l.due ? `<small>Due ${esc(long(l.due))}</small>` : ''}<div class="sstext">${links(l.act)}</div></div>` : ''}
      ${t ? `<div class="ssed"><button class="linkb" type="button" data-edit>Change lesson</button><button class="linkb ghostwarn" type="button" data-del>Delete</button></div>` : ''}`;
  }
  function drawNews() {
    const l = d.news.filter(n => n.c === W.c), t = teaches(W.c);
    if (!l.length) return card(`<p>No class news yet.</p><p class="sub">${t ? 'Tap Write news to tell the parents something.' : 'News from the teachers shows here.'}</p>`);
    return l.map(n => `<article class="card ssin"><div class="pcby">${window.BHBC_AV ? BHBC_AV(n.by) : ''}<span><b>${esc(n.by)}</b><small>${esc(when(n.at))}</small></span></div><div class="sstext">${links(n.text)}</div>${t ? `<div class="ssed"><button class="linkb" type="button" data-nedit="${esc(n.id)}">Change</button><button class="linkb ghostwarn" type="button" data-ndel="${esc(n.id)}">Delete</button></div>` : ''}</article>`).join('');
  }
  const TONE = ['#8a2f3d', '#2f6f8a', '#3b7d3a', '#7a3b8a', '#8a6a1f', '#2f8a72'];
  const face = n => `<span class="ssav" style="background:${TONE[[...n].reduce((s, c) => s + c.charCodeAt(0), 0) % TONE.length]}" aria-hidden="true">${esc(n.slice(0, 2).toUpperCase())}</span>`;
  function drawKids() {
    const l = (d.kids || []).filter(k => k.c === W.c).sort((a, b) => a.n.localeCompare(b.n));
    if (!l.length) return card('<p>No children yet.</p><p class="sub">Tap Add child. Then the parents you choose can open this class.</p>');
    return head(plural(l.length, 'child', 'children'), AGES[W.c]) + `<div class="card">${l.map(k => `<button type="button" class="ssrow" data-kid="${esc(k.id)}">${face(k.n)}<span class="sst"><b>${esc(k.n)}</b><small>${esc(k.p.length ? (k.p.length > 1 ? 'Parents: ' : 'Parent: ') + k.p.join(', ') : 'No parent linked yet')}</small>${k.u ? '<small>Has own log-in</small>' : ''}</span><em>Change</em></button>`).join('')}</div><p class="sub ssnote">Only teachers see this list. Parents see only their own child’s class.</p>`;
  }

  $('scBody').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return; const l = d.les.find(x => x.id === W.l), s = b.dataset;
    if (s.kid) openKid(d.kids.find(k => k.id === s.kid));
    else if (s.nedit) openNews(d.news.find(n => n.id === s.nedit));
    else if (s.ndel) { const n = d.news.find(x => x.id === s.ndel); if (n) drop('news', n, 'ssn', cut(n.text, 40)); }
    else if (!l) return;
    else if (s.play !== undefined) b.parentElement.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${esc(l.yt)}?autoplay=1&playsinline=1" title="${esc(l.title)}" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
    else if (s.ph) { const p = l.files.filter(isPic); try { const u = await Promise.all(p.map(f => fileUrl(l.id, f))); PHOTOS.open(p.map((f, i) => ({ fid: f.fid, name: f.name, url: u[i] })), +s.ph, l.title); } catch (x) { toast('This photo could not be shown. Check your internet connection.'); } }
    else if (s.doc) {
      const f = l.files.filter(x => !isPic(x))[+s.doc], em = b.querySelector('em'); if (b.disabled) return; b.disabled = true; em.textContent = 'Getting it…';
      try { saveFile(f.name, await (await fetch(await fileUrl(l.id, f))).blob()); toast('Downloaded “' + f.name + '”.'); } catch (x) { toast(x.userMessage || 'The file could not be opened. Check your internet connection.'); }
      b.disabled = false; em.textContent = 'Download';
    }
    else if (s.edit !== undefined) openLesson(l);
    else if (s.del !== undefined) { const c = l.c; drop('les', l, 'ssl', l.title); location.hash = href(c, 'lessons'); }
  });
  function drop(list, x, t, title) {
    if (!BHBC.online) { toast('You need internet to delete this.'); return; }
    remove({ id: x.id, title, op: { t, del: x.id }, hide() { d[list] = d[list].filter(y => y.id !== x.id); keep(); show(); renderMe(); },
      back() { d[list] = [x].concat(d[list].filter(y => y.id !== x.id)); if (list === 'les') byDay(d.les); else d.news.sort((a, b) => b.at - a.at); keep(); show(); }, done: refresh });
  }

  async function send(op, btn, label, msg, before) {
    saving++;
    try {
      return await busy(btn, label, async () => {
        if (before && (await before()) === false) return false;
        const j = await BHBC.call('save', { ops: [op] }); if (!j.ok) throw Object.assign(new Error(j.error), { userMessage: String(j.error || '').replace(/^Error: /, '') });
        if (j.rejected) throw Object.assign(new Error('no'), { userMessage: 'Not saved. Only a teacher of this class can do this.' }); return true;
      }, msg);
    } finally { saving--; }
  }
  const put = (list, x) => { d[list] = [x].concat(d[list].filter(y => y.id !== x.id)); };

  /* ---------- a lesson ---------- */
  let F = null; // { id, c, was, files, stop }
  const nextSunday = c => { const t = today(); t.setDate(t.getDate() + (7 - t.getDay()) % 7); while (d.les.some(l => l.c === c && +day(l.k) === +t)) t.setDate(t.getDate() + 7); return t; };
  function openLesson(l) {
    const c = l ? l.c : W.c; F = { id: l ? l.id : newId(), c, was: l || null, live: !!l && !l.draft, files: l ? l.files.map(f => Object.assign({}, f)) : [] };
    $('slHead').textContent = (l ? 'Change lesson, ' : 'Add lesson, ') + NAME[c]; $('slTitle').value = l ? l.title : ''; $('slDay').value = iso(l ? day(l.k) : nextSunday(c)); $('slPas').value = l ? l.pas : ''; $('slVerse').value = l ? l.verse : ''; $('slText').value = l ? l.text : '';
    $('slYt').value = l && l.yt ? 'https://youtu.be/' + l.yt : ''; $('slAct').value = l ? l.act : ''; $('slDue').value = l && l.due ? iso(day(l.due)) : ''; $('slErr').textContent = '';
    $('slDraft').hidden = F.live; $('slSave').textContent = F.live ? 'Save' : 'Post to ' + NAME[c]; lock(false); dueBox(); ytTip(); drawFiles(); openModal('slModal', 'slCancel');
  }
  const lock = on => { $('slSave').disabled = $('slDraft').disabled = on; $('slIn').inert = on; };
  const dueBox = () => { $('slDueBox').hidden = !$('slAct').value.trim(); };
  const ytTip = () => { const v = $('slYt').value.trim(); $('slYtTip').textContent = !v ? '' : ytId(v) ? 'Video found.' : 'This is not a YouTube video link.'; };
  $('slAct').oninput = dueBox; $('slYt').oninput = ytTip; $('slIn').addEventListener('input', () => { $('slErr').textContent = ''; });
  function drawFiles() {
    $('slFiles').innerHTML = F.files.map((f, i) => `<div class="slf">${isPic(f) ? '<span class="slp"><img alt=""></span>' : DOC}<span><b>${esc(f.name)}</b><small>${kind(f)}${i === F.files.findIndex(isPic) ? ', shown on top of the lesson' : ''}</small></span><button type="button" class="linkb" data-i="${i}" aria-label="Remove ${esc(f.name)}">Remove</button></div>`).join('');
    [...$('slFiles').children].forEach((n, i) => { const f = F.files[i], im = n.querySelector('img'); if (!im) return; if (f.file) im.src = f.url || (f.url = URL.createObjectURL(f.file)); else fileUrl(F.id, f).then(u => { im.src = u; }).catch(() => {}); });
    $('slUpP').hidden = $('slUpF').hidden = F.files.length >= MAX;
  }
  const free = f => { if (f.url) { URL.revokeObjectURL(f.url); delete f.url; } };
  $('slFiles').onclick = e => { const b = e.target.closest('[data-i]'); if (b) { F.files.splice(+b.dataset.i, 1).forEach(free); drawFiles(); } };
  const pick = async e => {
    const got = [...e.target.files], form = F, say = []; e.target.value = ''; $('slErr').textContent = ''; lock(true);
    for (const f0 of got) {
      if (form.files.length >= MAX) { say.push('Up to ' + MAX + ' photos and files.'); break; }
      const f = /^image\//.test(f0.type) ? await smaller(f0) : f0;
      if (!/^(image\/|application\/(pdf|msword|vnd\.ms-(excel|powerpoint)|vnd\.openxmlformats))/.test(f.type || '')) { say.push(f0.name + ' can’t be added. Use a photo, PDF, Word, Excel or PowerPoint file.'); continue; }
      if (f.size > MAX_MB * 1048576) { say.push(f0.name + ' is over ' + MAX_MB + ' MB.'); continue; }
      form.files.push({ file: f, name: f.name, mime: f.type });
    }
    if (form !== F || $('slModal').hidden) return; lock(false); $('slErr').textContent = say.join(' '); drawFiles();
  };
  $('slPickP').addEventListener('change', pick); $('slPickF').addEventListener('change', pick);
  $('ssAddL').onclick = () => openLesson(null);
  $('slCancel').onclick = () => { if (F.sending) F.stop = true; closeModal('slModal'); };
  async function saveLesson(draft, btn) {
    const msg = $('slErr'), title = $('slTitle').value.trim(), dv = $('slDay').value, link = $('slYt').value.trim(), yt = ytId(link), act = $('slAct').value.trim(), form = F; msg.textContent = '';
    const no = (t, id) => { msg.textContent = t; $(id).focus(); };
    if (!title) return no('Give the lesson a title.', 'slTitle'); if (!dv) return no('Choose the Sunday.', 'slDay'); if (link && !yt) return no('Paste the YouTube link of the video, or leave it empty.', 'slYt');
    const k = v => v.split('-').map(Number).join('-'), p = { id: form.id, c: form.c, k: k(dv), title, pas: $('slPas').value.trim(), verse: $('slVerse').value.trim(), text: $('slText').value.trim(), yt, act, due: act && $('slDue').value ? k($('slDue').value) : '', draft };
    const other = btn === $('slSave') ? $('slDraft') : $('slSave'); form.sending = true; other.disabled = true; $('slIn').inert = true;
    const ok = await send({ t: 'ssl', put: p }, btn, draft || form.live ? 'Saving…' : 'Posting…', msg, async () => { if ((await uploadAll(form.files, 'ssfile', btn, form)) === false) return false; p.files = form.files.map(f => ({ fid: f.fid, name: f.name, mime: f.mime })); });
    form.sending = false; if (form === F) { other.disabled = false; $('slIn').inert = false; }
    if (!ok) { if (form.stop) toast('Stopped. The lesson was not ' + (draft || form.live ? 'saved.' : 'posted.')); return; }
    form.files.forEach(free); if (form === F && !form.stop) closeModal('slModal');
    put('les', Object.assign({}, p, { by: form.was ? form.was.by : me(), at: form.live ? form.was.at : Date.now(), draft: draft && !form.live })); byDay(d.les); keep(); show();
    toast(draft ? 'Draft saved. Only teachers see it.' : form.live ? 'Lesson saved.' : 'Lesson posted to ' + NAME[p.c] + '.'); refresh();
  }
  $('slSave').onclick = e => saveLesson(false, e.currentTarget); $('slDraft').onclick = e => saveLesson(true, e.currentTarget);

  /* ---------- class news ---------- */
  let N = null;
  function openNews(n) { N = { id: n ? n.id : newId(), c: n ? n.c : W.c, was: n || null }; $('snHead').textContent = (n ? 'Change news, ' : 'Write news, ') + NAME[N.c]; $('snText').value = n ? n.text : ''; $('snErr').textContent = ''; $('snSave').textContent = n ? 'Save' : 'Post to ' + NAME[N.c]; openModal('snModal', 'snText'); }
  $('ssAddN').onclick = () => openNews(null); $('snCancel').onclick = () => closeModal('snModal');
  $('snSave').onclick = async e => {
    const text = $('snText').value.trim(), n = N; $('snErr').textContent = ''; if (!text) { $('snErr').textContent = 'Write something first.'; $('snText').focus(); return; }
    if (!(await send({ t: 'ssn', put: { id: n.id, c: n.c, text } }, e.currentTarget, n.was ? 'Saving…' : 'Posting…', $('snErr')))) return;
    put('news', { id: n.id, c: n.c, text, by: n.was ? n.was.by : me(), at: n.was ? n.was.at : Date.now() }); d.news.sort((a, b) => b.at - a.at); keep(); show();
    if (n === N) closeModal('snModal'); toast(n.was ? 'News saved.' : 'News posted to ' + NAME[n.c] + '.'); refresh();
  };

  /* ---------- a child ---------- */
  let K = null;
  function openKid(k) {
    K = { id: k ? k.id : newId(), was: k || null, c: k ? k.c : W.c, p: new Set(k ? k.p : []) };
    $('skHead').textContent = k ? 'Change ' + k.n : 'Add a child'; $('skName').value = k ? k.n : ''; $('skSearch').value = ''; $('skErr').textContent = ''; $('skDel').hidden = !k;
    const people = (d.people || []).slice().sort((a, b) => (K.p.has(b) - K.p.has(a)) || byName(a, b));
    $('skPeople').innerHTML = people.map(n => `<label><input type="checkbox" value="${esc(n)}"${K.p.has(n) ? ' checked' : ''}><span>${esc(n)}</span></label>`).join('');
    const st = (d.studs || []).concat(k && k.u ? [k.u] : []); $('skUser').innerHTML = '<option value="">No own log-in</option>' + st.map(n => `<option${k && k.u === n ? ' selected' : ''}>${esc(n)}</option>`).join(''); K.st = st.length;
    drawKid(); openModal('skModal', k ? 'skCancel' : 'skName');
  }
  function drawKid() {
    ['kids', 'juniors'].forEach(c => { const b = $(c === 'kids' ? 'skKids' : 'skJuniors'); b.setAttribute('aria-pressed', String(K.c === c)); b.disabled = !K.was && !teaches(c); }); $('skAge').textContent = AGES[K.c];
    $('skUserBox').hidden = K.c !== 'juniors'; $('skUser').hidden = !K.st; $('skUserTip').textContent = K.st ? 'The child opens only the Juniors class with it.' : 'To give this child a log-in, a Super User first adds a “Junior student” on the Admin tab.';
    $('skCount').textContent = 'Parents' + (K.p.size ? ' (' + K.p.size + ' chosen)' : '');
  }
  $('skKids').onclick = () => { K.c = 'kids'; drawKid(); }; $('skJuniors').onclick = () => { K.c = 'juniors'; drawKid(); };
  $('skPeople').onchange = e => { if (e.target.checked) K.p.add(e.target.value); else K.p.delete(e.target.value); drawKid(); };
  $('skSearch').oninput = e => { const q = e.target.value.trim().toLowerCase(); [...$('skPeople').children].forEach(l => { l.hidden = !l.textContent.toLowerCase().includes(q); }); };
  $('ssAddC').onclick = () => openKid(null); $('skCancel').onclick = () => closeModal('skModal');
  $('skSave').onclick = async e => {
    const n = $('skName').value.trim().replace(/\s+/g, ' '), k = K, x = { id: k.id, n, c: k.c, p: [...k.p], u: k.c === 'juniors' ? $('skUser').value : '' }; $('skErr').textContent = '';
    if (!n) { $('skErr').textContent = 'Type the child’s first name.'; $('skName').focus(); return; } if (x.p.length > 6) { $('skErr').textContent = 'Choose up to 6 people.'; return; }
    if (!(await send({ t: 'ssc', put: x }, e.currentTarget, 'Saving…', $('skErr')))) return;
    d.kids = d.kids || []; d.studs = (d.studs || []).concat(k.was && k.was.u ? [k.was.u] : []).filter(s => s !== x.u); put('kids', x); if (!teaches(x.c)) d.kids = d.kids.filter(y => y.id !== x.id);
    keep(); show(); if (k === K) closeModal('skModal'); toast(k.was ? n + ' saved.' : n + ' added to ' + NAME[x.c] + '.'); refresh();
  };
  $('skDel').onclick = async e => {
    const k = K.was; if (!k || !confirm('Remove ' + k.n + ' from ' + NAME[k.c] + '? The parents won’t see this class any more, unless they have another child in it.')) return;
    if (!(await send({ t: 'ssc', del: k.id }, e.currentTarget, 'Removing…', $('skErr')))) return;
    d.kids = d.kids.filter(y => y.id !== k.id); keep(); show(); closeModal('skModal'); toast('Removed ' + k.n + '.'); refresh();
  };

  renderMe(); if (typeof window.applyAccess === 'function') applyAccess(); // the page shows up in the tabs once this file knows the classes
  show();
})();
