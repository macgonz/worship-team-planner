/* Discipleship Groups: Add Lesson, for Super Users (#study?add=1, #study?edit=ID). A Word or PDF file is read on this device and turned into
   a lesson: questions, headings, text. The person checks every line before it is saved. Only the words are kept, not the file. */
'use strict';
(function () {
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main', oops = m => Object.assign(new Error(m), { userMessage: m });

  /* ---------- reading: every kind of file becomes a list of { t: text, h: a heading, b: bold, n: 'num' | 'bul' } ---------- */
  async function docx(u) {
    await lib('vendor/jszip.min.js', () => window.JSZip);
    let zip, xml; try { zip = await JSZip.loadAsync(u); xml = async n => { const f = zip.file(n); return f ? new DOMParser().parseFromString(await f.async('string'), 'application/xml') : null; }; } catch (e) { throw oops('That Word file could not be opened. Try saving it again in Word, or save it as a PDF.'); }
    const doc = await xml('word/document.xml'), sty = await xml('word/styles.xml'), num = await xml('word/numbering.xml'); if (!doc || !doc.getElementsByTagNameNS(W, 'body')[0]) throw oops('That Word file could not be opened. Try saving it again in Word, or save it as a PDF.');
    const all = (n, t) => n ? [...n.getElementsByTagNameNS(W, t)] : [], one = (n, t) => n && [...n.children].find(x => x.localName === t), val = (n, a) => n ? n.getAttributeNS(W, a || 'val') : null, on = n => !!n && !/^(0|false|off)$/i.test(val(n) || '1');
    const S = {}; all(sty, 'style').forEach(s => { const pp = one(s, 'pPr'), rp = one(s, 'rPr'); S[val(s, 'styleId')] = { up: val(one(s, 'basedOn')), name: val(one(s, 'name')) || '', lvl: val(one(pp, 'outlineLvl')), b: one(rp, 'b') ? on(one(rp, 'b')) : null, num: one(pp, 'numPr') }; });
    const style = (id, k) => { for (let i = 0; id && S[id] && i < 12; i++, id = S[id].up) if (S[id][k] != null) return S[id][k]; return null; };
    const abs = {}, fmt = (id, lvl) => { const n = all(num, 'num').find(x => val(x, 'numId') === id), a = n && val(one(n, 'abstractNumId')); if (a == null) return ''; if (!abs[a]) abs[a] = all(num, 'abstractNum').find(x => val(x, 'abstractNumId') === a); const l = abs[a] && all(abs[a], 'lvl').find(x => val(x, 'ilvl') === (lvl || '0')), f = l && val(one(l, 'numFmt')); return !f || f === 'none' ? '' : f === 'bullet' ? 'bul' : 'num'; };
    const out = [];
    all(doc, 'p').forEach(p => {
      for (let x = p.parentNode; x; x = x.parentNode) if (x.localName === 'Fallback') return; // the old copy of a shape
      const pp = one(p, 'pPr'), st = val(one(pp, 'pStyle')), np = one(pp, 'numPr') || style(st, 'num'); let t = '', has = false, bold = true;
      all(p, 'r').forEach(r => {
        let x = r.parentNode; while (x && x.localName !== 'p') { if (x.localName === 'del' || x.localName === 'moveFrom') return; x = x.parentNode; } if (x !== p) return;
        let s = ''; [...r.children].forEach(c => { if (c.localName === 't') s += c.textContent; else if (c.localName === 'tab') s += '\t'; else if (c.localName === 'br' || c.localName === 'cr') s += '\n'; else if (c.localName === 'noBreakHyphen') s += '-'; });
        t += s; if (s.trim()) { has = true; const rp = one(r, 'rPr'), b = one(rp, 'b'); if (!(b ? on(b) : style(val(one(rp, 'rStyle')), 'b') || style(st, 'b'))) bold = false; }
      });
      const o = { h: /^(heading|title)/i.test(style(st, 'name') || '') || /^[0-5]$/.test((pp && val(one(pp, 'outlineLvl'))) || style(st, 'lvl') || ''), b: has && bold, n: np && val(one(np, 'numId')) !== '0' ? fmt(val(one(np, 'numId')), val(one(np, 'ilvl'))) : '' };
      t.split('\n').forEach((s, i) => out.push(Object.assign({ t: s }, o, i ? { n: '' } : {})));
    });
    return out;
  }
  // Word files from before 2007: a small disk inside a file. The text is in pieces, listed in a table
  function doc(u) {
    const bad = () => oops('That Word file could not be opened. In Word, choose Save As and pick .docx or PDF, then try again.');
    try {
      const v = new DataView(u.buffer, u.byteOffset, u.byteLength), u32 = p => v.getUint32(p, true), u16 = p => v.getUint16(p, true); if (u32(0) !== 0xE011CFD0) throw bad();
      const ss = 1 << u16(0x1E), ms = 1 << u16(0x20), END = 0xFFFFFFFA, fat = [], dif = [], cap = u.length / ss + 2, sec = n => (n + 1) * ss;
      for (let i = 0; i < 109; i++) dif.push(u32(0x4C + i * 4));
      for (let s = u32(0x44), k = 0; s < END && k < cap; k++) { for (let i = 0; i < ss / 4 - 1; i++) dif.push(u32(sec(s) + i * 4)); s = u32(sec(s) + ss - 4); }
      dif.forEach(s => { if (s < END) for (let i = 0; i < ss; i += 4) fat.push(sec(s) + i + 4 <= u.length ? u32(sec(s) + i) : END); });
      const chain = (s, F, size, at, src) => { const l = []; for (let k = 0; s < END && k < F.length; k++, s = F[s]) l.push(src.subarray(at(s), at(s) + size)); const o = new Uint8Array(l.reduce((a, b) => a + b.length, 0)); let p = 0; l.forEach(b => { o.set(b, p); p += b.length; }); return o; };
      const big = s => chain(s, fat, ss, sec, u), dir = big(u32(0x30)), dv = new DataView(dir.buffer), files = {}; let root = null;
      for (let p = 0; p + 128 <= dir.length; p += 128) { const n = dv.getUint16(p + 64, true); if (!n) continue; let name = ''; for (let i = 0; i < n - 2; i += 2) name += String.fromCharCode(dv.getUint16(p + i, true)); const f = { s: dv.getUint32(p + 116, true), n: dv.getUint32(p + 120, true) }; if (dir[p + 66] === 5) root = f; else files[name] = f; }
      const mf = big(u32(0x3C)), mv = new DataView(mf.buffer), mini = []; for (let i = 0; i + 4 <= mf.length; i += 4) mini.push(mv.getUint32(i, true)); const store = root ? big(root.s) : new Uint8Array();
      const read = n => { const f = files[n]; if (!f) throw bad(); return (f.n < u32(0x38) ? chain(f.s, mini, ms, s => s * ms, store) : big(f.s)).subarray(0, f.n); };
      const w = read('WordDocument'), wv = new DataView(w.buffer, w.byteOffset, w.length), fl = wv.getUint16(10, true); if (wv.getUint16(0, true) !== 0xA5EC) throw bad();
      if (fl & 0x100) throw oops('This Word file has a password. Remove the password, then try again.');
      const T = read(fl & 0x200 ? '1Table' : '0Table'), tv = new DataView(T.buffer, T.byteOffset, T.length), len = wv.getUint32(0x4C, true); let p = wv.getUint32(0x1A2, true); const stop = p + wv.getUint32(0x1A6, true);
      while (p < stop && T[p] === 1) p += 3 + tv.getUint16(p + 1, true); if (T[p] !== 2) throw bad();
      const n = (tv.getUint32(p + 1, true) - 4) / 12, a = p + 5, ansi = new TextDecoder('windows-1252'), wide = new TextDecoder('utf-16le'); let s = '';
      for (let i = 0; i < n; i++) { const c = tv.getUint32(a + (i + 1) * 4, true) - tv.getUint32(a + i * 4, true), fc = tv.getUint32(a + (n + 1) * 4 + i * 8 + 2, true), at = fc & 0x3FFFFFFF; s += fc & 0x40000000 ? ansi.decode(w.subarray(at / 2, at / 2 + c)) : wide.decode(w.subarray(at, at + c * 2)); }
      s = s.slice(0, len).replace(/\x13[^\x13\x14\x15]*(?:\x14|(?=\x15))/g, '').replace(/[\x13-\x15\x01\x08\x1f]/g, '').replace(/\x1e/g, '-');
      return s.split(/[\r\x07\x0b\x0c]/).map(t => ({ t, h: false, b: false, n: '' }));
    } catch (e) { throw e.userMessage ? e : bad(); }
  }
  async function pdf(u) {
    await lib('vendor/pdfjs/pdf.min.js', () => window.pdfjsLib); const here = p => new URL('vendor/pdfjs/' + p, document.baseURI).href; pdfjsLib.GlobalWorkerOptions.workerSrc = here('pdf.worker.min.js');
    let f; try { f = await pdfjsLib.getDocument({ data: u, isEvalSupported: false, useSystemFonts: false, standardFontDataUrl: here('') }).promise; } catch (e) { throw oops(e && e.name === 'PasswordException' ? 'This PDF has a password. Remove the password, then try again.' : 'That PDF could not be opened.'); }
    if (f.numPages > 60) { f.destroy(); throw oops('This PDF has ' + f.numPages + ' pages. Please use a file with one lesson.'); }
    const L = [], N = f.numPages;
    for (let n = 1; n <= N; n++) {
      const pg = await f.getPage(n), c = await pg.getTextContent(), H = pg.view[3] - pg.view[1], bold = {}; await pg.getOperatorList(); // this is what loads the names of the fonts
      c.items.forEach(i => { if (!(i.fontName in bold)) { let x = null; try { x = pg.commonObjs.get(i.fontName); } catch (e) { /* not known */ } bold[i.fontName] = !!x && (x.bold || x.black || /bold|black|semibold|heavy/i.test(x.name || '')); } });
      const rows = []; c.items.filter(i => i.str.trim()).forEach(i => { const y = i.transform[5], s = Math.abs(i.transform[3]) || i.height || 10, r = rows.find(r => Math.abs(r.y - y) < Math.min(r.s, s) * .45); const z = { x: i.transform[4], e: i.transform[4] + i.width, t: i.str, b: bold[i.fontName] }; if (r) { r.i.push(z); r.s = Math.max(r.s, s); } else rows.push({ y, s, i: [z] }); });
      rows.sort((a, b) => b.y - a.y).forEach(r => { r.i.sort((a, b) => a.x - b.x); let t = '', e = null; r.i.forEach(z => { if (e != null && z.x - e > r.s * .16 && !/\s$/.test(t) && !/^\s/.test(z.t)) t += ' '; t += z.t; e = z.e; }); L.push({ n, t: t.trim(), y: r.y, s: r.s, x: r.i[0].x, e, b: r.i.every(z => z.b), edge: r.y > H * .93 || r.y < H * .08 }); });
    }
    f.destroy();
    // the same words at the top or bottom of the pages, and page numbers, are not part of the lesson
    const key = l => l.t.replace(/\d+/g, '#'), same = {}; L.forEach(l => { if (l.edge) same[key(l)] = (same[key(l)] || 0) + 1; });
    const R = L.filter(l => !(l.edge && (/^(page\s*)?\d+(\s*(of|\/)\s*\d+)?$/i.test(l.t) || (N > 1 && same[key(l)] > 1)))), right = Math.max(0, ...R.map(l => l.e)), out = []; let p = null;
    // lines of one paragraph are put together again
    R.forEach(l => { const near = p && (p.n === l.n ? p.y - l.y < Math.max(p.s, l.s) * 1.75 : /^[a-z]/.test(l.t)), word = l.t.split(' ')[0].length * l.s * .5;
      if (near && p.b === l.b && Math.abs(p.s - l.s) < 1.2 && p.e + word > right - l.s * 1.5 && !LIST.test(l.t) && !/_{3,}$/.test(p.t)) { const o = out[out.length - 1]; o.t = /[A-Za-z]-$/.test(o.t) && /^[a-z]/.test(l.t) ? o.t.slice(0, -1) + l.t : o.t + ' ' + l.t; } else out.push({ t: l.t, h: false, b: l.b, n: '' }); p = l; });
    return out;
  }
  async function read(file) {
    if (file.size > 25e6) throw oops('This file is too big. The limit is 25 MB.');
    const u = new Uint8Array(await file.arrayBuffer()), sig = String.fromCharCode(...u.subarray(0, 4)), L = sig.startsWith('PK') ? await docx(u) : sig === '%PDF' ? await pdf(u) : u[0] === 0xD0 && u[1] === 0xCF ? doc(u) : null;
    if (!L) throw oops('Choose a Word file or a PDF.');
    const r = sort(L); if (!r.items.length) throw oops(sig === '%PDF' ? 'This PDF has no text in it. It may be a photo or a scan. Use the Word file, or a PDF saved from Word.' : 'There are no words in this file.'); return r;
  }

  /* ---------- what each line is ---------- */
  const LIST = /^(?:(?:Q(?:uestion)?\s*)?\(?(?:\d{1,2}|[A-Za-z]|[ivx]{2,4}|[IVX]{2,4})[.):]|[•●▪◦‣·∙○■□➢✓*\uf0b7\uf0a7\uf0d8–-])\s+/, BLANK = /_{3,}|\.{8,}|…{3,}/;
  const isRef = t => !!t && BHBC_DG.onlyRefs(t);
  const ASKS = /^(read .+ and (answer|state|identify|comment|explain|describe|write|list)|explain|describe|discuss|list|define|compare|memorize|summarize|complete|fill in|write (down )?(the|your|a|an|three|two))\b/i;
  const calm = t => t === t.toUpperCase() && /[A-Z]{3}/.test(t) ? t.toLowerCase().replace(/(^|[\s(“"-])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/ (And|Of|The|In|To|For|A|An|Or|On|With|By|From|At)(?= )/g, m => m.toLowerCase()).replace(/\b(God|Jesus|Christ|Lord|Holy Spirit)\b/g, m => m.toUpperCase()) : t;
  function sort(L) {
    let name = ''; const R = [];
    L.forEach(l => {
      let t = l.t.replace(/[\u00a0\t]/g, ' ').replace(/[\u200b\u00ad\ufeff]/g, '').replace(/ {2,}/g, ' ').trim(), m, num = l.n === 'num', bul = l.n === 'bul', up = false;
      if (!t || /^[_.\s…–—-]+$/.test(t) || /^(page\s*)\d+(\s*(of|\/)\s*\d+)?$/i.test(t)) return;
      if ((m = t.match(LIST))) { const a = m[0].trim(); if (/^[•●▪◦‣·∙○■□➢✓*\uf0b7\uf0a7\uf0d8–-]$/.test(a)) bul = true; else { num = true; up = /^[A-Z]/.test(a) && !/^Q/.test(a); } t = t.slice(m[0].length).trim(); }
      if (/\?/.test(t)) t = t.replace(/\s*(?:_{3,}|\.{6,}|…{2,})[\s._…]*$/, '');
      t = t.replace(/\.{8,}|…{3,}/g, '____').replace(/_{5,}/g, '____'); if (!t) return;
      const ref = isRef(t), q = !ref && !(l.h && !num && t.length <= 80) && (/\?["”’)]*$/.test(t) || (/\?/.test(t) && (isRef(t.slice(t.lastIndexOf('?') + 1).replace(/[()]/g, '').trim()) || t.length - t.lastIndexOf('?') < 30)) || BLANK.test(t) || ASKS.test(t) || (!bul && /^[^:?]{2,45}: /.test(t) && isRef(t.slice(t.indexOf(': ') + 2)))); // "Eternal: John 1:1" asks about that verse
      const small = t.length <= 80 && !/[.,;!:]$/.test(t) && !ref, head = !q && small && (l.h || (l.b && !bul) || t === t.toUpperCase() && /[A-Z]{3}/.test(t) || (num && up) || (!num && !bul && t.length <= 60));
      R.push({ t, ref, k: q ? 'q' : head ? 'h' : ref ? (num ? 'q' : '') : bul ? '-' : num ? 'q' : '' });
    });
    // the name of the lesson is on top, after the name of the book, and often there twice
    while (R.length && R[0].k === 'h' && !name) { const t = R[0].t; if (/^book\b/i.test(t) || BHBC_DG.books().some(b => b.n.toLowerCase() === t.toLowerCase())) { R.shift(); continue; }
      R.shift(); const m = t.match(/^lesson\s*\d+\s*[:.–—-]?\s*(.*)$/i); name = m ? m[1] : t; if (!name && R.length && R[0].k === 'h') name = R.shift().t; break; }
    while (R.length && name && R[0].t.toLowerCase() === name.toLowerCase()) R.shift();
    const out = [], open = x => x && (x.ref || (/_{3,}/.test(x.t) && !/\?/.test(x.t)));
    for (let i = 0; i < R.length; i++) {
      const x = R[i]; let n = 0; while (open(R[i + 1 + n]) && R[i + 1 + n].k !== 'h') n++;
      if (n > 1 && !x.ref && /:$/.test(x.t)) { out.push(['?', x.t]); continue; }
      if (open(x) && x.k !== 'h') { const two = n || (i && open(R[i - 1])); out.push([two || x.k === 'q' ? 'q' : '', x.t]); continue; }
      if (x.k === 'q' && /\?/.test(x.t) && n === 1 && R[i + 1].ref) { out.push(['q', x.t + ' ' + R[++i].t]); continue; } // the verse of this question, on a line of its own
      if (x.k === 'q' && /\?/.test(x.t) && n > 1) { out.push(['?', x.t]); continue; }
      out.push([x.k === 'h' ? '###' : x.k, x.k === 'h' ? calm(x.t) : x.t]);
    }
    return { name: calm(name).slice(0, 120), items: out };
  }
  // three to five questions on a page, as in the booklets
  function paged(items) {
    const out = []; let q = 0, n = 0, prev = '';
    items.forEach((x, i) => { const left = items.slice(i).filter(y => y[0] === 'q').length, free = prev !== '###' && prev !== '?' && prev !== '####';
      if (out.length && free && left && ((x[0] === '###' && (q >= 3 || n > 1500)) || (q >= 5 && left > 1 && x[0] !== '-') || (n > 2600 && x[0] !== '-'))) { out.push(['===']); q = n = 0; }
      out.push(x); n += x[1].length; if (x[0] === 'q') q++; prev = x[0]; });
    return out;
  }

  /* ---------- the page ---------- */
  const KINDS = [['q', 'Question'], ['?', 'Question for the lines below'], ['###', 'Heading'], ['', 'Text'], ['-', 'List'], ['x', 'Leave out']];
  const blankE = () => ({ id: '', who: BHBC.me.name, book: '', fresh: '', name: '', items: null, file: '', look: false });
  let E = null, box = null, key = '';
  const nQ = () => E.items.filter(x => x[0] === 'q' && x[1].trim()).length;
  const opts = (k) => { const l = KINDS.slice(); if (!l.some(x => x[0] === k)) l.push([k, k === '####' ? 'Small heading' : k === '>' ? 'Quote' : 'Bible verses']); return l.map(([v, t]) => `<option value="${v}"${v === k ? ' selected' : ''}>${t}</option>`).join(''); };
  const row = (x, i) => `<li data-i="${i}" data-k="${esc(x[0])}"><select aria-label="Line ${i + 1} is a">${opts(x[0])}</select><textarea rows="1" maxlength="3000" aria-label="Words of line ${i + 1}">${esc(x[1])}</textarea></li>`;
  const sum = () => { const n = nQ(); return n + (n === 1 ? ' question' : ' questions'); };
  const grow = t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; };
  function html() {
    const B = BHBC_DG.books();
    const top = `<a class="tlback" href="${E.id ? BHBC_DG.link(E.id) : '#study'}">${E.id ? 'Back to the lesson' : 'All booklets'}</a><h2 class="dgh">${E.id ? 'Edit Lesson' : 'Add Lesson'}</h2>`;
    const file = E.id ? '' : `<div class="dgaf"><span class="dgal">File</span><label class="dgpdf dgpick"><input type="file" id="dgaFile" class="vh" accept=".docx,.doc,.pdf,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"><span>${E.items ? 'Choose another file' : 'Choose a Word or PDF file'}</span></label>${E.file ? `<p class="sub">${esc(E.file)}</p>` : '<p class="sub">Use one file for each lesson. Only the words are added, not pictures.</p>'}<p class="dgaerr" id="dgaFErr" role="alert"></p></div>`;
    const book = `<div class="dgaf"><label class="dgal" for="dgaBook">Book</label><select id="dgaBook"><option value="">Choose a book</option>${B.map((b, i) => `<option value="${esc(b.n)}"${E.book === b.n ? ' selected' : ''}>Book ${i + 1}: ${esc(b.n)}</option>`).join('')}<option value="+"${E.book === '+' ? ' selected' : ''}>New book</option></select></div><div class="dgaf" id="dgaNew"${E.book === '+' ? '' : ' hidden'}><label class="dgal" for="dgaFresh">Name of the new book</label><input id="dgaFresh" maxlength="80" value="${esc(E.fresh)}"></div>`;
    if (!E.items) return top + '<div class="dgadd">' + file + book + '</div>';
    return top + `<div class="dgadd">${file}${book}<div class="dgaf"><label class="dgal" for="dgaName">Name of the lesson</label><input id="dgaName" maxlength="120" value="${esc(E.name)}"></div>
      <div class="dgmh"><h3>Check the lesson</h3><span id="dgaN">${sum()}</span></div>
      <div class="dgasw" role="group" aria-label="Show"><button type="button" data-look="0" aria-pressed="${!E.look}">Edit</button><button type="button" data-look="1" aria-pressed="${E.look}">How it will look</button></div>
      ${E.look ? look() : `<p class="sub">Each line is marked as a question, a heading or text. If a mark is wrong, change it. You can also fix the words.</p><ol class="dgal2">${E.items.map(row).join('')}</ol><button type="button" class="dglink" id="dgaMore">Add a line</button>`}
      <p class="dgaerr" id="dgaErr" role="alert"></p><div class="dgaend"><button type="button" id="dgaDrop">${E.id ? 'Cancel' : 'Start again'}</button><button type="button" class="dark" id="dgaSave">${E.id ? 'Save changes' : 'Add to Study Lessons'}</button></div></div>`;
  }
  const clean = () => paged(E.items.filter(x => x[0] !== 'x' && x[1].trim()).map(x => [x[0], x[1].replace(/\s+/g, ' ').trim(), x[2] || '']));
  function look() {
    const P = [[]]; let n = 0; clean().forEach(x => { if (x[0] === '===') P.push([]); else P[P.length - 1].push(x[0] === 'q' ? ['q', x[1], 'p' + n, ++n] : x); });
    return P.map((p, i) => `<article class="card dgpage dgalook"><div class="dgtop"><h2>${esc(E.name || 'Lesson')}</h2><p>Page ${i + 1} of ${P.length}</p></div>${BHBC_DG.page(p)}</article>`).join('');
  }
  function render() { box.innerHTML = html(); box.querySelectorAll('.dgal2 textarea').forEach(grow); box.querySelectorAll('.dgalook textarea').forEach(t => { t.readOnly = true; t.tabIndex = -1; t.removeAttribute('data-q'); }); }
  // called by the Study Lessons page; an unfinished lesson stays until it is saved or started again
  function draw(el, id) {
    box = el; const k = BHBC.me.name + '/' + (id || ''); if (key === k && el.querySelector('.dgh') && E) return; const B = BHBC_DG.books();
    if (id) { if (!E || E.id !== id || E.who !== BHBC.me.name) { const a = BHBC_DG.added().find(x => x.id === id), b = a && B[a.b], l = b && b.l[a.l];
      if (!l) { key = ''; el.innerHTML = `<a class="tlback" href="#study">All booklets</a><div class="card pad mnempty"><p>This lesson is no longer here.</p></div>`; return; }
      E = Object.assign(blankE(), { id, book: b.n, name: l.n, items: l.p.flat().map(x => [x[0], x[1].replace(/^\u200b/, ''), x[0] === 'q' ? x[2] : '']) }); } }
    else if (!E || E.id || E.who !== BHBC.me.name) E = blankE();
    key = k; render();
  }
  const left = () => { key = ''; };
  document.addEventListener('input', e => { if (!box || !box.contains(e.target) || !E || !key) return; const t = e.target, li = t.closest('.dgal2 li');
    if (li && t.tagName === 'TEXTAREA') { grow(t); E.items[+li.dataset.i][1] = t.value; $('dgaN').textContent = sum(); }
    else if (t.id === 'dgaName') E.name = t.value; else if (t.id === 'dgaFresh') E.fresh = t.value; });
  document.addEventListener('change', async e => { if (!box || !box.contains(e.target) || !E || !key) return; const t = e.target, li = t.closest('.dgal2 li');
    if (li && t.tagName === 'SELECT') { E.items[+li.dataset.i][0] = li.dataset.k = t.value; $('dgaN').textContent = sum(); }
    else if (t.id === 'dgaBook') { E.book = t.value; $('dgaNew').hidden = t.value !== '+'; if (t.value === '+') $('dgaFresh').focus(); }
    else if (t.id === 'dgaFile') { const f = t.files[0]; t.value = ''; if (!f) return; const s = t.parentNode.querySelector('span'), old = s.textContent, mine = E; s.textContent = 'Reading the file…'; t.disabled = true; $('dgaFErr').textContent = '';
      try { const r = await read(f); if (E !== mine) return; E.items = r.items; E.name = r.name; E.file = f.name; E.look = false; if (key && box.querySelector('.dgadd')) { render(); $('dgaName').scrollIntoView({ block: 'center' }); } }
      catch (er) { console.error(er); if ($('dgaFErr')) $('dgaFErr').textContent = er.userMessage || 'That file could not be read. Please try another one.'; s.textContent = old; t.disabled = false; } } });
  document.addEventListener('click', e => { if (!box || !box.contains(e.target) || !E || !key) return; const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.look) { E.look = b.dataset.look === '1'; render(); box.querySelector('.dgasw [aria-pressed=true]').focus(); }
    else if (b.id === 'dgaMore') { E.items.push(['q', '']); render(); const l = box.querySelectorAll('.dgal2 textarea'); l[l.length - 1].focus(); }
    else if (b.id === 'dgaDrop') { const id = E.id; if (!confirm(id ? 'Leave without saving your changes?' : 'Clear this lesson and start again?')) return; E = null; key = ''; if (id) location.hash = BHBC_DG.link(id); else draw(box, ''); scrollTo(0, 0); }
    else if (b.id === 'dgaSave') { const er = $('dgaErr'), book = E.book === '+' ? E.fresh.trim() : E.book, say = (m, id) => { er.textContent = m; if (id && $(id)) $(id).focus(); }; er.textContent = '';
      if (!book) return say(E.book === '+' ? 'Type the name of the new book.' : 'Choose a book for this lesson.', E.book === '+' ? 'dgaFresh' : 'dgaBook'); if (!E.name.trim()) return say('Type the name of the lesson.', 'dgaName'); if (!nQ()) return say('Mark at least one line as a question.');
      busy(b, 'Saving…', async () => { const j = await BHBC.call('dgadd', { id: E.id, book, n: E.name.trim(), items: clean() });
        if (!j.ok) throw oops(/Unknown action/.test(j.error) ? 'The new script has to be installed in your Google Sheet first.' : j.error || 'The lesson could not be saved. Please try again.');
        const was = E.id; E = null; key = ''; toast(was ? 'Saved.' : 'Lesson added.'); await BHBC_DG.reload(j); location.hash = BHBC_DG.link(j.id); }, er); }
  });
  window.BHBC_LESSON = { draw, left, read, paged };
})();
