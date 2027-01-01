/* Hopefuls tab (was Ministries): announcements. Super Users, and people they choose on the Admin tab, write them for one or more groups; the script sends each person only the ones
   for their groups. Admin tab: the groups (Super User only). New announcements show on the Me tab until they are read. */
'use strict';
(function () {
  const AKEY = 'bhbc-ann', DKEY = 'bhbc-ann-draft', MAX_FILES = 5, UPS = 3, MAX_MB = 10, NEW_DAYS = 30;
  const { when, low, day, text, remove, gone, rows: listOf, bin, pen } = BHBC_POST;
  const me = () => (BHBC.me && BHBC.me.name) || '';
  const plural = (n, w, p) => n + ' ' + (n === 1 ? w : p || w + 's');
  const isPic = f => /^image\//.test(f.mime || '');
  const link = f => 'https://drive.google.com/uc?export=' + (/^image\/|pdf/.test(f.mime || '') ? 'view' : 'download') + '&id=' + encodeURIComponent(f.fid);
  const to64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = rej; r.readAsDataURL(blob); });
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const EXT = { pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };
  const EMPTY = { list: [], post: false };

  let d = EMPTY, seen = new Set(), dots = new Set(), fil = 'me', saving = 0, many = 20, cur = '', listY = 0; // many: how many posts are drawn; more come in while scrolling. cur: the id of the open one
  const c0 = load(AKEY);
  if (c0 && c0.me === me() && c0.d && Array.isArray(c0.d.list)) { d = c0.d; seen = new Set(c0.seen || []); }
  const keep = () => store(AKEY, { me: me(), d, seen: [...seen] });
  const refresh = () => { if (typeof window.pull === 'function') window.pull(); };

  document.addEventListener('bhbcdata', e => {
    const x = e.detail || {};
    if (saving) return;
    // a script from before announcements sends nothing: the page says so
    d = x.ann || (x.me ? Object.assign({ old: true }, EMPTY) : d);
    d.list = d.list.filter(a => !gone.has(a.id)); d.list.forEach(a => { if (a.seen) seen.add(a.id); }); LIKES.fresh(d.list); keep(); render(); drawGroups(); setTimeout(ahead, 1500);
  });
  // the photos of the newest posts, before anyone opens the page
  const ahead = () => { if (!document.hidden) PHOTOS.ahead(d.list.filter(a => a.st === 'live' && a.forMe).slice(0, 6).flatMap(a => PHOTOS.tiles(a.files.filter(isPic))).slice(0, 15)); };

  /* ---------- Notifications ---------- */
  const fresh = () => { const cut = Date.now() - NEW_DAYS * 864e5; return d.list.filter(a => a.st === 'live' && a.forMe && !a.own && a.at > cut && !seen.has(a.id)); };
  function renderMe() {
    const cut = Date.now() - NEW_DAYS * 864e5;
    BHBC_NOTE.set('ann', !me() ? [] : d.list.filter(a => a.st === 'live' && a.forMe && !a.own && a.at > cut).map(a => ({ id: a.id, at: a.at, fresh: !seen.has(a.id), t: 'New announcement', s: [a.title, when(a.at)], go: () => show(a.id) })), read);
  }
  const read = ids => { ids.forEach(id => seen.add(id)); keep(); renderMe(); };
  function markSeen(ids) {
    ids = ids.filter(id => !seen.has(id)); if (!ids.length || !BHBC.online || !me()) return;
    read(ids);
    BHBC.call('save', { ops: [{ t: 'annseen', ids }] }).catch(() => {});
  }
  // from the Notifications page: this announcement, open; cm: with its comments
  const href = id => '#announce?a=' + encodeURIComponent(id);
  function show(id, cm) {
    const a = d.list.find(x => x.id === id); if (!a) { toast('This announcement is no longer here.'); return; }
    location.hash = href(id);
    if (cm) setTimeout(() => COMMENTS.open(a, x => d.list.find(y => y.id === x), keep), 80);
  }
  // the address says which one is open, so the phone's Back button goes to the list
  function turn() {
    const m = location.hash.match(/^#announce\?a=([^&]+)/); let id = ''; try { id = m ? decodeURIComponent(m[1]) : ''; } catch (e) { /* not an address of ours */ }
    if (id === cur) return; if (!cur) listY = scrollY; cur = id; if (cur) scrollTo(0, 0); else { render(); scrollTo(0, listY); }
  }
  $('anBack').onclick = () => { location.hash = '#announce'; };
  window.BHBC_ANN = { show, get cur() { return cur; }, get news() { return d.list.filter(a => a.st === 'live' && a.forMe); } };
  // opening the page counts as reading what is new there; the dots stay until you leave
  const onPage = () => document.body.dataset.view === 'announce' && !document.hidden;
  function seenOnPage() { if (!onPage() || (!cur && fil !== 'me')) return; const ids = fresh().map(a => a.id).filter(id => !cur || id === cur); if (!ids.length) return; ids.forEach(id => dots.add(id)); markSeen(ids); render(); }
  // the script may have been updated since: look again when one of these pages opens
  // (only on a real change of page: loading data announces the same page again)
  let view = '';
  document.addEventListener('viewchange', e => {
    const was = view; view = e.detail;
    if (view !== was && (view === 'announce' || view === 'groups') && (d.old || (view === 'groups' && !d.people)) && BHBC.online && me()) refresh();
  });
  document.addEventListener('viewchange', e => { if (e.detail !== 'announce') { dots.clear(); cur = ''; return; } turn(); render(); });
  document.addEventListener('visibilitychange', seenOnPage);

  /* ---------- the list ---------- */
  const FIL = [['me', 'For me', a => a.st === 'live' && a.forMe], ['own', 'Posted by me', a => a.st === 'live' && a.own], ['later', 'Scheduled', a => a.st === 'later'], ['draft', 'Drafts', a => a.st === 'draft'], ['all', 'All', a => a.st === 'live']];
  const older = () => { many += 20; render(); };
  let drawn = ''; // the list on screen: drawn again only when something in it changed
  const near = window.IntersectionObserver ? new IntersectionObserver(es => { if (es.some(x => x.isIntersecting && x.target.isConnected)) { near.disconnect(); older(); } }, { rootMargin: '900px' }) : null;
  function render() {
    if (near) near.disconnect();
    renderMe();
    const sup = BHBC.me && BHBC.me.access === 'super';
    $('anAdd').hidden = !d.post;
    const shown = !d.post ? [] : FIL.filter(f => f[0] === 'me' || f[0] === 'own' || (f[0] === 'all' ? sup : d.list.some(f[2])));
    if (!shown.some(f => f[0] === fil)) fil = 'me';
    $('anFil').innerHTML = shown.map(f => `<button type="button" data-f="${f[0]}" aria-pressed="${f[0] === fil}">${f[1]}</button>`).join('');
    const rows = d.list.filter(FIL.find(f => f[0] === fil)[2]);
    if (fil === 'later') rows.reverse();
    const html = rows.length ? listOf(rows.slice(0, many), line) + (rows.length > many ? '<button type="button" class="anmore anolder" data-older="1">Show older announcements</button>' : '') : d.old ? oldScript('Announcements are') :
      `<div class="card pad mnempty"><p>No announcements yet.</p><p class="sub">${d.post ? 'Tap Create to write the first one.' : 'New announcements for you show here.'}</p></div>`;
    if (html !== drawn) { drawn = html; $('anList').innerHTML = html; }
    $('p-announce').classList.toggle('one', !!cur); $('anRead').hidden = !cur;
    if (cur) { const a = d.list.find(x => x.id === cur); PHOTOS.redraw($('anBody'), a ? card(a) : `<div class="card pad mnempty"><p>${me() && !d.list.length ? 'Loading…' : 'This announcement is no longer here.'}</p></div>`); } else $('anBody').innerHTML = '';
    if (window.BHBC_DESK) BHBC_DESK.ann(rows);
    const o = $('anList').querySelector('.anolder'); if (o && near) near.observe(o);
    seenOnPage();
  }
  const isNew = a => dots.has(a.id) || (a.forMe && fresh().includes(a));
  const faceBy = n => window.BHBC_AV ? BHBC_AV(n) : '';
  const timeOf = (a, f) => a.st === 'draft' ? 'Draft' : a.st === 'later' ? 'Goes out ' + low(when(a.at)) : f(a.at);
  // one row of the list. Where your own posts are kept, each has a trash button
  function line(a) {
    const pics = a.files.filter(isPic), n = a.files.length - pics.length;
    return { id: a.id, href: href(a.id), title: a.title, lead: faceBy(a.by), dot: fil === 'me' && isNew(a), del: a.edit && fil !== 'me',
      lines: [a.msg.replace(/\s+/g, ' ').trim().slice(0, 120) || (n ? plural(n, 'file') : pics.length > 1 ? plural(pics.length, 'photo') : ''), timeOf(a, day)], end: pics.length ? `<img class="psi" src="${PHOTOS.src(pics[0], 600)}" alt="" loading="lazy">` : '' };
  }
  // the page of one announcement
  function card(a) {
    const pics = a.files.filter(isPic), files = a.files.filter(f => !isPic(f));
    return `<article class="card ancard" data-id="${esc(a.id)}"><h2>${esc(a.title)}</h2>
      <div class="anwho">${faceBy(a.by)}<span><b>${esc(a.by)}</b><small>${esc(timeOf(a, when))}</small></span>${a.edit ? pen(a.id, a.title) + bin(a.id, a.title) : ''}</div>
      ${a.msg ? `<p class="anmsg">${text(a.msg)}</p>` : ''}
      ${PHOTOS.grid(pics)}
      ${files.length ? `<div class="anfiles">${files.map(f => `<a class="mnf ${/pdf/.test(f.mime) ? 'pdf' : 'doc'}" href="${link(f)}" target="_blank" rel="noopener">${esc(f.name)}</a>`).join('')}</div>` : ''}
      ${a.tags.length ? `<div class="antags">${a.tags.map(t => `<span class="antag">${esc(t)}</span>`).join('')}</div>` : ''}
      <div class="anft">${LIKES.btn(a)}${COMMENTS.btn(a)}</div></article>`;
  }
  $('anFil').onclick = e => { const b = e.target.closest('[data-f]'); if (b) { fil = b.dataset.f; many = 20; render(); } };
  $('anList').addEventListener('error', e => { if (e.target.className === 'psi') e.target.remove(); }, true);
  $('anBody').addEventListener('error', e => { if (e.target.tagName === 'IMG' && e.target.closest('.phgrid')) { const f = e.target.parentElement; f.classList.add('bad'); f.textContent = 'Photo'; } }, true);
  const act = e => {
    const b = e.target.closest('button'); if (!b || b.dataset.like || b.dataset.cm) return;
    if (b.dataset.older) { older(); return; }
    const a = d.list.find(x => x.id === (b.dataset.edit || b.dataset.del || cur)); if (!a) return;
    if (b.dataset.ph) { PHOTOS.open(a.files.filter(isPic), +b.dataset.ph, a.title); return; }
    if (b.dataset.edit) { openForm(a); return; }
    if (!b.dataset.del) return;
    if (!BHBC.online) { toast('You need internet to delete this.'); return; }
    remove({ id: a.id, title: a.title, op: { t: 'ann', del: a.id }, done: refresh,
      hide() { d.list = d.list.filter(x => x.id !== a.id); keep(); if (cur === a.id) location.hash = '#announce'; else render(); },
      back() { d.list = [a].concat(d.list.filter(x => x.id !== a.id)).sort((x, y) => y.at - x.at); keep(); render(); } });
  };
  $('anList').addEventListener('click', act); $('anBody').addEventListener('click', act);

  [LIKES, COMMENTS].forEach(x => x.wire($('anBody'), id => d.list.find(a => a.id === id), keep));
  window.ANNS = { get tab() { return !!d.tab; } };

  // one change to the spreadsheet; true when it was saved
  async function send(op, btn, label, msg, before) {
    saving++;
    try {
      return await busy(btn, label, async () => {
        if (before && (await before()) === false) return false;
        const j = await BHBC.call('save', { ops: [op] });
        if (!j.ok) throw Object.assign(new Error(j.error), { userMessage: String(j.error || 'Not saved. Please try again.').replace(/^Error: /, '') });
        if (j.rejected) { toast('Your account can’t change this.'); return false; }
        return true;
      }, msg);
    } finally { saving--; }
  }

  /* ---------- write or change ---------- */
  let F = null; // { id, isNew, live, to: Set, files: [{ fid, name, mime } | { file, name, mime }], later }
  const pad = n => String(n).padStart(2, '0');
  const local = ms => { const t = new Date(ms); return t.getFullYear() + '-' + pad(t.getMonth() + 1) + '-' + pad(t.getDate()) + 'T' + pad(t.getHours()) + ':' + pad(t.getMinutes()); };
  function openForm(a) {
    // text left in a new announcement that was closed by mistake comes back
    const k = !a && load(DKEY), left = k && k.me === me() ? k : null;
    F = { id: a ? a.id : newId(), isNew: !a, live: !!a && a.st === 'live', to: new Set(a ? a.to : left ? left.to : []), files: a ? a.files.map(f => Object.assign({}, f)) : [], later: !!a && a.st === 'later' };
    $('anTitle').textContent = a ? 'Change announcement' : 'New announcement';
    $('anName').value = a ? a.title : left ? left.title : ''; $('anMsg').value = a ? a.msg : left ? left.msg : '';
    const next = new Date(Date.now() + 864e5); next.setHours(8, 0, 0, 0);
    $('anAt').value = local(F.later ? a.at : next); $('anAt').min = local(Date.now());
    $('anWhen').hidden = F.live; $('anDraft').hidden = F.live || (!!a && a.st === 'later'); $('anErr').textContent = '';
    $('anSave').disabled = $('anDraft').disabled = $('anFiles').inert = $('anUpP').inert = $('anUpF').inert = false;
    drawForm(); drawFiles(); openModal('anModal', a ? 'anName' : 'anCancel');
  }
  function drawForm() {
    const gs = d.groups || [], all = F.to.has('all');
    $('anTo').innerHTML = gs.map(g => `<button type="button" data-g="${esc(g.id)}" aria-pressed="${F.to.has(g.id)}">${esc(g.name)}<small>${g.p.length}</small></button>`).join('');
    const who = new Set(); gs.forEach(g => { if (F.to.has(g.id)) g.p.forEach(i => who.add(i)); });
    $('anCount').textContent = !F.to.size ? 'Choose one or more groups.' : all ? 'Everyone who can log in will see this.' : plural(who.size, 'person', 'people') + ' will see this.';
    $('anNow').setAttribute('aria-pressed', String(!F.later)); $('anLater').setAttribute('aria-pressed', String(F.later)); $('anAt').hidden = !F.later;
    $('anSave').textContent = F.live ? 'Save' : F.later ? 'Schedule' : 'Post now';
  }
  // up to d.maxP photos and 5 files; a script from before that takes 5 in all
  const room = (form, pics) => d.maxP ? (pics ? d.maxP : MAX_FILES) - form.files.filter(f => isPic(f) === pics).length : MAX_FILES - form.files.length;
  const limit = pics => d.maxP ? 'Up to ' + (pics ? d.maxP + ' photos.' : MAX_FILES + ' files.') : 'Up to ' + MAX_FILES + ' photos and files.';
  const face = f => f.fid ? 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(f.fid) + '&sz=w400' : f.url || (f.url = URL.createObjectURL(f.file));
  const drop = f => { if (f.url) { URL.revokeObjectURL(f.url); delete f.url; } };
  function drawFiles() {
    const rows = F.files.map((f, i) => [f, i]), n = rows.filter(x => isPic(x[0])).length;
    $('anFiles').innerHTML = (n ? '<div class="anthumbs">' + rows.filter(x => isPic(x[0])).map(([f, i], k) => `<div><img src="${esc(face(f))}" alt="Photo ${k + 1}"><button data-i="${i}" type="button" aria-label="Remove photo ${k + 1}"></button></div>`).join('') + '</div>' : '') +
      rows.filter(x => !isPic(x[0])).map(([f, i]) => `<div class="mnfl"><span class="mnf ${/pdf/.test(f.mime) ? 'pdf' : 'doc'}">${esc(f.name)}</span><button class="linkb" data-i="${i}" type="button" aria-label="Remove ${esc(f.name)}">Remove</button></div>`).join('');
    $('anUpP').hidden = room(F, true) < 1; $('anUpF').hidden = room(F, false) < 1; $('anUpPT').textContent = F.prep || (n ? 'Add more photos' : 'Add photos');
    $('anUpN').textContent = n ? plural(n, 'photo') + (d.maxP ? ' of ' + d.maxP : '') : 'You can choose several photos at once.';
    $('anSave').disabled = $('anDraft').disabled = !!F.prep;
  }
  const stash = () => { if (!F || !F.isNew) return; const title = $('anName').value, msg = $('anMsg').value; if (title.trim() || msg.trim()) store(DKEY, { me: me(), title, msg, to: [...F.to] }); else localStorage.removeItem(DKEY); };
  $('anName').oninput = $('anMsg').oninput = stash;
  $('anTo').onclick = e => { const b = e.target.closest('[data-g]'); if (!b) return; const g = b.dataset.g;
    if (F.to.has(g)) F.to.delete(g); else { if (g === 'all') F.to.clear(); else F.to.delete('all'); F.to.add(g); }
    stash(); drawForm(); const n = $('anTo').querySelector(`[data-g="${CSS.escape(g)}"]`); if (n) n.focus(); };
  $('anNow').onclick = () => { F.later = false; drawForm(); };
  $('anLater').onclick = () => { F.later = true; drawForm(); $('anAt').scrollIntoView({ block: 'center' }); };
  $('anFiles').onclick = e => { const b = e.target.closest('[data-i]'); if (b && !F.prep) { F.files.splice(+b.dataset.i, 1).forEach(drop); $('anErr').textContent = ''; drawFiles(); } };
  $('anFiles').addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.replaceWith(Object.assign(document.createElement('span'), { textContent: 'Photo' })); }, true);
  // phone photos are made smaller before they are sent; a kind the browser can't open is sent as it is
  async function smaller(f) {
    try {
      const im = await createImageBitmap(f, { imageOrientation: 'from-image' }), k = Math.min(1, 1600 / Math.max(im.width, im.height));
      if (k === 1 && f.size < 600000) return f;
      const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
      const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .85));
      return b ? new File([b], f.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : f;
    } catch (e) { return f; }
  }
  const pick = pics => async e => {
    const got = [...e.target.files], form = F; e.target.value = ''; $('anErr').textContent = ''; if (pics && form.prep) return;
    let n = 0, left = 0;
    for (const f0 of got) {
      n++;
      if (room(form, pics) < 1) { left = got.length - n + 1; break; }
      if (pics && form === F) { form.prep = got.length > 1 ? 'Getting ' + n + ' of ' + got.length + '…' : 'Getting the photo…'; $('anUpPT').textContent = form.prep; $('anSave').disabled = $('anDraft').disabled = true; }
      const mime = f0.type || EXT[(f0.name.split('.').pop() || '').toLowerCase()] || '';
      if (pics ? !/^image\//.test(mime) : !Object.values(EXT).includes(mime)) { $('anErr').textContent = f0.name + (pics ? ' is not a photo.' : ' is not a PDF, Word, Excel or PowerPoint file.'); continue; }
      const f = pics ? await smaller(f0) : f0;
      if (f.size > MAX_MB * 1048576) { $('anErr').textContent = f0.name + ' is over ' + MAX_MB + ' MB.'; continue; }
      form.files.push({ file: f, name: f.name, mime: f.type || mime });
    }
    if (pics) form.prep = '';
    if (form !== F) { form.files.forEach(drop); return; }
    if (left) $('anErr').textContent = limit(pics) + ' ' + left + (left === 1 ? ' was' : ' were') + ' left out.';
    drawFiles();
  };
  $('anPickP').addEventListener('change', pick(true)); $('anPickF').addEventListener('change', pick(false));
  $('anAdd').onclick = () => openForm(null);
  $('anCancel').onclick = () => { if (F.sending) F.stop = true; closeModal('anModal'); };
  // sends the files that are not in Drive yet: three at a time; what was sent is kept, so a second try only sends the rest.
  // false when form.stop was set (Cancel). Used by Pastor's Corner too.
  async function uploadAll(files, action, btn, form, start) {
    const todo = files.filter(f => f.file), all = todo.length; let done = 0, bad = null;
    const tell = () => { if (all > 1) btn.innerHTML = '<span class="spin" aria-hidden="true"></span>' + (done < all ? (done + 1) + ' of ' + all + '…' : 'Saving…'); };
    const up = async f => {
      const j = await BHBC.call(action, { name: f.name, mime: f.mime, data: await to64(f.file) });
      if (!j.ok) throw Object.assign(new Error(j.error), { userMessage: j.error || 'The file was not uploaded. Please try again.' });
      f.fid = j.fid; f.name = j.name || f.name; delete f.file;
    };
    const next = async () => { while (todo.length && !bad && !form.stop) { const f = todo.shift(); try { await up(f); done++; tell(); } catch (e) { bad = bad || e; } } };
    if (all && start) start();
    tell(); await Promise.all(Array.from({ length: UPS }, next));
    if (form.stop) return false;
    if (bad) throw all > 1 ? Object.assign(new Error(bad.message), { userMessage: done + ' of ' + all + ' uploaded. ' + (bad.userMessage || 'Check the connection.') + ' Tap the button again to send the rest.' }) : bad;
    return true;
  }
  async function submit(draft, btn) {
    const msg = $('anErr'), title = $('anName').value.trim(), at = F.later && !draft ? new Date($('anAt').value).getTime() : 0; msg.textContent = '';
    if (!draft && !F.to.size) { msg.textContent = 'Choose who should see it.'; return; }
    if (!title) { msg.textContent = 'Give the announcement a title.'; $('anName').focus(); return; }
    if (F.later && !draft && !(at > Date.now())) { msg.textContent = 'Choose a date and time that is still to come.'; $('anAt').focus(); return; }
    const op = { t: 'ann', put: { id: F.id, title, msg: $('anMsg').value.trim(), to: [...F.to], draft, at } }, form = F;
    // nothing else can be tapped while it is sent, apart from Cancel, which stops the uploads
    form.sending = true; const other = btn === $('anSave') ? $('anDraft') : $('anSave'); other.disabled = true; $('anFiles').inert = $('anUpP').inert = $('anUpF').inert = true;
    const ok = await send(op, btn, draft ? 'Saving…' : F.live ? 'Saving…' : at ? 'Scheduling…' : 'Posting…', msg, async () => {
      if ((await uploadAll(form.files, 'annfile', btn, form, () => { if (form === F) $('anUpN').textContent = 'Uploading. Please keep the app open.'; })) === false) return false;
      op.put.files = form.files.map(f => ({ fid: f.fid, name: f.name, mime: f.mime }));
    });
    form.sending = false; if (form === F) { other.disabled = false; $('anFiles').inert = $('anUpP').inert = $('anUpF').inert = false; drawFiles(); }
    if (form.stop && !ok) { form.files.forEach(drop); toast(draft ? 'Draft not saved.' : 'Stopped. Nothing was posted.'); return; }
    if (!ok) return;
    form.files.forEach(drop);
    if (form.isNew) localStorage.removeItem(DKEY);
    closeModal('anModal'); fil = draft ? 'draft' : at ? 'later' : 'own';
    // show it at once; the spreadsheet's copy follows
    const was = d.list.find(a => a.id === form.id), name = Object.fromEntries((d.groups || []).map(g => [g.id, g.name]));
    const a = { id: form.id, at: form.live ? was.at : at || Date.now(), st: draft ? 'draft' : at ? 'later' : 'live', title, msg: op.put.msg, by: was ? was.by : me(), files: op.put.files, forMe: !!(was && was.forMe), own: was ? was.own : true, tags: op.put.to.map(g => name[g]), edit: true, to: op.put.to };
    if (a.st === 'live') ['nl', 'nc'].forEach(k => { if (d.list.some(x => x[k] !== undefined)) a[k] = was && was[k] || 0; }); a.liked = !!(was && was.liked);
    if (form.live && !a.own) fil = 'all';
    d.list = [a].concat(d.list.filter(x => x !== was)).sort((x, y) => y.at - x.at); keep(); if (cur && cur !== a.id) location.hash = '#announce'; render();
    toast(draft ? 'Draft saved.' : form.live ? 'Announcement saved.' : at ? 'Scheduled for ' + low(when(at)) + '.' : 'Announcement posted.'); refresh();
  }
  $('anSave').onclick = e => submit(false, e.currentTarget);
  $('anDraft').onclick = e => submit(true, e.currentTarget);

  /* ---------- Admin: groups ---------- */
  let G = null; // { id, users: Set }
  function drawGroups() {
    const gs = d.groups || [], row = (g, edit) => `<${edit ? `button type="button" data-g="${esc(g.id)}"` : 'div'} class="grrow"><span><b>${esc(g.name)}</b><small>${plural(g.p.length, 'person', 'people')}</small></span>${edit ? '<em>Change</em>' : ''}</${edit ? 'button' : 'div'}>`;
    const mine = gs.filter(g => !g.ready), ready = gs.filter(g => g.ready);
    $('grAdd').hidden = !d.people || !$('grAcc').hidden;
    $('grList').innerHTML = !d.people ? d.old ? oldScript('Groups are') : '<div class="card pad mnempty"><p>Loading…</p></div>' :
      `<h3 class="sech">Your groups</h3><div class="card">${mine.length ? mine.map(g => row(g, true)).join('') : '<div class="grrow"><span><small>None yet. Tap Add group to make one.</small></span></div>'}</div>` +
      `<h3 class="sech">Ready-made groups</h3><p class="sub">These follow the Team pages by themselves.</p><div class="card">${ready.map(g => row(g, false)).join('')}</div>`;
  }
  function countPeople() { $('grCount').textContent = 'People' + (G.users.size ? ' (' + G.users.size + ' chosen)' : ''); }
  function openGroup(g) {
    G = { id: g ? g.id : newId(), isNew: !g, users: new Set(g ? g.p.map(i => d.people[i].u) : []) };
    $('grTitle').textContent = g ? 'Change group' : 'Add a group'; $('grName').value = g ? g.name : ''; $('grSearch').value = ''; $('grErr').textContent = ''; $('grDel').hidden = !g;
    $('grPeople').innerHTML = d.people.slice().sort((a, b) => a.n.localeCompare(b.n)).map(p => `<label><input type="checkbox" value="${esc(p.u)}"${G.users.has(p.u) ? ' checked' : ''}><span>${esc(p.n)}</span></label>`).join('');
    countPeople(); openModal('grModal', 'grName');
  }
  $('grAdd').onclick = () => openGroup(null);
  $('grList').onclick = e => { const b = e.target.closest('[data-g]'); if (b) openGroup(d.groups.find(g => g.id === b.dataset.g)); };
  $('grPeople').onchange = e => { if (e.target.checked) G.users.add(e.target.value); else G.users.delete(e.target.value); countPeople(); };
  $('grSearch').oninput = e => { const q = e.target.value.trim().toLowerCase(); [...$('grPeople').children].forEach(l => { l.hidden = !l.textContent.toLowerCase().includes(q); }); };
  $('grCancel').onclick = () => closeModal('grModal');
  $('grSave').onclick = async e => {
    const name = $('grName').value.trim(); $('grErr').textContent = '';
    if (!name) { $('grErr').textContent = 'Give the group a name.'; $('grName').focus(); return; }
    if (!G.users.size) { $('grErr').textContent = 'Choose at least one person.'; return; }
    if (!(await send({ t: 'grp', put: { id: G.id, name, users: [...G.users] } }, e.currentTarget, 'Saving…', $('grErr')))) return;
    const p = d.people.map((x, i) => G.users.has(x.u) ? i : -1).filter(i => i >= 0), g = d.groups.find(x => x.id === G.id);
    if (g) { g.name = name; g.p = p; } else d.groups.push({ id: G.id, name, p });
    keep(); closeModal('grModal'); drawGroups(); toast(G.isNew ? 'Group added.' : 'Group saved.'); refresh();
  };
  $('grDel').onclick = async e => {
    const g = d.groups.find(x => x.id === G.id);
    if (!g || !confirm('Remove the group “' + g.name + '”? People who got its announcements only through this group won’t see them any more.')) return;
    if (!(await send({ t: 'grp', del: g.id }, e.currentTarget, 'Removing…', $('grErr')))) return;
    d.groups = d.groups.filter(x => x !== g); keep(); closeModal('grModal'); drawGroups(); toast('Group removed.'); refresh();
  };

  Object.assign(BHBC_POST, { smaller, uploadAll, to64 }); // for Pastor's Corner
  turn(); render(); drawGroups();
})();
