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
      days[k].map(r => `<button class="fnrow" data-id="${esc(r.id)}"><span class="fnd"><b>${esc(r.desc || r.cat || (r.type === 'income' ? 'Income' : 'Expense'))}</b><small>${esc(r.cat || '')}</small></span>` +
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
    E = r ? Object.assign({}, r) : { id: newId(), isNew: true, k: kOf(def), type, cat: '', desc: '', amt: 0 };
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
  $('fnSave').onclick = () => {
    const amt = Number(String($('fnAmt').value).replace(/[฿,\s]/g, ''));
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec($('fnDate').value);
    if (!m) { $('fnMsg').textContent = 'Pick a date.'; $('fnDate').focus(); return; }
    if (!(amt > 0)) { $('fnMsg').textContent = 'Type an amount, like 3,184 or 250.50.'; $('fnAmt').focus(); return; }
    if (!$('fnDesc').value.trim() && !$('fnCat').value) { $('fnMsg').textContent = 'Add a description or pick a category.'; $('fnDesc').focus(); return; }
    const r = { id: E.id, k: kOf(new Date(+m[1], +m[2] - 1, +m[3])), type: E.type, cat: $('fnCat').value, desc: $('fnDesc').value.trim(), amt: Math.round(amt * 100) / 100 };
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

  /* ---------- report slides (cream and brown, like the printed report) ---------- */
  const SW = 1920, SH = 1080, CREAM = '#f7efdf', BROWN = '#7a4318', INK = '#3b2414', RED = '#c0392b', GREEN = '#1e8449';
  const PER = 13; // expense lines on a slide
  let logo = null;
  const getLogo = () => logo || (logo = new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = 'img/logo-mark.png'; }));
  const F = (w, s) => w + ' ' + s + 'px Outfit, system-ui, sans-serif';
  function plan() {
    const rows = inRange(), t = totals(rows), exp = rows.filter(r => r.type === 'expense');
    const incBy = {}; rows.filter(r => r.type === 'income').forEach(r => { const c = r.cat || r.desc || 'Income'; incBy[c] = (incBy[c] || 0) + r.amt; });
    const pages = [{ kind: 'in', inc: Object.entries(incBy) }];
    for (let i = 0; i < exp.length; i += PER) pages.push({ kind: 'ex', lines: exp.slice(i, i + PER), start: i, last: i + PER >= exp.length });
    return { pages, t, title: (mode === 'month' ? fmt(range()[0], { month: 'long', year: 'numeric' }) : label(true)).toUpperCase() };
  }
  function summaryBox(c, x, y, w, t) {
    const h = 330; c.fillStyle = '#fffaf0'; c.strokeStyle = BROWN; c.lineWidth = 4;
    c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, 26); else c.rect(x, y, w, h); c.fill(); c.stroke();
    const line = (lbl, v, yy, col, big) => { c.textAlign = 'left'; c.fillStyle = INK; c.font = F('600', big ? 42 : 38); c.fillText(lbl, x + 40, yy);
      c.textAlign = 'right'; c.fillStyle = col || INK; c.font = F('700', big ? 46 : 40); c.fillText(v, x + w - 40, yy); };
    line('Total Cash In', baht(t.inc), y + 90);
    line('Expenses', baht(t.exp), y + 165);
    c.fillStyle = BROWN; c.fillRect(x + 40, y + 200, w - 80, 3);
    line(t.net < 0 ? 'Deficit' : 'Surplus', baht(Math.abs(t.net)), y + 275, t.net < 0 ? RED : GREEN, true);
    c.textAlign = 'left';
  }
  async function drawSlide(p, n, of, P) {
    try { await Promise.all(['400 30px Outfit', '600 30px Outfit', '700 60px Outfit'].map(f => document.fonts.load(f))); } catch (e) { /* system font */ }
    const im = await getLogo(), cv = document.createElement('canvas'); cv.width = SW; cv.height = SH; const c = cv.getContext('2d');
    c.fillStyle = CREAM; c.fillRect(0, 0, SW, SH);
    c.fillStyle = BROWN; c.fillRect(0, 0, SW, 14);
    const M = 110; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    c.fillStyle = BROWN; c.font = F('700', P.title.length > 22 ? 64 : 84); c.fillText(P.title, M, 160);
    c.fillStyle = '#8a6a4f'; c.font = F('600', 32);
    c.fillText((p.kind === 'in' ? 'Financial report' : 'Expenses') + ' · ' + (settings.name || 'Beacon of Hope Baptist Church'), M, 215);
    if (im) c.drawImage(im, SW - M - 140, 50, 140, 140);
    const LX = M, RX = 1180; // list from LX to RX, summary to the right
    if (p.kind === 'in') {
      c.fillStyle = BROWN; c.font = F('700', 44); c.fillText('Cash in', LX, 330);
      let y = 410;
      if (!p.inc.length) { c.fillStyle = '#8a6a4f'; c.font = F('400', 38); c.fillText('No income recorded.', LX, y); }
      p.inc.slice(0, 9).forEach(([cat, v]) => { c.fillStyle = INK; c.font = F('600', 40); c.textAlign = 'left'; c.fillText(cat, LX, y); c.textAlign = 'right'; c.fillText(num(v), RX, y); y += 66; });
      if (p.inc.length > 9) { c.textAlign = 'left'; c.font = F('400', 32); c.fillStyle = '#8a6a4f'; c.fillText('…and ' + (p.inc.length - 9) + ' more', LX, y); }
      c.textAlign = 'left';
      summaryBox(c, 1280, 300, 530, P.t);
    } else {
      let y = 320; const lh = Math.min(54, 640 / Math.max(p.lines.length, 8));
      p.lines.forEach((r, i) => {
        const t = (p.start + i + 1) + '. ' + (r.desc || r.cat || 'Expense');
        c.textAlign = 'left'; c.fillStyle = INK; let z = 38; c.font = F('600', z);
        while (c.measureText(t).width > RX - LX - 230 && z > 24) c.font = F('600', --z);
        c.fillText(t, LX, y); c.textAlign = 'right'; c.font = F('600', 38); c.fillText(num(r.amt), RX, y); y += lh;
      });
      if (p.last) {
        y += 14; c.fillStyle = BROWN; c.fillRect(LX, y - 40, RX - LX, 3);
        c.textAlign = 'left'; c.font = F('700', 42); c.fillText('Total Expenses', LX, y + 18); c.textAlign = 'right'; c.fillText(num(P.t.exp), RX, y + 18);
        c.textAlign = 'left'; summaryBox(c, 1280, 300, 530, P.t);
      } else { c.textAlign = 'right'; c.fillStyle = '#8a6a4f'; c.font = F('600', 32); c.fillText('continued on the next slide →', SW - M, SH - 70); }
    }
    c.textAlign = 'left'; c.fillStyle = '#8a6a4f'; c.font = F('400', 24); c.fillText(settings.name || 'Beacon of Hope Baptist Church', M, SH - 40);
    c.textAlign = 'right'; c.fillText('Slide ' + n + ' of ' + of + ' · Made ' + fmt(new Date(), { month: 'short', day: 'numeric', year: 'numeric' }), SW - M, SH - 40);
    return cv;
  }
  async function slides() { const P = plan(); const out = []; for (let i = 0; i < P.pages.length; i++) out.push(await drawSlide(P.pages[i], i + 1, P.pages.length, P)); return out; }
  let tok = 0;
  function preview() {
    const t = ++tok; $('fnRLabel').textContent = label(false); $('fnRTitle').textContent = (mode === 'week' ? 'Weekly' : 'Monthly') + ' report';
    slides().then(cvs => { if (t !== tok) return; cvs.forEach((cv, i) => { cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Slide ' + (i + 1)); }); $('fnSlides').replaceChildren(...cvs); });
  }
  const fileName = () => ((settings.name || 'BHBC') + ' finance ' + (mode === 'week' ? 'week of ' + isoOf(range()[0]) : fmt(range()[0], { month: 'long', year: 'numeric' }))).replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim();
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
  $('fnReport').onclick = () => { preview(); openModal('fnRModal', 'fnRClose'); };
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

  window.BHBC_FIN = { get data() { return fin; }, render, plan };
  document.addEventListener('viewchange', e => { if (e.detail === 'finance' && window.hasTab && hasTab('finance')) render(); });
})();
