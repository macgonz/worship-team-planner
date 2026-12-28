/* Hopefuls tab: Children's Sunday School. Two classes, Kids and Juniors, each with news, lessons and (teachers only) the children.
   Teachers come from the Kids and Juniors lists; parents and the children of the Juniors with an own log-in see only their own class. The script decides what each
   person gets and checks every change. Files are private: they come through the script ('ssget') and are kept on this phone.
   Work: a parent or Junior hands in a photo, a video clip or an answer ('ssw'), a teacher gives stars and a note ('ssg') or reminds the others ('ssr').
   Address: #sschool?c=kids&t=news|lessons|children&l=<lesson id>&w=1 (w: check the work of that lesson) */
'use strict';
(function () {
  const SKEY = 'bhbc-ss', FILES = 'bhbc-ss', MAX = 10, MAX_MB = 10, CLIP_MB = 60, PIECE = 6 * 1048576; // a video clip goes up and comes back in pieces
  const NAME = { kids: 'Kids', juniors: 'Juniors' }, AGES = { kids: 'Ages 4 to 7', juniors: 'Ages 8 to 12' };
  const { when, low, text: links, smaller, to64, remove, gone } = BHBC_POST;
  const me = () => (BHBC.me && BHBC.me.name) || '';
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const today = () => { const t = new Date(); t.setHours(0, 0, 0, 0); return t; };
  const day = k => { const p = String(k).split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); };
  const days = k => Math.round((day(k) - today()) / 864e5);
  const iso = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  const long = k => fmt(day(k), { weekday: 'long', month: 'long', day: 'numeric' });
  const plural = (n, a, b) => n + ' ' + (n === 1 ? a : b || a + 's');
  const ytId = u => { const m = String(u || '').trim().match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})(?![\w-])/); return m ? m[1] : ''; };
  const isPic = f => /^image\//.test(f.mime), isClip = f => /^video\//.test(f.mime), mb = n => Math.max(1, Math.round(n / 1048576)) + ' MB';
  const kind = f => isPic(f) ? 'Photo' : /pdf/.test(f.mime) ? 'PDF' : /word/.test(f.mime) ? 'Word file' : /excel|sheet/.test(f.mime) ? 'Excel file' : /powerpoint|presentation/.test(f.mime) ? 'PowerPoint file' : 'File';
  const svg = p => `<svg class="ssi" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const CHEV = svg('<path d="M9 6l6 6-6 6"/>'), DOC = svg('<path d="M14 3H6v18h12V7zM14 3v4h4M9 13h6M9 17h6"/>'), PLAY = svg('<rect x="3" y="5" width="18" height="14" rx="1.500"/><path d="M10 9l5 3-5 3z"/>'), PEN = svg('<path d="M4 20h4L19 9l-4-4L4 16zM13.500 6.500l4 4"/>');
  const EMPTY = { cls: [], teach: [], t: {}, mine: [], les: [], news: [], work: [], rem: [], sc: {} };

  let d = EMPTY, seen = new Set(), Q = [], sending = false, tries = 0, again = 0, missed = false; // Q: changes on their way to the spreadsheet, [{ op, was }]
  const c0 = load(SKEY);
  if (c0 && c0.me === me() && c0.d && Array.isArray(c0.d.les)) { d = Object.assign({}, EMPTY, c0.d); seen = new Set(c0.seen || []); Q = Array.isArray(c0.q) ? c0.q : []; }
  const keep = () => store(SKEY, { me: me(), d, seen: [...seen], q: Q });
  const refresh = () => { if (typeof window.pull === 'function') window.pull(); };
  const teaches = c => d.teach.includes(c);
  const byDay = l => l.sort((a, b) => day(a.k) - day(b.k));
  window.SUNDAY = {
    // the page is there for teachers, for parents of a child in a class, and for the Junior students
    get on() { return !!me() && (d.cls.length > 0 || (!!d.old && BHBC.me.access === 'super') || BHBC.me.access === 'student'); }
  };

  document.addEventListener('bhbcdata', e => {
    const x = e.detail || {}; if (!x.me) return;
    if (Q.length) { missed = true; pump(); return; } // what was just changed here is newer
    d = x.ss ? Object.assign({}, EMPTY, x.ss) : Object.assign({ old: x.ss === undefined }, EMPTY);
    d.les = d.les.filter(l => !gone.has(l.id)); d.news = d.news.filter(n => !gone.has(n.id)); keep(); show(); renderMe();
  });

  /* ---------- the teachers: from the Kids and Juniors lists; who teaches when comes from Schedules, Teaching ---------- */
  // "Teacher Melcah"; a title in front (Sis., Bro.) makes way. Someone who is not a teacher keeps the plain name.
  const tn = n => ['kids', 'juniors'].some(c => (d.t[c] || []).includes(n) || Object.values((d.sc || {})[c] || {}).some(l => l.includes(n))) ? 'Teacher ' + bareName(n).replace(/^teacher\s+/i, '') : n;
  const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  // the schedule on this phone is the newest, for those who have all of it
  function turn(c, k) {
    const all = BHBC.me && !/^(user|student)$/.test(BHBC.me.access) && window.BHBC_SUN && BHBC_SUN.day(k);
    return (all ? all[c] || [] : ((d.sc || {})[c] || {})[k] || []).filter(Boolean);
  }
  const who = l => { const t = turn(l.c, l.k); return t.length ? list(t.map(tn)) : tn(l.by); };
  const whoYou = (c, k) => { const t = turn(c, k); return list(t.map(tn)) + (t.includes(me()) ? ' (you)' : ''); };
  // coming Sundays with a teacher but no lesson yet, five weeks ahead
  function open5(c) {
    const out = [], t = today(); t.setDate(t.getDate() + (7 - t.getDay()) % 7);
    for (let i = 0; i < 5; i++, t.setDate(t.getDate() + 7)) { const k = t.getFullYear() + '-' + (t.getMonth() + 1) + '-' + t.getDate(); if (turn(c, k).length && !d.les.some(l => l.c === c && l.k === k)) out.push({ c, k, none: true }); }
    return out;
  }

  /* ---------- files: private, so they are fetched through the script and kept on this phone ---------- */
  const mem = new Map(); // fid -> promise of a blob address
  function fileUrl(id, f, work) {
    if (mem.has(f.fid)) return mem.get(f.fid);
    const go = (async () => {
      const at = '/ss-file/' + encodeURIComponent(f.fid); let c = null, hit = null;
      try { c = await caches.open(FILES); hit = await c.match(at); } catch (e) { /* no storage: only in memory */ }
      if (hit) return URL.createObjectURL(await hit.blob());
      const j = await BHBC.call('ssget', work ? { w: id, fid: f.fid } : { id, fid: f.fid }); if (!j.ok) throw Object.assign(new Error(j.error), { userMessage: j.error });
      const bin = atob(j.data), b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
      const blob = new Blob([b], { type: j.mime || f.mime });
      if (c && me()) c.put(at, new Response(blob, { headers: { 'Content-Type': blob.type } })).catch(() => {});
      return URL.createObjectURL(blob);
    })();
    mem.set(f.fid, go); go.catch(() => mem.delete(f.fid)); return go;
  }
  // A video clip: its pieces, two at a time, put together again. Only fetched when someone taps play, and not stored on the phone.
  function clipUrl(id, f, tell) {
    if (mem.has(f.fid)) return mem.get(f.fid);
    const go = (async () => {
      const ids = [f.fid, ...(f.more || [])], got = []; let next = 0, done = 0;
      const run = async () => { while (next < ids.length) {
        const i = next++, j = await BHBC.call('ssget', { w: id, fid: ids[i] }); if (!j.ok) throw Object.assign(new Error(j.error), { userMessage: j.error });
        const bin = atob(j.data), b = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) b[k] = bin.charCodeAt(k); got[i] = b; tell(Math.round(++done / ids.length * 100));
      } };
      await Promise.all([run(), run()]); return URL.createObjectURL(clipBlob(got, f.mime));
    })();
    mem.set(f.fid, go); go.catch(() => mem.delete(f.fid)); return go;
  }
  const clipBlob = (parts, mime) => new Blob(parts, { type: /quicktime/.test(mime) ? 'video/mp4' : mime }); // an iPhone's .mov plays elsewhere under this name
  const clipTile = (w, f) => `<button type="button" class="ssclip" data-clip="${esc(w.id)}" aria-label="Play the video clip of ${esc(w.n)}">${PLAY}<span>${f.size ? 'Play video clip, ' + mb(f.size) : 'Play video clip'}</span></button>`;
  // the button turns into the video, right where it is
  async function playClip(b, w) {
    const f = w && w.files.find(isClip), t = b.querySelector('span'); if (!f || b.disabled) return; const was = t.textContent; b.disabled = true; t.textContent = 'Getting the video…';
    try {
      const u = await clipUrl(w.id, f, p => { t.textContent = 'Getting the video, ' + p + '%'; }); if (!b.isConnected) return;
      const v = document.createElement('video'); v.className = 'ssfilm'; v.controls = true; v.playsInline = true; v.setAttribute('aria-label', 'Video clip of ' + w.n);
      v.onerror = () => { const a = document.createElement('button'); a.type = 'button'; a.className = 'ssclip'; a.innerHTML = PLAY + '<span>This phone can’t play this clip. Tap to save it.</span>'; a.onclick = async e => { e.stopPropagation(); saveFile(f.name || 'Video clip.mp4', await (await fetch(u)).blob()); }; v.replaceWith(a); };
      v.src = u; b.replaceWith(v); v.play().catch(() => {}); // some phones want one more tap
    } catch (x) { b.disabled = false; t.textContent = was; toast(x.userMessage || 'The video could not be shown. Check your internet connection.'); }
  }
  // the photos on the page fill in as they arrive
  function fill(box) {
    box.querySelectorAll('img[data-fid]:not([src])').forEach(im => {
      fileUrl(im.dataset.les, { fid: im.dataset.fid, mime: 'image/jpeg' }, im.dataset.w).then(u => { im.src = u; im.parentElement.classList.remove('wait'); }).catch(() => { const p = im.parentElement; p.classList.remove('wait'); p.classList.add('bad'); p.textContent = 'This photo could not be shown.'; });
    });
  }
  const photo = (l, f, alt, w) => `<img${w ? ' data-w="1"' : ''} data-fid="${esc(f.fid)}" data-les="${esc(l.id)}" alt="${esc(alt || '')}">`;

  /* ---------- Me tab ---------- */
  const news = () => d.les.concat(d.news).filter(x => x.fresh && !seen.has(x.id)).sort((a, b) => !!a.k - !!b.k || (a.k ? day(a.k) - day(b.k) : b.at - a.at)); // news, then the lessons by date
  const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.500l2.900 6.100 6.600.900-4.800 4.600 1.200 6.600L12 17.500l-5.900 3.200 1.200-6.600L2.500 9.500l6.600-.900z"/></svg>';
  const starsOf = n => n ? `<span class="ssst" role="img" aria-label="${plural(n, 'star')}">${STAR.repeat(n)}</span>` : '';
  const work = (l, k) => d.work.find(w => w.l === l.id && w.k === k.id), mineIn = l => d.mine.filter(k => k.c === l.c && k.id), kidsIn = c => (d.kids || []).filter(k => k.c === c).sort((a, b) => a.n.localeCompare(b.n));
  const toCheck = l => d.work.filter(w => w.l === l.id && !w.cat), short = k => fmt(day(k), { weekday: 'short', month: 'short', day: 'numeric' });
  // stars and notes for one's own child, reminders, and (for the teachers of a class) work to check
  // all: the read ones too, for "Earlier"
  function extra(all) {
    const L = id => d.les.find(l => l.id === id), my = d.work.filter(w => w.cat && d.mine.some(k => k.id === w.k) && L(w.l) && w.cat > Date.now() - 14 * 864e5);
    return my.map(w => ({ id: 'w' + w.cat, at: w.cat, fresh: !!w.fresh, l: L(w.l), eye: 'Checked by ' + tn(w.by), title: w.n + (w.stars ? ' got ' + plural(w.stars, 'star') : ' got a note'), sub: L(w.l).title }))
      .concat(d.rem.filter(x => L(x.l) && mineIn(L(x.l)).some(k => !work(L(x.l), k))).map(x => ({ id: x.id, at: remAt(x.id), fresh: true, l: L(x.l), eye: 'Reminder', title: 'Activity for ' + L(x.l).title, sub: list(mineIn(L(x.l)).filter(k => !work(L(x.l), k)).map(k => k.n)) + (L(x.l).due ? ', due ' + short(L(x.l).due) : '') })))
      .concat(d.les.filter(l => (d.t[l.c] || []).includes(me()) && toCheck(l).length).map(l => { const at = Math.max(...toCheck(l).map(w => w.at)), id = 'q' + l.id + '.' + at; return { id, at, fresh: !d.chk || d.chk.includes(id), l, w: 1, eye: 'Work to check, ' + NAME[l.c], title: l.title, sub: plural(toCheck(l).length, 'child', 'children') + ' to check' }; }))
      .map(x => Object.assign(x, { fresh: x.fresh && !seen.has(x.id) })).filter(x => all || x.fresh);
  }
  const remAt = id => { const s = id.slice(id.lastIndexOf('.') + 1); return /^\d{6,}$/.test(s) ? +s : day(s).getTime() - 7 * 36e5; };
  // a new lesson is listed for the teacher of that Sunday only
  function renderMe() {
    const go = o => () => { const x = o.x || o.l; if (o.id) markSeen([o.id]); location.hash = o.x && !x.k ? href(x.c, 'news') : href(x.c, 'lessons', x.id, o.w); };
    const old = Date.now() - 14 * 864e5, rows = !me() ? [] : extra(1).concat(d.les.filter(x => !x.draft && x.by !== me() && (x.at > old || x.fresh) && turn(x.c, x.k).includes(me())).concat(d.news.filter(x => x.by !== me() && x.at > old)).map(x => ({ id: x.id, x, at: x.at, fresh: x.fresh && !seen.has(x.id), eye: x.k ? 'New lesson for you to teach, ' + NAME[x.c] : 'News from ' + NAME[x.c], title: x.k ? x.title : cut(x.text, 90), sub: x.k ? long(x.k) : tn(x.by) })));
    BHBC_NOTE.set('ss', rows.map(o => ({ id: o.id, at: o.at, fresh: o.fresh, t: o.eye, s: [o.title, o.sub, when(o.at)], act: o.w ? 'Check' : '', go: go(o) })), read);
  }
  const cut = (s, n) => { s = String(s).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s; };
  const read = ids => { ids.forEach(id => seen.add(id)); keep(); renderMe(); };
  function markSeen(ids) {
    ids = ids.filter(id => news().some(x => x.id === id) || extra().some(x => x.id === id)); if (!ids.length || !BHBC.online || !me()) return;
    read(ids);
    BHBC.call('save', { ops: [{ t: 'annseen', ids }] }).catch(() => {});
  }

  /* ---------- the page ---------- */
  const href = (c, t, l, w) => '#sschool' + (c ? '?c=' + c + (t ? '&t=' + t : '') + (l ? '&l=' + encodeURIComponent(l) + (w ? '&w=1' : '') : '') : '');
  function where() {
    const q = new URLSearchParams(location.hash.startsWith('#sschool') ? location.hash.split('?')[1] || '' : ''); let c = q.get('c'), t = q.get('t');
    if (!d.cls.includes(c)) c = d.cls.length === 1 ? d.cls[0] : ''; // with one class there is nothing to choose
    if (!['news', 'lessons'].includes(t) && !(t === 'children' && teaches(c))) t = 'lessons';
    return { c, t, l: c && t === 'lessons' ? q.get('l') || '' : '', w: teaches(c) && q.get('w') ? 1 : 0 };
  }
  let W = { c: '', t: 'lessons', l: '' }, last = '', listY = 0;
  function show() {
    const on = document.body.dataset.view === 'sschool'; if (!on) { if (last) $('scBody').innerHTML = ''; last = ''; return; }
    const was = W; W = where(); const at = [W.c, W.t, W.l, W.l && W.w].join('|'), moved = at !== last;
    if (moved && W.l && !was.l) listY = scrollY;
    $('ssAddL').hidden = !(W.c && W.t === 'lessons' && !W.l && teaches(W.c)); $('ssAddN').hidden = !(W.c && W.t === 'news' && teaches(W.c)); $('ssAddC').hidden = !(W.c && W.t === 'children' && teaches(W.c));
    const tt = $('secTitle').querySelector('b'); if (tt && W.c) tt.textContent = NAME[W.c];
    $('ssTabs').hidden = !W.c || !!W.l;
    $('ssTabs').innerHTML = !W.c ? '' : [['news', 'News'], ['lessons', 'Lessons']].concat(teaches(W.c) ? [['children', 'Children']] : []).map(x => `<button type="button" data-t="${x[0]}" aria-pressed="${x[0] === W.t}">${x[1]}</button>`).join('');
    $('ssOnly').hidden = !d.only || !!W.l;
    const many = d.cls.length > 1; $('ssBack').hidden = !(W.l || (W.c && many)); $('ssBack').textContent = W.l && W.w ? ((d.les.find(x => x.id === W.l) || {}).title || 'The lesson') : W.l ? 'All lessons' : 'All classes';
    const html = d.old ? oldScript('Children’s Sunday School is') : !W.c ? drawHome() : W.l ? (W.w ? drawCheck() : drawLesson()) : W.t === 'news' ? drawNews() : W.t === 'children' ? drawKids() : drawLessons();
    // new data that changes nothing leaves the page alone, so a video that is playing goes on
    if (moved || $('scBody').html !== html) { $('scBody').innerHTML = html; $('scBody').html = html; fill($('scBody')); }
    if (moved && last) scrollTo(0, was.l && !W.l && W.t === 'lessons' ? listY : 0);
    last = at;
    if (W.l && !W.w) markSeen([W.l].concat(extra().filter(x => x.id && x.l.id === W.l).map(x => x.id))); else if (W.c && W.t === 'news') markSeen(d.news.filter(n => n.c === W.c).map(n => n.id));
  }
  document.addEventListener('viewchange', show);
  let view = ''; // the script may have been updated since
  document.addEventListener('viewchange', e => { const w = view; view = e.detail; if (view !== w && view === 'sschool' && d.old && BHBC.online && me()) refresh(); });
  $('ssSet').onclick = () => $('openSettings').click(); // Junior students have no other page to reach Settings from
  $('ssTabs').onclick = e => { const b = e.target.closest('[data-t]'); if (b) location.hash = href(W.c, b.dataset.t); };
  $('ssBack').onclick = () => { location.hash = W.l && W.w ? href(W.c, 'lessons', W.l) : W.l ? href(W.c, 'lessons') : href(); };

  const card = s => `<div class="card pad mnempty">${s}</div>`, head = (t, r) => `<div class="sshd"><h3>${t}</h3>${r ? `<span>${r}</span>` : ''}</div>`;
  const dot = x => x.fresh && !seen.has(x.id) ? '<i class="andot" role="img" aria-label="New"></i>' : '';
  const soon = k => { const n = days(k); return n === 0 ? 'Today' : n > 0 && n < 7 && day(k).getDay() === 0 ? 'This Sunday' : ''; };
  // parents and Juniors: is it handed in?
  const OK = '<svg class="ssok" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg>';
  function sign(l) { const m = teaches(l.c) || !l.hand || l.draft ? [] : mineIn(l); return !m.length ? '' : m.every(k => work(l, k)) ? `<span class="ssdone">${OK}Done</span>` : days(l.due || l.k) < 0 ? '<span class="ssno">Not yet</span>' : ''; }
  const count = l => { const k = kidsIn(l.c), n = k.filter(x => work(l, x)).length; return n + ' of ' + k.length + ' handed in'; };
  // what is still to do at home, for two weeks after it was due
  const todo = c => d.les.filter(l => l.hand && !l.draft && (!c || l.c === c) && days(l.due || l.k) >= -14).map(l => ({ l, ks: mineIn(l).filter(k => !work(l, k)) })).filter(x => x.ks.length);
  const todoCard = t => !t.length ? '' : head('To do at home') + `<div class="card">${t.map(({ l, ks }) => `<a class="ssrow" href="${href(l.c, 'lessons', l.id)}">${face(ks[0].n)}<span class="sst"><b>${esc(l.title)}</b><small>${esc(list(ks.map(k => k.n)))}, ${NAME[l.c]}</small><small>${days(l.due || l.k) < 0 ? 'It was due ' : 'Due '}${esc(short(l.due || l.k))}</small></span><em>Open</em></a>`).join('')}</div>`;
  const waits = id => Q.some(q => q.op.put && q.op.put.id === id);
  const row = (l, sub) => (sub = waits(l.id) ? 'Saving…' : sub, `<a class="ssrow" href="${href(l.c, 'lessons', l.id)}"><span class="ssdt">${fmt(day(l.k), { month: 'short' })}<b>${day(l.k).getDate()}</b></span><span class="sst"><b>${esc(l.title)}</b><small>${esc(sub)}</small></span>${dot(l)}${sign(l) || CHEV}</a>`);
  const coming = c => d.les.filter(l => l.c === c && days(l.k) >= 0), past = c => d.les.filter(l => l.c === c && days(l.k) < 0 && !l.draft).reverse();
  const free1 = x => `<button type="button" class="ssrow" data-newl="${x.k}"><span class="ssdt">${fmt(day(x.k), { month: 'short' })}<b>${day(x.k).getDate()}</b></span><span class="sst"><b>No lesson yet</b><small>${esc(whoYou(x.c, x.k))}</small></span><em>Add</em></button>`;

  const cols = (a, b) => a && b ? `<div class="ss2"><div>${a}</div><div>${b}</div></div>` : a + b; // beside each other on wide screens

  function drawHome() {
    if (!d.cls.length) return card('<p>Your class is not ready yet.</p><p class="sub">Please ask your teacher.</p>');
    return todoCard(todo()) + '<div class="ssgrid">' + d.cls.map(c => {
      const next = coming(c).find(l => !l.draft), kids = d.mine.filter(k => k.c === c).map(k => k.n);
      return `<div class="card sscl"><a class="ssin" href="${href(c)}"><span class="ssch"><b>${NAME[c]}</b><small>${AGES[c]}</small></span><small>${esc(teaches(c) ? 'You teach this class' + (kids.length ? '. ' + kids.join(' and ') + ' is in it' : '') : kids.join(' and '))}</small></a>${next ? row(next, (soon(next.k) || long(next.k)) + '. ' + who(next)) : `<a class="ssrow" href="${href(c)}"><span class="sst"><small>No coming lesson yet</small></span>${CHEV}</a>`}</div>`;
    }).join('') + '</div>';
  }
  function drawLessons() {
    const up = coming(W.c), old = past(W.c), t = teaches(W.c), none = t ? open5(W.c) : []; let out = '';
    if (!none.length && !up.length && !old.length && !(t && d.les.some(l => l.c === W.c))) return card(`<p>No lessons yet.</p><p class="sub">${t ? 'Tap Add lesson to post the first one.' : 'New lessons show here.'}</p>`);
    const late = t ? d.les.filter(l => l.c === W.c && l.draft && days(l.k) < 0) : []; // a draft whose Sunday is over
    if (t) {
      const ck = d.les.filter(l => l.c === W.c && toCheck(l).length);
      if (ck.length) out += head('To check') + `<div class="card">${ck.map(l => `<a class="ssrow" href="${href(l.c, 'lessons', l.id, 1)}">${PEN}<span class="sst"><b>${esc(l.title)}</b><small>${count(l)}. ${toCheck(l).length} to check</small></span><em>Check</em></a>`).join('')}</div>`;
      if (late.length) out += head('Drafts') + `<div class="card">${late.map(l => row(l, 'Draft. Only teachers see it')).join('')}</div>`;
      if (up.length || none.length) out += head('Coming lessons') + `<div class="card">${byDay(up.concat(none)).map(l => l.none ? free1(l) : row(l, (whoYou(l.c, l.k) || tn(l.by)) + (l.draft ? '. Draft' : ''))).join('')}</div>`;
    } else if (up.length) {
      const l = up[0], pic = l.files.find(isPic);
      out += head(soon(l.k) || 'Next lesson') + `<div class="card"><a class="ssnext" href="${href(l.c, 'lessons', l.id)}">${pic ? `<span class="sscover wait">${photo(l, pic)}</span>` : ''}<span class="ssin"><b class="ssttl">${esc(l.title)}${dot(l)}</b><small>${esc([long(l.k), l.pas].filter(Boolean).join('. '))}</small><small>${esc(who(l))}</small></span>${l.act ? `<span class="ssrow">${PEN}<span class="sst"><b>Activity at home</b><small>${l.due ? 'Due ' + esc(long(l.due)) : esc(cut(l.act, 60))}</small></span>${sign(l) || '<em>Open</em>'}</span>` : ''}</a></div>`;
      if (up.length > 1) out += head('Coming lessons') + `<div class="card">${up.slice(1).map(x => row(x, [x.pas, who(x)].filter(Boolean).join('. '))).join('')}</div>`;
    }
    if (!t) out += todoCard(todo(W.c).filter(x => x.l !== up[0]));
    return cols(out, !old.length ? '' : head('Past lessons') + `<div class="card">${old.map(l => row(l, t && l.hand ? count(l) : [l.pas, who(l)].filter(Boolean).join('. '))).join('')}</div>`);
  }
  function drawLesson() {
    const l = d.les.find(x => x.id === W.l); if (!l) return card('<p>This lesson is no longer here.</p>');
    const pics = l.files.filter(isPic), docs = l.files.filter(f => !isPic(f)), t = teaches(l.c);
    const post = `<article class="card">${pics[0] ? `<button type="button" class="sscover wait" data-ph="0" aria-label="Open photo 1${pics.length > 1 ? ' of ' + pics.length : ''}">${photo(l, pics[0])}</button>` : ''}
      <div class="ssin"><h2>${esc(l.title)}</h2><small>${l.draft ? 'Draft. ' : ''}${esc([long(l.k), l.pas].filter(Boolean).join('. '))}</small><small>${esc(who(l))}</small>
      ${l.verse ? `<blockquote>${esc(l.verse)}<small>Memory verse</small></blockquote>` : ''}${l.text ? `<div class="sstext">${links(l.text)}</div>` : ''}</div>
      ${pics.length > 1 ? `<div class="sspics">${pics.slice(1).map((f, i) => `<button type="button" class="wait" data-ph="${i + 1}" aria-label="Open photo ${i + 2} of ${pics.length}">${photo(l, f)}</button>`).join('')}</div>` : ''}
      ${l.yt ? `<div class="svvf pcvid ssvid"><button type="button" data-play aria-label="Play the video"><img src="https://i.ytimg.com/vi/${encodeURIComponent(l.yt)}/hqdefault.jpg" alt=""><span class="pcplay" aria-hidden="true"></span></button></div>` : ''}
      ${docs.map((f, i) => `<button type="button" class="ssrow" data-doc="${i}">${DOC}<span class="sst"><b>${esc(f.name.replace(/\.\w{2,5}$/, ''))}</b><small>${kind(f)}</small></span><em>Download</em></button>`).join('')}
      <div class="ssby">Posted by ${esc(tn(l.by))}</div></article>`;
    const home = `${l.act ? `<div class="card"><div class="ssin"><h3>Activity at home</h3>${l.due ? `<small>Due ${esc(long(l.due))}</small>` : ''}<div class="sstext">${links(l.act)}</div>${l.hand && !l.draft ? mineIn(l).filter(k => !work(l, k)).map(k => `<button type="button" class="dark sshand" data-hand="${esc(k.id)}">${l.hand === 'w' ? 'Write the answer' : l.hand === 'v' ? 'Hand in a video clip' : 'Hand in a photo'}${mineIn(l).length > 1 ? ', ' + esc(k.n) : ''}</button>`).join('') : ''}</div>
        ${t && !l.draft && (l.hand || d.work.some(w => w.l === l.id)) ? `<a class="ssrow" href="${href(l.c, 'lessons', l.id, 1)}">${PEN}<span class="sst"><b>Handed in</b><small>${count(l)}${toCheck(l).length ? '. ' + toCheck(l).length + ' to check' : ''}</small></span><em>${toCheck(l).length ? 'Check' : 'Open'}</em></a>` : ''}</div>` : ''}
      ${mineIn(l).map(k => work(l, k)).filter(Boolean).map(w => drawWork(l, w)).join('')}`.trim(), ed = `${t ? `<div class="ssed"><button class="linkb" type="button" data-edit>Change lesson</button><button class="linkb ghostwarn" type="button" data-del>Delete</button></div>` : ''}`;
    return home ? cols(post, home + ed) : post + ed;
  }
  const pics = w => w.files.some(isClip) ? clipTile(w, w.files.find(isClip)) : w.files.map((f, i) => `<button type="button" class="wait" data-wp="${i}" data-wk="${esc(w.id)}" aria-label="Open photo ${i + 1} of ${w.files.length}">${photo({ id: w.id }, f, '', true)}</button>`).join('');
  // one's own child's work: what was handed in, then the stars and the note
  function drawWork(l, w) {
    return `<div class="card ssmy"><div class="ssin"><div class="ssch"><b>${esc(w.n)}</b>${waits(w.id) ? '<small>Saving…</small>' : `<span class="ssdone">${OK}Handed in</span>`}</div><small>${w.paper ? 'Given in class' : esc(when(w.at))}</small>${w.text ? `<div class="sstext">${links(w.text)}</div>` : ''}</div>
      ${w.files.length ? `<div class="sswp${w.files.length > 1 ? ' many' : ''}">${pics(w)}</div>` : ''}
      ${w.cat ? `<div class="ssin sswt"><div class="pcby">${window.BHBC_AV ? BHBC_AV(w.by) : ''}<span><b>${esc(tn(w.by))}</b>${starsOf(w.stars)}</span></div>${w.note ? `<div class="sstext">${links(w.note)}</div>` : ''}</div>` : `<div class="ssrow"><span class="sst"><small>You can change it until the teacher has checked it.</small></span><button type="button" class="linkb" data-hand="${esc(w.k)}">Change</button></div>`}</div>`;
  }
  // teachers: everyone's work for one lesson
  function drawCheck() {
    const l = d.les.find(x => x.id === W.l); if (!l) return card('<p>This lesson is no longer here.</p>');
    const kids = kidsIn(l.c), gone2 = d.work.filter(w => w.l === l.id && !kids.some(k => k.id === w.k)).map(w => ({ id: w.k, n: w.n, moved: true })), all = kids.concat(gone2);
    const nw = all.filter(k => (work(l, k) || { cat: 1 }).cat === 0), done = all.filter(k => (work(l, k) || {}).cat), not = kids.filter(k => !work(l, k));
    const said = l.rem && Date.now() - l.rem < 12 * 36e5;
    return cols(head('Activity at home', count(l)) + `<div class="card ssin"><div class="sstext sstop">${links(l.act)}</div>${l.due ? `<small>Due ${esc(long(l.due))}</small>` : ''}</div>` +
      (nw.length ? head('To check') + `<div class="card">${nw.map(k => { const w = work(l, k); return `<div class="sswc">${w.files.some(isClip) ? `<div class="sswth"><button type="button" class="ssclip" data-stars="${esc(k.id)}" aria-label="Open the video clip of ${esc(w.n)}">${PLAY}<span>Video clip</span></button></div>` : w.files.length ? `<div class="sswth">${pics(w).replace(/<\/button>[\s\S]*/, '</button>')}${w.files.length > 1 ? `<small>${w.files.length} photos</small>` : ''}</div>` : ''}<div><b>${esc(w.n)}</b><small>${esc(when(w.at))}</small>${w.text ? `<div class="sstext">${links(w.text)}</div>` : ''}<button type="button" class="linkb" data-stars="${esc(k.id)}">Give stars and a note</button></div></div>`; }).join('')}</div>` : ''),
      (done.length ? head('Checked') + `<div class="card">${done.map(k => { const w = work(l, k); return `<button type="button" class="ssrow" data-stars="${esc(k.id)}">${face(w.n)}<span class="sst"><b>${esc(w.n)}</b>${waits(w.id) ? '<small>Saving…</small>' : w.note ? `<small>${esc(cut(w.note, 60))}</small>` : ''}</span>${starsOf(w.stars) || '<em>Open</em>'}</button>`; }).join('')}</div>` : '') +
      (not.length ? head('Not yet') + `<div class="card">${not.map(k => `<button type="button" class="ssrow" data-stars="${esc(k.id)}">${face(k.n)}<span class="sst"><b>${esc(k.n)}</b><small>${esc(k.p.length ? (k.p.length > 1 ? 'Parents: ' : 'Parent: ') + k.p.join(', ') : 'No parent linked yet')}</small></span><em>Given in class</em></button>`).join('')}</div>` : '') +
      (not.length && l.hand ? said ? '<p class="sub ssnote">A reminder was sent today.</p>' : `<button type="button" class="linkb" data-rem>${esc(not.length > 3 ? 'Remind the parents of ' + not.length + ' children' : 'Remind the parents of ' + list(not.map(k => k.n)))}</button>` : ''));
  }
  function drawNews() {
    const l = d.news.filter(n => n.c === W.c), t = teaches(W.c);
    if (!l.length) return card(`<p>No class news yet.</p><p class="sub">${t ? 'Tap Write news to tell the parents something.' : 'News from the teachers shows here.'}</p>`);
    return '<div class="ssgrid">' + l.map(n => `<article class="card ssin"><div class="pcby">${window.BHBC_AV ? BHBC_AV(n.by) : ''}<span><b>${esc(tn(n.by))}</b><small>${waits(n.id) ? 'Saving…' : esc(when(n.at))}</small></span></div><div class="sstext">${links(n.text)}</div>${t ? `<div class="ssed"><button class="linkb" type="button" data-nedit="${esc(n.id)}">Change</button><button class="linkb ghostwarn" type="button" data-ndel="${esc(n.id)}">Delete</button></div>` : ''}</article>`).join('') + '</div>';
  }
  const TONE = ['#8a2f3d', '#2f6f8a', '#3b7d3a', '#7a3b8a', '#8a6a1f', '#2f8a72'];
  const face = n => `<span class="ssav" style="background:${TONE[[...n].reduce((s, c) => s + c.charCodeAt(0), 0) % TONE.length]}" aria-hidden="true">${esc(n.slice(0, 2).toUpperCase())}</span>`;
  function drawKids() {
    const l = (d.kids || []).filter(k => k.c === W.c).sort((a, b) => a.n.localeCompare(b.n));
    if (!l.length) return card('<p>No children yet.</p><p class="sub">Tap Add child. Then the parents you choose can open this class.</p>');
    return head(plural(l.length, 'child', 'children'), AGES[W.c]) + `<div class="card sskids">${l.map(k => `<button type="button" class="ssrow" data-kid="${esc(k.id)}">${face(k.n)}<span class="sst"><b>${esc(k.n)}</b><small>${esc(waits(k.id) ? 'Saving…' : k.p.length ? (k.p.length > 1 ? 'Parents: ' : 'Parent: ') + k.p.join(', ') : 'No parent linked yet')}</small>${k.u ? '<small>Has own log-in</small>' : ''}</span><em>Change</em></button>`).join('')}</div><p class="sub ssnote">Only teachers see this list. Parents see only their own child’s class.</p>`;
  }

  $('scBody').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return; const l = d.les.find(x => x.id === W.l), s = b.dataset;
    if (s.newl) { openLesson(null); $('slDay').value = iso(day(s.newl)); whoTip(); return; }
    if (s.wp) { const w = d.work.find(x => x.id === s.wk); if (!w) return; try { const u = await Promise.all(w.files.map(f => fileUrl(w.id, f, true))); PHOTOS.open(w.files.map((f, i) => ({ fid: f.fid, name: w.n + '.jpg', url: u[i] })), +s.wp, w.n); } catch (x) { toast('This photo could not be shown. Check your internet connection.'); } }
    else if (s.clip) playClip(b, d.work.find(x => x.id === s.clip));
    else if (s.hand && l) { const k = d.mine.find(x => x.id === s.hand); if (k) openHand(l, k, work(l, k)); }
    else if (s.stars && l) openStars(l, s.stars);
    else if (s.rem !== undefined && l) { l.rem = Date.now(); later({ t: 'ssr', put: { id: 'rem' + l.id, l: l.id } }); toast('The parents get a reminder.'); }
    else if (s.kid) openKid(d.kids.find(k => k.id === s.kid));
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
    if (waits(x.id)) { toast('This is still being saved. Try again in a moment.'); return; }
    remove({ id: x.id, title, op: { t, del: x.id }, hide() { d[list] = d[list].filter(y => y.id !== x.id); keep(); show(); renderMe(); },
      back() { d[list] = [x].concat(d[list].filter(y => y.id !== x.id)); if (list === 'les') byDay(d.les); else d.news.sort((a, b) => b.at - a.at); keep(); show(); }, done: refresh });
  }

  /* A change shows at once and goes to the spreadsheet in the background, in order. It is kept on this phone until it is saved,
     so nothing is lost when the app is closed or the internet drops. Sending something twice does no harm: it has its own id. */
  function later(op, was) { Q.push({ op: Object.assign({ bg: 1 }, op), was: was || null }); keep(); show(); tries = 0; pump(); }
  async function pump() {
    if (sending || !Q.length || !me()) return; clearTimeout(again); sending = true; let one = false;
    while (Q.length) {
      const part = Q.slice(0, one ? 1 : 10); let j = null, err = '';
      try { j = await BHBC.call('save', { ops: part.map(q => q.op) }); } catch (e) { err = 'net'; }
      if (!me()) break; // logged out meanwhile
      if (j && !j.ok) err = String(j.error || 'It was not saved.').replace(/^Error: /, '');
      if (j && j.ok && j.rejected && part.length > 1) { one = true; continue; } // find the one that was refused
      if (err === 'net' || (err && ++tries < 3)) { // no answer: wait and try again
        if (err === 'net' && !tries++) toast('Not saved yet. It is kept on this phone and will be sent when the internet is back.');
        again = setTimeout(pump, Math.min(60, 4 * tries) * 1000); break;
      }
      Q.splice(0, part.length); keep(); tries = 0;
      if (err || j.rejected) { missed = true; refused(part, err || (part.length === 1 && part[0].op.t === 'ssw' ? 'The teacher may have checked this work already.' : 'Only a teacher of this class can do this.')); }
      else if (j.later) BHBC.call('ssnotify').catch(() => {});
    }
    sending = false; show();
    if (!Q.length && missed) { missed = false; refresh(); }
  }
  addEventListener('online', () => { tries = 0; pump(); });
  // the words are not lost: the form opens again with them
  function refused(part, why) {
    const q = part[0], x = q.op.put, free = !document.querySelector('.modal:not([hidden])') && document.body.dataset.view === 'sschool';
    if (!x || !free || part.length > 1) { toast('Not saved. ' + why); return; }
    if (q.op.t === 'ssn') { openNews(x); N.was = q.was; $('snErr').textContent = 'Not saved. ' + why; }
    else if (q.op.t === 'ssl') { openLesson(x); F.was = q.was; F.live = !!q.was && !q.was.draft; $('slErr').textContent = 'Not saved. ' + why; }
    else if (/^ss[wgr]$/.test(q.op.t)) {
      const l = d.les.find(y => y.id === x.l), k = d.mine.find(y => y.id === x.k); d.work = d.work.filter(w => w.id !== x.id).concat(q.was || []); if (q.op.t === 'ssr' && l) l.rem = 0; keep(); show();
      if (l && q.op.t === 'ssw' && k) { openHand(l, k, x); $('shErr').textContent = 'Not saved. ' + why; } else if (l && q.op.t === 'ssg') { openStars(l, x.k, x); $('sgErr').textContent = 'Not saved. ' + why; } else toast('Not saved. ' + why);
    }
    else { openKid(x); K.was = q.was; $('skDel').hidden = !q.was; $('skErr').textContent = 'Not saved. ' + why; }
  }
  const put = (list, x) => { d[list] = [x].concat(d[list].filter(y => y.id !== x.id)); };

  /* ---------- a lesson ---------- */
  let F = null; // { id, c, was, files, stop }
  const nextSunday = c => { const t = today(); t.setDate(t.getDate() + (7 - t.getDay()) % 7); while (d.les.some(l => l.c === c && +day(l.k) === +t)) t.setDate(t.getDate() + 7); return t; };
  function openLesson(l) {
    const c = l ? l.c : W.c; F = { id: l ? l.id : newId(), c, was: l || null, live: !!l && !l.draft, files: l ? l.files.map(f => Object.assign({}, f)) : [] };
    $('slHead').textContent = (l ? 'Change lesson, ' : 'Add lesson, ') + NAME[c]; $('slTitle').value = l ? l.title : ''; $('slDay').value = iso(l ? day(l.k) : nextSunday(c)); $('slPas').value = l ? l.pas : ''; $('slVerse').value = l ? l.verse : ''; $('slText').value = l ? l.text : '';
    $('slYt').value = l && l.yt ? 'https://youtu.be/' + l.yt : ''; $('slAct').value = l ? l.act : ''; $('slDue').value = l && l.due ? iso(day(l.due)) : ''; $('slErr').textContent = '';
    F.hand = l ? l.hand || '' : 'p'; handBox(); $('slDraft').hidden = F.live; $('slSave').textContent = F.live ? 'Save' : 'Post to ' + NAME[c]; lock(false); dueBox(); whoTip(); ytTip(); drawFiles(); openModal('slModal', 'slCancel');
  }
  const lock = on => { $('slSave').disabled = $('slDraft').disabled = on; $('slIn').inert = on; };
  const handBox = () => { $('slHandBox').hidden = !d.hand; $('slHand').querySelectorAll('button').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.h === F.hand)); if (b.dataset.h === 'v') b.hidden = !d.clip; }); };
  $('slHand').onclick = e => { const b = e.target.closest('button'); if (b) { F.hand = b.dataset.h; handBox(); } };
  const whoTip = () => { const v = $('slDay').value, n = v && F ? whoYou(F.c, v.split('-').map(Number).join('-')) : ''; $('slWho').textContent = !v ? '' : n ? 'On the schedule: ' + n : 'No teacher on the schedule for this day.'; };
  $('slDay').addEventListener('change', whoTip);
  const dueBox = () => { $('slDueBox').hidden = !$('slAct').value.trim(); };
  const ytTip = () => { const v = $('slYt').value.trim(); $('slYtTip').textContent = !v ? '' : ytId(v) ? 'Video found.' : 'This is not a YouTube video link.'; };
  $('slAct').oninput = dueBox; $('slYt').oninput = ytTip; $('slIn').addEventListener('input', () => { $('slErr').textContent = ''; });
  function drawFiles() {
    $('slFiles').innerHTML = F.files.map((f, i) => `<div class="slf">${isPic(f) ? '<span class="slp"><img alt=""></span>' : DOC}<span><b>${esc(f.name)}</b><small>${kind(f)}${f.bad ? '. Not uploaded yet' : f.file ? '. Uploading…' : i === F.files.findIndex(isPic) ? ', shown on top of the lesson' : ''}</small></span><button type="button" class="linkb" data-i="${i}" aria-label="Remove ${esc(f.name)}">Remove</button></div>`).join('');
    [...$('slFiles').children].forEach((n, i) => { const f = F.files[i], im = n.querySelector('img'); if (!im) return; if (f.file || f.url) im.src = f.url || (f.url = URL.createObjectURL(f.file)); else fileUrl(F.id, f).then(u => { im.src = u; }).catch(() => {}); });
    $('slUpP').hidden = $('slUpF').hidden = F.files.length >= MAX;
  }
  // A photo or file is sent as soon as it is picked, three at a time, while the teacher is still typing.
  let ups = 0; const line = [];
  function sendUp(f) { f.bad = ''; f.up = new Promise(res => { line.push([f, res]); }); nextUp(); }
  async function nextUp() {
    if (ups >= 3 || !line.length) return; const [f, res] = line.shift(); if (f.off) { res(); nextUp(); return; } ups++;
    try {
      if (isClip(f)) await sendClip(f); else {
      const j = await BHBC.call('ssfile', { name: f.name, mime: f.mime, data: await to64(f.file) }); if (!j.ok) throw Object.assign(new Error(j.error), { userMessage: j.error });
      f.fid = j.fid; f.name = j.name || f.name; const blob = f.file; delete f.file; // this phone has it already: no need to fetch it again
      mem.set(f.fid, Promise.resolve(URL.createObjectURL(blob))); caches.open(FILES).then(c => c.put('/ss-file/' + encodeURIComponent(f.fid), new Response(blob, { headers: { 'Content-Type': f.mime } }))).catch(() => {});
      }
      if (f.off) unused([f]);
    } catch (e) { f.bad = e.userMessage || 'Check your internet connection.'; }
    ups--; res(); if (f.on) f.on(); nextUp();
  }
  // a clip in pieces, two at a time; pieces that are up stay up when the internet drops and it is tried again
  async function sendClip(f) {
    const n = Math.ceil(f.file.size / PIECE), got = f.got = f.got || []; const todo = []; for (let i = 0; i < n; i++) if (!got[i]) todo.push(i);
    const pct = () => { f.pct = Math.round(got.filter(Boolean).length / n * 100); if (f.on) f.on(); }; pct();
    const run = async () => { while (todo.length && !f.off) {
      const i = todo.shift(), j = await BHBC.call('ssfile', { name: n > 1 ? f.name + ', part ' + (i + 1) + ' of ' + n : f.name, mime: f.mime, part: n > 1 ? i + 1 : 0, data: await to64(f.file.slice(i * PIECE, (i + 1) * PIECE)) });
      if (!j.ok) throw Object.assign(new Error(j.error), { userMessage: j.error }); got[i] = j.fid; pct();
    } };
    const r = await Promise.allSettled([run(), run()]), bad = r.find(x => x.status === 'rejected'); if (f.off) { unused([f]); return; } if (bad) throw bad.reason;
    f.fid = got[0]; f.more = got.slice(1); f.size = f.file.size; mem.set(f.fid, Promise.resolve(URL.createObjectURL(clipBlob([f.file], f.mime)))); delete f.file; delete f.got;
  }
  // waits until the files of a form are up; usually they are by now, and what failed gets one more try. False when stopped or not uploaded.
  async function ready(form, btn, msg, free2) {
    const old = btn.innerHTML, n = () => form.files.filter(f => !f.file).length; btn.disabled = true; form.files.filter(f => f.file && f.bad).forEach(sendUp);
    form.tell = () => { if (!form.stop && form.files.some(f => f.file)) btn.innerHTML = '<span class="spin" aria-hidden="true"></span>' + (form.files.some(f => f.pct) ? 'Uploading, ' + form.files.find(f => f.pct).pct + '%' : form.files.length > 1 ? 'Uploading ' + Math.min(n() + 1, form.files.length) + ' of ' + form.files.length + '…' : 'Uploading…'); };
    form.tell(); await Promise.all(form.files.map(f => f.up)); form.tell = null;
    if (!form.stop) { btn.disabled = false; btn.innerHTML = old; } free2(); if (form.stop) return false;
    const bad = form.files.filter(f => f.file); if (bad.length) msg.textContent = 'Not uploaded: ' + bad.map(f => f.name).join(', ') + '. ' + (bad[0].bad || '') + ' Tap the button to try again.';
    return !bad.length;
  }
  // picked but not used after all: out of Drive again
  function unused(files) { files.forEach(f => { f.off = true; }); const fids = files.filter(f => f.mine).flatMap(f => f.fid ? [f.fid, ...(f.more || [])] : (f.got || []).filter(Boolean)); if (fids.length) BHBC.call('ssdrop', { fids }).catch(() => {}); }
  const free = f => { if (f.url) { URL.revokeObjectURL(f.url); delete f.url; } };
  $('slFiles').onclick = e => { const b = e.target.closest('[data-i]'); if (b) { const x = F.files.splice(+b.dataset.i, 1); unused(x); x.forEach(free); drawFiles(); } };
  const pick = async e => {
    const got = [...e.target.files], form = F, say = []; e.target.value = ''; $('slErr').textContent = ''; lock(true);
    for (const f0 of got) {
      if (form.files.length >= MAX) { say.push('Up to ' + MAX + ' photos and files.'); break; }
      const f = /^image\//.test(f0.type) ? await smaller(f0) : f0;
      if (!/^(image\/|application\/(pdf|msword|vnd\.ms-(excel|powerpoint)|vnd\.openxmlformats))/.test(f.type || '')) { say.push(f0.name + ' can’t be added. Use a photo, PDF, Word, Excel or PowerPoint file.'); continue; }
      if (f.size > MAX_MB * 1048576) { say.push(f0.name + ' is over ' + MAX_MB + ' MB.'); continue; }
      const x = { file: f, name: f.name, mime: f.type, mine: true, on() { if (F === form && form.files.includes(x)) { drawFiles(); if (form.tell) form.tell(); } } }; form.files.push(x); sendUp(x);
    }
    if (form !== F || $('slModal').hidden) { if (form.end) unused(form.files); return; } lock(false); $('slErr').textContent = say.join(' '); drawFiles();
  };
  $('slPickP').addEventListener('change', pick); $('slPickF').addEventListener('change', pick);
  $('ssAddL').onclick = () => openLesson(null);
  $('slCancel').onclick = () => { F.stop = F.end = true; unused(F.files); F.files.forEach(free); closeModal('slModal'); };
  async function saveLesson(draft, btn) {
    const msg = $('slErr'), title = $('slTitle').value.trim(), dv = $('slDay').value, link = $('slYt').value.trim(), yt = ytId(link), act = $('slAct').value.trim(), form = F; msg.textContent = '';
    const no = (t, id) => { msg.textContent = t; $(id).focus(); };
    if (!title) return no('Give the lesson a title.', 'slTitle'); if (!dv) return no('Choose the Sunday.', 'slDay'); if (link && !yt) return no('Paste the YouTube link of the video, or leave it empty.', 'slYt');
    const k = v => v.split('-').map(Number).join('-'), p = { id: form.id, c: form.c, k: k(dv), title, pas: $('slPas').value.trim(), verse: $('slVerse').value.trim(), text: $('slText').value.trim(), yt, act, hand: act && d.hand ? form.hand : '', due: act && $('slDue').value ? k($('slDue').value) : '', draft };
    const other = btn === $('slSave') ? $('slDraft') : $('slSave'); form.sending = true; other.disabled = true; $('slIn').inert = true;
    const ok = await ready(form, btn, msg, () => { if (form === F) { other.disabled = false; $('slIn').inert = false; drawFiles(); } }); form.sending = false; if (!ok) return;
    p.files = form.files.map(f => ({ fid: f.fid, name: f.name, mime: f.mime })); form.files.forEach(free); closeModal('slModal');
    put('les', Object.assign({}, p, { by: form.was ? form.was.by : me(), at: form.live ? form.was.at : Date.now(), rem: form.was ? form.was.rem : 0, draft: draft && !form.live })); byDay(d.les); later({ t: 'ssl', put: p }, form.was);
    toast(draft ? 'Draft saved. Only teachers see it.' : form.live ? 'Lesson saved.' : 'Lesson posted to ' + NAME[p.c] + '.');
  }
  $('slSave').onclick = e => saveLesson(false, e.currentTarget); $('slDraft').onclick = e => saveLesson(true, e.currentTarget);

  /* ---------- hand in ---------- */
  let H = null; const PICS = 5;
  function openHand(l, k, w) {
    const wr = l.hand === 'w', vd = l.hand === 'v'; H = { vd, l, k, was: work(l, k) || null, files: w ? w.files.map(f => Object.assign({}, f)) : [], wr };
    $('shHead').textContent = (H.was ? 'Change the work' : 'Hand in') + (BHBC.me.access === 'student' || k.own ? '' : ', ' + k.n); $('shAct').textContent = l.act; $('shPics').hidden = wr && !H.files.length;
    $('shVTip').hidden = !vd; $('shLbl').textContent = wr ? 'Answer' : 'Message to the teacher (optional)'; $('shText').value = w ? w.text : ''; $('shErr').textContent = ''; $('shSave').textContent = H.was ? 'Save' : 'Hand in'; $('shSave').disabled = false; $('shIn').inert = false;
    drawPics(); openModal('shModal', wr ? 'shText' : 'shCancel');
  }
  function drawPics() {
    $('shFiles').innerHTML = H.files.map((f, i) => isClip(f) ? `<div class="slf"><span class="slp big ssfr">${PLAY}</span><span><b>Video clip${f.size || f.file ? ', ' + mb(f.size || f.file.size) : ''}</b><small role="status">${f.bad ? 'Not uploaded yet' : f.file ? 'Uploading, ' + (f.pct || 0) + '%' : 'Ready'}</small></span><button type="button" class="linkb" data-i="${i}" aria-label="Remove the video clip">Remove</button></div>` : `<div class="slf"><span class="slp big"><img alt=""></span><span><b>Photo ${i + 1}</b><small>${f.bad ? 'Not uploaded yet' : f.file ? 'Uploading…' : 'Ready'}</small></span><button type="button" class="linkb" data-i="${i}" aria-label="Remove photo ${i + 1}">Remove</button></div>`).join('');
    [...$('shFiles').children].forEach((n, i) => { const f = H.files[i], im = n.querySelector('img'); if (!im) return; if (f.file || f.url) im.src = f.url || (f.url = URL.createObjectURL(f.file)); else fileUrl(H.was ? H.was.id : '', f, true).then(u => { im.src = u; }).catch(() => {}); });
    $('shUp').hidden = H.files.length >= PICS || H.wr || H.vd; $('shUpV').hidden = !H.vd; $('shUpVT').textContent = H.files.some(isClip) ? 'Choose another clip' : 'Add a video clip'; $('shUpT').textContent = H.files.length ? 'Add another photo' : 'Add a photo';
  }
  $('shFiles').onclick = e => { const b = e.target.closest('[data-i]'); if (b) { const x = H.files.splice(+b.dataset.i, 1); unused(x); x.forEach(free); drawPics(); } };
  $('shPick').addEventListener('change', async e => {
    const got = [...e.target.files], form = H, say = []; e.target.value = ''; $('shErr').textContent = ''; $('shSave').disabled = true;
    for (const f0 of got) {
      if (form.files.length >= PICS) { say.push('Up to ' + PICS + ' photos.'); break; } if (form.stop) break;
      const f = await smaller(f0); if (!/^image\//.test(f.type)) { say.push(f0.name + ' is not a photo.'); continue; } if (f.size > MAX_MB * 1048576) { say.push(f0.name + ' is over ' + MAX_MB + ' MB.'); continue; }
      const x = { file: f, name: f.name, mime: f.type, mine: true, on() { if (H === form && form.files.includes(x)) { drawPics(); if (form.tell) form.tell(); } } }; form.files.push(x); sendUp(x);
    }
    if (form !== H || form.stop) { unused(form.files); return; } $('shSave').disabled = false; $('shErr').textContent = say.join(' '); drawPics();
  });
  $('shPickV').addEventListener('change', e => {
    const f = e.target.files[0], form = H; e.target.value = ''; if (!f) return; $('shErr').textContent = '';
    if (!/^video\//.test(f.type)) { $('shErr').textContent = f.name + ' is not a video.'; return; }
    if (f.size > CLIP_MB * 1048576) { $('shErr').textContent = 'This video is ' + mb(f.size) + '. The limit is ' + CLIP_MB + ' MB. Trim it or record a shorter one.'; return; }
    unused(form.files); form.files.forEach(free); // one clip, in place of what was there
    const x = { file: f, name: f.name, mime: f.type, mine: true, on() { if (H === form && form.files.includes(x)) { drawPics(); if (form.tell) form.tell(); } } }; form.files = [x]; sendUp(x); drawPics();
  });
  $('shText').oninput = () => { $('shErr').textContent = ''; };
  $('shCancel').onclick = () => { H.stop = true; unused(H.files); H.files.forEach(free); closeModal('shModal'); };
  $('shSave').onclick = async e => {
    const form = H, text = $('shText').value.trim(), msg = $('shErr'), btn = e.currentTarget; msg.textContent = '';
    if (form.wr ? !text : !form.files.length) { msg.textContent = form.wr ? 'Write the answer first.' : form.vd ? 'Add a video clip first.' : 'Add a photo first.'; return; }
    $('shIn').inert = true; if (!(await ready(form, btn, msg, () => { if (form === H) { $('shIn').inert = false; drawPics(); } }))) return;
    const files = form.files.map(f => isClip(f) ? { fid: f.fid, more: f.more || [], size: f.size || 0, name: f.name, mime: f.mime } : { fid: f.fid, name: f.name, mime: f.mime }), x = { id: form.l.id + '|' + form.k.id, l: form.l.id, k: form.k.id, text, files }; form.files.forEach(free); closeModal('shModal');
    put('work', Object.assign({ c: form.l.c, n: form.k.n, at: Date.now(), stars: 0, note: '', by: '', cat: 0 }, x)); later({ t: 'ssw', put: x }, form.was); renderMe(); toast(form.was ? 'Work changed.' : 'Handed in. The teacher can see it now.');
  };

  /* ---------- stars and a note ---------- */
  let G = null;
  function openStars(l, kid, w) {
    const k = kidsIn(l.c).find(x => x.id === kid), was = d.work.find(x => x.l === l.id && x.k === kid) || null, n = was ? was.n : k ? k.n : ''; if (!n) return; w = w || was || {};
    G = { l, k: kid, n, was, s: w.stars || 0 }; $('sgHead').textContent = n; $('sgSub').textContent = !was || was.paper ? 'Given in class, ' + l.title : 'Handed in ' + low(when(was.at)) + ', ' + l.title;
    $('sgWork').innerHTML = !was ? '' : `${was.files.some(isClip) ? clipTile(was, was.files.find(isClip)) : was.files.map((f, i) => `<button type="button" class="wait" data-wp="${i}" aria-label="Open photo ${i + 1} of ${was.files.length}">${photo({ id: was.id }, f, '', true)}</button>`).join('')}${was.text ? `<div class="sstext">${links(was.text)}</div>` : ''}`; fill($('sgWork'));
    $('sgNote').value = w.note || ''; $('sgErr').textContent = ''; drawStars(); openModal('sgModal', 'sgCancel');
  }
  new MutationObserver(() => { if ($('sgModal').hidden) $('sgWork').querySelectorAll('video').forEach(v => v.pause()); }).observe($('sgModal'), { attributes: true, attributeFilter: ['hidden'] }); // closed: the sound stops too
  $('sgWork').onclick = async e => { const cb = e.target.closest('[data-clip]'); if (cb) { playClip(cb, G.was); return; } const b = e.target.closest('[data-wp]'); if (!b || !G.was) return; const w = G.was; try { const u = await Promise.all(w.files.map(f => fileUrl(w.id, f, true))); PHOTOS.open(w.files.map((f, i) => ({ fid: f.fid, name: w.n + '.jpg', url: u[i] })), +b.dataset.wp, w.n); } catch (x) { toast('This photo could not be shown. Check your internet connection.'); } };
  function drawStars() { $('sgStars').querySelectorAll('button').forEach(b => { b.innerHTML = STAR; b.classList.toggle('on', +b.dataset.n <= G.s); b.setAttribute('aria-pressed', String(+b.dataset.n === G.s)); }); }
  $('sgStars').onclick = e => { const b = e.target.closest('button'); if (b) { G.s = +b.dataset.n === G.s ? 0 : +b.dataset.n; $('sgErr').textContent = ''; drawStars(); } };
  $('sgCancel').onclick = () => closeModal('sgModal');
  $('sgSave').onclick = () => {
    const g = G, note = $('sgNote').value.trim(); if (!g.s && !note) { $('sgErr').textContent = 'Give stars or write a note.'; return; }
    const x = { id: g.l.id + '|' + g.k, l: g.l.id, k: g.k, stars: g.s, note }; closeModal('sgModal');
    put('work', Object.assign({ c: g.l.c, n: g.n, at: Date.now(), text: '', files: [], paper: true }, g.was || {}, { id: x.id, l: x.l, k: x.k, stars: g.s, note, by: me(), cat: (g.was && g.was.cat) || Date.now(), fresh: false })); later({ t: 'ssg', put: x }, g.was); renderMe(); toast('Saved. The parents of ' + g.n + ' can see it.');
  };

  /* ---------- class news ---------- */
  let N = null;
  function openNews(n) { N = { id: n ? n.id : newId(), c: n ? n.c : W.c, was: n || null }; $('snHead').textContent = (n ? 'Change news, ' : 'Write news, ') + NAME[N.c]; $('snText').value = n ? n.text : ''; $('snErr').textContent = ''; $('snSave').textContent = n ? 'Save' : 'Post to ' + NAME[N.c]; openModal('snModal', 'snText'); }
  $('ssAddN').onclick = () => openNews(null); $('snCancel').onclick = () => closeModal('snModal');
  $('snSave').onclick = () => {
    const text = $('snText').value.trim(), n = N; $('snErr').textContent = ''; if (!text) { $('snErr').textContent = 'Write something first.'; $('snText').focus(); return; }
    put('news', { id: n.id, c: n.c, text, by: n.was ? n.was.by : me(), at: n.was ? n.was.at : Date.now() }); d.news.sort((a, b) => b.at - a.at); closeModal('snModal'); later({ t: 'ssn', put: { id: n.id, c: n.c, text } }, n.was);
    toast(n.was ? 'News saved.' : 'News posted to ' + NAME[n.c] + '.');
  };

  /* ---------- a child ---------- */
  let K = null;
  function openKid(k) {
    K = { id: k ? k.id : newId(), was: k || null, c: k ? k.c : W.c, p: new Set(k ? k.p : []) };
    $('skHead').textContent = k ? 'Change ' + k.n : 'Add a child'; $('skName').value = k ? k.n : ''; $('skSearch').value = ''; $('skErr').textContent = ''; $('skDel').hidden = !k;
    const people = (d.people || []).slice().sort((a, b) => (K.p.has(b) - K.p.has(a)) || byName(a, b));
    $('skPeople').innerHTML = people.map(n => `<label><input type="checkbox" value="${esc(n)}"${K.p.has(n) ? ' checked' : ''}><span>${esc(n)}</span></label>`).join('');
    const st = [...new Set((k && k.u ? [k.u] : []).concat((d.studs || []).slice().sort(byName), (d.mems || []).slice().sort(byName)))]; $('skUser').innerHTML = '<option value="">No own log-in</option>' + st.map(n => `<option${k && k.u === n ? ' selected' : ''}>${esc(n)}</option>`).join(''); K.st = st.length;
    drawKid(); openModal('skModal', k ? 'skCancel' : 'skName');
  }
  function drawKid() {
    ['kids', 'juniors'].forEach(c => { const b = $(c === 'kids' ? 'skKids' : 'skJuniors'); b.setAttribute('aria-pressed', String(K.c === c)); b.disabled = !K.was && !teaches(c); }); $('skAge').textContent = AGES[K.c];
    $('skUserBox').hidden = K.c !== 'juniors'; $('skUser').hidden = !K.st; $('skUserTip').textContent = d.mems ? 'A Member also keeps the rest of the app. A Junior student sees only the Juniors class.' : K.st ? 'The child opens only the Juniors class with it.' : 'To give this child a log-in, a Super User first adds a “Junior student” on the Admin tab.';
    $('skCount').textContent = 'Parents' + (K.p.size ? ' (' + K.p.size + ' chosen)' : '');
  }
  $('skKids').onclick = () => { K.c = 'kids'; drawKid(); }; $('skJuniors').onclick = () => { K.c = 'juniors'; drawKid(); };
  $('skPeople').onchange = e => { if (e.target.checked) K.p.add(e.target.value); else K.p.delete(e.target.value); drawKid(); };
  $('skSearch').oninput = e => { const q = e.target.value.trim().toLowerCase(); [...$('skPeople').children].forEach(l => { l.hidden = !l.textContent.toLowerCase().includes(q); }); };
  $('ssAddC').onclick = () => openKid(null); $('skCancel').onclick = () => closeModal('skModal');
  $('skSave').onclick = () => {
    const n = $('skName').value.trim().replace(/\s+/g, ' '), k = K, x = { id: k.id, n, c: k.c, p: [...k.p], u: k.c === 'juniors' ? $('skUser').value : '' }; $('skErr').textContent = '';
    if (!n) { $('skErr').textContent = 'Type the child’s first name.'; $('skName').focus(); return; } if (x.p.length > 6) { $('skErr').textContent = 'Choose up to 6 people.'; return; }
    d.kids = d.kids || []; d.studs = (d.studs || []).concat(k.was && k.was.u ? [k.was.u] : []).filter(s => s !== x.u); if (d.mems) d.mems = d.mems.filter(s => s !== x.u); put('kids', x); if (!teaches(x.c)) d.kids = d.kids.filter(y => y.id !== x.id);
    closeModal('skModal'); later({ t: 'ssc', put: x }, k.was); toast(k.was ? n + ' saved.' : n + ' added to ' + NAME[x.c] + '.');
  };
  $('skDel').onclick = () => {
    const k = K.was; if (!k || !confirm('Remove ' + k.n + ' from ' + NAME[k.c] + '? The parents won’t see this class any more, unless they have another child in it. Work handed in by ' + k.n + ' is deleted too.')) return;
    d.kids = d.kids.filter(y => y.id !== k.id); d.work = d.work.filter(w => w.k !== k.id); if (k.u) d.studs = (d.studs || []).concat(k.u); closeModal('skModal'); later({ t: 'ssc', del: k.id }); toast('Removed ' + k.n + '.');
  };

  renderMe(); if (typeof window.applyAccess === 'function') applyAccess(); // the page shows up in the tabs once this file knows the classes
  show(); pump(); // what was not saved yet when the app was closed
})();
