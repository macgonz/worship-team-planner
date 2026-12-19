/* Finance: income and expenses in Thai Baht, weekly (Sunday to Saturday) and monthly reports.
   For people with "Finance" in the Access tab's Extra tabs column, and the Super User.
   Data: the "Finance" tab (one row per entry) and "Finance Categories". */
'use strict';
(function () {
  if (!(window.BHBC && BHBC.online)) return;
  const FKEY = 'bhbc-fin';
  const kOf = d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  const dOf = k => { const [y, m, d] = String(k).split('-').map(Number); return new Date(y, m - 1, d); };
  const isoOf = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  const today0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const me = () => (BHBC.me && BHBC.me.name) || '';
  const num = n => { n = Math.round(Number(n) * 100) / 100; return n.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }); };
  const baht = n => '฿' + num(n);
  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

  let fin = { rows: [], cats: { income: [], expense: [] } };
  let mode = 'month', anchor = today0();
  const c0 = load(FKEY);
  if (c0 && c0.me === me() && c0.fin) fin = c0.fin;

  /* ---------- the period shown ---------- */
  function range() {
    if (mode === 'week') { const s = new Date(anchor); s.setDate(s.getDate() - s.getDay()); const e = new Date(s); e.setDate(s.getDate() + 6); return [s, e]; }
    return [new Date(anchor.getFullYear(), anchor.getMonth(), 1), new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0)];
  }
  function label(long) {
    const [s, e] = range();
    if (mode === 'month') return fmt(s, { month: 'long', year: 'numeric' });
    const same = s.getMonth() === e.getMonth();
    const t = fmt(s, { month: long ? 'long' : 'short', day: 'numeric' }) + '–' + (same ? e.getDate() : fmt(e, { month: long ? 'long' : 'short', day: 'numeric' })) + ', ' + e.getFullYear();
    return long ? 'Week of ' + t : t;
  }
  function inRange() {
    const [s, e] = range();
    return fin.rows.filter(r => { const d = dOf(r.k); return d >= s && d <= e; }).sort((a, b) => dOf(a.k) - dOf(b.k));
  }
  const totals = rows => { const i = rows.filter(r => r.type === 'income').reduce((a, r) => a + r.amt, 0), x = rows.filter(r => r.type === 'expense').reduce((a, r) => a + r.amt, 0); return { inc: i, exp: x, net: Math.round((i - x) * 100) / 100 }; };
  function move(n) {
    if (mode === 'week') anchor.setDate(anchor.getDate() + 7 * n); else anchor = new Date(anchor.getFullYear(), anchor.getMonth() + n, 1);
    render();
  }

  /* ---------- page ---------- */
  function render() {
    $('fnWeek').setAttribute('aria-pressed', String(mode === 'week')); $('fnMonth').setAttribute('aria-pressed', String(mode === 'month'));
    $('fnLabel').textContent = label(false);
    const rows = inRange(), t = totals(rows);
    $('fnSum').innerHTML = `<div><b>${baht(t.inc)}</b><span>Cash in</span></div><div><b>${baht(t.exp)}</b><span>Expenses</span></div>` +
      `<div class="${t.net < 0 ? 'bad' : 'good'}"><b>${baht(Math.abs(t.net))}</b><span>${t.net < 0 ? 'Deficit' : 'Surplus'}</span></div>`;
    $('fnSub').textContent = rows.length ? rows.length + (rows.length === 1 ? ' entry' : ' entries') + ' · Thai Baht' : 'Income and expenses, in Thai Baht.';
    if (!rows.length) { $('fnList').innerHTML = `<div class="card pad"><p><b>Nothing for ${esc(label(true))} yet.</b></p><p class="sub">Tap <b>+ Income</b> or <b>+ Expense</b> to add one.</p></div>`; return; }
    const days = {}; rows.forEach(r => (days[r.k] = days[r.k] || []).push(r));
    $('fnList').innerHTML = Object.keys(days).sort((a, b) => dOf(b) - dOf(a)).map(k =>
      `<h3 class="sech fnday">${esc(fmt(dOf(k), { weekday: 'short', month: 'short', day: 'numeric' }))}</h3><div class="card fnrows">` +
      days[k].map(r => `<button class="fnrow" data-id="${esc(r.id)}"><span class="fnd"><b>${esc(r.desc || r.cat || (r.type === 'income' ? 'Income' : 'Expense'))}</b><small>${esc([r.cat, (r.files || []).length ? (r.files.length === 1 ? '1 file' : r.files.length + ' files') : ''].filter(Boolean).join(' · '))}</small></span>` +
        `<span class="fna ${r.type}">${r.type === 'income' ? '+' : '−'}${baht(r.amt)}</span></button>`).join('') + '</div>').join('');
  }
  $('fnWeek').onclick = () => { mode = 'week'; render(); };
  $('fnMonth').onclick = () => { mode = 'month'; anchor = new Date(anchor.getFullYear(), anchor.getMonth(), 1); render(); };
  $('fnPrev').onclick = () => move(-1); $('fnNext').onclick = () => move(1);

  /* ---------- saving ---------- */
  let pendingPut = new Map(), pendingDel = new Set(), pendingCats = null, sending = false, retryT = null;
  async function flush() {
    if (sending || (!pendingPut.size && !pendingDel.size && !pendingCats)) return;
    sending = true; clearTimeout(retryT); retryT = null;
    const put = [...pendingPut.values()], del = [...pendingDel], cats = pendingCats;
    pendingPut = new Map(); pendingDel = new Set(); pendingCats = null;
    try {
      const j = await BHBC.call('save', { ops: [Object.assign({ t: 'fin', put, del }, cats ? { cats } : {})] });
      if (!j.ok) throw new Error(j.error || 'Not saved.');
      if (j.rejected) toast('Your account can’t change Finance.');
      store(FKEY, { me: me(), fin });
    } catch (e) {
      put.forEach(r => { if (!pendingPut.has(r.id) && !pendingDel.has(r.id)) pendingPut.set(r.id, r); });
      del.forEach(id => pendingDel.add(id)); if (cats && !pendingCats) pendingCats = cats;
      toast('Not saved to the spreadsheet yet. Trying again…'); retryT = setTimeout(flush, 10000);
    } finally { sending = false; if ((pendingPut.size || pendingDel.size || pendingCats) && !retryT) flush(); }
  }
  const busyNow = () => sending || pendingPut.size || pendingDel.size || pendingCats;
  document.addEventListener('bhbcdata', e => {
    const d = e.detail || {};
    if (!d.fin || busyNow()) return;
    fin = d.fin; store(FKEY, { me: me(), fin });
    if (document.body.dataset.view === 'finance' && $('fnModal').hidden) render();
  });

  /* ---------- add / change an entry ---------- */
  let E = null; // the entry being edited
  function setType(t) {
    E.type = t; $('fnTIn').setAttribute('aria-pressed', String(t === 'income')); $('fnTEx').setAttribute('aria-pressed', String(t === 'expense'));
    const cats = fin.cats[t] || [], cur = $('fnCat').value || E.cat;
    const list = cats.includes(cur) || !cur ? cats : [cur, ...cats];
    $('fnCat').innerHTML = '<option value="">No category</option>' + list.map(c => `<option${c === cur ? ' selected' : ''}>${esc(c)}</option>`).join('');
    $('fnTitle').textContent = (E.isNew ? 'Add ' : 'Change ') + (t === 'income' ? 'income' : 'expense');
  }
  function openEntry(r, type) {
    const [s, e] = range(), t = today0(), def = t >= s && t <= e ? t : s;
    E = r ? Object.assign({}, r, { files: (r.files || []).map(f => Object.assign({}, f)) }) : { id: newId(), isNew: true, k: kOf(def), type, cat: '', desc: '', amt: 0, files: [] };
    drawFiles();
    $('fnDate').value = isoOf(dOf(E.k)); $('fnAmt').value = E.amt ? num(E.amt) : ''; $('fnDesc').value = E.desc; $('fnMsg').textContent = '';
    $('fnCat').innerHTML = ''; $('fnCat').value = ''; setType(E.type); $('fnCat').value = E.cat;
    $('fnDel').hidden = !!E.isNew;
    openModal('fnModal', E.isNew ? 'fnAmt' : 'fnDesc');
  }
  $('fnAddIn').onclick = () => openEntry(null, 'income');
  $('fnAddEx').onclick = () => openEntry(null, 'expense');
  $('fnTIn').onclick = () => setType('income'); $('fnTEx').onclick = () => setType('expense');
  $('fnList').addEventListener('click', e => { const b = e.target.closest('.fnrow'); if (!b) return; const r = fin.rows.find(x => x.id === b.dataset.id); if (r) openEntry(r); });
  $('fnCancel').onclick = () => closeModal('fnModal');

  /* files on an entry (receipts and the like), kept in the Finance files folder on Drive */
  const MAXF = 5, kindOf = m => /pdf/.test(m) ? 'pdf' : /^image\//.test(m) ? 'img' : /sheet|excel/.test(m) ? 'xls' : 'doc';
  const fileOk = f => /^application\/pdf$|^image\/|msword|wordprocessingml|spreadsheetml|ms-excel/.test(f.type) || /\.(pdf|docx?|xlsx?)$/i.test(f.name);
  const mimeOf = f => f.type || ({ pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })[(f.name.split('.').pop() || '').toLowerCase()] || 'application/octet-stream';
  const to64 = blob => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1] || ''); fr.onerror = rej; fr.readAsDataURL(blob); });
  function drawFiles() {
    $('fnFiles').innerHTML = E.files.map((f, i) => {
      const size = !f.file ? '' : f.file.size < 102400 ? Math.max(1, Math.round(f.file.size / 1024)) + ' KB' : (f.file.size / 1048576).toFixed(1) + ' MB';
      const nm = f.fid ? `<a class="mnf ${kindOf(f.mime)}" href="https://drive.google.com/file/d/${encodeURIComponent(f.fid)}/view" target="_blank" rel="noopener">${esc(f.name)}</a>` : `<span class="mnf ${kindOf(f.mime)}">${esc(f.name)}</span>`;
      return `<div class="mnfl">${nm}<small>${size}</small><button class="linkb" data-i="${i}" type="button" aria-label="Remove ${esc(f.name)}">Remove</button></div>`;
    }).join('');
    $('fnUp').hidden = E.files.length >= MAXF;
  }
  $('fnFiles').addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (!b) return; E.files.splice(+b.dataset.i, 1); drawFiles(); });
  $('fnPick').addEventListener('change', e => {
    const picked = [...e.target.files]; e.target.value = ''; $('fnMsg').textContent = '';
    for (const f of picked) {
      if (E.files.length >= MAXF) { $('fnMsg').textContent = 'Up to ' + MAXF + ' files.'; break; }
      if (!fileOk(f)) { $('fnMsg').textContent = f.name + ' is not a PDF, picture, Word or Excel file.'; continue; }
      if (f.size > 10 * 1048576) { $('fnMsg').textContent = f.name + ' is over 10 MB.'; continue; }
      E.files.push({ file: f, name: f.name, mime: mimeOf(f) });
    }
    drawFiles();
  });

  $('fnSave').onclick = async () => {
    const amt = Number(String($('fnAmt').value).replace(/[฿,\s]/g, ''));
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec($('fnDate').value);
    if (!m) { $('fnMsg').textContent = 'Pick a date.'; $('fnDate').focus(); return; }
    if (!(amt > 0)) { $('fnMsg').textContent = 'Type an amount, like 3,184 or 250.50.'; $('fnAmt').focus(); return; }
    if (!$('fnDesc').value.trim() && !$('fnCat').value) { $('fnMsg').textContent = 'Add a description or pick a category.'; $('fnDesc').focus(); return; }
    // new files go up to Drive first, named by date and description so the folder stays easy to read
    if (E.files.some(f => f.file)) {
      const pre = m[1] + '-' + m[2] + '-' + m[3] + ' ' + ($('fnDesc').value.trim() || $('fnCat').value || (E.type === 'income' ? 'Income' : 'Expense'));
      const ok = await busy($('fnSave'), 'Uploading…', async () => {
        for (const f of E.files) {
          if (!f.file) continue;
          const j = await BHBC.call('finfile', { name: (pre + ' - ' + f.name).slice(0, 100), mime: f.mime, data: await to64(f.file) });
          if (!j.ok) throw Object.assign(new Error(j.error), { userMessage: j.error || 'The file was not uploaded. Please try again.' });
          f.fid = j.fid; f.name = j.name || f.name; delete f.file; drawFiles();
        }
        return true;
      }, $('fnMsg'));
      if (!ok) return;
    }
    const r = { id: E.id, k: kOf(new Date(+m[1], +m[2] - 1, +m[3])), type: E.type, cat: $('fnCat').value, desc: $('fnDesc').value.trim(), amt: Math.round(amt * 100) / 100,
      files: E.files.map(f => ({ fid: f.fid, name: f.name, mime: f.mime })) };
    const i = fin.rows.findIndex(x => x.id === r.id);
    if (i >= 0) fin.rows[i] = r; else fin.rows.push(r);
    pendingDel.delete(r.id); pendingPut.set(r.id, r); flush();
    closeModal('fnModal');
    // show the period the entry is in
    const [s, e] = range(), d = dOf(r.k); if (d < s || d > e) { anchor = d; if (mode === 'month') anchor = new Date(d.getFullYear(), d.getMonth(), 1); }
    render(); toast((E.isNew ? 'Added ' : 'Saved ') + (r.type === 'income' ? 'income ' : 'expense ') + baht(r.amt) + '.');
  };
  $('fnDel').onclick = () => {
    const r = fin.rows.find(x => x.id === E.id); if (!r) return closeModal('fnModal');
    fin.rows = fin.rows.filter(x => x.id !== r.id); pendingPut.delete(r.id); pendingDel.add(r.id); flush();
    closeModal('fnModal'); render();
    toastAction('Deleted ' + (r.desc || r.cat) + ' ' + baht(r.amt) + '.', 'Undo', () => { fin.rows.push(r); pendingDel.delete(r.id); pendingPut.set(r.id, r); flush(); render(); }, 8000);
  };
  $('fnAmt').addEventListener('keydown', e => { if (e.key === 'Enter') $('fnSave').click(); });
  $('fnDesc').addEventListener('keydown', e => { if (e.key === 'Enter') $('fnSave').click(); });

  /* ---------- categories ---------- */
  $('fnCats').onclick = () => { $('fnCatIn').value = fin.cats.income.join('\n'); $('fnCatEx').value = fin.cats.expense.join('\n'); openModal('fnCatModal', 'fnCatIn'); };
  $('fnCatCancel').onclick = () => closeModal('fnCatModal');
  $('fnCatSave').onclick = () => {
    const lines = t => [...new Set(t.split('\n').map(x => x.trim()).filter(Boolean))];
    fin.cats = { income: lines($('fnCatIn').value), expense: lines($('fnCatEx').value) };
    pendingCats = fin.cats; flush(); closeModal('fnCatModal'); toast('Categories saved.');
  };

  /* ---------- report slides: modern style in the logo's navy and orange.
     Three kinds: the general report (One month or One week, leaving out the funds), Missions and Faith Promise. ---------- */
  const SW = 1920, SH = 1080, M = 96;
  const FUND = { mis: { re: /^missions?( fund| offering| giving)?$/i, name: 'Missions', kick: 'Missions fund', bg: '#16605a', band: '#3fb3a2', soft: '#bfe3dd', kc: '#9be0d4', tl: '#bfe9e1' },
    fp: { re: /^faith ?promise( fund| offering| giving)?$/i, name: 'Faith Promise', kick: 'Faith Promise', bg: '#8a4b14', band: '#f0a24b', soft: '#f6d6b4', kc: '#ffd2a6', tl: '#ffe0c2' } };
  const GEN = { bg: '#1e3257', band: '#f89a54', kc: '#f8b98a' };
  const fundOf = r => { const c = String(r.cat || '').trim(); return FUND.mis.re.test(c) ? 'mis' : FUND.fp.re.test(c) ? 'fp' : ''; };
  let rkind = 'gen';
  let logo = null;
  const getLogo = () => logo || (logo = new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = 'img/logo-mark.png'; }));
  const F = (w, s) => w + ' ' + s + 'px Figtree, system-ui, sans-serif';
  const church = () => settings.name || 'Beacon of Hope Baptist Church';
  const money2 = n => (Math.round(n * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sum = rows => Math.round(rows.reduce((a, r) => a + r.amt, 0) * 100) / 100;
  const PER = 9; // expense lines on a page
  function plan() {
    const [s, e] = range(), title = mode === 'month' ? fmt(s, { month: 'long', year: 'numeric' }) : label(true);
    if (rkind === 'gen') {
      const rows = inRange().filter(r => !fundOf(r)), t = totals(rows), exp = rows.filter(r => r.type === 'expense');
      const by = type => { const o = {}; rows.filter(r => r.type === type).forEach(r => { const c = r.cat || r.desc || (type === 'income' ? 'Income' : 'Expense'); o[c] = (o[c] || 0) + r.amt; }); return Object.entries(o).sort((a, b) => b[1] - a[1]); };
      const pages = [{ kind: 'sum', inc: by('income'), exp: by('expense') }];
      for (let i = 0; i < exp.length; i += PER) pages.push({ kind: 'ex', lines: exp.slice(i, i + PER), last: i + PER >= exp.length });
      return { kind: 'gen', pages, t, title, kick: (mode === 'week' ? 'Weekly' : 'Monthly') + ' financial report' };
    }
    const y = e.getFullYear(), mine = fin.rows.filter(r => fundOf(r) === rkind);
    const inYear = mine.filter(r => { const d = dOf(r.k); return d.getFullYear() === y && d <= e; });
    const per = mine.filter(r => { const d = dOf(r.k); return d >= s && d <= e; }).sort((a, b) => dOf(a.k) - dOf(b.k));
    const months = Array.from({ length: 12 }, (_, m) => sum(mine.filter(r => r.type === 'income' && dOf(r.k).getFullYear() === y && dOf(r.k).getMonth() === m)));
    const ytd = sum(inYear.filter(r => r.type === 'income')), sentY = sum(inYear.filter(r => r.type === 'expense'));
    return { kind: rkind, pages: [{ kind: 'fund' }], title, kick: FUND[rkind].kick, year: y, now: e.getMonth(), months, per,
      given: sum(per.filter(r => r.type === 'income')), sent: sum(per.filter(r => r.type === 'expense')), ytd, sentY, avg: Math.round(ytd / (e.getMonth() + 1)) };
  }
  function rr(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); }
  function fit(c, text, w, wt, size, min) { c.font = F(wt, size); while (c.measureText(text).width > w && size > min) c.font = F(wt, --size); return size; }
  function clip(c, text, w) { if (c.measureText(text).width <= w) return text; while (text.length > 1 && c.measureText(text + '…').width > w) text = text.slice(0, -1); return text + '…'; }
  function tiles(c, y, list) {
    const gap = 32, w = (SW - 2 * M - 2 * gap) / 3, h = 172;
    list.forEach(([lbl, val, bg, lc, vc], i) => {
      const x = M + i * (w + gap); c.fillStyle = bg; rr(c, x, y, w, h, 24); c.fill();
      c.textAlign = 'left'; c.fillStyle = lc; c.font = F('500', 28); c.fillText(clip(c, lbl, w - 72), x + 36, y + 62);
      c.fillStyle = vc; fit(c, val, w - 72, '600', 66, 36); c.fillText(val, x + 36, y + 138);
    });
    return y + h;
  }
  function bars(c, x, y, w, head, list, color, empty) {
    c.textAlign = 'left'; c.fillStyle = '#1e2a40'; c.font = F('600', 34); c.fillText(head, x, y); y += 52;
    if (!list.length) { c.fillStyle = '#8a96a8'; c.font = F('400', 29); c.fillText(empty, x, y + 10); return; }
    let rows = list; if (rows.length > 7) rows = rows.slice(0, 6).concat([['Other', rows.slice(6).reduce((a, r) => a + r[1], 0)]]);
    const max = Math.max(...rows.map(r => r[1]), 1), lw = 260, vw = 190, bw = w - lw - vw - 40;
    rows.forEach(([cat, v]) => {
      c.font = F('400', 29); c.fillStyle = '#1e2a40'; c.textAlign = 'left'; c.fillText(clip(c, cat, lw), x, y + 10);
      c.fillStyle = color; rr(c, x + lw + 20, y - 13, Math.max(26, bw * v / max), 26, 13); c.fill();
      c.textAlign = 'right'; c.fillStyle = '#1e2a40'; c.font = F('500', 29); c.fillText(num(v), x + w, y + 10); y += 46;
    });
  }
  function table(c, x, y, w, rows, foot) {
    const rh = 68;
    rows.forEach(([main, small, amt], i) => {
      if (i % 2) { c.fillStyle = '#f7f8fb'; c.fillRect(x, y, w, rh); }
      c.fillStyle = '#e6e9ef'; c.fillRect(x, y + rh - 2, w, 2);
      c.textAlign = 'right'; c.fillStyle = '#1e2a40'; c.font = F('500', 30); c.fillText(amt, x + w - 18, y + 44); const aw = c.measureText(amt).width;
      c.textAlign = 'left'; c.font = F('400', 30); const m = clip(c, main, w - aw - 80); c.fillText(m, x + 18, y + 44);
      if (small) { const mw = c.measureText(m).width; c.fillStyle = '#8a96a8'; c.font = F('400', 24); c.fillText(clip(c, small, Math.max(0, w - aw - 110 - mw)), x + 30 + mw, y + 44); }
      y += rh;
    });
    if (foot) { c.fillStyle = '#1e2a40'; c.font = F('600', 34); c.textAlign = 'left'; c.fillText(foot[0], x + 18, y + 56); c.textAlign = 'right'; c.fillText(foot[1], x + w - 18, y + 56); y += 76; }
    return y;
  }
  async function drawSlide(p, n, of, P) {
    try { await Promise.all(['400 30px Figtree', '500 30px Figtree', '600 60px Figtree'].map(f => document.fonts.load(f))); } catch (e) { /* system font */ }
    const im = await getLogo(), cv = document.createElement('canvas'); cv.width = SW; cv.height = SH; const c = cv.getContext('2d');
    const T = P.kind === 'gen' ? GEN : FUND[P.kind];
    c.fillStyle = '#fff'; c.fillRect(0, 0, SW, SH);
    c.fillStyle = T.bg; c.fillRect(0, 0, SW, 250); c.fillStyle = T.band; c.fillRect(0, 250, SW, 14);
    c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    c.fillStyle = T.kc; c.font = F('500', 30); c.fillText(P.kick + (p.kind === 'ex' ? ' · Expenses' : ''), M, 92);
    c.fillStyle = '#fff'; fit(c, P.title, SW - 2 * M - 560, '600', 84, 52); c.fillText(P.title, M, 188);
    if (im) { c.fillStyle = '#fff'; c.beginPath(); c.arc(SW - M - 69, 125, 69, 0, Math.PI * 2); c.fill(); c.save(); c.beginPath(); c.arc(SW - M - 69, 125, 63, 0, Math.PI * 2); c.clip(); c.drawImage(im, SW - M - 132, 62, 126, 126); c.restore(); }
    c.textAlign = 'right'; c.fillStyle = '#e3e9f2'; c.globalAlpha = .85; c.font = F('400', 28);
    const nm = church(), sp = nm.lastIndexOf(' ', Math.ceil(nm.length / 2) + 4), l1 = nm.length > 18 && sp > 0 ? nm.slice(0, sp) : nm, l2 = l1 === nm ? '' : nm.slice(sp + 1);
    c.fillText(l1, SW - M - 170, l2 ? 118 : 136); if (l2) c.fillText(l2, SW - M - 170, 156); c.globalAlpha = 1;
    const top = 318, W = SW - 2 * M;
    if (p.kind === 'sum') {
      const t = P.t, y = tiles(c, top, [['Total income', baht(t.inc), GEN.bg, '#c9d3e6', '#fff'], ['Total expenses', baht(t.exp), '#f2f4f8', '#56647a', '#1e2a40'],
        [t.net < 0 ? 'Deficit' : 'Surplus', baht(Math.abs(t.net)), t.net < 0 ? '#fbe9e7' : '#e6f4ec', '#56647a', t.net < 0 ? '#b3261e' : '#1c7a45']]);
      const cw = (W - 64) / 2;
      bars(c, M, y + 84, cw, 'Income', p.inc, GEN.bg, 'No income recorded.');
      bars(c, M + cw + 64, y + 84, cw, 'Expenses', p.exp, GEN.band, 'No expenses recorded.');
      const note = 'Missions and Faith Promise are in their own reports'; c.font = F('500', 25); const nw = c.measureText(note).width + 44;
      c.fillStyle = '#fff1e6'; rr(c, M, SH - 152, nw, 48, 24); c.fill(); c.fillStyle = '#a4501b'; c.textAlign = 'left'; c.fillText(note, M + 22, SH - 119);
    } else if (p.kind === 'ex') {
      const rows = p.lines.map(r => [fmt(dOf(r.k), { month: 'short', day: 'numeric' }) + ' · ' + (r.cat || r.desc || 'Expense'), r.cat && r.desc ? r.desc : '', money2(r.amt)]);
      table(c, M, top, W, rows, p.last ? ['Total expenses', baht(P.t.exp)] : null);
      if (!p.last) { c.textAlign = 'right'; c.fillStyle = '#8a96a8'; c.font = F('500', 26); c.fillText('Continued on the next page', SW - M, SH - 96); }
    } else {
      const F0 = FUND[P.kind], wk = mode === 'week' ? 'week' : 'month';
      const y = tiles(c, top, [['Given this ' + wk, baht(P.given), F0.bg, F0.tl, '#fff'], ['Given in ' + P.year, baht(P.ytd), '#f2f4f8', '#56647a', '#1e2a40'], ['Monthly average', baht(P.avg), '#f2f4f8', '#56647a', '#1e2a40']]);
      const lw = (W - 64) * 1.35 / 2.35, rx = M + lw + 64, rw = W - lw - 64, y0 = y + 84;
      c.textAlign = 'left'; c.fillStyle = '#1e2a40'; c.font = F('600', 34); c.fillText('Month by month, ' + P.year, M, y0);
      const ch = P.sentY ? 236 : 290, base = y0 + 40 + ch, gap = 22, bw = (lw - gap * 11) / 12, max = Math.max(...P.months, 1);
      P.months.forEach((v, m) => {
        const x = M + m * (bw + gap), h = v ? Math.max(8, (ch - 30) * v / max) : 0;
        c.fillStyle = m === P.now ? F0.bg : F0.soft; if (h) { rr(c, x + 4, base - h, bw - 8, h, [10, 10, 0, 0]); c.fill(); }
        c.fillStyle = m === P.now ? '#1e2a40' : '#56647a'; c.font = F(m === P.now ? '600' : '400', 22); c.textAlign = 'center';
        c.fillText(fmt(new Date(P.year, m, 1), { month: 'short' }), x + bw / 2, base + 32);
      });
      c.fillStyle = '#dde2ea'; c.fillRect(M, base, lw, 2);
      if (P.sentY) { c.textAlign = 'left'; c.font = F('500', 28); c.fillStyle = '#1e2a40';
        c.fillText('Sent out in ' + P.year + ': ' + baht(P.sentY) + '      Left: ' + baht(Math.round((P.ytd - P.sentY) * 100) / 100), M, base + 92); }
      c.textAlign = 'left'; c.fillStyle = '#1e2a40'; c.font = F('600', 34); c.fillText('This ' + wk, rx, y0);
      if (!P.per.length) { c.fillStyle = '#8a96a8'; c.font = F('400', 29); c.fillText('Nothing recorded this ' + wk + '.', rx, y0 + 62); }
      else {
        const max8 = P.per.length > 6 ? 5 : 6;
        const rows = P.per.slice(0, max8).map(r => [fmt(dOf(r.k), { month: 'short', day: 'numeric' }) + (r.type === 'expense' ? ' · Sent out' : ''), r.desc || '', (r.type === 'expense' ? '−' : '') + money2(r.amt)]);
        if (P.per.length > max8) rows.push(['…and ' + (P.per.length - max8) + ' more', '', '']);
        table(c, rx, y0 + 22, rw, rows, P.sent ? ['Sent out', '−' + money2(P.sent)] : null);
      }
    }
    c.textAlign = 'left'; c.fillStyle = '#8a96a8'; c.font = F('400', 24); c.fillText(church() + ' · Thai Baht', M, SH - 40);
    c.textAlign = 'right'; c.fillText((of > 1 ? 'Page ' + n + ' of ' + of + ' · ' : '') + 'Made ' + fmt(new Date(), { month: 'short', day: 'numeric', year: 'numeric' }), SW - M, SH - 40);
    return cv;
  }
  async function slides() { const P = plan(); const out = []; for (let i = 0; i < P.pages.length; i++) out.push(await drawSlide(P.pages[i], i + 1, P.pages.length, P)); return out; }
  let tok = 0;
  function preview() {
    const t = ++tok; $('fnRLabel').textContent = label(false); $('fnRTitle').textContent = 'Finance report';
    const k = $('fnRKind').querySelectorAll('button'); k[0].textContent = mode === 'week' ? 'One week' : 'One month';
    k.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === rkind)));
    $('fnRSub').textContent = rkind === 'gen' ? 'Leaves out Missions and Faith Promise. The PDF, JPG and PowerPoint look exactly like this.' : 'Given this ' + (mode === 'week' ? 'week' : 'month') + ', the year so far and month by month.';
    slides().then(cvs => { if (t !== tok) return; cvs.forEach((cv, i) => { cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Slide ' + (i + 1)); }); $('fnSlides').replaceChildren(...cvs); });
  }
  const fileName = () => ((settings.name || 'BHBC') + ' ' + (rkind === 'gen' ? 'finance' : FUND[rkind].name) + ' ' + (mode === 'week' ? 'week of ' + isoOf(range()[0]) : fmt(range()[0], { month: 'long', year: 'numeric' }))).replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim();
  const jpgOf = cv => new Promise(res => cv.toBlob(res, 'image/jpeg', .92));
  async function pdf() {
    const cvs = await slides(); await loadPdf(); const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'pt', format: [960, 540], orientation: 'landscape' });
    cvs.forEach((cv, i) => { if (i) doc.addPage([960, 540], 'landscape'); doc.addImage(cv.toDataURL('image/jpeg', .92), 'JPEG', 0, 0, 960, 540); });
    return doc.output('blob');
  }
  async function pptx() {
    const cvs = await slides(); await lib('vendor/pptxgen.bundle.js', () => window.PptxGenJS);
    const p = new PptxGenJS(); p.layout = 'LAYOUT_16x9'; p.title = fileName();
    cvs.forEach(cv => p.addSlide().addImage({ data: cv.toDataURL('image/jpeg', .92), x: 0, y: 0, w: 10, h: 5.625 }));
    return p.write({ outputType: 'blob' });
  }
  $('fnRKind').addEventListener('click', e => { const b = e.target.closest('button[data-k]'); if (!b || b.dataset.k === rkind) return; rkind = b.dataset.k; preview(); });
  $('fnReport').onclick = () => { rkind = 'gen'; preview(); openModal('fnRModal', 'fnRClose'); };
  $('fnRClose').onclick = () => closeModal('fnRModal');
  $('fnRPrev').onclick = () => { move(-1); preview(); }; $('fnRNext').onclick = () => { move(1); preview(); };
  $('fnPdf').onclick = e => busy(e.currentTarget, 'Making PDF…', async () => { saveFile(fileName() + '.pdf', await pdf()); toast('PDF downloaded.'); });
  $('fnPptx').onclick = e => busy(e.currentTarget, 'Making PowerPoint…', async () => { saveFile(fileName() + '.pptx', await pptx()); toast('PowerPoint downloaded.'); });
  $('fnJpg').onclick = e => busy(e.currentTarget, 'Making JPG…', async () => {
    const cvs = await slides();
    for (let i = 0; i < cvs.length; i++) { saveFile(fileName() + (cvs.length > 1 ? ' ' + (i + 1) : '') + '.jpg', await jpgOf(cvs[i])); await new Promise(r => setTimeout(r, 400)); }
    toast(cvs.length > 1 ? cvs.length + ' JPGs downloaded, one per slide.' : 'JPG downloaded.');
  });
  $('fnDrive').onclick = e => busy(e.currentTarget, 'Saving to Drive…', async () => {
    const n = fileName(); await BHBC.saveToDrive('finance', n + '.pdf', await pdf()); await BHBC.saveToDrive('finance', n + '.pptx', await pptx());
    toast('Saved the PDF and PowerPoint in the Finance folder.');
  });

  window.BHBC_FIN = { get data() { return fin; }, render, plan, fundOf, set kind(k) { rkind = k; } };
  document.addEventListener('viewchange', e => { if (e.detail === 'finance' && window.hasTab && hasTab('finance')) render(); });
})();
