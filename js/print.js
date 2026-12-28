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
  let d = null, seen = new Set(), F = null, R = null, tab = '', out = []; // out: requests on their way to the script
  const c0 = window.BHBC && BHBC.online ? load(KEY) : null; if (c0 && c0.me === me()) { d = c0.d; seen = new Set(c0.seen || []); }
  const keep = () => store(KEY, { me: me(), d, seen: [...seen] });
  window.PRINTS = { get on() { return !!me() && !!d; } };

  /* ---------- the page ---------- */
  // Church related or personal. The note of a personal request starts with "Personal, 3 pages, 6 baht: ", so the spreadsheet shows it too.
  const PERS = /^Personal, (\d+ pages?), (\d+ baht):\s*/, BAHT = { bw: 1, color: 2 }, RATE = { bw: '1 baht per page', color: '2 baht per page' };
  const paid = r => { const m = PERS.exec(r.note || ''); return m ? 'Personal, ' + m[2] : ''; }, said = r => { const n = String(r.note || '').replace(PERS, ''); return n ? '“' + n + '”' : ''; };
  const specs = r => plural(r.c, 'copy', 'copies') + ', ' + (r.p === 'color' ? 'color' : 'black and white') + ', ' + r.z;
  const need = r => r.need ? 'Needed by ' + fmt(dOf(r.need), { weekday: 'short', month: 'short', day: 'numeric' }) : '';
  const day = t => fmt(new Date(t), { month: 'long', day: 'numeric' });
  const small = l => l.filter(Boolean).map(x => `<small>${esc(x)}</small>`).join('');
  const files = r => r.files.map((f, i) => `<button type="button" class="linkb prq" data-file="${i}">${r.files.length > 1 ? 'Download ' + esc(f.name) : 'Download'}</button>`).join('');
  const box = r => `<span class="prk" aria-hidden="true">${kind(r.files[0] || { mime: '' })}</span>`;
  function mineRow(r) {
    const st = { sent: 'Sent', printing: 'Printing', ready: '✓ Ready', done: '' }[r.st];
    return `<li class="prr" data-id="${esc(r.id)}">${box(r)}<div class="prx"><div class="prh"><b>${esc(r.t)}</b>${st ? `<span class="prs ${r.st}">${st}</span>` : ''}</div>${small([paid(r), specs(r), r.st === 'done' ? 'Picked up ' + day(r.dat) : need(r), said(r)])}${r.st === 'ready' && r.msg ? `<p class="prm">${esc(r.msg)}</p>` : ''}` +
      `<div class="prb">${r.st === 'ready' ? '<button type="button" class="linkb" data-do="done">I picked it up</button>' : r.st === 'sent' ? '<button type="button" class="linkb prq" data-do="cancel">Cancel request</button>' : ''}</div></div></li>`;
  }
  function teamRow(r) {
    const act = r.st === 'sent' ? ['printing', 'Start printing'] : r.st === 'printing' ? ['ready', 'Ready, tell ' + first(r.by)] : r.st === 'ready' ? ['done', 'Picked up'] : null;
    return `<li class="prr" data-id="${esc(r.id)}">${box(r)}<div class="prx"><b>${esc(r.t)}</b>${small(['From ' + r.by, paid(r), specs(r), r.st === 'done' ? 'Picked up ' + day(r.dat) : need(r), said(r)])}` +
      `<div class="prb">${act ? `<button type="button" class="linkb" data-do="${act[0]}">${esc(act[1])}</button>` : ''}${r.st !== 'done' ? files(r) : ''}${r.st === 'printing' ? '<button type="button" class="linkb prq" data-do="sent">Move back</button>' : ''}</div></div></li>`;
  }
  const outRow = o => `<li class="prr" data-out="${o.n}">${box(o.r)}<div class="prx"><div class="prh"><b>${esc(o.r.t)}</b><span class="prs">${o.bad ? 'Not sent' : 'Sending…'}</span></div>${small([paid(o.r), specs(o.r), o.bad || need(o.r)])}${o.bad ? '<div class="prb"><button type="button" class="linkb" data-again>Try again</button><button type="button" class="linkb prq" data-forget>Remove</button></div>' : ''}</div></li>`;
  const list = (name, l, row) => l.length ? `<section><h3 class="nthd">${name}</h3><ul class="card prl">${l.map(row).join('')}</ul></section>` : '';
  const soon = (a, b) => (a.need ? +dOf(a.need) : 9e15) - (b.need ? +dOf(b.need) : 9e15) || a.at - b.at;
  function draw() {
    if (document.body.dataset.view !== 'print' || !d) return;
    const all = d.list, mine = all.filter(r => r.own), t = d.team ? tab || 'todo' : 'mine', at = st => all.filter(r => r.st === st), done = l => l.filter(r => r.st === 'done').sort((a, b) => b.dat - a.dat).slice(0, 15);
    const todo = at('sent').length + at('printing').length, tabs = [['todo', 'To print', todo], ['ready', 'Ready', at('ready').length], ['mine', 'My requests', 0]];
    $('prTabs').hidden = !d.team; $('prTabs').innerHTML = tabs.map(([k, n, c]) => `<button type="button" data-t="${k}" aria-pressed="${k === t}">${n}${c ? ' ' + c : ''}</button>`).join('');
    let h = '';
    if (t === 'mine') h = list('Sending', out, outRow) + list(d.team ? 'Waiting' : 'My requests', mine.filter(r => r.st !== 'done').sort(soon), mineRow) + list('Done', done(mine), mineRow) || '<div class="card pad"><p>No printing requests yet.</p><p class="sub">Send a file and the Technical Team prints it for you.</p></div>';
    else if (t === 'ready') h = list('Waiting to be picked up', at('ready').sort((a, b) => a.rat - b.rat), teamRow) + list('Done', done(all), teamRow) || '<div class="card pad"><p>Nothing is waiting to be picked up.</p></div>';
    else h = (d.none ? `<div class="card pad"><p>There is no Technical Team yet, so new requests go to the Super Users.</p><p class="sub">In Admin, Groups, make a group with the name Technical Team.</p>${BHBC.me.access === 'super' ? '<a class="linkb" href="#groups">Open Groups</a>' : ''}</div>` : '') +
      list('Printing now', at('printing').sort(soon), teamRow) + list('New requests', at('sent').sort(soon), teamRow) || '<div class="card pad"><p>Nothing to print.</p></div>';
    $('prBody').innerHTML = h + (t === 'todo' ? qrCard() : ''); ahead();
  }
  const go = t => { tab = t; if (location.hash !== '#print') location.hash = '#print'; draw(); };
  $('prTabs').onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; go(b.dataset.t); const n = $('prTabs').querySelector(`[data-t="${b.dataset.t}"]`); if (n) n.focus({ preventScroll: true }); };

  /* ---------- talking to the script ---------- */
  const oops = j => Object.assign(new Error(j.error), { userMessage: String(j.error || 'That didn’t work. Please try again.').replace(/^Error: /, '') });
  /* the files the team will print are fetched ahead, while the list is open, and kept on this phone until the request is done:
     Download is then ready at once. Not with data saver on. */
  const STORE = 'bhbc-prn', mem = new Map(), at = (r, i) => '/prn-file/' + encodeURIComponent(r.id) + '/' + i, wait = []; let busyN = 0, tidied = '';
  const shelf = () => window.caches ? caches.open(STORE).catch(() => null) : Promise.resolve(null);
  function getFile(r, i) {
    const k = at(r, i); if (mem.has(k)) return mem.get(k);
    const go = (async () => {
      const c = await shelf(), hit = c && await c.match(k).catch(() => null); if (hit) return hit.blob();
      const j = await BHBC.call('prnget', { id: r.id, i }); if (!j.ok) throw oops(j);
      const s = atob(j.data), u = new Uint8Array(s.length); for (let n = 0; n < s.length; n++) u[n] = s.charCodeAt(n);
      const b = new Blob([u], { type: j.mime }); if (c && me()) c.put(k, new Response(b, { headers: { 'Content-Type': j.mime } })).catch(() => {}); return b;
    })();
    mem.set(k, go); go.catch(() => mem.delete(k)); return go;
  }
  function ahead() {
    if (!d.team || !BHBC.online || !navigator.onLine || (navigator.connection && navigator.connection.saveData)) return;
    let sum = 0; wait.length = 0;
    d.list.filter(r => r.st === 'sent' || r.st === 'printing').sort(soon).forEach(r => r.files.forEach((f, i) => { sum += f.n || 1e6; if (sum < 40e6 && !mem.has(at(r, i))) wait.push([r, i]); }));
    more();
  }
  function more() { while (busyN < 2 && wait.length) { const [r, i] = wait.shift(); busyN++; getFile(r, i).catch(() => {}).then(() => { busyN--; more(); }); } }
  // files of requests that are done or cancelled leave this phone
  async function tidy() {
    const on = new Set((!d || !d.team ? [] : d.list.filter(r => r.st !== 'done').flatMap(r => r.files.map((f, i) => at(r, i)))).concat(d && d.qr ? '/prn-qr/' + d.qr : [])), sig = [...on].join(); if (sig === tidied) return; tidied = sig;
    for (const k of mem.keys()) if (!on.has(k)) mem.delete(k);
    try { const c = await shelf(); if (c) for (const q of await c.keys()) if (!on.has(new URL(q.url).pathname)) c.delete(q); } catch (e) { /* no storage */ }
  }
  async function send(body) { const j = await BHBC.call('prn', body); if (!j.ok) { if (j.prn) take(j.prn); throw oops(j); } take(j.prn); if (j.later) BHBC.call('ssnotify').catch(() => {}); return j; }
  const say = e => toast(e.userMessage || 'That didn’t work. Check your internet, then try again.');
  $('prBody').addEventListener('click', async e => {
    const o = e.target.closest('[data-out]'); if (o && e.target.closest('button')) { const x = out.find(y => y.n === +o.dataset.out); if (!x) return; if (e.target.closest('[data-forget]')) { out = out.filter(y => y !== x); unused(x); draw(); } else push(x); return; }
    const b = e.target.closest('button'), li = b && b.closest('[data-id]'), r = li && d.list.find(x => x.id === li.dataset.id); if (!r) return;
    if (!b.dataset.file && (!BHBC.online || !navigator.onLine)) { toast('You need internet to do this.'); return; }
    const w = b.innerHTML, wait = t => { b.disabled = true; b.innerHTML = '<span class="spin" aria-hidden="true"></span>' + t; }, back = () => { if (b.isConnected) { b.disabled = false; b.innerHTML = w; } };
    if (b.dataset.file) {
      wait('Getting the file…');
      try { saveFile(r.files[+b.dataset.file].name, await getFile(r, +b.dataset.file)); }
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

  /* ---------- the payment QR code: private like the files, set by a Super User ---------- */
  let qrUp = false;
  function qrFile() {
    const k = '/prn-qr/' + d.qr; if (mem.has(k)) return mem.get(k);
    const go = (async () => {
      const c = await shelf(), hit = c && await c.match(k).catch(() => null); if (hit) return hit.blob();
      const j = await BHBC.call('prnqr'); if (!j.ok) throw oops(j);
      const s = atob(j.data), u = new Uint8Array(s.length); for (let n = 0; n < s.length; n++) u[n] = s.charCodeAt(n);
      const b = new Blob([u], { type: j.mime }); if (c && me()) c.put(k, new Response(b, { headers: { 'Content-Type': j.mime } })).catch(() => {}); return b;
    })();
    mem.set(k, go); go.catch(() => mem.delete(k)); return go;
  }
  async function drawQr() {
    const at = $('prQr'), form = F;
    if (!d.qr) { at.innerHTML = '<p class="hint">The payment QR code is not here yet. Please pay the Technical Team when you pick up your printing.</p>'; return; }
    at.innerHTML = '<p class="hint">Getting the QR code…</p>';
    try {
      const b = await qrFile(); if (F !== form) return; const u = URL.createObjectURL(b);
      at.innerHTML = `<img class="prqr" src="${u}" alt="QR code for the payment"><button type="button" class="linkb" id="prQrSave">Save QR code</button><p class="hint">Save it, then open it in your bank app and type the amount.</p>`;
      $('prQrSave').onclick = () => saveFile('Payment QR code.' + (b.type === 'image/png' ? 'png' : 'jpg'), b);
    } catch (e) { if (F !== form) return; at.innerHTML = '<p class="hint">The QR code could not be shown.</p><button type="button" class="linkb" id="prQrAgain">Try again</button>'; $('prQrAgain').onclick = drawQr; }
  }
  const qrCard = () => BHBC.me.access === 'super' && !BHBC.me.viewAs && d.qr != null ? `<section><h3 class="nthd">Payment QR code</h3><div class="card pad prqrc"><p>${d.qr ? 'Shown to people who ask for personal printing.' : 'Add a QR code, so people can pay for personal printing.'}</p><label class="linkb">${qrUp ? 'Saving…' : d.qr ? 'Replace' : 'Add QR code'}<input type="file" id="prQrPick" accept="image/*" class="vh"></label></div></section>` : '';
  $('prBody').addEventListener('change', async e => {
    if (e.target.id !== 'prQrPick' || !e.target.files[0] || qrUp) return; const f = e.target.files[0]; qrUp = true; draw();
    try {
      const im = await createImageBitmap(f, { imageOrientation: 'from-image' }).catch(() => { throw oops({ error: 'Choose a picture of the QR code.' }); }), k = Math.min(1, 1200 / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
      const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .92)), j = await BHBC.call('prnqrset', { mime: 'image/jpeg', data: await BHBC_POST.to64(b) }); if (!j.ok) throw oops(j);
      qrUp = false; take(j.prn); toast('The payment QR code is saved.');
    } catch (x) { qrUp = false; draw(); say(x); }
  });

  /* ---------- how many pages: photos are one page, a PDF says it itself, for the rest the person types it ---------- */
  async function pagesOf(f) {
    if (/^image\//.test(f.type) || /\.(jpe?g|png|heic|webp)$/i.test(f.name)) return 1; if (!/\.pdf$/i.test(f.name) && f.type !== EXT.pdf) return 0;
    try {
      const u = new Uint8Array(await f.arrayBuffer()), s = new TextDecoder('latin1').decode(u); let n = 0;
      const look = o => { if (/\/Type\s*\/Pages\b/.test(o)) { const m = /\/Count\s+(\d+)/.exec(o); if (m) n = Math.max(n, +m[1]); } };
      if (/\/Encrypt\b/.test(s)) return 0;
      s.split('endobj').forEach(o => look(o.split('stream')[0]));
      if (!n && window.DecompressionStream) for (const m of s.matchAll(/\/Type\s*\/ObjStm\b/g)) { // newer PDFs keep these lists packed
        const a = s.lastIndexOf(' obj', m.index), b = s.indexOf('stream', m.index), h = s.slice(a, b), from = b + (s[b + 6] === '\r' ? 8 : 7), to = s.indexOf('endstream', from), first = +(/\/First\s+(\d+)/.exec(h) || [])[1], N = +(/\/N\s+(\d+)/.exec(h) || [])[1], len = /\/Length\s+(\d+)(?!\s+\d+\s+R)/.exec(h);
        if (b < 0 || to < 0 || !first || !N) continue; let t = s.slice(from, to);
        if (/FlateDecode/.test(h)) t = await inflate(u.subarray(from, len ? from + +len[1] : to)); const num = t.slice(0, first).trim().split(/\s+/).map(Number);
        for (let i = 0; i < N; i++) look(t.slice(first + num[2 * i + 1], i + 1 < N ? first + num[2 * i + 3] : undefined));
      }
      return n;
    } catch (e) { return 0; }
  }
  async function inflate(u) { // what was unpacked before a stray end byte still counts
    const r = new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate')).getReader(), t = new TextDecoder('latin1'); let s = '';
    try { for (;;) { const { done, value } = await r.read(); if (done) break; s += t.decode(value, { stream: true }); } } catch (e) { /* the rest is not needed */ }
    return s;
  }

  /* ---------- a new request ---------- */
  const iso = x => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
  const size = n => n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
  function drawFiles() {
    $('prFiles').innerHTML = F.files.map((f, i) => `<div class="prf"><span class="prk" aria-hidden="true">${kind(f)}</span><span class="prx"><b>${esc(f.name)}</b><small>${size(f.size)}${f.bad ? '. Not uploaded yet' : f.file ? '. Uploading…' : '. Uploaded'}</small></span><button type="button" class="linkb" data-i="${i}" aria-label="Remove ${esc(f.name)}">Remove</button></div>`).join('');
    $('prUp').hidden = F.files.length >= MAX_FILES; $('prUpT').textContent = F.files.length ? 'Add another file' : 'Add files';
  }
  // A file is sent as soon as it is picked, three at a time, while the rest of the form is filled in.
  let ups = 0; const line = [];
  function sendUp(f) { f.bad = ''; f.up = new Promise(res => { line.push([f, res]); }); nextUp(); }
  async function nextUp() {
    if (ups >= 3 || !line.length) return; const [f, res] = line.shift(); if (f.off) { res(); nextUp(); return; } ups++;
    try { const j = await BHBC.call('prnfile', { name: f.name, mime: f.mime, data: await BHBC_POST.to64(f.file) }); if (!j.ok) throw oops(j); f.fid = j.fid; f.name = j.name || f.name; delete f.file; if (f.off) BHBC.call('prndrop', { fids: [f.fid] }).catch(() => {}); }
    catch (e) { f.bad = e.userMessage || 'Check your internet connection.'; }
    ups--; res(); f.on(); nextUp();
  }
  // photos: as sharp as an A4 page can show (300 dots an inch), but not the camera's full size
  async function fit(f) {
    try {
      if (f.size < 7e5) return f; const im = await createImageBitmap(f, { imageOrientation: 'from-image' }), k = Math.min(1, 3508 / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
      const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .88)); return b && b.size < f.size * .9 ? new File([b], f.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : f;
    } catch (e) { return f; }
  }
  // first what it is for, then (for personal printing) the rates, then the rest
  function step(n, at) { [1, 2, 3, 4].forEach(i => { $('prS' + i).hidden = i !== n; }); $('prModal').querySelector('.sheet').scrollTop = 0; if (at) $(at).focus({ preventScroll: true }); }
  const rate = () => { $('prKindT').textContent = F && F.pers ? 'Personal' : 'Church related'; $('prKindR').textContent = F && F.pers ? RATE[$('prColor').value] : ''; };
  const form3 = pers => { F.pers = pers; rate(); $('prSend').textContent = pers ? 'Continue' : 'Send request'; if (pers && d.qr) qrFile().catch(() => {}); step(3, 'prChange'); };
  $('prChurch').onclick = () => form3(false);
  $('prPers').onclick = () => step(2, 'prOn');
  $('prBack').onclick = () => step(1, 'prPers');
  $('prOn').onclick = () => form3(true);
  $('prChange').onclick = () => { if (!F.sending) step(1, F.pers ? 'prPers' : 'prChurch'); };
  $('prColor').addEventListener('change', rate);
  $('prAdd').onclick = () => {
    if (!BHBC.online || !navigator.onLine) { toast('You need internet to send a request.'); return; }
    F = { files: [] }; $('prCopies').value = '1'; $('prNeed').value = ''; $('prNeed').min = iso(new Date()); $('prColor').value = 'bw'; $('prPaper').value = 'A4'; $('prNote').value = ''; $('prErr').textContent = ''; drawFiles(); step(1); openModal('prModal', 'prNo1'); BHBC.call('ver').catch(() => {}); // wakes the script, so the first file doesn't wait for that
  };
  $('prFiles').onclick = e => { const b = e.target.closest('[data-i]'); if (!b || F.sending) return; unused({ files: F.files.splice(+b.dataset.i, 1) }); drawFiles(); };
  $('prPick').onchange = async e => {
    const got = [...e.target.files], form = F; e.target.value = ''; $('prErr').textContent = '';
    for (let f of got) {
      if (form.files.length >= MAX_FILES) { $('prErr').textContent = 'You can add up to ' + MAX_FILES + ' files.'; break; }
      const mime = EXT[(f.name.split('.').pop() || '').toLowerCase()] || (/^image\//.test(f.type) || Object.values(EXT).includes(f.type) ? f.type : '');
      if (!mime) { $('prErr').textContent = f.name + ' is not a PDF, Word, Excel, PowerPoint file or a photo.'; continue; }
      if (/^image\//.test(mime)) f = await fit(f);
      if (f.size > MAX_MB * 1048576) { $('prErr').textContent = f.name + ' is over ' + MAX_MB + ' MB.'; continue; }
      const x = { file: f, name: f.name, mime: /^image\//.test(mime) ? f.type || mime : mime, size: f.size, pages: pagesOf(f), on() { if (F === form && form.files.includes(x)) { drawFiles(); if (form.tell) form.tell(); } } };
      if (form.end) return; form.files.push(x); sendUp(x); if (form === F) drawFiles();
    }
  };
  const unused = form => { form.files.forEach(f => { f.off = true; }); const fids = form.files.filter(f => f.fid).map(f => f.fid); if (fids.length) BHBC.call('prndrop', { fids }).catch(() => {}); };
  $('prNo1').onclick = $('prNo').onclick = () => { F.end = true; unused(F); closeModal('prModal'); };
  // personal printing: how much, and the QR code, before it is sent
  const count = () => { const n = Math.round(+$('prPages').value); return n >= 1 && n <= 9999 ? n : 0; };
  function sum() {
    const n = count(), c = Math.round(+$('prCopies').value), p = $('prColor').value; F.baht = n * c * BAHT[p];
    $('prSum').textContent = n ? F.baht.toLocaleString('en') + ' baht' : '–'; $('prHow').textContent = n ? plural(n, 'page') + ' × ' + plural(c, 'copy', 'copies') + ' × ' + BAHT[p] + ' baht' : 'Type the number of pages first.';
  }
  async function pay() {
    const form = F, sig = F.files.map(f => f.name + f.size).join('|'); $('prPayErr').textContent = ''; step(4); $('prQr').innerHTML = '';
    if (F.sig !== sig) {
      F.sig = sig; F.typed = false; $('prPages').value = ''; $('prPagesH').textContent = 'Counting the pages…'; sum();
      const l = await Promise.all(F.files.map(f => f.pages)); if (F !== form || F.sig !== sig) return; const all = l.every(n => n > 0);
      if (!F.typed) $('prPages').value = all ? l.reduce((a, b) => a + b, 0) : ''; $('prPagesH').textContent = all ? 'Counted from your files. Please check it.' : 'All files together, for one copy.';
    }
    sum(); drawQr();
  }
  $('prPages').addEventListener('input', () => { F.typed = true; $('prPayErr').textContent = ''; sum(); });
  $('prPayBack').onclick = () => { if (!F.sending) step(3, 'prSend'); };
  $('prPay').onclick = () => { if (!count()) { $('prPayErr').textContent = 'Type the number of pages, from 1 to 9999.'; $('prPages').focus(); return; } submit($('prPay'), $('prPayErr')); };
  $('prSend').onclick = () => submit($('prSend'), $('prErr'));
  function submit(btn, err) {
    const c = Math.round(+$('prCopies').value), form = F, nd = $('prNeed').value; $('prErr').textContent = '';
    const bad = !F.files.length ? ['Add a file first.', 'prPick'] : !(c >= 1 && c <= 999) ? ['Copies: type a number from 1 to 999.', 'prCopies'] : nd && nd < iso(new Date()) ? ['Needed by: choose today or a later day.', 'prNeed'] : null;
    if (bad) { $('prErr').textContent = bad[0]; $(bad[1]).focus(); return; }
    if (F.pers && btn.id === 'prSend') { pay(); return; }
    const req = { op: 'new', id: Date.now().toString(36) + Math.random().toString(36).slice(2, 10), c, p: $('prColor').value, z: $('prPaper').value, need: nd, note: ((F.pers ? 'Personal, ' + plural(count(), 'page') + ', ' + F.baht + ' baht: ' : '') + $('prNote').value.trim()).trim() };
    busy(btn, 'Uploading…', async () => {
      form.sending = true; form.files.filter(f => f.file && f.bad).forEach(sendUp); drawFiles();
      form.tell = () => { const n = form.files.filter(f => !f.file).length, all = form.files.length; if (all > 1 && n < all) btn.innerHTML = '<span class="spin" aria-hidden="true"></span>Uploading ' + (n + 1) + ' of ' + all + '…'; };
      form.tell();
      try {
        await Promise.all(form.files.map(f => f.up)); if (form.end) return;
        const bad = form.files.filter(f => f.file); if (bad.length) throw Object.assign(new Error('up'), { userMessage: 'Not uploaded: ' + bad.map(f => f.name).join(', ') + '. ' + bad[0].bad + ' Tap Send request to try again.' });
      } finally { form.sending = false; form.tell = null; }
      // the files are there: the form closes now, the short request itself goes in the background
      const fs = form.files.map(f => ({ fid: f.fid, name: f.name, mime: f.mime, n: f.size })), t = fs[0].name.replace(/\.\w{2,5}$/, '') + (fs.length > 1 ? ' and ' + (fs.length - 1) + ' more' : '');
      const o = { n: Date.now(), files: form.files, r: Object.assign({ t }, req, { files: fs }) }; out.push(o); if (F === form) closeModal('prModal'); if (d.team) go('mine'); push(o);
    }, err);
  }
  async function push(o) {
    o.bad = ''; draw();
    try { await send(Object.assign({}, o.r)); out = out.filter(x => x !== o); draw(); toast('Sent. The Technical Team will see it.'); }
    catch (e) { o.bad = e.userMessage || 'Check your internet connection.'; draw(); toast('Your printing request was not sent. Please try again.'); }
  }
  addEventListener('beforeunload', e => { if (out.some(o => !o.bad)) e.preventDefault(); });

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
  function take(x) { const was = !!d; d = x || null; if (d) { const on = new Set(d.list.map(nid)); seen.forEach(i => { if (!on.has(i)) seen.delete(i); }); } keep(); if (was !== !!d) setViews(viewOk, homeView); notes(); draw(); tidy(); }
  document.addEventListener('bhbcdata', e => { const x = e.detail || {}; if (x.me) take(x.prn); });
  const show = () => { if (document.body.dataset.view !== 'print') return; const t = new URLSearchParams(location.hash.split('?')[1] || '').get('t'); if (t) tab = t; draw(); };
  document.addEventListener('viewchange', show); show(); // after a refresh the page is already on screen
  if (window.BHBC && BHBC.online) BHBC.ready().then(() => { notes(); draw(); });
})();
