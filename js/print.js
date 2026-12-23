/* Printing Request, under Hopefuls. Anyone sends files to be printed; the Technical Team (a group in Admin, Groups) prints them and
   says when they are ready. The script sends each person only their own requests, and the team all of them. The files are private:
   they come through the script ('prnget'), there are no links.
   A request goes: sent, printing, ready, done. Its own page address: #print?t=todo|ready|mine */
'use strict';
(function () {
  const KEY = 'bhbc-prn', MAX_MB = 10, MAX_FILES = 6, me = () => (BHBC.me && BHBC.me.name) || '';
  const EXT = { pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', heic: 'image/heic', webp: 'image/webp' };
  const plural = (n, a, b) => n + ' ' + (n === 1 ? a : b || a + 's'), dOf = k => { const [y, m, x] = String(k).split('-').map(Number); return new Date(y, m - 1, x); };
  const kind = f => /^image\//.test(f.mime) ? 'IMG' : /pdf/.test(f.mime) ? 'PDF' : /word/.test(f.mime) ? 'DOC' : /excel|sheet/.test(f.mime) ? 'XLS' : 'PPT';
  const first = n => String(n).trim(); // Display Names are short already
  let d = null, seen = new Set(), F = null, R = null, tab = '';
  const c0 = window.BHBC && BHBC.online ? load(KEY) : null; if (c0 && c0.me === me()) { d = c0.d; seen = new Set(c0.seen || []); }
  const keep = () => store(KEY, { me: me(), d, seen: [...seen] });
  window.PRINTS = { get on() { return !!me() && !!d; } };

  /* ---------- the page ---------- */
  const specs = r => plural(r.c, 'copy', 'copies') + ', ' + (r.p === 'color' ? 'color' : 'black and white') + ', ' + r.z;
  const need = r => r.need ? 'Needed by ' + fmt(dOf(r.need), { weekday: 'short', month: 'short', day: 'numeric' }) : '';
  const day = t => fmt(new Date(t), { month: 'long', day: 'numeric' });
  const small = l => l.filter(Boolean).map(x => `<small>${esc(x)}</small>`).join('');
  const files = r => r.files.map((f, i) => `<button type="button" class="linkb prq" data-file="${i}">${r.files.length > 1 ? 'Download ' + esc(f.name) : 'Download'}</button>`).join('');
  const box = r => `<span class="prk" aria-hidden="true">${kind(r.files[0] || { mime: '' })}</span>`;
  function mineRow(r) {
    const st = { sent: 'Sent', printing: 'Printing', ready: '✓ Ready', done: '' }[r.st];
    return `<li class="prr" data-id="${esc(r.id)}">${box(r)}<div class="prx"><div class="prh"><b>${esc(r.t)}</b>${st ? `<span class="prs ${r.st}">${st}</span>` : ''}</div>${small([specs(r), r.st === 'done' ? 'Picked up ' + day(r.dat) : need(r), r.note ? '“' + r.note + '”' : ''])}${r.st === 'ready' && r.msg ? `<p class="prm">${esc(r.msg)}</p>` : ''}` +
      `<div class="prb">${r.st === 'ready' ? '<button type="button" class="linkb" data-do="done">I picked it up</button>' : r.st === 'sent' ? '<button type="button" class="linkb prq" data-do="cancel">Cancel request</button>' : ''}</div></div></li>`;
  }
  function teamRow(r) {
    const act = r.st === 'sent' ? ['printing', 'Start printing'] : r.st === 'printing' ? ['ready', 'Ready, tell ' + first(r.by)] : r.st === 'ready' ? ['done', 'Picked up'] : null;
    return `<li class="prr" data-id="${esc(r.id)}">${box(r)}<div class="prx"><b>${esc(r.t)}</b>${small(['From ' + r.by, specs(r), r.st === 'done' ? 'Picked up ' + day(r.dat) : need(r), r.note ? '“' + r.note + '”' : ''])}` +
      `<div class="prb">${act ? `<button type="button" class="linkb" data-do="${act[0]}">${esc(act[1])}</button>` : ''}${r.st !== 'done' ? files(r) : ''}${r.st === 'printing' ? '<button type="button" class="linkb prq" data-do="sent">Move back</button>' : ''}</div></div></li>`;
  }
  const list = (name, l, row) => l.length ? `<h3 class="nthd">${name}</h3><ul class="card prl">${l.map(row).join('')}</ul>` : '';
  const soon = (a, b) => (a.need ? +dOf(a.need) : 9e15) - (b.need ? +dOf(b.need) : 9e15) || a.at - b.at;
  function draw() {
    if (document.body.dataset.view !== 'print' || !d) return;
    const all = d.list, mine = all.filter(r => r.own), t = d.team ? tab || 'todo' : 'mine', at = st => all.filter(r => r.st === st), done = l => l.filter(r => r.st === 'done').sort((a, b) => b.dat - a.dat).slice(0, 15);
    const todo = at('sent').length + at('printing').length, tabs = [['todo', 'To print', todo], ['ready', 'Ready', at('ready').length], ['mine', 'My requests', 0]];
    $('prTabs').hidden = !d.team; $('prTabs').innerHTML = tabs.map(([k, n, c]) => `<button type="button" data-t="${k}" aria-pressed="${k === t}">${n}${c ? ' ' + c : ''}</button>`).join('');
    let h = '';
    if (t === 'mine') h = list(d.team ? 'Waiting' : 'My requests', mine.filter(r => r.st !== 'done').sort(soon), mineRow) + list('Done', done(mine), mineRow) || '<div class="card pad"><p>No printing requests yet.</p><p class="sub">Send a file and the Technical Team prints it for you.</p></div>';
    else if (t === 'ready') h = list('Waiting to be picked up', at('ready').sort((a, b) => a.rat - b.rat), teamRow) + list('Done', done(all), teamRow) || '<div class="card pad"><p>Nothing is waiting to be picked up.</p></div>';
    else h = (d.none ? `<div class="card pad"><p>There is no Technical Team yet, so new requests go to the Super Users.</p><p class="sub">In Admin, Groups, make a group with the name Technical Team.</p>${BHBC.me.access === 'super' ? '<a class="linkb" href="#groups">Open Groups</a>' : ''}</div>` : '') +
      list('Printing now', at('printing').sort(soon), teamRow) + list('New requests', at('sent').sort(soon), teamRow) || '<div class="card pad"><p>Nothing to print.</p></div>';
    $('prBody').innerHTML = h;
  }
  const go = t => { tab = t; if (location.hash !== '#print') location.hash = '#print'; draw(); };
  $('prTabs').onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; go(b.dataset.t); const n = $('prTabs').querySelector(`[data-t="${b.dataset.t}"]`); if (n) n.focus({ preventScroll: true }); };

  /* ---------- talking to the script ---------- */
  const oops = j => Object.assign(new Error(j.error), { userMessage: String(j.error || 'That didn’t work. Please try again.').replace(/^Error: /, '') });
  async function send(body) { const j = await BHBC.call('prn', body); if (!j.ok) { if (j.prn) take(j.prn); throw oops(j); } take(j.prn); if (j.later) BHBC.call('ssnotify').catch(() => {}); return j; }
  const say = e => toast(e.userMessage || 'That didn’t work. Check your internet, then try again.');
  $('prBody').addEventListener('click', async e => {
    const b = e.target.closest('button'), li = b && b.closest('[data-id]'), r = li && d.list.find(x => x.id === li.dataset.id); if (!r) return;
    if (!BHBC.online || !navigator.onLine) { toast('You need internet to do this.'); return; }
    const w = b.innerHTML, wait = t => { b.disabled = true; b.innerHTML = '<span class="spin" aria-hidden="true"></span>' + t; }, back = () => { if (b.isConnected) { b.disabled = false; b.innerHTML = w; } };
    if (b.dataset.file) {
      wait('Getting the file…');
      try { const j = await BHBC.call('prnget', { id: r.id, i: +b.dataset.file }); if (!j.ok) throw oops(j);
        const s = atob(j.data), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); saveFile(j.name, new Blob([u], { type: j.mime })); }
      catch (x) { say(x); }
      back(); return;
    }
    const st = b.dataset.do; if (!st) return;
    if (st === 'ready') { R = r; $('prdT').textContent = 'Ready for ' + first(r.by) + '?'; $('prdS').textContent = r.t + ', ' + plural(r.c, 'copy', 'copies'); $('prdMsg').value = ''; $('prdErr').textContent = ''; $('prdN').textContent = first(r.by) + ' gets a notification that the printing is ready.'; $('prdGo').textContent = 'Tell ' + first(r.by) + ' it’s ready'; openModal('prdModal', 'prdMsg'); return; }
    if (st === 'cancel' && !confirm('Cancel the request for “' + r.t + '”? The file is removed.')) return;
    wait('Saving…'); try { await send({ op: 'set', id: r.id, st }); toast({ printing: 'Moved to Printing now.', sent: 'Moved back to New requests.', done: 'Done.', cancel: 'Request cancelled.' }[st]); } catch (x) { say(x); } back();
  });
  $('prdNo').onclick = () => closeModal('prdModal');
  $('prdGo').onclick = () => busy($('prdGo'), 'Saving…', async () => { $('prdErr').textContent = ''; const n = first(R.by); await send({ op: 'set', id: R.id, st: 'ready', msg: $('prdMsg').value.trim() }); closeModal('prdModal'); toast(n + ' will see that it’s ready.'); }, $('prdErr'));

  /* ---------- a new request ---------- */
  const iso = x => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
  const size = n => n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
  function drawFiles() {
    $('prFiles').innerHTML = F.files.map((f, i) => `<div class="prf"><span class="prk" aria-hidden="true">${kind(f)}</span><span class="prx"><b>${esc(f.name)}</b><small>${size(f.size)}</small></span><button type="button" class="linkb" data-i="${i}" aria-label="Remove ${esc(f.name)}">Remove</button></div>`).join('');
    $('prUp').hidden = F.files.length >= MAX_FILES; $('prUpT').textContent = F.files.length ? 'Add another file' : 'Add files';
  }
  $('prAdd').onclick = () => {
    if (!BHBC.online || !navigator.onLine) { toast('You need internet to send a request.'); return; }
    F = { files: [] }; $('prCopies').value = '1'; $('prNeed').value = ''; $('prNeed').min = iso(new Date()); $('prColor').value = 'bw'; $('prPaper').value = 'A4'; $('prNote').value = ''; $('prErr').textContent = ''; drawFiles(); openModal('prModal', 'prNo');
  };
  $('prFiles').onclick = e => { const b = e.target.closest('[data-i]'); if (!b || F.sending) return; const f = F.files.splice(+b.dataset.i, 1)[0]; if (f.fid) BHBC.call('prndrop', { fids: [f.fid] }).catch(() => {}); drawFiles(); };
  $('prPick').onchange = async e => {
    const got = [...e.target.files], form = F; e.target.value = ''; $('prErr').textContent = '';
    for (let f of got) {
      if (form.files.length >= MAX_FILES) { $('prErr').textContent = 'You can add up to ' + MAX_FILES + ' files.'; break; }
      const mime = EXT[(f.name.split('.').pop() || '').toLowerCase()] || (/^image\//.test(f.type) || Object.values(EXT).includes(f.type) ? f.type : '');
      if (!mime) { $('prErr').textContent = f.name + ' is not a PDF, Word, Excel, PowerPoint file or a photo.'; continue; }
      if (f.size > MAX_MB * 1048576 && /^image\//.test(mime)) f = await BHBC_POST.smaller(f); // photos keep their full quality unless they are too big to send
      if (f.size > MAX_MB * 1048576) { $('prErr').textContent = f.name + ' is over ' + MAX_MB + ' MB.'; continue; }
      form.files.push({ file: f, name: f.name, mime: /^image\//.test(mime) ? f.type || mime : mime, size: f.size });
    }
    if (form === F) drawFiles();
  };
  const unused = form => { const fids = form.files.filter(f => f.fid).map(f => f.fid); if (fids.length) BHBC.call('prndrop', { fids }).catch(() => {}); };
  $('prNo').onclick = () => { if (F.sending) F.stop = true; else unused(F); closeModal('prModal'); };
  $('prSend').onclick = () => {
    const c = Math.round(+$('prCopies').value), form = F, nd = $('prNeed').value; $('prErr').textContent = '';
    const bad = !F.files.length ? ['Add a file first.', 'prPick'] : !(c >= 1 && c <= 999) ? ['Copies: type a number from 1 to 999.', 'prCopies'] : nd && nd < iso(new Date()) ? ['Needed by: choose today or a later day.', 'prNeed'] : null;
    if (bad) { $('prErr').textContent = bad[0]; $(bad[1]).focus(); return; }
    const req = { op: 'new', c, p: $('prColor').value, z: $('prPaper').value, need: nd, note: $('prNote').value.trim() };
    busy($('prSend'), 'Sending…', async () => {
      form.sending = true;
      try {
        if (!await BHBC_POST.uploadAll(form.files, 'prnfile', $('prSend'), form)) { unused(form); return; }
        await send(Object.assign(req, { files: form.files.map(f => ({ fid: f.fid, name: f.name, mime: f.mime })) }));
        if (F === form) closeModal('prModal'); if (d.team) go('mine'); toast('Sent. The Technical Team will see it.');
      } finally { form.sending = false; }
    }, $('prErr'));
  };

  /* ---------- notifications ---------- */
  const nid = r => r.own && r.rat ? 'pr.' + r.id + '.' + r.rat : 'pn.' + r.id;
  const read = ids => { ids.forEach(i => seen.add(i)); keep(); notes(); };
  function tapped(id, t) { if (!seen.has(id)) { read([id]); if (BHBC.online && !BHBC.me.viewAs) BHBC.call('save', { ops: [{ t: 'annseen', ids: [id] }] }).catch(() => {}); } go(t); }
  function notes() {
    const cut = Date.now() - 30 * 864e5, l = !me() || !d ? [] : d.list, out = [];
    l.forEach(r => {
      if (r.own && r.rat > cut) { const id = nid(r); out.push({ id, at: r.rat, fresh: r.st === 'ready' && !r.seen && !seen.has(id), t: 'Your printing is ready', s: [r.t, r.msg, BHBC_POST.when(r.rat)], go: () => tapped(id, 'mine') }); }
      else if (!r.own && d.get && r.at > cut) { const id = 'pn.' + r.id; out.push({ id, at: r.at, by: r.by, fresh: r.st === 'sent' && !r.seen && !seen.has(id), t: r.by + ' sent a printing request', s: [r.t, specs(r), need(r)], go: () => tapped(id, r.st === 'ready' || r.st === 'done' ? 'ready' : 'todo') }); }
    });
    BHBC_NOTE.set('prn', out, read);
  }
  // the section comes with the first answer of a script that knows it
  function take(x) { const was = !!d; d = x || null; if (d) { const on = new Set(d.list.map(nid)); seen.forEach(i => { if (!on.has(i)) seen.delete(i); }); } keep(); if (was !== !!d) setViews(viewOk, homeView); notes(); draw(); }
  document.addEventListener('bhbcdata', e => { const x = e.detail || {}; if (x.me) take(x.prn); });
  document.addEventListener('viewchange', e => { if (e.detail === 'print') { const t = new URLSearchParams(location.hash.split('?')[1] || '').get('t'); if (t) tab = t; draw(); } });
  if (window.BHBC && BHBC.online) BHBC.ready().then(() => { notes(); draw(); });
})();
