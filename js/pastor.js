/* Hopefuls tab: Pastor's Corner. Blogs and YouTube vlogs, written by the people a Super User chooses (Admin tab, "Pastor's Corner").
   Everyone reads and comments; admins delete comments. The list comes with the rest of the data; the text and the comments of
   a post are fetched when it is opened (#pastor?p=id), and the last ones opened are kept for reading without internet. */
'use strict';
(function () {
  const PKEY = 'bhbc-pc', OKEY = 'bhbc-pc-open', DKEY = 'bhbc-pc-draft', MAX_PICS = 10, MAX_MB = 10, NEW_DAYS = 30;
  const { when, low, text: links, smaller, uploadAll } = BHBC_POST;
  const me = () => (BHBC.me && BHBC.me.name) || '';
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const drive = (fid, w) => 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(fid) + '&sz=w' + w;
  const ytPic = id => 'https://i.ytimg.com/vi/' + encodeURIComponent(id) + '/hqdefault.jpg';
  const ytId = u => { const m = String(u || '').trim().match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})(?![\w-])/); return m ? m[1] : ''; };
  const isTall = u => /youtube(?:-nocookie)?\.com\/shorts\//.test(String(u || '')); // Shorts are upright
  const player = p => `<iframe src="https://www.youtube-nocookie.com/embed/${esc(p.yt)}?autoplay=1&playsinline=1" title="${esc(p.title)}" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
  const PLAY = '<span class="pcplay" aria-hidden="true"></span>';
  const EMPTY = { list: [], post: false };

  let d = EMPTY, seen = new Set(), fil = 'all', saving = 0;
  const c0 = load(PKEY);
  if (c0 && c0.me === me() && c0.d && Array.isArray(c0.d.list)) { d = c0.d; seen = new Set(c0.seen || []); }
  const keep = () => store(PKEY, { me: me(), d, seen: [...seen] });
  const refresh = () => { if (typeof window.pull === 'function') window.pull(); };

  document.addEventListener('bhbcdata', e => {
    const x = e.detail || {}; if (saving) return;
    d = x.pc || (x.me ? Object.assign({ old: true }, EMPTY) : d);
    d.list.forEach(p => { if (p.seen) seen.add(p.id); }); LIKES.fresh(d.list); keep(); render(); renderMe(); follow();
  });

  /* ---------- Me tab ---------- */
  const isNew = p => p.fresh && !p.own && !seen.has(p.id) && p.at > Date.now() - NEW_DAYS * 864e5;
  function renderMe() {
    const rows = me() ? d.list.filter(isNew) : [];
    BHBC_NOTE.set('pc', rows.length);
    $('mePc').innerHTML = rows.map(p => `<div class="card svnote mnnew"><div class="svnb"><p class="eyebrow">New in Pastor’s Corner</p><b>${esc(p.title)}</b><p class="sub">${esc(p.by)}, ${esc(low(when(p.at)))}</p></div>` +
      `<div class="mnnb"><button class="pri" data-pcopen="${esc(p.id)}">${p.kind === 'vlog' ? 'Watch' : 'Read'}</button><button class="linkb" data-pcx="${esc(p.id)}" aria-label="Dismiss ${esc(p.title)}">Dismiss</button></div></div>`).join('');
  }
  $('mePc').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.pcx) markSeen(b.dataset.pcx); else location.hash = '#pastor?p=' + encodeURIComponent(b.dataset.pcopen);
  });
  function markSeen(id) {
    const p = d.list.find(x => x.id === id); if (!p || !isNew(p) || !BHBC.online || !me()) return;
    seen.add(id); keep(); renderMe(); render();
    BHBC.call('save', { ops: [{ t: 'annseen', ids: [id] }] }).catch(() => {});
  }

  /* ---------- the list ---------- */
  const FIL = [['all', 'All', p => !p.draft], ['blog', 'Blogs', p => !p.draft && p.kind === 'blog'], ['vlog', 'Vlogs', p => !p.draft && p.kind === 'vlog'], ['draft', 'Drafts', p => p.draft]];
  function render() {
    $('pcAdd').hidden = !d.post;
    const has = k => d.list.some(FIL.find(f => f[0] === k)[2]), both = has('blog') && has('vlog');
    const shown = FIL.filter(f => f[0] === 'all' || (f[0] === 'draft' ? has('draft') : both));
    if (!shown.some(f => f[0] === fil)) fil = 'all';
    $('pcFil').innerHTML = shown.length < 2 ? '' : shown.map(f => `<button type="button" data-f="${f[0]}" aria-pressed="${f[0] === fil}">${f[1]}</button>`).join('');
    const rows = d.list.filter(FIL.find(f => f[0] === fil)[2]);
    if (rows.length) return drawList(rows);
    playing = ''; $('pcList').innerHTML = d.old ? oldScript('Pastor’s Corner is') :
      `<div class="card pad mnempty"><p>Nothing here yet.</p><p class="sub">${d.post ? 'Tap Write to post the first one.' : 'New blogs and vlogs show here.'}</p></div>`;
  }
  // Only the cards that changed are drawn again, and the others are never moved: a video that is playing goes on.
  let playing = '';
  function drawList(rows) {
    const box = $('pcList'), have = new Map(), want = new Set(rows.map(p => p.id));
    [...box.children].forEach(n => { if (n.dataset.id && want.has(n.dataset.id)) have.set(n.dataset.id, n); else n.remove(); });
    if (playing && !have.has(playing)) playing = '';
    let at = box.firstElementChild;
    rows.forEach(p => {
      const md = media(p), tx = words(p), ft = foot(p); let n = have.get(p.id);
      if (!n) { n = document.createElement('article'); n.className = 'card pccard'; n.dataset.id = p.id; n.innerHTML = '<div class="pcm"></div><div class="pct0"></div><div class="pcl"></div>'; }
      if (n.md !== md) { n.md = md; n.firstElementChild.innerHTML = md; if (playing === p.id) playing = ''; }
      if (n.tx !== tx) { n.tx = tx; n.children[1].innerHTML = tx; }
      if (n.ft !== ft) { n.ft = ft; n.lastElementChild.innerHTML = ft; }
      if (n === at) at = at.nextElementSibling; else box.insertBefore(n, at);
    });
  }
  function stop() {
    if (!playing) return; const n = [...$('pcList').children].find(x => x.dataset.id === playing); playing = '';
    if (n) n.firstElementChild.innerHTML = n.md;
  }
  // a photo keeps its own shape; the shape is remembered, so the list does not jump while it loads
  const SKEY = 'bhbc-pc-shape', shape = load(SKEY) || {};
  const shapeOf = fid => shape[fid] ? ` style="aspect-ratio:${+shape[fid]}"` : ' class="wait"';
  const meta = p => (p.draft ? 'Draft' : when(p.at).replace(/, [^,]*$/, '')) + (p.kind === 'blog' && !p.draft ? ', ' + p.mins + ' min read' : '');
  const href = p => '#pastor?p=' + encodeURIComponent(p.id);
  const media = p => p.kind === 'vlog' ? (p.yt ? `<div class="pcpic pcv${p.tall ? ' tall' : ''}"><button type="button" data-play="${esc(p.id)}" aria-label="Play ${esc(p.title)}"><img src="${ytPic(p.yt)}" alt="" loading="lazy">${PLAY}</button></div>` : '')
    : p.pic ? `<a class="pcpic" href="${href(p)}" tabindex="-1" aria-hidden="true"><img src="${drive(p.pic, 1200)}" alt="" loading="lazy" data-fid="${esc(p.pic)}"${shapeOf(p.pic)}></a>` : '';
  function words(p) {
    return `<a class="pcgo" href="${href(p)}"><span class="pcin"><b class="pct">${esc(p.title)}</b>${p.ex ? `<span class="pcex">${esc(p.ex)}</span>` : ''}
      <span class="pcby">${window.BHBC_AV ? BHBC_AV(p.by) : ''}<span><b>${esc(p.by)}</b><small>${esc(meta(p))}</small></span>${isNew(p) ? '<i class="andot" role="img" aria-label="New"></i>' : ''}</span></span></a>`;
  }
  const foot = p => LIKES.btn(p) + (p.nc ? `<a class="pcnc" href="${href(p)}">${plural(p.nc, 'comment')}</a>` : '');
  $('pcFil').onclick = e => { const b = e.target.closest('[data-f]'); if (b) { fil = b.dataset.f; render(); } };
  $('pcList').addEventListener('error', e => { if (e.target.tagName === 'IMG') { const s = e.target.parentElement; if (s.querySelector('.pcplay')) e.target.remove(); else s.remove(); } }, true);
  $('pcList').addEventListener('load', e => {
    const i = e.target, f = i.dataset && i.dataset.fid; if (!f || !i.naturalWidth) return;
    const r = +(i.naturalWidth / i.naturalHeight).toFixed(3); i.className = ''; i.style.aspectRatio = r;
    if (shape[f] !== r) { shape[f] = r; const k = Object.keys(shape); if (k.length > 200) delete shape[k[0]]; store(SKEY, shape); }
  }, true);
  // a video plays right there in the list, one at a time
  $('pcList').addEventListener('click', e => {
    const b = e.target.closest('[data-play]'); if (!b) return; const p = d.list.find(x => x.id === b.dataset.play); if (!p) return;
    stop(); playing = p.id; b.parentElement.innerHTML = player(p); markSeen(p.id);
  });

  /* ---------- one post ---------- */
  let cur = null, full = null, sig = '', listY = 0, asked = 0, gone = '', drawn = '', again = ''; // cur: the id on screen; full: its text, photos and comments
  const kept = () => { const k = load(OKEY); return k && k.me === me() && Array.isArray(k.list) ? k.list : []; };
  const keepFull = f => store(OKEY, { me: me(), list: [f].concat(kept().filter(x => x.id !== f.id)).slice(0, 10) });
  const sigOf = p => p ? p.ed + '|' + p.nc : '';
  const headOf = p => p ? [p.title, p.kind, p.yt, p.tall, p.pic, p.draft, p.edit].join('|') : '';
  const wanted = () => { const m = location.hash.match(/^#pastor\?p=([^&]+)/); try { return m ? decodeURIComponent(m[1]) : ''; } catch (e) { return ''; } };

  // "# " starts a heading, "> " a Bible verse; an empty line starts a new paragraph
  function prose(s) {
    const out = []; let kind = '', buf = [];
    const end = () => { if (buf.length) out.push(kind === '>' ? `<blockquote>${links(buf.join('\n'))}</blockquote>` : `<p>${links(buf.join('\n'))}</p>`); buf = []; };
    String(s || '').split(/\r?\n/).forEach(l => {
      const m = l.match(/^([#>])\s*(.*)$/);
      if (m && m[1] === '#') { end(); kind = ''; if (m[2].trim()) out.push(`<h3>${esc(m[2].trim())}</h3>`); return; }
      const k = m ? '>' : ''; if (!l.trim() || k !== kind) end();
      kind = k; const t = m ? m[2] : l; if (t.trim()) buf.push(t);
    });
    end(); return out.join('');
  }
  function show() {
    const id = document.body.dataset.view === 'pastor' ? wanted() : '';
    if (id || document.body.dataset.view !== 'pastor') stop();
    if (id === (cur || '')) return;
    if (cur === null && id) listY = scrollY;
    cur = id || null; full = null; gone = again = ''; $('pcRead').hidden = !cur; $('pcHome').hidden = !!cur; $('pcBody').innerHTML = ''; $('pcCm').innerHTML = ''; $('pcCBox').hidden = true;
    if (!cur) { if (document.body.dataset.view === 'pastor') scrollTo(0, listY); return; }
    scrollTo(0, 0); $('pcCText').value = ''; $('pcCErr').textContent = ''; size();
    full = kept().find(x => x.id === cur) || null; drawPost(); fetchPost();
  }
  function drawPost(err) {
    const p = d.list.find(x => x.id === cur);
    // a post this phone has not heard of yet: the list is on its way
    if (!p && !d.old && !err && gone !== cur) { $('pcBody').innerHTML = '<div class="card pad"><p class="sub">Loading…</p></div>'; return; }
    if (!p) { $('pcBody').innerHTML = d.old ? oldScript('Pastor’s Corner is') : `<div class="card pad mnempty"><p>${esc(gone === cur ? 'This post is no longer here.' : err)}</p></div>`; $('pcCm').innerHTML = ''; $('pcCBox').hidden = true; return; }
    const pics = full ? full.pics : []; drawn = headOf(p);
    $('pcBody').innerHTML = `<article class="card pcpost">${p.kind === 'vlog' ? (p.yt ? `<div class="svvf pcvid${p.tall ? ' tall' : ''}"><button type="button" id="pcPlay" aria-label="Play ${esc(p.title)}"><img src="${ytPic(p.yt)}" alt="">${PLAY}</button></div>` : '') : p.pic ? `<button type="button" class="pccover" data-ph="0" aria-label="Open photo 1${pics.length > 1 ? ' of ' + pics.length : ''}"><img src="${drive(p.pic, 1200)}" alt=""></button>` : ''}
      <div class="pcin"><h2>${esc(p.title)}</h2><div class="pcby">${window.BHBC_AV ? BHBC_AV(p.by) : ''}<span><b>${esc(p.by)}</b><small>${esc(meta(p))}</small></span></div>
      <div class="pctext">${full ? prose(full.text) : err ? `<p class="sub">${esc(err)}</p><button type="button" id="pcAgain">Try again</button>` : '<p class="sub">Loading…</p>'}</div>
      ${pics.length > 1 ? PHOTOS.grid(pics.slice(1)).replace(/data-ph="(\d+)" aria-label="[^"]*"/g, (m, i) => `data-ph="${+i + 1}" aria-label="Open photo ${+i + 2} of ${pics.length}"`) : ''}
      ${p.kind === 'vlog' && p.yt ? `<p class="pcyt"><a href="https://www.youtube.com/watch?v=${esc(p.yt)}" target="_blank" rel="noopener">Open in YouTube</a></p>` : ''}
      ${p.edit || p.nl !== undefined ? `<div class="anft">${LIKES.btn(p)}<span class="grow"></span>${p.edit ? `<button class="linkb" type="button" id="pcEdit"${full ? '' : ' disabled'}>Change</button><button class="linkb ghostwarn" type="button" id="pcDel">Delete</button>` : ''}</div>` : ''}</div></article>`;
    drawComments();
  }
  function drawComments() {
    const p = d.list.find(x => x.id === cur); if (!p || !full || p.draft) { $('pcCm').innerHTML = ''; $('pcCBox').hidden = true; return; }
    const l = full.comments;
    $('pcCm').innerHTML = `<h3 class="sech">${l.length ? plural(l.length, 'comment') : 'Comments'}</h3>` + (l.length ? `<div class="card pccms">${l.map(c => `<div class="pccm${c.wait ? ' wait' : ''}" data-c="${esc(c.id)}">${window.BHBC_AV ? BHBC_AV(c.by) : ''}<div><p class="pccw"><b>${esc(c.by)}</b><small>${c.wait ? 'Sending…' : esc(when(c.at))}</small></p><p class="pcct">${links(c.text)}</p></div>${c.del && !c.wait ? `<button class="linkb" type="button" data-cdel="${esc(c.id)}" aria-label="Delete the comment by ${esc(c.by)}">Delete</button>` : ''}</div>`).join('')}</div>` : '<p class="sub pcfirst">Be the first to comment.</p>');
    $('pcCBox').hidden = false;
  }
  async function fetchPost() {
    const id = cur, n = ++asked; if (!id || !BHBC.online || !me()) return;
    try {
      const j = await BHBC.call('pcget', { id }); if (n !== asked || id !== cur) return;
      if (!j.ok) { if (j.gone) { gone = id; store(OKEY, { me: me(), list: kept().filter(x => x.id !== id) }); d.list = d.list.filter(x => x.id !== id); full = null; keep(); render(); drawPost(); refresh(); } else if (!full) drawPost(d.old ? '' : j.error || 'Could not open the post.'); return; }
      const f = { id, text: j.text, pics: j.pics, ed: j.ed, comments: j.comments }, same = full && full.ed === f.ed && full.text === f.text;
      const wait = full ? full.comments.filter(c => c.wait && !f.comments.some(x => x.id === c.id)) : [];
      keepFull(f); full = Object.assign({}, f, { comments: f.comments.concat(wait) }); const p = d.list.find(x => x.id === id); if (p) { p.nc = f.comments.length; p.ed = f.ed; keep(); } sig = sigOf(p);
      if (!p) { if (again !== id) { again = id; refresh(); } return; } // once: the list comes and draws it
      if (same) drawComments(); else drawPost(); // a video that is playing goes on
      markSeen(id);
    } catch (e) { if (n === asked && id === cur && !full) drawPost('Can’t load this post. Check your internet connection.'); }
  }
  // new data came in: look again only when this post changed
  function follow() {
    if (!cur) return; const p = d.list.find(x => x.id === cur);
    if (!p) { if (gone !== cur && !d.old) fetchPost(); else drawPost(); return; }
    if (!$('pcBody').querySelector('.pcpost') || headOf(p) !== drawn) drawPost();
    if (full && sigOf(p) !== sig) fetchPost();
  }
  document.addEventListener('viewchange', show);
  let view = ''; // the script may have been updated since
  document.addEventListener('viewchange', e => { const was = view; view = e.detail; if (view !== was && view === 'pastor' && d.old && BHBC.online && me()) refresh(); });
  $('pcBack').onclick = () => { location.hash = '#pastor'; };
  $('pcBody').addEventListener('error', e => { if (e.target.tagName === 'IMG') { const f = e.target.parentElement; if (f.id === 'pcPlay') e.target.remove(); else if (f.classList.contains('pccover')) f.remove(); else { f.classList.add('bad'); f.textContent = 'Photo'; } } }, true);
  $('pcBody').addEventListener('click', async e => {
    const b = e.target.closest('button'), p = d.list.find(x => x.id === cur); if (!b || !p) return;
    if (b.id === 'pcAgain') { drawPost(); fetchPost(); }
    else if (b.id === 'pcPlay') b.parentElement.innerHTML = player(p);
    else if (b.dataset.ph) PHOTOS.open(full ? full.pics : [{ fid: p.pic }], +b.dataset.ph, p.title);
    else if (b.id === 'pcEdit') openForm(p);
    else if (b.id === 'pcDel') {
      if (!confirm('Delete “' + p.title + '”? It is removed for everyone, with its comments and photos.')) return;
      if (await send({ t: 'pc', del: p.id }, b, 'Deleting…')) { d.list = d.list.filter(x => x !== p); store(OKEY, { me: me(), list: kept().filter(x => x.id !== p.id) }); keep(); render(); location.hash = '#pastor'; toast('Deleted.'); refresh(); }
    }
  });

  /* ---------- comments ---------- */
  const size = () => { const t = $('pcCText'); t.style.height = 'auto'; t.style.height = Math.min(180, Math.max(48, t.scrollHeight + 3)) + 'px'; $('pcCSend').disabled = !t.value.trim(); };
  $('pcCText').oninput = () => { $('pcCErr').textContent = ''; size(); };
  const op1 = async op => { const j = await BHBC.call('save', { ops: [op] }); if (!j.ok) throw Object.assign(new Error(j.error), { userMessage: String(j.error || '').replace(/^Error: /, '') }); if (j.rejected) throw Object.assign(new Error('no'), { userMessage: 'Your account can’t do this.' }); };
  const count = f => { const p = d.list.find(x => x.id === f.id); if (p) { p.nc = f.comments.filter(c => !c.wait).length; if (cur === f.id) sig = sigOf(p); keep(); render(); } };
  // it shows at once; when it can't be sent, the words go back in the box
  $('pcCSend').onclick = async () => {
    const t = $('pcCText').value.trim(), f = full; if (!t || !f) return;
    const c = { id: newId(), at: Date.now(), by: me(), text: t, del: true, wait: true };
    f.comments.push(c); $('pcCText').value = ''; $('pcCErr').textContent = ''; size(); drawComments();
    const now = () => cur === f.id && full ? full : f; saving++;
    try {
      await op1({ t: 'pcc', put: { id: c.id, post: f.id, text: t } });
      const g = now(), mine = g.comments.find(x => x.id === c.id); if (mine) delete mine.wait; else g.comments.push(Object.assign(c, { wait: undefined }));
      count(g); keepFull(Object.assign({}, g, { comments: g.comments.filter(x => !x.wait) })); if (cur === f.id) drawComments();
    } catch (e) {
      const g = now(); g.comments = g.comments.filter(x => x.id !== c.id);
      if (cur === f.id) { drawComments(); if (!$('pcCText').value.trim()) $('pcCText').value = t; size(); $('pcCErr').textContent = e.userMessage || 'Not sent. Check your internet connection, then tap Send again.'; } else toast('Your comment was not sent.');
    } finally { saving--; }
  };
  $('pcCm').addEventListener('click', async e => {
    const b = e.target.closest('[data-cdel]'), f = full; if (!b || !f) return; const c = f.comments.find(x => x.id === b.dataset.cdel);
    if (!c || !confirm(c.by === me() ? 'Delete your comment?' : 'Delete this comment by ' + c.by + '?')) return;
    if (await send({ t: 'pcc', del: c.id }, b, '…')) { const g = cur === f.id && full ? full : f; g.comments = g.comments.filter(x => x.id !== c.id); count(g); keepFull(g); if (cur === f.id) drawComments(); toast('Comment deleted.'); }
  });

  async function send(op, btn, label, msg, before) {
    saving++;
    try { return await busy(btn, label, async () => { if (before && (await before()) === false) return false; await op1(op); return true; }, msg); } finally { saving--; }
  }

  /* ---------- write or change ---------- */
  let F = null; // { id, isNew, live, kind, files }
  function openForm(p) {
    const f = p && full && full.id === p.id ? full : null, k = load(DKEY), left = k && k.me === me() && k.id === (p ? p.id : 'new') ? k : null;
    F = { id: p ? p.id : newId(), isNew: !p, live: !!p && !p.draft, kind: left ? left.kind : p ? p.kind : 'blog', files: f ? f.pics.map(x => Object.assign({ mime: 'image/jpeg' }, x)) : [] };
    $('pcTitle').textContent = p ? 'Change post' : 'New post'; $('pcName').value = left ? left.title : p ? p.title : ''; $('pcText').value = left ? left.text : f ? f.text : ''; $('pcLink').value = left ? left.link : p && p.yt ? (p.tall ? 'https://www.youtube.com/shorts/' : 'https://youtu.be/') + p.yt : '';
    $('pcErr').textContent = ''; $('pcKind').hidden = !F.isNew; $('pcDraft').hidden = F.live; lock(false);
    drawForm(); drawFiles(); openModal('pcModal', 'pcCancel');
  }
  const lock = on => { $('pcSave').disabled = $('pcDraft').disabled = on; $('pcIn').inert = on; };
  function drawForm() {
    const v = F.kind === 'vlog', id = v && ytId($('pcLink').value);
    $('pcBlog').setAttribute('aria-pressed', String(!v)); $('pcVlog').setAttribute('aria-pressed', String(v));
    $('pcLinkBox').hidden = !v; $('pcPicBox').hidden = v; $('pcTextL').textContent = v ? 'About this video (optional)' : 'Text';
    $('pcSeen').hidden = !id; const src = id ? ytPic(id) : ''; if (id && $('pcSeen').firstElementChild.getAttribute('src') !== src) $('pcSeen').firstElementChild.src = src;
    $('pcLinkTip').textContent = !v ? '' : id ? 'Video found.' : $('pcLink').value.trim() ? 'This is not a YouTube video link.' : 'In YouTube, tap Share, then Copy link. Set the video to Public or Unlisted.';
    $('pcSave').textContent = F.live ? 'Save' : 'Post now';
  }
  const faceOf = f => f.fid ? drive(f.fid, 400) : f.url || (f.url = URL.createObjectURL(f.file));
  const drop = f => { if (f.url) { URL.revokeObjectURL(f.url); delete f.url; } };
  function drawFiles() {
    const n = F.files.length;
    $('pcFiles').innerHTML = n ? '<div class="anthumbs">' + F.files.map((f, i) => `<div><img src="${esc(faceOf(f))}" alt="Photo ${i + 1}">${i ? '' : '<em>Cover</em>'}<button data-i="${i}" type="button" aria-label="Remove photo ${i + 1}"></button></div>`).join('') + '</div>' : '';
    $('pcUp').hidden = n >= MAX_PICS; $('pcUpT').textContent = n ? 'Add more photos' : 'Add photos'; $('pcUpN').textContent = n ? plural(n, 'photo') + ' of ' + MAX_PICS + '. The first one is the cover.' : 'The first photo is the cover.';
  }
  const stash = () => { if (!F) return; const title = $('pcName').value, text = $('pcText').value, link = $('pcLink').value; if (title.trim() || text.trim() || link.trim()) store(DKEY, { me: me(), id: F.isNew ? 'new' : F.id, kind: F.kind, title, text, link }); else localStorage.removeItem(DKEY); };
  $('pcName').oninput = $('pcText').oninput = stash; $('pcLink').oninput = () => { stash(); drawForm(); };
  $('pcBlog').onclick = () => { F.kind = 'blog'; stash(); drawForm(); }; $('pcVlog').onclick = () => { F.kind = 'vlog'; stash(); drawForm(); };
  // put "# " or "> " in front of the lines that are selected, or take it away again
  const mark = ch => { const t = $('pcText'), v = t.value, a = v.lastIndexOf('\n', t.selectionStart - 1) + 1, z0 = v.indexOf('\n', t.selectionEnd), z = z0 < 0 ? v.length : z0, ls = v.slice(a, z).split('\n');
    const on = ls.every(l => l.startsWith(ch)), s = ls.map(l => on ? l.replace(/^[#>]\s*/, '') : ch + ' ' + l.replace(/^[#>]\s*/, '')).join('\n');
    t.focus(); t.setRangeText(s, a, z, 'end'); stash(); };
  $('pcH').onclick = () => mark('#'); $('pcV').onclick = () => mark('>');
  $('pcFiles').onclick = e => { const b = e.target.closest('[data-i]'); if (b) { F.files.splice(+b.dataset.i, 1).forEach(drop); $('pcErr').textContent = ''; drawFiles(); } };
  $('pcPick').addEventListener('change', async e => {
    const got = [...e.target.files], form = F, say = []; e.target.value = ''; $('pcErr').textContent = ''; lock(true);
    for (const f0 of got) {
      if (form.files.length >= MAX_PICS) { say.push('Up to ' + MAX_PICS + ' photos.'); break; }
      if (form === F) $('pcUpT').textContent = 'Getting the photos…';
      if (!/^image\//.test(f0.type || '')) { say.push(f0.name + ' is not a photo.'); continue; }
      const f = await smaller(f0); if (f.size > MAX_MB * 1048576) { say.push(f0.name + ' is over ' + MAX_MB + ' MB.'); continue; }
      form.files.push({ file: f, name: f.name, mime: f.type });
    }
    if (form !== F || $('pcModal').hidden) return;
    lock(false); $('pcErr').textContent = say.join(' '); drawFiles();
  });
  $('pcAdd').onclick = () => openForm(null);
  $('pcCancel').onclick = () => { if (F.sending) F.stop = true; closeModal('pcModal'); };
  async function submit(draft, btn) {
    const msg = $('pcErr'), title = $('pcName').value.trim(), text = $('pcText').value.trim(), v = F.kind === 'vlog', yt = v ? ytId($('pcLink').value) : '', tall = !!yt && isTall($('pcLink').value); msg.textContent = '';
    if (!title) { msg.textContent = 'Give it a title.'; $('pcName').focus(); return; }
    if (v && !yt && (!draft || $('pcLink').value.trim())) { msg.textContent = 'Paste the YouTube link of the video.'; $('pcLink').focus(); return; }
    if (!v && !text && !draft) { msg.textContent = 'Write something first.'; $('pcText').focus(); return; }
    const form = F, files = v ? [] : form.files, op = { t: 'pc', put: { id: form.id, kind: form.kind, title, text, yt, tall, draft } }, other = btn === $('pcSave') ? $('pcDraft') : $('pcSave');
    form.sending = true; other.disabled = true; $('pcIn').inert = true;
    const ok = await send(op, btn, draft || form.live ? 'Saving…' : 'Posting…', msg, async () => { if ((await uploadAll(files, 'pcfile', btn, form)) === false) return false; op.put.pics = files.map(f => ({ fid: f.fid, name: f.name })); });
    form.sending = false; if (form === F) { other.disabled = false; $('pcIn').inert = false; }
    if (!ok) { if (form.stop) { form.files.forEach(drop); toast('Stopped. Nothing was ' + (draft || form.live ? 'saved.' : 'posted.')); } return; }
    form.files.forEach(drop); localStorage.removeItem(DKEY); if (form === F && !form.stop) closeModal('pcModal');
    // show it at once; the spreadsheet's copy follows
    const was = d.list.find(x => x.id === form.id), plain = text.replace(/^[#>]\s*/gm, '').replace(/\s+/g, ' ').trim(), at = Date.now();
    const p = { id: form.id, at: form.live && was ? was.at : at, draft: draft && !form.live, kind: form.kind, title, by: was ? was.by : me(), ex: plain.length > 180 ? plain.slice(0, 180).replace(/\s+\S*$/, '') + '…' : plain, mins: Math.max(1, Math.round(plain.split(' ').length / 200)), pic: files[0] ? files[0].fid : '', yt, tall, nc: was ? was.nc : 0, nl: draft && !form.live || !d.list.some(x => x.nl !== undefined) ? undefined : was && was.nl || 0, liked: !!(was && was.liked), ed: at, own: was ? was.own : true, edit: true };
    d.list = [p].concat(d.list.filter(x => x !== was)).sort((x, y) => y.at - x.at); keep();
    const old = full && full.id === p.id ? full : kept().find(x => x.id === p.id), f = { id: p.id, text, pics: op.put.pics, ed: at, comments: old ? old.comments : [] }; keepFull(f);
    if (cur === p.id) { full = f; sig = sigOf(p); drawPost(); } else fil = p.draft ? 'draft' : 'all';
    render(); toast(p.draft ? 'Draft saved.' : form.live ? 'Post saved.' : 'Posted. Everyone can see it now.'); refresh();
  }
  $('pcSave').onclick = e => submit(false, e.currentTarget);
  $('pcDraft').onclick = e => submit(true, e.currentTarget);

  ['pcList', 'pcBody'].forEach(id => LIKES.wire($(id), x => d.list.find(p => p.id === x), keep));
  window.PASTOR = { get old() { return !!d.old; } };
  render(); renderMe(); show();
})();
