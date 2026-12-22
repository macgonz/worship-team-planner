/* Combines song files (Word .docx) into one Word file or one PDF, on this device.
   Each song is laid out from its own spacing, tabs and fonts, so a chord stays above its word, then set in two columns:
   short songs share a page. The Word file, the PDF and the preview all use the same pages.
   Used by the Tools page (js/tools.js). Loaded only when a file is made. */
'use strict';
window.SONGFILE = (function () {
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main', XMLNS = 'http://www.w3.org/2000/xmlns/';
  const kids = (n, name) => n ? [...n.childNodes].filter(c => c.nodeType === 1 && (!name || (c.localName === name && c.namespaceURI === W))) : [];
  const kid = (n, name) => kids(n, name)[0] || null;
  const at = (n, a) => n ? n.getAttributeNS(W, a) : null;
  const num = (n, a, d) => { const v = parseFloat(at(n, a)); return isNaN(v) ? d : v; };
  const on = n => n && !/^(0|false|off|none)$/i.test(at(n, 'val') || '1');
  const xml = s => { const d = new DOMParser().parseFromString(s, 'application/xml'); if (d.getElementsByTagName('parsererror').length) throw new Error('bad xml'); return d; };

  /* ---------- reading ---------- */
  async function open(bytes) {
    try {
      const zip = await JSZip.loadAsync(bytes), read = async n => { const f = zip.file(n); return f ? f.async('string') : ''; };
      const doc = xml(await read('word/document.xml')), styles = await read('word/styles.xml'), numb = await read('word/numbering.xml');
      const theme = Object.keys(zip.files).find(n => /^word\/theme\/theme\d*\.xml$/.test(n)), th = theme ? await read(theme) : '';
      const face = k => ((th.match(new RegExp('<a:' + k + 'Font>[\\s\\S]*?<a:latin typeface="([^"]*)"')) || [])[1]) || 'Calibri';
      const s = { zip, doc, styles: styles ? xml(styles) : xml(`<w:styles xmlns:w="${W}"/>`), numb: numb ? xml(numb) : null, minor: face('minor'), major: face('major') };
      s.body = doc.getElementsByTagNameNS(W, 'body')[0]; if (!s.body) throw new Error('no body');
      tidy(s); return s;
    } catch (e) { throw Object.assign(new Error('Not a Word file'), { userMessage: 'That file could not be read. Use a Word file (.docx).' }); }
  }
  // take out what can't be carried into another file, name the theme's fonts, and drop empty lines at the start and end
  function tidy(s) {
    const all = (d, n) => [...d.getElementsByTagNameNS(W, n)];
    s.pictures = !!(all(s.doc, 'drawing').length + all(s.doc, 'pict').length + all(s.doc, 'object').length);
    // Word keeps a new and an old copy of some shapes side by side
    [...s.doc.getElementsByTagName('*')].filter(n => n.localName === 'AlternateContent').forEach(n => n.remove());
    ['drawing', 'pict', 'object', 'footnoteReference', 'endnoteReference', 'commentReference', 'commentRangeStart', 'commentRangeEnd', 'bookmarkStart', 'bookmarkEnd', 'proofErr', 'lastRenderedPageBreak', 'headerReference', 'footerReference', 'del', 'moveFrom', 'permStart', 'permEnd', 'fldChar', 'instrText', 'sectPrChange', 'pPrChange', 'rPrChange']
      .forEach(t => all(s.doc, t).forEach(n => n.remove()));
    ['hyperlink', 'ins', 'moveTo', 'smartTag', 'fldSimple'].forEach(t => all(s.doc, t).forEach(n => { while (n.firstChild) n.parentNode.insertBefore(n.firstChild, n); n.remove(); }));
    all(s.doc, 'sdt').reverse().forEach(n => { const c = kid(n, 'sdtContent'); while (c && c.firstChild) n.parentNode.insertBefore(c.firstChild, n); n.remove(); });
    [s.doc, s.styles, s.numb].forEach(d => d && all(d, 'rFonts').forEach(f => [['asciiTheme', 'ascii'], ['hAnsiTheme', 'hAnsi'], ['cstheme', 'cs'], ['eastAsiaTheme', 'eastAsia']].forEach(([t, a]) => {
      const v = at(f, t); if (!v) return; f.removeAttributeNS(W, t); if (a !== 'eastAsia') f.setAttributeNS(W, 'w:' + a, /^major/.test(v) ? s.major : s.minor); })));
    const empty = n => n.localName === 'p' && !n.textContent.trim() && !n.getElementsByTagNameNS(W, 'sectPr').length;
    const list = () => kids(s.body).filter(n => n.localName !== 'sectPr');
    let l = list(); while (l.length > 1 && empty(l[0])) l.shift().remove();
    l = list(); while (l.length > 1 && empty(l[l.length - 1])) l.pop().remove();
  }
  const lines = s => kids(s.body).flatMap(n => n.localName === 'p' ? [n] : [...n.getElementsByTagNameNS(W, 'p')])
    .map(p => [...p.getElementsByTagNameNS(W, '*')].map(n => n.localName === 't' ? n.textContent : n.localName === 'tab' && n.parentNode.localName === 'r' ? ' ' : '').join('')).map(t => t.replace(/\s+/g, ' ').trim()).filter(Boolean);
  // a title and a key to start from, for a song being added. The key: as written near the top, else the major key its chords fit best
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  function guess(s, fileName) {
    const l = lines(s), name = fileName.replace(/\.\w+$/, '').replace(/_+/g, ' ').trim(), said = [name].concat(l.slice(0, 5)).map(t => (t.match(/\bkey(?:\s+of)?\s*[:\-]?\s*([A-G](?:#|b)?)(?![a-z])/i) || [])[1]).find(Boolean);
    let key = said ? said[0].toUpperCase() + said.slice(1) : '';
    if (!key) {
      const ch = [];
      l.forEach(t => { const w = t.replace(/^[A-Za-z][A-Za-z -]*\d*\s*:/, '').split(/[\s,|–()]+|-+/).filter(x => /[A-Za-z]/.test(x)); if (w.length && w.every(x => CHORD.test(x))) w.forEach(x => { const m = x.replace(/^[^A-G]+/, '').match(/^([A-G])([#b♯♭]?)(m(?!aj))?/); ch.push([(NOTE[m[1]] + (/[#♯]/.test(m[2]) ? 1 : m[2] ? 11 : 0)) % 12, !!m[3]]); }); });
      if (ch.length > 2) {
        const fit = KEYS.map((_, k) => { let n = 0; const is = (c, d, m) => c[0] === (k + d) % 12 && c[1] === !!m;
          ch.forEach(c => { if (is(c, 0)) n += 1.6; else if ([5, 7].some(d => is(c, d)) || [2, 4, 9].some(d => is(c, d, 1))) n++; else n -= .5; });
          if (is(ch[0], 0)) n += ch.length * .12; if (is(ch[ch.length - 1], 0)) n += ch.length * .12; return n; });
        key = KEYS[fit.indexOf(Math.max(...fit))];
      }
    }
    return { title: name || l[0] || '', key };
  }

  const on0 = v => v != null && !/^(0|false|off)$/i.test(v);

  /* ---------- fonts (sizes in points) ---------- */
  // letter widths in 1/2048 of the size, as Word measures them (jsPDF rounds its own, which moves chords)
  const WCH = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).concat(Array.from({ length: 95 }, (_, i) => String.fromCharCode(161 + i)), [...'–—‘’“”…•']);
  const widths = t => Object.fromEntries(t.split(' ').map((v, i) => [WCH[i], parseInt(v, 16)]));
  const ARIAL = ['239 239 2d7 473 473 71d 556 187 2aa 2aa 31d 4ac 239 2aa 239 239 473 473 473 473 473 473 473 473 473 473 239 239 4ac 4ac 4ac 473 81f 556 556 5c7 5c7 556 4e3 639 5c7 239 400 556 473 6aa 5c7 639 556 639 5c7 556 4e3 5c7 556 78d 556 556 4e3 239 239 239 3c1 473 2aa 473 473 400 473 473 239 473 473 1c7 1c7 400 1c7 6aa 473 473 473 473 2aa 400 239 473 400 5c7 400 400 400 2ac 214 2ac 4ac 2aa 473 473 473 473 214 473 2aa 5e5 2f6 473 4ac 2aa 5e5 46b 333 464 2aa 2aa 2aa 49c 44c 2aa 2aa 2aa 2ec 473 6ac 6ac 6ac 4e3 556 556 556 556 556 556 800 5c7 556 556 556 556 239 239 239 239 5c7 5c7 639 639 639 639 639 4ac 639 5c7 5c7 5c7 5c7 556 556 4e3 473 473 473 473 473 473 71d 400 473 473 473 473 239 239 239 239 473 473 473 473 473 473 473 464 4e3 473 473 473 473 400 473 400 473 800 1c7 1c7 2aa 2aa 800 2cd',
    '239 2aa 3cb 473 473 71d 5c7 1e7 2aa 2aa 31d 4ac 239 2aa 239 239 473 473 473 473 473 473 473 473 473 473 2aa 2aa 4ac 4ac 4ac 4e3 7cd 5c7 5c7 5c7 5c7 556 4e3 639 5c7 239 473 5c7 4e3 6aa 5c7 639 556 639 5c7 556 4e3 5c7 556 78d 556 556 4e3 2aa 239 2aa 4ac 473 2aa 473 4e3 473 4e3 473 2aa 4e3 4e3 239 239 473 239 71d 4e3 4e3 4e3 4e3 31d 473 2aa 4e3 473 639 473 473 400 31d 23d 31d 4ac 2aa 473 473 473 473 23d 473 2aa 5e5 2f6 473 4ac 2aa 5e5 46b 333 464 2aa 2aa 2aa 49c 473 2aa 2aa 2aa 2ec 473 6ac 6ac 6ac 4e3 5c7 5c7 5c7 5c7 5c7 5c7 800 5c7 556 556 556 556 239 239 239 239 5c7 5c7 639 639 639 639 639 4ac 639 5c7 5c7 5c7 5c7 556 556 4e3 473 473 473 473 473 473 71d 473 473 473 473 473 239 239 239 239 4e3 4e3 4e3 4e3 4e3 4e3 4e3 464 4e3 4e3 4e3 4e3 4e3 473 4e3 473 473 800 239 239 400 400 800 2cd'].map(widths);
  const CALIBRI = ['1cf 29b 335 3fc 40e 5b8 575 1c4 26d 26d 3fc 3fc 1ff 273 205 317 40e 40e 40e 40e 40e 40e 40e 40e 40e 40e 224 224 3fc 3fc 3fc 3b5 727 4a1 45a 444 4ec 3e8 3ad 50c 4fc 204 28d 428 35d 6d7 52a 54c 422 562 458 3ad 3e6 522 48a 71e 427 3e6 3bf 274 317 274 3fc 3fc 254 3d5 434 362 434 3fb 271 3c4 434 1d6 1ea 3a3 1d6 664 434 438 434 434 2ca 321 2ae 434 39d 5b8 377 39f 329 284 3af 284 3fc 29b 3fc 40e 3fc 40e 3fc 3fc 324 6ad 338 419 3fc 273 40e 327 2b6 3fc 2b0 2ad 256 466 4b0 205 275 1f8 361 419 517 55f 567 3b5 4a1 4a1 4a1 4a1 4a1 4a1 61b 444 3e8 3e8 3e8 3e8 204 204 204 204 4ff 52a 54c 54c 54c 54c 54c 3fc 54f 522 522 522 522 3e6 422 438 3d5 3d5 3d5 3d5 3d5 3d5 62f 362 3fb 3fb 3fb 3fb 1d6 1d6 1d6 1d6 434 434 438 438 438 438 438 3fc 43c 434 434 434 434 39f 434 39f 3fc 73e 1ff 1ff 359 359 586 3fc',
    '1cf 29b 382 3fc 40e 5d5 5a3 1de 27e 27e 3fc 3fc 210 273 223 370 40e 40e 40e 40e 40e 40e 40e 40e 40e 40e 235 235 3fc 3fc 3fc 3b5 730 4d9 47c 43c 50b 3e7 3ac 519 50c 222 2a6 460 362 6fe 545 569 442 57d 481 3c8 3f6 539 4bb 740 468 428 3d3 299 370 299 3fc 3fc 267 3f3 44b 359 44b 407 288 3cb 44b 1f7 20b 3d7 1f7 682 44b 44d 44b 44b 2d8 331 2c6 44b 3c9 5f6 3ad 3ca 32e 2c0 3cd 2c0 3fc 29b 3fc 40e 3fc 40e 3fc 3fc 351 6ad 354 44f 3fc 273 40e 31f 2bd 3fc 2b4 2b0 268 482 4c8 224 26d 205 37b 44f 543 587 59d 3b5 4d9 4d9 4d9 4d9 4d9 4d9 634 43c 3e7 3e7 3e7 3e7 222 222 222 222 51d 545 569 569 569 569 569 3fc 572 539 539 539 539 428 442 470 3f3 3f3 3f3 3f3 3f3 3f3 633 359 407 407 407 407 1f7 1f7 1f7 1f7 44b 44b 44d 44d 44d 44d 44d 3fc 45a 44b 44b 44b 44b 3ca 44b 3ca 3fc 73e 210 210 37b 37b 5b1 3fc'].map(widths);
  // face: what is drawn; k: how wide the letters are against that face; up and dn: height above and below the line
  function fontOf(name) {
    const n = String(name || 'Arial').toLowerCase();
    if (/mono|courier|consol|menlo|typewriter/.test(n)) return { face: 'RobotoMono', k: 1, up: /roboto/.test(n) ? 1.048 : .833, dn: /roboto/.test(n) ? .271 : .3, exact: true };
    if (/times|georgia|garamond|cambria|book antiqua|serif$/.test(n) && !/sans/.test(n)) return { face: 'times', k: 1, up: .891, dn: .259, exact: /times/.test(n) };
    if (/calibri|carlito/.test(n)) return { face: 'helvetica', k: 1, cal: true, up: .95, dn: .27, exact: true };
    if (/arial narrow|narrow/.test(n)) return { face: 'helvetica', k: .82, up: .936, dn: .212, exact: true };
    return { face: 'helvetica', k: 1, up: .905, dn: .245, exact: /arial|helvetica|liberation sans/.test(n) };
  }
  // letters the PDF fonts don't have, as their nearest match
  const plain = s => s.replace(/♭/g, 'b').replace(/♯/g, '#').replace(/[‐‑‒]/g, '-').replace(/[\u2000-\u200a\u202f]/g, ' ').replace(/[\u200b-\u200f\ufeff\u00ad]/g, '').replace(/[^\t\x20-\x7e\xa0-\xff–—‘’“”…•]/g, '?');

  /* ---------- laying out one song ---------- */
  function layout(s, pdf) {
    const byId = {}; let normal = null; kids(s.styles.documentElement, 'style').forEach(x => { byId[at(x, 'styleId')] = x; if (at(x, 'type') === 'paragraph' && on0(at(x, 'default'))) normal = x; });
    const chain = x => { const l = []; for (let n = 0; x && n < 20; n++) { l.unshift(x); x = byId[at(kid(x, 'basedOn'), 'val')]; } return l; };
    const dd = kid(s.styles.documentElement, 'docDefaults'), dr = kid(kid(dd, 'rPrDefault'), 'rPr'), dp = kid(kid(dd, 'pPrDefault'), 'pPr');
    const R = (o, r) => { if (!r) return o; o = Object.assign({}, o); kids(r).forEach(n => { const v = at(n, 'val'); switch (n.localName) {
      case 'rFonts': o.font = at(n, 'ascii') || at(n, 'hAnsi') || o.font; break; case 'sz': o.size = +v / 2 || o.size; break;
      case 'b': o.b = on(n); break; case 'i': o.i = on(n); break; case 'caps': o.caps = on(n); break; case 'vanish': o.hide = on(n); break;
      case 'u': o.u = v !== 'none'; break; case 'color': o.color = /^[0-9a-f]{6}$/i.test(v) ? v : ''; break; case 'vertAlign': o.va = v; break; case 'position': o.pos = +v / 2 || 0; break; case 'spacing': o.sp = +v / 20 || 0; break; } }); return o; };
    const P = (o, p) => { if (!p) return o; o = Object.assign({}, o); kids(p).forEach(n => { switch (n.localName) {
      case 'jc': o.jc = at(n, 'val'); break; case 'contextualSpacing': o.ctx = on(n); break;
      case 'spacing': o.before = on0(at(n, 'beforeAutospacing')) ? 280 : num(n, 'before', o.before); o.after = on0(at(n, 'afterAutospacing')) ? 280 : num(n, 'after', o.after); if (at(n, 'line')) { o.line = num(n, 'line', 240); o.rule = at(n, 'lineRule') || 'auto'; } break;
      case 'ind': o.left = num(n, 'left', num(n, 'start', o.left)); o.right = num(n, 'right', num(n, 'end', o.right)); if (at(n, 'hanging')) o.firstL = -num(n, 'hanging', 0); else o.firstL = num(n, 'firstLine', o.firstL); break;
      case 'tabs': { const t = new Map((o.tabs || []).map(x => [x[0], x[1]])); kids(n, 'tab').forEach(x => { const ps = num(x, 'pos', 0), v = at(x, 'val'); if (v === 'clear') t.delete(ps); else if (v !== 'bar') t.set(ps, v); }); o.tabs = [...t].sort((a, b) => a[0] - b[0]); break; }
      case 'numPr': o.num = at(kid(n, 'numId'), 'val') !== '0'; break; } }); return o; };

    const wide = (t, r, f) => glyphs(t, r, f) + (r.sp || 0) * t.length;
    const glyphs = (str0, r, f) => { const str = str0.replace(/\xa0/g, ' ');
      if (f.face === 'RobotoMono') return str.length * .6001 * r.size;
      if (f.face === 'helvetica') { const t = (f.cal ? CALIBRI : ARIAL)[r.b ? 1 : 0]; let w = 0; for (const c of str) w += t[c] || 1139; return w * r.size * f.k / 2048; }
      pdf.setFont(f.face, r.b ? 'bold' : 'normal'); return pdf.getStringUnitWidth(str, { doKerning: false }) * r.size;
    };
    const paras = [], secs = [];
    const walk = n => {
      if (n.localName === 'tbl') { [...n.getElementsByTagNameNS(W, 'p')].forEach(walk); return; }
      if (n.localName !== 'p') return;
      const pp = kid(n, 'pPr'), sid = at(kid(pp, 'pStyle'), 'val'), ch = chain(byId[sid] || normal);
      let p = P({ jc: 'left', before: 0, after: 0, line: 240, rule: 'auto', left: 0, right: 0, firstL: 0, tabs: [] }, dp), r = R({ font: 'Times New Roman', size: 10, color: '' }, dr);
      ch.forEach(x => { p = P(p, kid(x, 'pPr')); r = R(r, kid(x, 'rPr')); }); p = P(p, pp); p.sid = sid || '';
      const bits = [];
      kids(n, 'r').forEach(run => {
        const rp = kid(run, 'rPr'), cs = at(kid(rp, 'rStyle'), 'val'); let q = r; if (cs) chain(byId[cs]).forEach(x => { q = R(q, kid(x, 'rPr')); }); q = R(q, rp);
        if (q.hide) return; if (q.va === 'superscript' || q.va === 'subscript') q = Object.assign({}, q, { size: q.size * .65, pos: q.size * (q.va === 'superscript' ? .35 : -.12) });
        kids(run).forEach(c => { switch (c.localName) {
          case 't': { let t = c.textContent.replace(/[\r\n]+/g, ' '); if (c.getAttribute('xml:space') !== 'preserve') t = t.replace(/^[ \t]+|[ \t]+$/g, ''); t = plain(t).replace(/\t/g, ' '); if (q.caps) t = t.toUpperCase(); if (t) bits.push({ t, r: q }); break; }
          case 'tab': case 'ptab': bits.push({ tab: 1, r: q }); break; case 'noBreakHyphen': bits.push({ t: '-', r: q }); break;
          case 'br': case 'cr': bits.push({ br: 1, r: q }); break; } });
      });
      p.bits = bits; p.mark = R(r, kid(pp, 'rPr')); paras.push(p);
      const sp = kid(pp, 'sectPr'); if (sp) secs.push({ sp, end: paras.length });
    };
    kids(s.body).forEach(walk); secs.push({ sp: kid(s.body, 'sectPr'), end: paras.length });

    const T = v => v / 20; // twentieths of a point
    let from = 0;
    const parts = secs.map(({ sp, end }) => {
      const sz = kid(sp, 'pgSz'), mg = kid(sp, 'pgMar'), co = kid(sp, 'cols'), w = T(num(sz, 'w', 11906)), h = T(num(sz, 'h', 16838)), ml = T(num(mg, 'left', 720)) + T(num(mg, 'gutter', 0)), mr = T(num(mg, 'right', 720));
      const own = kids(co, 'col'), n = Math.max(1, Math.min(6, own.length || num(co, 'num', 1))), gap = T(num(co, 'space', 720)), inner = w - ml - mr; let x = ml;
      const cols = own.length && !on0(at(co, 'equalWidth')) ? own.map(c => { const o = { x, w: T(num(c, 'w', 1000)) }; x += o.w + T(num(c, 'space', 0)); return o; }) : Array.from({ length: n }, (_, i) => ({ x: ml + i * ((inner - gap * (n - 1)) / n + gap), w: (inner - gap * (n - 1)) / n }));
      const pg = { w, h, top: Math.abs(T(num(mg, 'top', 720))), bottom: Math.abs(T(num(mg, 'bottom', 720))), cols };
      const L = []; let prev = null;
      paras.slice(from, end).forEach(p => {
        const ctx = prev && p.ctx && prev.ctx && prev.sid === p.sid; // same style: no space between
        let gapB = T(p.before); if (prev) { if (ctx) gapB = 0; gapB = Math.max(gapB, prev.ctx && prev.sid === p.sid ? 0 : T(prev.after)); }
        const w0 = cols[0].w, left = T(p.left), right = w0 - T(p.right); let line = null, x0 = 0, nth = 0;
        const start = () => { line = { it: [], up: 0, dn: 0, before: nth ? 0 : gapB }; x0 = left + (nth ? 0 : T(p.firstL)); nth++; };
        const size = r => { const f = fontOf(r.font); line.up = Math.max(line.up, f.up * r.size + (r.pos || 0)); line.dn = Math.max(line.dn, f.dn * r.size); };
        const done = () => {
          if (!line.up) size(p.mark);
          const mul = p.rule === 'auto' ? p.line / 240 : 0, H = line.up + line.dn; line.h = mul ? H * mul : p.rule === 'exact' ? T(p.line) : Math.max(H, T(p.line)); line.base = line.h - line.dn;
          const vis = line.it.filter(i => i.t.trim()), endX = vis.length ? vis[vis.length - 1].x + vis[vis.length - 1].w : left;
          const sh = p.jc === 'center' ? (right - endX) / 2 : p.jc === 'right' || p.jc === 'end' ? right - endX : 0; if (sh > 0) line.it.forEach(i => { i.x += sh; });
          line.c = p.jc === 'center'; L.push(line);
        };
        start();
        // words: split so that a line can only turn at a space
        const words = []; p.bits.forEach(b => { if (!b.t) { words.push(b); return; } b.t.split(/( +)/).forEach(t => { if (t) words.push({ t, r: b.r }); }); });
        for (let i = 0; i < words.length; i++) {
          const b = words[i];
          if (b.br) { size(b.r); done(); start(); continue; }
          if (b.tab) { size(b.r); const own2 = p.tabs.find(t => T(t[0]) > x0 + .05), hang = p.firstL < 0 && x0 < left - .5 ? left : 0; let nx = own2 ? T(own2[0]) : (Math.floor((x0 + .05) / 36) + 1) * 36; if (hang && hang < nx) nx = hang; if (own2 && nx > right + 200) nx = (Math.floor((x0 + .05) / 36) + 1) * 36;
            if (nx > right && line.it.some(z => z.t.trim())) { done(); start(); continue; } x0 = nx; continue; }
          const f = fontOf(b.r.font), w = wide(b.t, b.r, f);
          if (b.t.trim()) { // a word may be made of several runs
            let ww = w; for (let j = i + 1; j < words.length && words[j].t && words[j].t.trim(); j++) ww += wide(words[j].t, words[j].r, fontOf(words[j].r.font));
            const mid = i && words[i - 1].t && words[i - 1].t.trim();
            if (!mid && x0 + ww > right + .3 && line.it.some(z => z.t.trim())) { done(); start(); }
          }
          size(b.r); const it = { t: b.t, x: x0, w, r: b.r, f }; line.it.push(it);
          if (/\xa0/.test(b.t)) { let q = 0; it.cut = b.t.split(/(\xa0+)/).map(t => { const z = wide(t, b.r, f), o = { t, dx: q, w: z }; q += z; return o; }); } // for the preview
          x0 += w;
        }
        done(); prev = p;
      });
      from = end; return { pg, L };
    });
    return { parts };
  }
  const CHORD = /^[(\[|:]*[A-G][#b♯♭]?(?:m|maj|min|M|sus|add|dim|aug|\+)*\d*(?:sus\d?|add\d+|maj\d|b\d|#\d)*(?:\/[A-G][#b]?)?[)\]|:,.]*$/;
  const HEAD = /^[\[(]?(verse|chorus|refrain|koro|bridge|pre-?chorus|intro|interlude|instrumental|ending|outro|tag|coda|taludtod|stanza|unang|ikalawang|ikatlong)\b.{0,14}$/i, said = l => l.it.map(i => i.t).join('').trim();
  // a line of chords only: it must stay with the words under it
  const chords = l => { const w = l.it.map(i => i.t).join('').split(/[\s\xa0]+|-+/).filter(x => /[A-Za-z]/.test(x)); return w.length > 0 && w.every(x => CHORD.test(x)); };
  /* ---------- two columns ---------- */
  // Every song is set to half a page wide. Short songs share a page; a song too long for one column goes on in the next.
  const PW = 595.3, PH = 841.9, SIDE = 34, TOP = 36, GAP = 26, CW = (PW - 2 * SIDE - GAP) / 2, H = PH - 2 * TOP, SEP = 30;
  const SIZE = { l: [12.5, 10.5], c: [11.5, 9.5] }; // text size, usual and smallest: lyrics only, with chords
  const endOf = l => l.it.length ? l.it[l.it.length - 1].x + l.it[l.it.length - 1].w : 0, ends = ls => Math.max(0, ...ls.map(endOf));
  const begins = ls => Math.min(...ls.filter(l => l.it.length).map(l => l.it[0].x));
  const shift = (l, d) => { l.it = l.it.map(i => Object.assign({}, i, { x: i.x + d })); };
  // a song's lines as words with their places, in the file's own size
  function read(s, pdf) {
    const L = [], n = {};
    layout(s, pdf).parts.forEach(p => p.L.forEach(l => {
      const it = []; l.it.forEach(i => (i.cut || [{ t: i.t, dx: 0, w: i.w }]).forEach(c => { if (c.t.trim()) { it.push({ t: c.t, x: i.x + c.dx, w: c.w, r: i.r, f: i.f }); n[i.r.size] = (n[i.r.size] || 0) + c.t.length; } }));
      if (!it.length && (!L.length || !L[L.length - 1].it.length)) return; // one empty line at most
      L.push({ it, up: l.up, dn: l.dn, h: l.h, before: l.before, c: l.c, ch: it.length > 0 && chords(l), head: it.length > 0 && HEAD.test(said(l)) });
    }));
    while (L.length && !L[L.length - 1].it.length) L.pop();
    const left = L.filter(l => l.it.length && !l.c), x0 = left.length ? begins(left) : 0; left.forEach(l => shift(l, -x0));
    // chords over a font this app can't measure may sit a little off their words
    const odd = L.some((l, i) => l.ch && [l, L[i + 1]].some(x => x && x.it.some(z => !z.f.exact)));
    return { L, odd, size: +((Object.entries(n).sort((a, b) => b[1] - a[1])[0] || [12])[0]) };
  }
  const words = l => { const w = []; l.it.forEach(i => { const p = w[w.length - 1]; if (p && i.x - p.b < .6) { p.b = i.x + i.w; p.t += i.t; } else w.push({ a: i.x, b: i.x + i.w, t: i.t }); }); return w; };
  // a line too wide for the column (with the chords over it) is turned at one word, best after a comma and near the middle
  function fold(ls) {
    const a = begins(ls), b = ends(ls), mid = ls[0].c, W = b - a; if ((mid ? W : b) <= CW + .5) return [ls];
    const all = ls.map(words), low = all[all.length - 1], lim = (mid ? a : 0) + CW, IN = 2.5; // a chord may start a hair before its word
    const cut = low.map((w, i) => i ? { x: w.a, stop: /[,;.!?:–-]["’”]?$/.test(low[i - 1].t) } : null)
      .concat(ls.length > 1 ? all[0].map((w, i) => i && w.a > low[low.length - 1].b ? { x: w.a } : null) : [])
      .filter(c => c && c.x > a + 20 && all.every(q => q.every(w => (w.b <= c.x + .6 || w.a >= c.x - IN) && (w.a >= c.x - IN || w.b <= lim))));
    if (!cut.length) return [ls];
    const good = c => W > 2 * CW ? c.x : (c.stop ? .35 : 0) - Math.abs((c.x - a) / W - .56) - (b - c.x > CW - 12 ? 1 : 0), x = cut.sort((p, q) => good(q) - good(p))[0].x;
    const one = ls.map(l => Object.assign({}, l, { it: l.it.filter(i => i.x < x - IN) })).filter((l, i) => l.it.length || i === ls.length - 1);
    const two = ls.map(l => Object.assign({}, l, { before: 0, it: l.it.filter(i => i.x >= x - IN).map(i => Object.assign({}, i, { x: Math.max(0, i.x - x + (mid ? 0 : 12)) })) })).filter(l => l.it.length);
    return [one, ...fold(two)];
  }
  // the song in one text size: { L: lines, h: height }
  function fitted(song, size) {
    const k = size / song.size, L = song.L.map(l => { const up = l.up * k, dn = l.dn * k;
      return Object.assign({}, l, { up, dn, h: Math.min(l.h * k, (up + dn) * (l.it.length ? 1.08 : .75)), before: Math.min(l.before * k, size * (l.head ? .9 : .6)),
        it: l.it.map(i => ({ t: i.t, x: i.x * k, w: i.w * k, f: i.f, r: Object.assign({}, i.r, { size: i.r.size * k, pos: (i.r.pos || 0) * k, sp: (i.r.sp || 0) * k }) })) }); }), out = [];
    for (let i = 0; i < L.length; i++) {
      const g = [L[i]], n = L[i + 1]; if (L[i].ch && n && n.it.length && !n.ch) { g.push(n); i++; }
      if (!g[0].it.length) { out.push(g[0]); continue; }
      const in0 = begins(g); if (!g[0].c && in0 > 40 && ends(g) > CW) g.forEach(l => shift(l, 16 - in0)); // a deep indent is given up first
      fold(g).forEach(q => q.forEach((l, m) => { l.tie = m < q.length - 1 || l.head; out.push(l); }));
    }
    out.forEach((l, i) => { l.base = l.h - l.dn; if (l.head && out[i + 1] && !out[i + 1].it.length) out[i + 1].tie = true; if (l.c && l.it.length) shift(l, (CW - endOf(l) - l.it[0].x) / 2); });
    return { L: out, h: out.reduce((a, l, i) => a + (i ? l.before : 0) + l.h, 0) };
  }
  // the largest size that keeps the song in one column, or the usual size over more
  function best(song, type) { const [max, min] = SIZE[type]; for (let z = max; z >= min; z -= .5) { const r = fitted(song, z); if (r.h <= H) return r; } return fitted(song, max - .5); }
  // where everything goes: pages of { w, h, put: [line, x, y, column], rules: [x, y], sep }; tie: a line stays with the next one
  function plan(songs, pdf, type) {
    const pages = [], starts = [], odd = []; let c = 1, y = H;
    const add = () => pages.push({ w: PW, h: PH, put: [], rules: [], sep: false }), next = () => { if (++c > 1 || !pages.length) { add(); c = 0; } y = 0; };
    const put = (L, c0, y0, dry) => {
      let col = c0, at = y0;
      for (let i = 0; i < L.length; i++) {
        const sum = (to, stop) => { let n = 0, q = i; for (; q < to && !(q > i && stop(q)); q++) n += (q > i ? L[q].before : 0) + L[q].h; return n; };
        let need = sum(L.length, q => !L[q - 1].tie);
        const tied = i && L[i - 1].tie; if (!tied && (!i || !L[i - 1].it.length || L[i].head)) { const v = sum(L.length, q => !L[q - 1].tie && (!L[q].it.length || L[q].head)); if (v < H * .45) need = Math.max(need, v); } // a verse stays whole when it can
        if (at > 0 && at + (i ? L[i].before : 0) + need > H + .5) { if (++col > 1) { if (dry) return null; add(); col = 0; } at = 0; if (!L[i].it.length) continue; }
        if (at && i) at += L[i].before;
        if (!dry) { const p = pages[pages.length - 1]; p.put.push([L[i], SIDE + col * (CW + GAP), TOP + at, col]); if (col) p.sep = true; }
        at += L[i].h;
      }
      return [col, at];
    };
    songs.forEach((s, n) => {
      const r = best(s, type), under = pages.length && y + SEP + (r.h <= H ? r.h : 0) <= H && (r.h <= H || (!c && put(r.L, 0, y + SEP, true)));
      if (under) { pages[pages.length - 1].rules.push([SIDE + c * (CW + GAP), TOP + y + SEP / 2, c]); y += SEP; } else { if (r.h > H) c = 1; next(); }
      starts[n] = pages.length; odd.push(s.odd); [c, y] = put(r.L, c, y);
    });
    return { pages, starts, loose: odd };
  }

  /* ---------- Word: a page is a table row with two cells, so it opens the same in Word, Google Docs and on phones ---------- */
  const SPACE = f => f.face === 'RobotoMono' ? .6001 : f.face === 'times' ? .25 : f.cal ? .226 : .278 * f.k;
  const X = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const tw = v => Math.round(v * 20), near = (a, b) => Math.abs(a - b) < b * .4 + .2;
  function para(l, before) {
    let runs = '', open = null, txt = '', x = 0; const stops = [], first = l.it[0];
    const rp = i => { const r = i.r, slim = i.f.face === 'helvetica' && i.f.k && i.f.k !== 1, f = X(i.f.face === 'times' ? i.f.exact ? r.font : 'Times New Roman' : i.f.exact && !slim ? r.font : 'Arial'), z = Math.max(2, Math.round(r.size * 2));
      return `<w:rPr><w:rFonts w:ascii="${f}" w:hAnsi="${f}" w:cs="${f}"/>${r.b ? '<w:b/>' : ''}${r.i ? '<w:i/>' : ''}${r.color ? `<w:color w:val="${r.color}"/>` : ''}${r.sp ? `<w:spacing w:val="${Math.round(r.sp * 20)}"/>` : ''}${slim ? `<w:w w:val="${Math.round(i.f.k * 100)}"/>` : ''}${r.pos ? `<w:position w:val="${Math.round(r.pos * 2)}"/>` : ''}<w:sz w:val="${z}"/><w:szCs w:val="${z}"/>${r.u ? '<w:u w:val="single"/>' : ''}</w:rPr>`; };
    const flush = () => { if (txt) runs += `<w:r>${open}<w:t xml:space="preserve">${X(txt)}</w:t></w:r>`; txt = ''; };
    // words with plain spaces between them are typed that way; anything set apart (a chord over its word) gets its own tab stop
    const mid = l.c && !l.ch;
    l.it.forEach((i, n) => {
      const p = rp(i), gap = i.x - x, sp = SPACE(i.f) * i.r.size + (i.r.sp || 0); let lead = '';
      if (n && gap > .6) { if (mid) lead = ' '.repeat(Math.max(1, Math.round(gap / sp))); else if (near(gap, sp) && !l.ch) lead = ' '; else { flush(); stops.push(tw(i.x)); runs += '<w:r><w:tab/></w:r>'; } }
      if (p !== open) { if (lead) { txt += lead; lead = ''; } flush(); open = p; }
      txt += lead + i.t; x = i.x + i.w;
    }); flush();
    // room past the edge, so a line that is a hair wider in Word doesn't turn
    return `<w:p><w:pPr>${stops.length ? '<w:tabs>' + [...new Set(stops)].map(s => `<w:tab w:val="left" w:pos="${s}"/>`).join('') + '</w:tabs>' : ''}<w:spacing w:before="${tw(before)}" w:after="0" w:line="${Math.max(20, tw(l.h))}" w:lineRule="exact"/>` +
      `<w:ind w:left="${mid ? -200 : first ? tw(first.x) : 0}" w:right="-200"/>${mid ? '<w:jc w:val="center"/>' : ''}</w:pPr>${runs}</w:p>`;
  }
  function word(pages) {
    const cell = (p, c) => {
      let y = TOP, out = ''; const rules = p.rules.filter(r => r[2] === c);
      p.put.filter(q => q[3] === c).forEach(([l, , at]) => {
        if (rules.length && rules[0][1] < at) { const r = rules.shift()[1];
          out += `<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="4" w:space="0" w:color="C9CDD6"/></w:pBdr><w:spacing w:before="0" w:after="0" w:line="${tw(r - y)}" w:lineRule="exact"/><w:rPr><w:sz w:val="8"/></w:rPr></w:pPr></w:p>`; y = r; }
        out += para(l, Math.max(0, at - y)); y = at + l.h;
      });
      const line = c === 0 && p.sep ? '<w:tcBorders><w:right w:val="single" w:sz="4" w:space="0" w:color="C9CDD6"/></w:tcBorders>' : '';
      return `<w:tc><w:tcPr><w:tcW w:w="${tw(CW + GAP / 2)}" w:type="dxa"/>${line}<w:tcMar><w:left w:w="${c ? tw(GAP / 2) : 0}" w:type="dxa"/><w:right w:w="${c ? 0 : tw(GAP / 2)}" w:type="dxa"/></w:tcMar></w:tcPr>${out || '<w:p/>'}</w:tc>`;
    };
    const w = tw(CW + GAP / 2), body = `<w:tbl><w:tblPr><w:tblW w:w="${2 * w}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="${w}"/><w:gridCol w:w="${w}"/></w:tblGrid>` +
      pages.map(p => `<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="${tw(H - 6)}" w:hRule="atLeast"/></w:trPr>${cell(p, 0)}${cell(p, 1)}</w:tr>`).join('') + '</w:tbl>' +
      '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/></w:rPr></w:pPr></w:p>' +
      `<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="${tw(TOP)}" w:right="${tw(SIDE)}" w:bottom="${tw(TOP - 14)}" w:left="${tw(SIDE)}" w:header="360" w:footer="300" w:gutter="0"/></w:sectPr>`;
    const z = new JSZip(), R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', CT = 'application/vnd.openxmlformats-officedocument.wordprocessingml.', HD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
    const parts = {
      document: `<w:document xmlns:w="${W}"><w:body>${body}</w:body></w:document>`,
      styles: `<w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`,
      settings: `<w:settings xmlns:w="${W}"><w:defaultTabStop w:val="720"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`,
      // a computer without Roboto Mono uses Courier New, whose letters are as wide
      fontTable: `<w:fonts xmlns:w="${W}"><w:font w:name="Roboto Mono"><w:altName w:val="Courier New"/><w:family w:val="modern"/><w:pitch w:val="fixed"/></w:font></w:fonts>`
    }, names = Object.keys(parts), kind = n => n === 'document' ? 'document.main' : n;
    z.file('[Content_Types].xml', HD + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${names.map(n => `<Override PartName="/word/${n}.xml" ContentType="${CT}${kind(n)}+xml"/>`).join('')}</Types>`);
    z.file('_rels/.rels', HD + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>`);
    z.file('word/_rels/document.xml.rels', HD + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${names.slice(1).map((n, i) => `<Relationship Id="rId${i + 1}" Type="${R}/${n}" Target="${n}.xml"/>`).join('')}</Relationships>`);
    names.forEach(n => z.file('word/' + n + '.xml', HD + parts[n]));
    return z.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: CT + 'document' });
  }

  /* ---------- PDF ---------- */
  let mono = null;
  const b64 = buf => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };
  async function blankPdf() {
    mono = mono || await Promise.all(['regular', 'bold'].map(n => fetch('vendor/fonts/roboto-mono-' + n + '.ttf').then(r => { if (!r.ok) throw new Error('font'); return r.arrayBuffer(); }).then(b64)));
    const pdf = new jspdf.jsPDF({ unit: 'pt', format: 'a4', compress: true });
    [['regular', 'normal'], ['bold', 'bold']].forEach(([n, st], i) => { pdf.addFileToVFS('rm-' + n + '.ttf', mono[i]); pdf.addFont('rm-' + n + '.ttf', 'RobotoMono', st); });
    return pdf;
  }
  // the thin lines between columns and between songs
  const lined = p => p.rules.map(([x, y]) => [x, y, x + CW, y]).concat(p.sep ? [[PW / 2, TOP, PW / 2, PH - TOP]] : []);
  function draw(pdf, pages) {
    pages.forEach((p, i) => {
      if (i) pdf.addPage([p.w, p.h], p.w > p.h ? 'l' : 'p'); else { pdf.addPage([p.w, p.h], p.w > p.h ? 'l' : 'p'); pdf.deletePage(1); }
      p.put.forEach(([l, x, y]) => l.it.forEach(it => {
        if (!it.t.trim()) return;
        const r = it.r, st = it.f.face === 'RobotoMono' ? (r.b ? 'bold' : 'normal') : r.b ? (r.i ? 'bolditalic' : 'bold') : r.i ? 'italic' : 'normal', base = y + l.base - (r.pos || 0);
        pdf.setFont(it.f.face, st); pdf.setFontSize(r.size); const c = r.color || '000000'; pdf.setTextColor('#' + c);
        const o = { charSpace: r.sp || 0, horizontalScale: 1 }, sp = o.charSpace * it.t.length; // both carry over to the next words, so they are always given
        if (it.f.cal || it.f.k !== 1) { const real = pdf.getStringUnitWidth(it.t, { doKerning: false }) * r.size; if (real) { o.horizontalScale = (it.w - sp) / real; o.charSpace /= o.horizontalScale; } }
        pdf.text(it.t, x + it.x, base, o);
        if (r.u) { pdf.setDrawColor('#' + c); pdf.setLineWidth(.6); pdf.line(x + it.x, base + 1.4, x + it.x + it.w, base + 1.4); }
      }));
      pdf.setDrawColor('#C9CDD6'); pdf.setLineWidth(.6); lined(p).forEach(l => pdf.line(...l));
    });
  }
  /* ---------- preview: the same pages, drawn on the screen ---------- */
  let screenFont = null;
  const monoFont = () => screenFont || (screenFont = Promise.all([['regular', '400'], ['bold', '700']].map(([n, weight]) => new FontFace('Song Mono', `url(vendor/fonts/roboto-mono-${n}.ttf)`, { weight }).load().then(f => document.fonts.add(f)))).catch(() => { screenFont = null; }));
  // every word is put at its own place and made exactly as wide as in the PDF, whatever font this phone has
  function paint(canvas, p, px) {
    canvas.width = Math.round(px); canvas.height = Math.round(px * p.h / p.w); const g = canvas.getContext('2d'), z = canvas.width / p.w;
    g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height); g.textBaseline = 'alphabetic';
    p.put.forEach(([l, x, y]) => l.it.forEach(it => {
      if (!it.t.trim()) return;
      const r = it.r, base = y + l.base - (r.pos || 0), face = it.f.face === 'RobotoMono' ? '"Song Mono",monospace' : it.f.face === 'times' ? '"Times New Roman",Times,serif' : 'Arial,Helvetica,"Liberation Sans",Roboto,sans-serif';
      g.font = `${r.i ? 'italic ' : ''}${r.b ? 700 : 400} 100px ${face}`; g.fillStyle = '#' + (r.color || '000000');
      (it.cut || [{ t: it.t, dx: 0, w: it.w }]).forEach(c => {
        const real = g.measureText(c.t).width; if (!c.t.trim() || !real) return;
        g.setTransform(z * c.w / real, 0, 0, z * r.size / 100, z * (x + it.x + c.dx), z * base); g.fillText(c.t, 0, 0);
      });
      g.setTransform(z, 0, 0, z, 0, 0); if (r.u) g.fillRect(x + it.x, base + 1.1, it.w, .6);
    }));
    g.fillStyle = '#C9CDD6'; lined(p).forEach(([a, b, c, d]) => g.fillRect(a - .3, b - .3, Math.max(.6, c - a), Math.max(.6, d - b)));
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  // files: [bytes]; type: 'l' lyrics only, 'c' with chords
  async function set(files, type) { const pdf = await blankPdf(), songs = []; for (const f of files) songs.push(read(await open(f), pdf)); return [pdf, plan(songs, pdf, type)]; }
  // returns { pages: [{ w, h, paint(canvas, width in pixels) }], starts: [page number each song starts on], loose: [true where chords may sit a little off] }
  async function preview(files, type) {
    const [[, p]] = await Promise.all([set(files, type), monoFont()]);
    return { pages: p.pages.map(q => ({ w: q.w, h: q.h, paint: (c, px) => paint(c, q, px) })), starts: p.starts, loose: p.loose };
  }
  // kind: 'pdf' or 'docx'; returns { blob, pages, starts, loose }
  async function make(files, kind, type) {
    const [pdf, p] = await set(files, type); let blob;
    if (kind === 'docx') blob = await word(p.pages); else { draw(pdf, p.pages); blob = pdf.output('blob'); }
    return { blob, pages: p.pages.length, starts: p.starts, loose: p.loose };
  }
  const load = () => Promise.all([lib('vendor/jszip.min.js', () => window.JSZip), loadPdf()]);
  return { load, open, guess, make, preview };
})();
