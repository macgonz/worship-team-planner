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
  // a wide screen has one table with every entry, and what each category came to beside it
  const wide = matchMedia('(min-width:1000px)'); wide.addEventListener('change', () => render());
  function drawWide(rows, t) {
    const sum = type => { const m = new Map(); rows.filter(r => r.type === type).forEach(r => m.set(r.cat || 'No category', (m.get(r.cat || 'No category') || 0) + r.amt)); return [...m].sort((a, b) => b[1] - a[1]); };
    const box = (name, type, all) => { const l = sum(type); return l.length ? `<section class="card"><div class="dh"><h3>${name}</h3></div><dl>${l.map(([c, n]) => `<div><dt>${esc(c)}</dt><dd>${baht(n)}</dd></div>`).join('')}<div class="tot"><dt>Total</dt><dd>${baht(all)}</dd></div></dl></section>` : ''; };
    $('fnList').innerHTML = '<div class="fnwide"><div class="card fntab"><div class="fnth" aria-hidden="true"><span>Date</span><span>Entry</span><span>Category</span><span>Files</span><span>Amount</span></div>' +
      rows.slice().reverse().map(r => { const n = (r.files || []).length; return `<button class="fnrow" data-id="${esc(r.id)}"><span>${esc(fmt(dOf(r.k), { weekday: 'short', month: 'short', day: 'numeric' }))}</span><b>${esc(r.desc || r.cat || (r.type === 'income' ? 'Income' : 'Expense'))}</b><span>${esc(r.cat || '')}</span><span>${n ? n + (n === 1 ? ' file' : ' files') : ''}</span><span class="fna ${r.type}">${r.type === 'income' ? '+' : '−'}${baht(r.amt)}</span></button>`; }).join('') +
      `</div><aside class="desk" aria-label="By category">${box('Cash in', 'income', t.inc)}${box('Expenses', 'expense', t.exp)}</aside></div>`;
  }
  function render() {
    $('fnWeek').setAttribute('aria-pressed', String(mode === 'week')); $('fnMonth').setAttribute('aria-pressed', String(mode === 'month'));
    $('fnLabel').textContent = label(false);
    const rows = inRange(), t = totals(rows);
    $('fnSum').innerHTML = `<div><b>${baht(t.inc)}</b><span>Cash in</span></div><div><b>${baht(t.exp)}</b><span>Expenses</span></div>` +
      `<div class="${t.net < 0 ? 'bad' : 'good'}"><b>${baht(Math.abs(t.net))}</b><span>${t.net < 0 ? 'Deficit' : 'Surplus'}</span></div>`;
    $('fnSub').textContent = rows.length ? rows.length + (rows.length === 1 ? ' entry' : ' entries') + ' · Thai Baht' : 'Income and expenses, in Thai Baht.';
    if (!rows.length) { $('fnList').innerHTML = `<div class="card pad"><p><b>Nothing for ${esc(label(true))} yet.</b></p><p class="sub">Tap <b>+ Income</b> or <b>+ Expense</b> to add one.</p></div>`; return; }
    if (wide.matches) { drawWide(rows, t); return; }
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
  let pendingPut = new Map(), pendingDel = new Set(), pendingCats = null, pendingOpen = null, sending = false, retryT = null;
  async function flush() {
    if (sending || (!pendingPut.size && !pendingDel.size && !pendingCats && !pendingOpen)) return;
    sending = true; clearTimeout(retryT); retryT = null;
    const put = [...pendingPut.values()], del = [...pendingDel], cats = pendingCats, open = pendingOpen;
    pendingPut = new Map(); pendingDel = new Set(); pendingCats = null; pendingOpen = null;
    try {
      const j = await BHBC.call('save', { ops: [Object.assign({ t: 'fin', put, del }, cats ? { cats } : {}, open ? { open } : {})] });
      if (!j.ok) throw new Error(j.error || 'Not saved.');
      if (j.rejected) toast('Your account can’t change Finance.');
      store(FKEY, { me: me(), fin });
    } catch (e) {
      put.forEach(r => { if (!pendingPut.has(r.id) && !pendingDel.has(r.id)) pendingPut.set(r.id, r); });
      del.forEach(id => pendingDel.add(id)); if (cats && !pendingCats) pendingCats = cats; if (open && !pendingOpen) pendingOpen = open;
      toast('Not saved to the spreadsheet yet. Trying again…'); retryT = setTimeout(flush, 10000);
    } finally { sending = false; if ((pendingPut.size || pendingDel.size || pendingCats || pendingOpen) && !retryT) flush(); }
  }
  const busyNow = () => sending || pendingPut.size || pendingDel.size || pendingCats || pendingOpen;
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
      const nm = f.fid ? `<a class="mnf ${kindOf(f.mime)}" href="https://drive.google.com/uc?export=${/^image\/|pdf/.test(f.mime || '') ? 'view' : 'download'}&id=${encodeURIComponent(f.fid)}" target="_blank" rel="noopener">${esc(f.name)}</a>` : `<span class="mnf ${kindOf(f.mime)}">${esc(f.name)}</span>`;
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

  /* ---------- opening balance: what each fund had on one date. Every balance after it is worked out from the entries. ---------- */
  const OPF = [['gen', 'fnOpGen'], ['mis', 'fnOpMis'], ['fp', 'fnOpFp']];
  function opHint() {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec($('fnOpDate').value);
    if (!m) { $('fnOpNow').textContent = ''; return; }
    const o = { k: kOf(new Date(+m[1], +m[2] - 1, +m[3])) }; OPF.forEach(([f, id]) => o[f] = Number(String($(id).value).replace(/[฿,\s]/g, '')) || 0);
    const t = today0(), b = f => balEnd(f, t, o);
    $('fnOpNow').innerHTML = 'With these, the balance today is <b>General ' + esc(sgnB(b('gen'))) + '</b>, <b>Missions ' + esc(sgnB(b('mis'))) + '</b> and <b>Faith Promise ' + esc(sgnB(b('fp'))) + '</b>.';
  }
  $('fnOpen').onclick = () => {
    const o = fin.open;
    $('fnOpDate').value = isoOf(o ? dOf(o.k) : new Date(today0().getFullYear(), 0, 1));
    OPF.forEach(([f, id]) => $(id).value = o && o[f] ? num(o[f]) : '');
    $('fnOpMsg').textContent = ''; opHint(); openModal('fnOpModal', 'fnOpGen');
  };
  ['fnOpDate', 'fnOpGen', 'fnOpMis', 'fnOpFp'].forEach(id => $(id).addEventListener('input', opHint));
  $('fnOpCancel').onclick = () => closeModal('fnOpModal');
  $('fnOpSave').onclick = () => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec($('fnOpDate').value);
    if (!m) { $('fnOpMsg').textContent = 'Pick the date of the opening balance.'; $('fnOpDate').focus(); return; }
    const o = { k: kOf(new Date(+m[1], +m[2] - 1, +m[3])) };
    for (const [f, id] of OPF) {
      const v = String($(id).value).replace(/[฿,\s]/g, '').replace(/^−/, '-');
      if (v && !/^-?\d+(\.\d{1,2})?$/.test(v)) { $('fnOpMsg').textContent = 'Type an amount, like 25,000 or 1,250.50. Leave it empty for zero.'; $(id).focus(); return; }
      o[f] = Math.round((Number(v) || 0) * 100) / 100;
    }
    fin.open = o; pendingOpen = o; flush(); closeModal('fnOpModal'); render();
    toast('Opening balance saved for ' + fmt(dOf(o.k), { month: 'short', day: 'numeric', year: 'numeric' }) + '.');
  };

  /* ---------- categories ---------- */
  $('fnCats').onclick = () => { $('fnCatIn').value = fin.cats.income.join('\n'); $('fnCatEx').value = fin.cats.expense.join('\n'); openModal('fnCatModal', 'fnCatIn'); };
  $('fnCatCancel').onclick = () => closeModal('fnCatModal');
  $('fnCatSave').onclick = () => {
    const lines = t => [...new Set(t.split('\n').map(x => x.trim()).filter(Boolean))];
    fin.cats = { income: lines($('fnCatIn').value), expense: lines($('fnCatEx').value) };
    pendingCats = fin.cats; flush(); closeModal('fnCatModal'); toast('Categories saved.');
  };

  /* ---------- report slides: modern style in the logo's navy and orange.
     Three kinds: General (leaving out the funds), Missions and Faith Promise. Each has a summary and a line-by-line breakdown
     of income and expenses, grouped by category, with totals. ---------- */
  // slides are 16:9 (1920 × 1080) or 4:3 (1920 × 1440); the choice stays on this phone
  const SW = 1920, M = 96, ZKEY = 'bhbc-fin-size';
  let SH = load(ZKEY) === '43' ? 1440 : 1080;
  const tall = () => SH > 1080;
  const FUND = { mis: { re: /^missions?( fund| offering| giving)?$/i, name: 'Missions', kick: 'Missions fund', bg: '#16605a', band: '#3fb3a2', soft: '#bfe3dd', kc: '#9be0d4', tl: '#bfe9e1' },
    fp: { re: /^faith ?promise( fund| offering| giving)?$/i, name: 'Faith Promise', kick: 'Faith Promise', bg: '#8a4b14', band: '#f0a24b', soft: '#f6d6b4', kc: '#ffd2a6', tl: '#ffe0c2' } };
  const GEN = { bg: '#1e3257', band: '#f89a54', kc: '#f8b98a' };
  const TOT = { bg: '#3b2f63', band: '#b99cf0', kc: '#d9c8ff', tl: '#ddd2f7', soft: '#efeafb' };
  const themeOf = k => k === 'gen' ? GEN : k === 'tot' ? TOT : FUND[k];
  const fundOf = r => { const c = String(r.cat || '').trim(); return FUND.mis.re.test(c) ? 'mis' : FUND.fp.re.test(c) ? 'fp' : ''; };
  // balance of a fund at the end of a day: the opening balance, plus what came in and went out after its date
  // (entries dated before it are already in it, so going back takes them out)
  function balEnd(fk, date, o = fin.open) {
    if (!o) return null;
    const a = dOf(o.k); let b = Number(o[fk]) || 0;
    fin.rows.forEach(r => { if ((fundOf(r) || 'gen') !== fk) return; const d = dOf(r.k), v = r.type === 'income' ? r.amt : -r.amt; if (d >= a && d <= date) b += v; else if (d > date && d < a) b -= v; });
    return Math.round(b * 100) / 100;
  }
  const balAll = date => fin.open ? Math.round((balEnd('gen', date) + balEnd('mis', date) + balEnd('fp', date)) * 100) / 100 : null;
  const dayBefore = d => new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);
  const sgnB = n => (n < 0 ? '−' : '') + baht(Math.abs(n));
  let rkind = 'gen';
  let logo = null;
  const getLogo = () => logo || (logo = new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = 'img/logo-mark.png'; }));
  const F = (w, s) => w + ' ' + s + 'px Figtree, system-ui, sans-serif';
  const church = () => settings.name || 'Beacon of Hope Baptist Church';
  const money2 = n => (Math.round(n * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sum = rows => Math.round(rows.reduce((a, r) => a + r.amt, 0) * 100) / 100;
  const BR = () => tall() ? 14 : 9; // breakdown rows on a page
  // income or expenses as rows: each category (with its subtotal) and then its lines, oldest first
  function brRows(rows, type) {
    const list = rows.filter(r => r.type === type).sort((a, b) => dOf(a.k) - dOf(b.k)), by = {};
    list.forEach(r => { const c = r.cat || (type === 'income' ? 'Income' : 'Expense'); (by[c] = by[c] || []).push(r); });
    return Object.entries(by).sort((a, b) => sum(b[1]) - sum(a[1])).flatMap(([cat, rs]) => [{ head: cat, amt: sum(rs), n: rs.length },
      ...rs.map(r => ({ date: fmt(dOf(r.k), { month: 'short', day: 'numeric' }), desc: r.desc || '', amt: r.amt }))]);
  }
  function brPages(rows, type, total) {
    const all = brRows(rows, type), out = [];
    if (!all.length) return [{ kind: 'br', type, items: [], total, last: true, first: true }];
    for (let i = 0; i < all.length; i += BR()) out.push({ kind: 'br', type, items: all.slice(i, i + BR()), total, last: i + BR() >= all.length, first: i === 0 });
    return out;
  }
  // Total: every fund together. This period by fund, then the balance for each month and the year to date.
  function planTot(title) {
    const [s, e] = range(), rows = inRange(), t = totals(rows);
    const op = !!fin.open, funds = [['General', '', 'gen'], ['Missions', 'mis', 'mis'], ['Faith Promise', 'fp', 'fp']].map(([n, k, fk]) => [n, Object.assign(totals(rows.filter(r => fundOf(r) === k)), op ? { open: balEnd(fk, dayBefore(s)), close: balEnd(fk, e) } : {})]);
    if (op) Object.assign(t, { open: balAll(dayBefore(s)), close: balAll(e) });
    const y = e.getFullYear(), months = [];
    const start = op ? balAll(new Date(y - 1, 11, 31)) : null;
    let run = op ? start : 0;
    for (let m = 0; m <= e.getMonth(); m++) {
      const a = new Date(y, m, 1), b = m === e.getMonth() ? e : new Date(y, m + 1, 0);
      const mt = totals(fin.rows.filter(r => { const d = dOf(r.k); return d >= a && d <= b; }));
      run = Math.round((run + mt.net) * 100) / 100;
      months.push({ name: fmt(a, { month: 'long' }), part: m === e.getMonth() && mode === 'week', ...mt, run });
    }
    const ytd = months.reduce((o, m) => ({ inc: o.inc + m.inc, exp: o.exp + m.exp, net: Math.round((o.net + m.net) * 100) / 100 }), { inc: 0, exp: 0, net: 0 });
    const upto = fmt(e, { month: 'short', day: 'numeric' });
    const kick = 'All funds · ' + (mode === 'week' ? 'weekly' : 'monthly') + ' report';
    return { kind: 'tot', t, title, kick, pages: [{ kind: 'tsum', funds, op }, { kind: 'tmon', months, ytd, year: y, upto, start }] };
  }
  function plan() {
    const [s, e] = range(), title = mode === 'month' ? fmt(s, { month: 'long', year: 'numeric' }) : label(true);
    if (rkind === 'tot') return planTot(title);
    const rows = rkind === 'gen' ? inRange().filter(r => !fundOf(r)) : inRange().filter(r => fundOf(r) === rkind), t = totals(rows);
    const by = type => { const o = {}; rows.filter(r => r.type === type).forEach(r => { const c = r.cat || r.desc || (type === 'income' ? 'Income' : 'Expense'); o[c] = (o[c] || 0) + r.amt; }); return Object.entries(o).sort((a, b) => b[1] - a[1]); };
    const pages = [{ kind: 'sum', inc: by('income'), exp: by('expense') }, ...brPages(rows, 'income', t.inc), ...brPages(rows, 'expense', t.exp)];
    const kick = rkind === 'gen' ? (mode === 'week' ? 'Weekly' : 'Monthly') + ' financial report' : FUND[rkind].kick + ' · ' + (mode === 'week' ? 'weekly' : 'monthly') + ' report';
    const fk = rkind === 'gen' ? 'gen' : rkind, ob = fin.open ? { open: balEnd(fk, dayBefore(s)), close: balEnd(fk, e), from: fmt(s, { month: 'short', day: 'numeric' }), to: fmt(e, { month: 'short', day: 'numeric' }) } : null;
    return { kind: rkind, pages, t, title, kick, ob };
  }
  function rr(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); }
  function fit(c, text, w, wt, size, min) { c.font = F(wt, size); while (c.measureText(text).width > w && size > min) c.font = F(wt, --size); return size; }
  function clip(c, text, w) { if (c.measureText(text).width <= w) return text; while (text.length > 1 && c.measureText(text + '…').width > w) text = text.slice(0, -1); return text + '…'; }
  function tiles(c, y, list) {
    const k = list.length, gap = 32, w = (SW - 2 * M - (k - 1) * gap) / k, h = tall() ? 212 : 172, dy = (h - 172) / 2;
    list.forEach(([lbl, val, bg, lc, vc], i) => {
      const x = M + i * (w + gap); c.fillStyle = bg; rr(c, x, y, w, h, 24); c.fill();
      c.textAlign = 'left'; c.fillStyle = lc; c.font = F('500', 28); c.fillText(clip(c, lbl, w - 72), x + 36, y + 62 + dy);
      c.fillStyle = vc; fit(c, val, w - 72, '600', k > 3 ? 56 : 66, 32); c.fillText(val, x + 36, y + 138 + dy);
    });
    return y + h;
  }
  function bars(c, x, y, w, head, list, color, empty, most = 7) {
    c.textAlign = 'left'; c.fillStyle = '#1e2a40'; c.font = F('600', 34); c.fillText(head, x, y); y += 52;
    if (!list.length) { c.fillStyle = '#8a96a8'; c.font = F('400', 29); c.fillText(empty, x, y + 10); return; }
    let rows = list; if (rows.length > most) rows = rows.slice(0, most - 1).concat([['Other', rows.slice(most - 1).reduce((a, r) => a + r[1], 0)]]);
    const st = tall() ? 72 : 46, max = Math.max(...rows.map(r => r[1]), 1), lw = 260, vw = 190, bw = w - lw - vw - 40;
    rows.forEach(([cat, v]) => {
      c.font = F('400', 29); c.fillStyle = '#1e2a40'; c.textAlign = 'left'; c.fillText(clip(c, cat, lw), x, y + 10);
      c.fillStyle = color; rr(c, x + lw + 20, y - 13, Math.max(26, bw * v / max), 26, 13); c.fill();
      c.textAlign = 'right'; c.fillStyle = '#1e2a40'; c.font = F('500', 29); c.fillText(num(v), x + w, y + 10); y += st;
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
    const T = themeOf(P.kind);
    c.fillStyle = '#fff'; c.fillRect(0, 0, SW, SH);
    c.fillStyle = T.bg; c.fillRect(0, 0, SW, 250); c.fillStyle = T.band; c.fillRect(0, 250, SW, 14);
    c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    c.fillStyle = T.kc; c.font = F('500', 30); c.fillText(P.kick, M, 92);
    c.fillStyle = '#fff'; fit(c, P.title, SW - 2 * M - 560, '600', 84, 52); c.fillText(P.title, M, 188);
    if (im) { c.fillStyle = '#fff'; c.beginPath(); c.arc(SW - M - 69, 125, 69, 0, Math.PI * 2); c.fill(); c.save(); c.beginPath(); c.arc(SW - M - 69, 125, 63, 0, Math.PI * 2); c.clip(); c.drawImage(im, SW - M - 132, 62, 126, 126); c.restore(); }
    c.textAlign = 'right'; c.fillStyle = '#e3e9f2'; c.globalAlpha = .85; c.font = F('400', 28);
    const nm = church(), sp = nm.lastIndexOf(' ', Math.ceil(nm.length / 2) + 4), l1 = nm.length > 18 && sp > 0 ? nm.slice(0, sp) : nm, l2 = l1 === nm ? '' : nm.slice(sp + 1);
    c.fillText(l1, SW - M - 170, l2 ? 118 : 136); if (l2) c.fillText(l2, SW - M - 170, 156); c.globalAlpha = 1;
    const top = 318, W = SW - 2 * M;
    const sgn = n => (n < 0 ? '−' : '') + baht(Math.abs(n)), ncol = n => n < 0 ? '#b3261e' : n > 0 ? '#1c7a45' : '#56647a';
    if (p.kind === 'tsum') {
      const t = P.t;
      const m2 = n => (n < 0 ? '−' : '') + money2(Math.abs(n)), op = p.op;
      let y = tiles(c, top, (op ? [['Opening balance', sgn(t.open), '#f2f4f8', '#56647a', ncol(t.open)]] : []).concat([['Total income', baht(t.inc), TOT.bg, TOT.tl, '#fff'], ['Total expenses', baht(t.exp), '#f2f4f8', '#56647a', '#1e2a40']],
        op ? [['Closing balance', sgn(t.close), t.close < 0 ? '#fbe9e7' : '#e6f4ec', '#56647a', ncol(t.close)]] : [['Balance', sgn(t.net), t.net < 0 ? '#fbe9e7' : '#e6f4ec', '#56647a', ncol(t.net)]]));
      y += 76; c.textAlign = 'left'; c.fillStyle = '#1e2a40'; c.font = F('600', 34); c.fillText('By fund', M, y); y += 30;
      const heads = op ? ['Opening', 'Income', 'Expenses', 'Closing'] : ['Income', 'Expenses', 'Balance'];
      const cols = op ? [M + W - 1180, M + W - 840, M + W - 500, M + W - 24] : [M + W - 830, M + W - 430, M + W - 24], rh = tall() ? 104 : 66, ty = rh / 2 + 11;
      const vals = (ft) => op ? [[ft.open, 1], [ft.inc], [ft.exp], [ft.close, 1]] : [[ft.inc], [ft.exp], [ft.net, 1]];
      c.font = F('500', 25); c.fillStyle = '#8a96a8'; c.textAlign = 'right'; heads.forEach((h, i) => c.fillText(h, cols[i], y + 8)); y += 22;
      p.funds.forEach(([n, ft]) => {
        c.fillStyle = '#e6e9ef'; c.fillRect(M, y + rh - 2, W, 2);
        c.textAlign = 'left'; c.fillStyle = '#1e2a40'; c.font = F('500', 31); c.fillText(n, M + 24, y + ty);
        c.textAlign = 'right';
        vals(ft).forEach(([v, bal], i) => { c.fillStyle = bal ? ncol(v) : '#1e2a40'; c.font = F(bal && i === heads.length - 1 ? '500' : '400', 31); c.fillText(m2(v), cols[i], y + ty); });
        y += rh;
      });
      y += 10; c.fillStyle = TOT.bg; rr(c, M, y, W, 70, 16); c.fill(); c.fillStyle = '#fff'; c.font = F('600', 32);
      c.textAlign = 'left'; c.fillText('All funds', M + 24, y + 46); c.textAlign = 'right';
      vals(t).forEach(([v], i) => c.fillText(m2(v), cols[i], y + 46));
    } else if (p.kind === 'tmon') {
      let y = top;
      c.textAlign = 'left'; c.fillStyle = '#1e2a40'; c.font = F('600', 40); c.fillText('Balance per month, ' + p.year, M, y + 22);
      c.textAlign = 'right'; c.fillStyle = '#8a96a8'; c.font = F('400', 26); c.fillText('Year to date: Jan 1 – ' + p.upto, M + W, y + 22); y += 44;
      const op = p.start != null, n = p.months.length + (op ? 1 : 0), rh = tall() ? Math.min(84, Math.floor(880 / n)) : n > 11 ? 39 : n > 9 ? 42 : n > 6 ? 50 : 60, fz = n > 9 && !tall() ? 27 : 30;
      const cols = [M + W - 1100, M + W - 760, M + W - 400, M + W - 24];
      c.font = F('500', 24); c.fillStyle = '#8a96a8'; c.textAlign = 'right'; ['Income', 'Expenses', 'Balance', op ? 'Closing balance' : 'Year to date'].forEach((h, i) => c.fillText(h, cols[i], y + 20));
      c.textAlign = 'left'; c.fillText('Month', M + 24, y + 20); y += 30;
      if (op) {
        const b = y + rh / 2 + fz * .36;
        c.fillStyle = '#f2f4f8'; c.fillRect(M, y, W, rh);
        c.textAlign = 'left'; c.fillStyle = '#56647a'; c.font = F('500', fz); c.fillText('Opening balance, Jan 1', M + 24, b);
        c.textAlign = 'right'; c.fillStyle = ncol(p.start); c.font = F('500', fz); c.fillText((p.start < 0 ? '−' : '') + money2(Math.abs(p.start)), cols[3], b); y += rh;
      }
      p.months.forEach((m, i) => {
        if ((i + (op ? 1 : 0)) % 2) { c.fillStyle = TOT.soft; c.fillRect(M, y, W, rh); }
        const b = y + rh / 2 + fz * .36;
        c.textAlign = 'left'; c.fillStyle = '#1e2a40'; c.font = F('500', fz); c.fillText(m.name + (m.part ? ' (to ' + p.upto + ')' : ''), M + 24, b);
        c.textAlign = 'right'; c.font = F('400', fz); c.fillText(money2(m.inc), cols[0], b); c.fillText(money2(m.exp), cols[1], b);
        c.fillStyle = ncol(m.net); c.fillText((m.net < 0 ? '−' : '') + money2(Math.abs(m.net)), cols[2], b);
        c.fillStyle = '#1e2a40'; c.font = F('500', fz); c.fillText((m.run < 0 ? '−' : '') + money2(Math.abs(m.run)), cols[3], b); y += rh;
      });
      y += 10; c.fillStyle = TOT.bg; rr(c, M, y, W, 68, 16); c.fill(); c.fillStyle = '#fff'; c.font = F('600', 31);
      c.textAlign = 'left'; c.fillText('Year to date', M + 24, y + 45); c.textAlign = 'right';
      c.fillText(money2(p.ytd.inc), cols[0], y + 45); c.fillText(money2(p.ytd.exp), cols[1], y + 45); c.fillText((p.ytd.net < 0 ? '−' : '') + money2(Math.abs(p.ytd.net)), cols[2], y + 45);
      c.font = F('600', 34); c.fillText(sgn(op ? p.months[p.months.length - 1].run : p.ytd.net), cols[3], y + 46);
    } else if (p.kind === 'sum') {
      const t = P.t, gen = P.kind === 'gen', main = gen ? GEN : FUND[P.kind];
      const y = tiles(c, top, [['Total income', baht(t.inc), main.bg, gen ? '#c9d3e6' : main.tl, '#fff'], ['Total expenses', baht(t.exp), '#f2f4f8', '#56647a', '#1e2a40'],
        [gen ? (t.net < 0 ? 'Deficit' : 'Surplus') : 'Balance', (t.net < 0 ? '−' : '') + baht(Math.abs(t.net)), t.net < 0 ? '#fbe9e7' : '#e6f4ec', '#56647a', t.net < 0 ? '#b3261e' : '#1c7a45']]);
      const cw = (W - 64) / 2;
      const most = tall() ? (P.ob ? 8 : 9) : P.ob ? 6 : 7;
      bars(c, M, y + 84, cw, 'Income by category', p.inc, main.bg, 'No income recorded.', most);
      bars(c, M + cw + 64, y + 84, cw, 'Expenses by category', p.exp, gen ? GEN.band : main.band, 'No expenses recorded.', most);
      const note = gen ? 'Missions and Faith Promise are in their own reports' : 'Only ' + FUND[P.kind].name + ' income and expenses';
      if (P.ob) {
        // opening and closing balance of the fund, across the bottom
        const by = SH - 172, bh = 76; c.fillStyle = gen ? '#eef1f7' : main.soft; rr(c, M, by, W, bh, 18); c.fill();
        c.textAlign = 'left'; c.fillStyle = '#56647a'; c.font = F('400', 27); c.fillText('Opening balance, ' + P.ob.from, M + 28, by + 49);
        let ow = c.measureText('Opening balance, ' + P.ob.from).width; c.fillStyle = ncol(P.ob.open); c.font = F('600', 34); c.fillText(sgn(P.ob.open), M + 46 + ow, by + 50);
        c.textAlign = 'right'; c.fillStyle = ncol(P.ob.close); c.font = F('600', 38); const cv2 = sgn(P.ob.close); c.fillText(cv2, M + W - 28, by + 51);
        const cw2 = c.measureText(cv2).width; c.fillStyle = '#1e2a40'; c.font = F('500', 29); c.fillText('Closing balance, ' + P.ob.to, M + W - 46 - cw2, by + 49);
      } else {
        c.font = F('500', 25); const nw = c.measureText(note).width + 44;
        c.fillStyle = '#fff1e6'; rr(c, M, SH - 152, nw, 48, 24); c.fill(); c.fillStyle = '#a4501b'; c.textAlign = 'left'; c.fillText(note, M + 22, SH - 119);
      }
    } else {
      // breakdown: category headings with subtotals, then each line
      const inc = p.type === 'income', main = P.kind === 'gen' ? GEN : FUND[P.kind], rh = 64;
      let y = top;
      c.textAlign = 'left'; c.fillStyle = '#1e2a40'; c.font = F('600', 40); c.fillText((inc ? 'Income' : 'Expenses') + ' breakdown' + (p.first ? '' : ' (continued)'), M, y + 22); y += 56;
      if (!p.items.length) { c.fillStyle = '#8a96a8'; c.font = F('400', 30); c.fillText(inc ? 'No income recorded.' : 'No expenses recorded.', M, y + 40); }
      p.items.forEach(it => {
        if (it.head) {
          c.fillStyle = inc ? (P.kind === 'gen' ? '#e8edf6' : main.soft) : '#fff1e6'; rr(c, M, y + 6, W, rh - 8, 14); c.fill();
          c.fillStyle = '#1e2a40'; c.font = F('600', 31); c.textAlign = 'left'; c.fillText(clip(c, it.head, W - 420), M + 22, y + 46);
          c.fillStyle = '#56647a'; c.font = F('400', 25); const hw = c.measureText(clip(c, it.head, W - 420)).width; c.font = F('600', 31); const hw2 = c.measureText(clip(c, it.head, W - 420)).width;
          c.font = F('400', 25); c.fillText(it.n + (it.n === 1 ? ' entry' : ' entries'), M + 40 + hw2, y + 45);
          c.textAlign = 'right'; c.fillStyle = '#1e2a40'; c.font = F('600', 31); c.fillText(money2(it.amt), M + W - 22, y + 46);
        } else {
          c.fillStyle = '#e6e9ef'; c.fillRect(M + 22, y + rh - 2, W - 44, 2);
          c.textAlign = 'left'; c.fillStyle = '#56647a'; c.font = F('400', 28); c.fillText(it.date, M + 40, y + 42);
          c.textAlign = 'right'; c.fillStyle = '#1e2a40'; c.font = F('500', 29); c.fillText(money2(it.amt), M + W - 22, y + 42); const aw = c.measureText(money2(it.amt)).width;
          c.textAlign = 'left'; c.fillStyle = '#1e2a40'; c.font = F('400', 29); c.fillText(clip(c, it.desc || '—', W - aw - 260), M + 200, y + 42);
        }
        y += rh;
      });
      if (p.last) { y += 10; c.fillStyle = inc ? main.bg : (P.kind === 'gen' ? GEN.band : main.band); rr(c, M, y, W, 70, 16); c.fill();
        c.fillStyle = '#fff'; c.font = F('600', 34); c.textAlign = 'left'; c.fillText(inc ? 'Total income' : 'Total expenses', M + 24, y + 47);
        c.textAlign = 'right'; c.fillText(baht(p.total), M + W - 24, y + 47); }
      else { c.textAlign = 'right'; c.fillStyle = '#8a96a8'; c.font = F('500', 26); c.fillText('Continued on the next page', SW - M, SH - 96); }
    }
    const fnote = p.kind === 'sum' && P.ob ? ' · ' + (P.kind === 'gen' ? 'Missions and Faith Promise are in their own reports' : 'Only ' + FUND[P.kind].name) : '';
    c.textAlign = 'left'; c.fillStyle = '#8a96a8'; c.font = F('400', 24); c.fillText(church() + ' · Thai Baht' + fnote, M, SH - 40);
    c.textAlign = 'right'; c.fillText((of > 1 ? 'Page ' + n + ' of ' + of + ' · ' : '') + 'Made ' + fmt(new Date(), { month: 'short', day: 'numeric', year: 'numeric' }), SW - M, SH - 40);
    return cv;
  }
  async function slides() { const P = plan(); const out = []; for (let i = 0; i < P.pages.length; i++) out.push(await drawSlide(P.pages[i], i + 1, P.pages.length, P)); return out; }
  let tok = 0;
  function preview() {
    const t = ++tok; $('fnRLabel').textContent = label(false); $('fnRTitle').textContent = 'Finance report';
    const k = $('fnRKind').querySelectorAll('button'); k[0].textContent = 'General';
    k.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === rkind)));
    $('fnRSize').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.z === '43') === tall())));
    slides().then(cvs => { if (t !== tok) return; cvs.forEach((cv, i) => { cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Slide ' + (i + 1)); }); $('fnSlides').replaceChildren(...cvs); });
  }
  const fileName = () => base() + (tall() ? ' 4x3' : '');
  const base = () => ((settings.name || 'BHBC') + ' ' + (rkind === 'gen' ? 'finance' : rkind === 'tot' ? 'finance total' : FUND[rkind].name) + ' ' + (mode === 'week' ? 'week of ' + isoOf(range()[0]) : fmt(range()[0], { month: 'long', year: 'numeric' }))).replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim();
  const jpgOf = cv => new Promise(res => cv.toBlob(res, 'image/jpeg', .92));
  async function pdf() {
    const cvs = await slides(); await loadPdf(); const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'pt', format: [960, SH / 2], orientation: 'landscape' });
    cvs.forEach((cv, i) => { if (i) doc.addPage([960, SH / 2], 'landscape'); doc.addImage(cv.toDataURL('image/jpeg', .92), 'JPEG', 0, 0, 960, SH / 2); });
    return doc.output('blob');
  }
  async function pptx() {
    const cvs = await slides(); await lib('vendor/pptxgen.bundle.js', () => window.PptxGenJS);
    const p = new PptxGenJS(); p.layout = tall() ? 'LAYOUT_4x3' : 'LAYOUT_16x9'; p.title = fileName();
    cvs.forEach(cv => p.addSlide().addImage({ data: cv.toDataURL('image/jpeg', .92), x: 0, y: 0, w: 10, h: tall() ? 7.5 : 5.625 }));
    return p.write({ outputType: 'blob' });
  }
  $('fnRKind').addEventListener('click', e => { const b = e.target.closest('button[data-k]'); if (!b || b.dataset.k === rkind) return; rkind = b.dataset.k; preview(); });
  $('fnRSize').addEventListener('click', e => { const b = e.target.closest('button[data-z]'); if (!b) return; SH = b.dataset.z === '43' ? 1440 : 1080; store(ZKEY, b.dataset.z); preview(); });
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

  window.BHBC_FIN = { get data() { return fin; }, render, plan, fundOf, set kind(k) { rkind = k; } };
  document.addEventListener('viewchange', e => { if (e.detail === 'finance' && window.hasTab && hasTab('finance')) render(); });
  if (document.body.dataset.view === 'finance' && window.hasTab && hasTab('finance')) render(); // after a refresh the page is already on screen
})();
