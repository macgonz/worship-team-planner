/* Combines song files (Word .docx) into one Word file or one PDF, on this device.
   Each song is read with its own spacing, tabs and fonts, to know which letter a chord stands over. Then every song is set in the same
   font and size, with the chords over the same letters, in two columns: short songs share a page. The chords can be moved to another key. The Word file, the PDF and the preview all use the same pages.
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
      l.forEach(t => { const w = t.replace(LABEL, '').split(/[\s,|–()]+|-+/).filter(x => CHORD.test(x)); if (isChords(t)) w.forEach(x => { const m = x.replace(/^[^A-G]+/, '').match(/^([A-G])([#b♯♭]?)(m(?!aj))?/); ch.push([(NOTE[m[1]] + (/[#♯]/.test(m[2]) ? 1 : m[2] ? 11 : 0)) % 12, !!m[3]]); }); });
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

  // how wide some letters are, in points
  function measure(pdf, t0, r, f) {
    const t = t0.replace(/\xa0/g, ' '), more = (r.sp || 0) * t.length;
    if (f.face === 'RobotoMono') return t.length * .6001 * r.size + more;
    if (f.face === 'helvetica') { const n = (f.cal ? CALIBRI : ARIAL)[r.b ? 1 : 0]; let w = 0; for (const c of t) w += n[c] || 1139; return w * r.size * f.k / 2048 + more; }
    pdf.setFont(f.face, r.b ? 'bold' : 'normal'); return pdf.getStringUnitWidth(t, { doKerning: false }) * r.size + more;
  }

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

    const wide = (t, r, f) => measure(pdf, t, r, f);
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
  const HEAD = /^[\[(]?(verse|chorus|refrain|koro|bridge|pre-?chorus|intro|interlude|instrumental|ending|outro|tag|coda|taludtod|stanza|unang|ikalawang|ikatlong)\b.{0,14}$|^end[\s:.]*$/i, said = l => l.it.map(i => i.t).join('').trim();
  // a line of chords only: it must stay with the words under it. A label (Intro:), a repeat (2x) and a remark in brackets may stand beside the chords
  const NOTCH = /^(?:\(?x?\d+x?\)?|\(.*\)|n\.?c\.?|[(\[]?(?:hold|end|ending|or|to|then|pause|repeat|last|interlude|intro|chorus|koro|refrain|verse|bridge)\d*[)\]]?|\/+|[|:.,()\[\]*%]+)$/i, LABEL = /^\s*(?:[A-Za-z][A-Za-z -]*\d*\s*:|(?:intro|interlude|instrumental|ending|outro|tag|coda|fade)\b[\s:.–-]*)/i;
  function isChords(text) {
    const t = text.replace(LABEL, '').replace(/\((?=[A-G][^()]*\))/g, ' ').replace(/\([^()]*[a-z]{3,}[^()]*\)/gi, m => /(?:sus|add|maj|dim|aug)\d*\)/.test(m) ? m : ' '), w = t.split(/[\s\xa0,|]+|[-–—]+/).filter(Boolean);
    return w.some(x => CHORD.test(x)) && w.every(x => CHORD.test(x) || NOTCH.test(x));
  }

  /* ---------- another key ---------- */
  // Every letter moves by the same steps as the key's own letter, so a chord keeps its sharp or flat; names like E# and Cb become the plain ones.
  const LET = 'CDEFGAB', ACC = { '#': 1, '♯': 1, b: -1, '♭': -1 }, mod = (n, m) => (n % m + m) % m, pitch = k => NOTE[k[0]] + (ACC[k[1]] || 0);
  function mover(from, to) {
    const half = mod(pitch(to) - pitch(from), 12), step = mod(LET.indexOf(to[0]) - LET.indexOf(from[0]), 7), flat = /^(F(?!#)|.b|[CDG]m)/.test(to);
    return (l, a) => {
      const p = mod(NOTE[l] + (ACC[a] || 0) + half, 12), n = LET[mod(LET.indexOf(l) + step, 7)], d = mod(p - NOTE[n] + 6, 12) - 6;
      if (Math.abs(d) < 2 && !(d === 1 && /[EB]/.test(n)) && !(d === -1 && /[CF]/.test(n))) return n + (d === 1 ? '#' : d ? 'b' : '');
      return (flat ? ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] : ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'])[p];
    };
  }
  const moveChords = (t, mv) => { const l = (t.match(LABEL) || [''])[0]; return l + t.slice(l.length).split(/([\s\xa0,|()\[\]]+|[-–—]+)/).map(x => CHORD.test(x) ? x.replace(/(^|[^A-Za-z#♯♭])([A-G])([#b♯♭]?)/g, (_, q, n, a) => q + mv(n, a)) : x).join(''); };
  const moveKeyName = (t, mv) => t.replace(/(\bkey(?:\s+of)?\s*[:\-]?\s*)([A-G])([#b♯♭]?)(?![a-z])/gi, (_, q, n, a) => q + mv(n.toUpperCase(), a));
  /* ---------- two columns ---------- */
  // Every song is set to half a page wide. Short songs share a page; a song too long for one column goes on in the next.
  const PW = 595.3, PH = 841.9, SIDE = 34, TOP = 36, GAP = 26, CW = (PW - 2 * SIDE - GAP) / 2, H = PH - 2 * TOP, SEP = 30;
  const SIZE = { l: 12, c: 10.5 }; // the one text size: lyrics only, with chords
  // the one look: Arial, chords, section names and the title in bold, the title in capitals, everything from the left with the same room between verses. Songs are first set at 12 points and then brought to the size above
  const STD = 12, ROOM = .278 * STD, FACE = fontOf('Arial'), look = (b, k) => ({ font: 'Arial', size: STD * (k || 1), b: !!b, color: '' });
  const endOf = l => l.it.length ? l.it[l.it.length - 1].x + l.it[l.it.length - 1].w : 0, ends = ls => Math.max(0, ...ls.map(endOf));
  const begins = ls => Math.min(...ls.filter(l => l.it.length).map(l => l.it[0].x));
  const shift = (l, d) => { l.it = l.it.map(i => Object.assign({}, i, { x: i.x + d })); };
  // words of a line as the file has them: { t, a, b (from, to), at: [where each letter starts] }
  function wordsOf(l, pdf) {
    const w = [];
    l.it.forEach(i => (i.cut || [{ t: i.t, dx: 0, w: i.w }]).forEach(c => { if (!c.t.trim()) return;
      const t = c.t.replace(/\xa0/g, ' '), a = i.x + c.dx, at = [...t].map((_, n) => a + measure(pdf, t.slice(0, n), i.r, i.f)); let p = w[w.length - 1];
      if (!p || a - p.b >= .6) w.push(p = { t: '', a, at: [], sp: measure(pdf, ' ', i.r, i.f), z: i.r.size }); p.t += t; p.at.push(...at); p.b = a + c.w; }));
    return w;
  }
  const plainName = t => t.toLowerCase().normalize('NFD').replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, '');
  // the parts of a song, for leaving some out: only Verse, Chorus, Pre-Chorus, Bridge and the like. raw.parts: their names; q.part: the part of a line,
  // or -1 for what always stays (the title, a time signature, ***)
  const KIND = '(pre-?\\s?chorus|chorus|koro|refrain|(?:(?:una|ikalawa|ikatlo|ikaapat)ng\\s+)?taludtod|verse|stanza|bridge|intro|instrumental|interlude|outro|coda|tag|ending|end|fade|wakas)';
  const NAMED = new RegExp('^[\\s\\[(]*(?:last |final )?' + KIND + '\\s*(\\d+(?!\\d*\\s*x))?(?![a-z])(?=$|\\s*(?:[\\s\\])]*$|[(\\[,:.–-]|\\d|x\\s*\\d|verse|chorus|emphatic|soft|loud|slow|solemn))', 'i');
  const ASIDE = /^\W*(?:repeat|ulitin|gamitin|(?:\w+) verses\W*$|\d+\s*[|\/]\s*\d+|first (?:chorus|verse)|last verse|medley|benediction|(?:loud|soft|slow|solemn)(?:er|ly)?\W*$)/i;
  function partName(t) {
    const m = ASIDE.test(t) ? null : t.match(NAMED); if (!m) return ''; const k = m[1].toLowerCase().replace(/\s+/g, ' ');
    return (/^pre/.test(k) ? 'Pre-Chorus' : k === 'fade' ? 'End' : k.replace(/(^|\s)[a-z]/g, c => c.toUpperCase())) + (m[2] ? ' ' + m[2] : '');
  }
  const LEAD = /^(Intro|Instrumental|Interlude)/;
  const partKey = n => n.replace(/\((?!\d+(?:st|nd|rd|th)\)).*?\)/g, '').replace(/\s+/g, ' ').trim().toLowerCase(); // Verse 3 (Soft), from before, is Verse 3
  function split(raw) {
    // the blocks: one starts at a name, or after an empty line
    const B = []; let gap = true;
    raw.forEach(q => {
      if (q.title) { gap = true; return; }
      if (!q.w.length) { q.b = B[B.length - 1]; gap = true; return; }
      const n = q.ch ? partName((q.t.match(LABEL) || [''])[0]) : partName(q.t); 
      const top = B[B.length - 1], word = !q.ch && !n && !ASIDE.test(q.t); // words right under an Intro, or after a number, start a verse of their own
      if (!gap && word && top.n && LEAD.test(top.n) && top.L[0].ch) { const c = top.L.length > 1 && top.L[top.L.length - 1].ch ? [top.L.pop()] : []; B.push({ n: '', w: [], L: c }); c.forEach(x => { x.b = B[B.length - 1]; }); }
      else if (gap || n || /^\W*\d+\s*(?:[.)]\s|$)/.test(q.t)) B.push({ n, w: [], L: [] });
      const b = B[B.length - 1]; q.b = b; gap = false; b.L.push(q);
      if (/^\s*\*{3}\s*$/.test(q.t)) b.cut = true; else if (!q.ch && !(n && !/:\s*\S/.test(q.t)) && !ASIDE.test(q.t)) b.w.push(q.t);
    });
    const key = (t, n) => plainName(t.replace(/^\W*\d+\s*[.)]?\s*/, '')).slice(0, n), same = (a, b) => a.w.length && b.w.length && key(a.w[0], 18) === key(b.w[0], 18) && (!a.w[1] || !b.w[1] || key(a.w[1], 9) === key(b.w[1], 9));
    const heads = B.some(b => b.n), out = []; let last = null, song = 0; // last: the part before, in this song of the file
    B.forEach((b, i) => {
      if (b.cut) { last = null; song++; if (!b.w.length) return; }
      b.song = song; if (b.n) { b.p = b; out.push(b); last = b; return; }
      const one = b.L.length === 1 && b.w.length === 1 && b.w[0] === b.w[0].toUpperCase();
      if (!b.w.length || !out.length && one) { // no words: a note for the part after it (First chorus), or for the one before
        const nx = B[i + 1]; if (b.L.some(q => /^\W*first /i.test(q.t)) && nx) b.to = nx; else b.p = last; return;
      }
      const num = b.L.find(q => !q.ch).t.match(/^\W*(\d+)(?:\s*[.)]|\s|$)/), was = out.find(x => same(x, b)), L = b.L;
      if (num) b.n = 'Verse ' + num[1];
      else if (was) { b.was = was; }
      else if (last && last.n && heads && !LEAD.test(last.n) && !(L[2] && !L[0].ch && L[1].ch && !L[2].ch && !ASIDE.test(L[0].t) && !/^\W*\(/.test(L[0].t))) { b.p = last; return; } // it goes on after an empty line; a line without chords on top is the title of the next song
      else if (last && last.n && heads && !LEAD.test(last.n)) b.song = ++song;
      b.p = b; out.push(b); last = b;
    });
    // names for the parts that have none: said twice, or again at the end (and not the first) is a Chorus, the others are verses
    out.forEach(b => { if (!b.n && !b.was) { const mine = out.filter(x => x.song === b.song); b.guess = mine[0] !== b && out.some(x => x.was === b || /^(End|Outro|Tag)/.test(x.n) && x.w.length && key(x.w[0], 18) === key(b.w[0], 18)) ? 'Chorus' : 'Verse'; } });
    out.forEach(b => { if (!b.guess) return; const v = out.filter(x => x.song === b.song && x.guess === 'Verse'); b.n = b.guess === 'Verse' && (v.length > 1 || out.some(x => x.song === b.song && x.n === 'Verse 2')) ? 'Verse ' + (v.indexOf(b) + 1) : b.guess; });
    out.forEach(b => { if (b.was) b.n = b.was.n; });
    const seen = {}; raw.parts = out.map((b, i) => { b.i = i; const c = seen[b.n] = (seen[b.n] || 0) + 1; return c < 2 ? b.n : b.n + ' (' + c + (c === 2 ? 'nd' : c === 3 ? 'rd' : 'th') + ')'; });
    raw.forEach(q => { let b = q.b; while (b && b.to) b = b.to; q.part = b && b.p ? b.p.i : -1; });
  }
  const nameOf = q => partName(q.ch ? (q.t.match(LABEL) || [''])[0] : q.t), bareName = q => !q.ch && nameOf(q) && !/:\s*[^\s(]/.test(q.t), KEYAT = /\bkey(?:\s+of)?\s*[:\-]?\s*([A-G][#b♯♭]?)(?![a-z])/i;
  const moveKey = (from, to, k) => k && from && to && from !== to ? mover(from, to)(k[0], k[1]) + (/m$/.test(k) ? 'm' : '') : k;
  const plainPart = n => partKey(n).replace(/ \(\d+\w\w\)$/, ''), kin = n => n.replace(/^(refrain|koro)\b/, 'chorus'), sung = q => !q.ch && q.w.length && !bareName(q) && !ASIDE.test(q.t);
  const AGAIN = /^\W*(?:repeat|ulitin)(?:\s+(?:the|ang))?\s+((?:pre-?\s?)?chorus|koro|refrain|bridge)(\s+\d+(?!\s*x))?\s*(?:\(?\s*(\d+)\s*x\s*\)?|(twice))?(?:\W*|(\W.{3,50}))$/i;
  // "Repeat Chorus" on a line by itself, after another part, is that part again: it gets the name of the part, so its words can be written out
  const TAIL = /[;,.!?)]\s*(chorus|refrain|koro)\W*$/i, EVERY = /^\W*(?:repeat|ulitin)\b.{0,8}?\b(chorus|refrain|koro)\b.{0,8}\b(?:every|each)\b.{0,12}\bverse\W*$/i, BOTH = /^\W*(?:repeat|ulitin)\s+(?:the\s+|ang\s+)?(chorus|refrain|koro)\s+(?:then|and)\s+(?:the\s+)?bridge\W*$/i;
  const none = i => ({ l: { it: [], before: 0 }, w: [], t: '', part: i }), named = (q, t) => { const a = q.w[0]; return Object.assign({}, q, { ch: false, head: true, t, w: t.split(' ').map((w, i) => ({ t: w, a: a.a + i * 4, b: a.a + i * 4 + 1, at: [a.a + i * 4], sp: 3, z: a.z })) }); };
  function again(raw) {
    let any = false; const P0 = raw.parts, out = [], sunk = new Set();
    const chorus = w => P0.findIndex((n, i) => kin(plainPart(n)) === kin(w.toLowerCase()) && raw.some(z => z.part === i && sung(z))), shown = i => P0[i].replace(/ \(\d+\w\w\)$/, '');
    // "… the last line; Refrain" at the end of a verse, "Repeat Chorus then Bridge" with the Bridge below it, and "Repeat Chorus after every verse"
    raw.forEach((q, at) => {
      if (q.title || q.ch || !q.w.length) { out.push(q); return; }
      let m = q.t.match(TAIL), c;
      // names in brackets at the end of a line, "(Pre-chorus, Chorus 2x)", or "Repeat verse, pre-chorus, chorus" on a line by itself
      const inl = sung(q) && q.t.match(/\S\s*[\[(]([^\[\]()]+)[\])]?\W*$/), own = !inl && q.t.match(/^\W*(?:repeat|ulitin)\s+(?:the\s+|ang\s+)?([^\s].*?)\W*$/i), txt = inl ? inl[1] : own && /,| and | at /i.test(own[1]) ? own[1] : '';
      const items = txt ? txt.split(/\s*,\s*(?:and\s+|at\s+)?|\s+(?:and|at)\s+/i).map(x => x.trim()).filter(Boolean) : [], end = own && /^last /i.test(items[items.length - 1] || '') ? items.pop() : '';
      const got = items.map(x => { const k = x.match(/^(verse|taludtod|pre-?\s?chorus|chorus|refrain|koro)(?:\s+(\d+x))?$/i); if (!k) return null; const i = /^(verse|taludtod)/i.test(k[1]) ? P0.findIndex((n, j) => /^(verse|taludtod)/i.test(n) && raw.some(z => z.part === j && sung(z))) : chorus(k[1].replace(/^pre-?\s?/i, 'pre-')); return i < 0 ? null : shown(i) + (k[2] ? ' ' + k[2] : ''); });
      if (got.length && got.every(Boolean)) {
        if (inl) { q.w = q.w.slice(); let w; do { w = Object.assign({}, q.w.pop()); } while (q.w.length && !/[\[(]/.test(w.t)); const left = w.t.split(/[\[(]/)[0]; if (left) { w.t = left; q.w.push(w); } q.t = q.t.slice(0, q.t.search(/\s*[\[(][^\[(]*$/)); out.push(q); }
        got.forEach((t, i) => { if (i || inl) out.push(none(q.part)); out.push(named(inl ? Object.assign({}, q, { w: raw[at].w }) : q, t)); });
        if (end) out.push(none(q.part), Object.assign(named(q, '(Repeat ' + end + ')'), { head: false })); any = true; return;
      }
      if (m && sung(q) && (c = chorus(m[1])) >= 0 && q.part !== c) { const n = m[1].length; q.w = q.w.slice(); const l = Object.assign({}, q.w.pop()); if (l.t.replace(/\W/g, '').length > n) { l.t = l.t.replace(/\W*\w+\W*$/, ''); q.w.push(l); } q.t = q.t.replace(/\s*\(?\w+\W*$/, ''); out.push(q, none(q.part), named(q, shown(c))); any = true; return; }
      if ((m = q.t.match(BOTH)) && (c = chorus(m[1])) >= 0) { const nx = raw.slice(at + 1).find(z => z.w.length); if (nx && /^bridge/i.test(partName(nx.t) || '')) { out.push(named(q, shown(c))); any = true; return; } }
      if ((m = q.t.match(EVERY)) && (c = chorus(m[1])) >= 0) { sunk.add(c); any = true; return; }
      out.push(q);
    });
    if (sunk.size) { // the Chorus is named after each verse that has none yet
      const c = [...sunk][0], seq = P0.map((_, i) => i), miss = seq.filter(i => /^verse/.test(plainPart(P0[i])) && !(P0[i + 1] && kin(plainPart(P0[i + 1])) === kin(plainPart(P0[c])))), like = out.find(z => z.part === c && z.w.length);
      miss.forEach(i => { let j = -1; out.forEach((z, k) => { if (z.part === i && z.w.length) j = k; }); if (j >= 0) out.splice(j + 1, 0, none(i), named(like, shown(c))); });
    }
    if (any) { raw.splice(0, raw.length, ...out); split(raw); any = false; }
    raw.forEach((q, at) => {
      const m = !q.title && !q.ch && q.w.length && q.t.match(AGAIN); if (!m || /every|verse|taludtod|bridge|chorus|koro|\btop\b/i.test(m[5] || '')) return;
      const P = raw.parts, want = kin(plainPart(m[1].replace(/^pre-?\s?/i, 'pre-') + (m[2] || ''))); let last = -1; raw.slice(0, at).forEach(z => { if (z.part >= 0 && z.part !== undefined) last = z.part; });
      const has = P.find((n, i) => kin(plainPart(n)) === want && raw.some(z => z.part === i && sung(z))); if (!has || last >= 0 && kin(plainPart(P[last])) === want) return;
      const n = m[3] || (m[4] ? '2' : ''), t = has.replace(/ \(\d+\w\w\)$/, '') + (n ? ' ' + n + 'x' : '') + (m[5] ? ' (' + m[5].replace(/^[\W]+|[()]/g, '').replace(/[\s.]+$/, '') + ')' : ''), a = q.w[0]; q.w = t.split(' ').map((w, i) => ({ t: w, a: a.a + i * 4, b: a.a + i * 4 + 1, at: [a.a + i * 4], sp: 3, z: a.z })); q.t = t; q.head = true; any = true;
      if (raw[at + 1] && !raw[at + 1].w.length) raw[at + 1].gone = true;
    });
    if (any) { raw.splice(0, raw.length, ...raw.filter(q => !q.gone)); split(raw); }
  }
  // a part that is only a name ("Chorus" again after Verse 2) gets the words and chords of the one that is written out.
  // P.key: the key the file itself gives a part ("Chorus 2 (Key of Bb)"); P.from: the key its chords are in, when that is another; P.bare: it has no chords
  function fill(raw) {
    again(raw); const P = raw.parts, L = P.map((_, i) => raw.filter(q => q.part === i)), full = L.map(l => l.filter(sung).length);
    P.key = L.map(l => { const m = l.filter(q => nameOf(q)).map(q => q.t.match(KEYAT)).find(Boolean); return m ? m[1][0].toUpperCase() + m[1].slice(1) : ''; }); P.from = [];
    L.forEach((l, i) => {
      if (!l.length || l.some(q => q.ch || sung(q))) return;
      const pick = (f, near) => { let b = -1; P.forEach((n, j) => { if (j !== i && near(j) && full[j] && f(plainPart(n)) === f(plainPart(P[i])) && (b < 0 || full[j] >= full[b])) b = j; }); return b; };
      const all = () => true, before = j => j < i, bareKin = n => kin(n).replace(/ \d+$/, ''), j = [[x => x, before], [kin, before], [x => x, all], [kin, all], ...(/chorus/.test(kin(plainPart(P[i]))) ? [[bareKin, before]] : [])].reduce((b, a) => b < 0 ? pick(...a) : b, -1); if (j < 0) return;
      const src = L[j].filter(q => !q.w.length || q.ch || sung(q)); while (src.length && !src[src.length - 1].w.length) src.pop(); while (src.length && !src[0].w.length) src.shift();
      const hd = l.filter(q => nameOf(q)).pop() || l[0], at = raw.indexOf(hd) + 1; // right under the name; a note stays below
      const add = src.map(q => Object.assign({}, q, { part: i, w: q.w.map(w => Object.assign({}, w)) })), nx = raw[at]; if (nx && nx.w.length && !nx.head) add.push(none(i));
      raw.splice(at, 0, ...add); if (!P.key[i]) P.key[i] = P.key[j]; else if (P.key[i] !== P.key[j]) P.from[i] = P.key[j] || '-';
    });
    P.bare = P.map((_, i) => !raw.some(q => q.part === i && q.ch));
  }
  // parts in a key of their own; o.keys: [[name of the part, key]]. Each line gets q.mv, how its chords move; the name of the part says the key
  function partKeys(raw, o, mv, no) {
    const P = raw.parts, own = new Map((o.keys || []).map(([n, k]) => [partKey(n), k])), song = o.to || o.from; let last = song;
    raw.forEach(q => { q.mv = mv; }); if (!own.size && !(song && P.from.some(Boolean))) return;
    P.forEach((n, i) => {
      if (no.includes(partKey(n))) return;
      const was = P.key[i] || o.from, usual = P.key[i] ? moveKey(o.from, song, was) : song, k = own.get(partKey(n)) || usual, at = P.from[i] ? P.from[i] === '-' ? o.from : P.from[i] : was, l = raw.filter(q => q.part === i);
      const m = k !== at ? mover(at, k) : null; l.forEach(q => { q.mv = nameOf(q) && !q.ch ? k !== was ? mover(was, k) : null : m; });
      if (k !== last || k !== usual) {
        const h = l.find(q => nameOf(q)); if (h) { if (!KEYAT.test(h.t)) h.tail = '(Key of ' + k + ')'; }
        else if (l[0]) raw.splice(raw.indexOf(l[0]), 0, { l: { it: [], before: 0 }, w: [], t: n, name: n.replace(/ \(\d+\w\w\)$/, ''), tail: '(Key of ' + k + ')', head: true, part: i, mv: m });
      }
      last = k;
    });
  }
  // a song's lines in the one look; o: { name, was (its title in the file, when it was renamed in the app), from, to, skip, keys } (the keys, when the chords are to move)
  function read(s, pdf, o) {
    o = o || {}; const mv = o.from && o.to && o.from !== o.to ? mover(o.from, o.to) : null, raw = [], n = {}; let odd = false;
    layout(s, pdf).parts.forEach(p => p.L.forEach(l => {
      const w = wordsOf(l, pdf); if (!w.length && (!raw.length || !raw[raw.length - 1].w.length)) return; // one empty line at most
      const t = w.map(x => x.t).join(' '); w.forEach(x => { n[x.z] = (n[x.z] || 0) + x.t.length; });
      raw.push({ l, w, t, ch: w.length > 0 && isChords(t), head: w.length > 0 && HEAD.test(t) });
    }));
    while (raw.length && !raw[raw.length - 1].w.length) raw.pop();
    const own = +((Object.entries(n).sort((a, b) => b[1] - a[1])[0] || [STD])[0]), left = raw.filter(q => q.w.length && !q.l.c), x0 = left.length ? Math.min(...left.map(q => q.w[0].a)) : 0;
    const nm = plainName(o.name || ''), first = raw.find(q => q.w.length), ft = first ? plainName(first.t) : '', like = x => !!x && (x.startsWith(ft) || ft.startsWith(x)); let said = '';
    if (first && !first.ch && !first.head && ft && (like(nm) || like(plainName(o.was || '')))) first.title = true;
    // renamed: the new title takes the place of the one in the file; a key that was said there stays
    const swap = !!(first && first.title && o.was && nm); if (swap) { said = (KEYAT.exec(first.t) || [''])[0]; raw.splice(raw.indexOf(first), 1); while (raw.length && !raw[0].w.length) raw.shift(); }
    if (first && (swap || !first.title) && nm) raw.unshift({ l: { it: [], before: 0 }, w: ((o.name.replace(/\s*\(.*?\)/g, '').trim() || o.name) + (said ? ' (' + said + ')' : '')).split(/\s+/).map((t, i) => ({ t, a: x0 + i * 4, b: x0 + i * 4 + 1, at: [x0 + i * 4], sp: 3, z: own })), t: o.name, title: true });
    // a section starts after the same room everywhere; no empty line under its name or the title
    for (let i = raw.length - 1; i > 0; i--) if (!raw[i].w.length && (raw[i - 1].head || raw[i - 1].title)) raw.splice(i, 1);
    if (o.text) return typed(raw, own);
    split(raw); fill(raw); if (o.parts) return raw.parts; const no = (o.skip || []).map(partKey); partKeys(raw, o, mv, no); if (no.length) { const l = raw.filter(q => q.title || q.part < 0 || !no.includes(partKey(raw.parts[q.part]))); while (l.length && !l[l.length - 1].w.length) l.pop(); raw.splice(0, raw.length, ...l); }
    raw.forEach((q, i) => { q.room = i && (q.head || raw[i - 1].title) ? raw[i - 1].w.length || raw[i - 1].name ? 1e3 : 0 : q.l.before * STD / own; });
    const item = (t, x, r) => ({ t, x, w: measure(pdf, t, r, FACE), r, f: FACE });
    // the words of a line that isn't chords: "Key of D" follows the new key, and the title says the key when it was changed
    const moved = (q, top) => {
      let t = q.w.map(y => y.t); if (q.mv) { const c = moveKeyName(t.join('\n'), q.mv).split('\n'); if (c.length === t.length) t = c; }
      if (!q.title) return t; t = t.map(y => y.toUpperCase().replace(/(KEY(?: OF)?:? [A-G])B\b/g, '$1b')); if (mv && top && !/\bkey\b/i.test(t.join(' '))) t[t.length - 1] += ' (Key of ' + o.to + ')'; return t;
    };
    const tail = (it, t, r) => t.split(' ').forEach((w, i) => { const e = it[it.length - 1]; it.push(item(w, e ? e.x + e.w + ROOM * (i ? 1 : 1.2) : 0, r)); });
    const L = raw.map((q, i) => {
      const r = look(q.ch || q.head || q.title, q.title ? 1.15 : 1), base = q.l.c && q.w.length ? q.w[0].a : x0; let it = [];
      const under = q.ch && raw[i + 1] && raw[i + 1].w.length && !raw[i + 1].ch && !raw[i + 1].head ? raw[i + 1] : null;
      if (q.ch && [q, under].some(z => z && z.l.it.some(y => y.t.trim() && !y.f.exact))) odd = true;
      const say = t => q.mv ? moveChords(t, q.mv) : t;
      // how much narrower or wider the one font is here
      const K = z => { const a = z.w.reduce((m, y) => m + y.b - y.a, 0); return a ? z.w.reduce((m, y) => m + measure(pdf, y.t, look(), FACE), 0) / a : 1; }, k = q.w.length ? K(under || q) : 1;
      if (q.w.length && !under) {
        let x = q.title || q.head ? 0 : (q.w[0].a - base) * k;
        const w = q.ch ? q.w.map(y => say(y.t)) : moved(q, i === 0);
        q.w.forEach((y, m) => { if (m) { const g = y.a - q.w[m - 1].b, gap = g < y.sp * 1.9 ? ROOM * (q.ch ? 1.5 : 1) : Math.max(ROOM * 1.5, g * k); x += gap; } const z = item(w[m], x, r); y.x = x; y.k = r; it.push(z); x += z.w; });
      }
      if (q.name) it.push(item(q.name, 0, r)); if (q.tail && !under) tail(it, q.tail, r);
      return { q, it, r, under };
    });
    // the chords, over the letters they stood over
    L.forEach(z => {
      if (!z.under) return; const low = z.under.w, sum = low.reduce((m, y) => m + y.b - y.a, 0), k = sum ? low.reduce((m, y) => m + measure(pdf, y.t, y.k, FACE), 0) / sum : 1, W = y => measure(pdf, y.t, y.k, FACE);
      const place = x => {
        if (x <= low[0].a) return Math.max(0, low[0].x + (x - low[0].a) * k);
        for (let i = 0; i < low.length; i++) {
          const y = low[i], nx = low[i + 1];
          if (x < y.b - .5) { let m = 0; y.at.forEach((a, c) => { if (Math.abs(a - x) < Math.abs(y.at[m] - x)) m = c; }); if (nx && nx.a - y.b < y.sp * 1.9 && nx.a - x < Math.abs(y.at[m] - x)) return nx.x; return y.x + measure(pdf, y.t.slice(0, m), y.k, FACE); }
          if (nx && x < nx.a) { const g = nx.a - y.b; return g < y.sp * 1.9 ? nx.x : y.x + W(y) + (x - y.b) / g * (nx.x - y.x - W(y)); }
        }
        const e = low[low.length - 1]; return e.x + W(e) + Math.max(ROOM * .6, (x - e.b) * k);
      };
      let end = -1e4; z.q.w.forEach(y => { const it = item(z.q.mv ? moveChords(y.t, z.q.mv) : y.t, Math.max(place(y.a), end + ROOM * 1.1), z.r); z.it.push(it); end = it.x + it.w; });
      if (z.q.tail) tail(z.it, z.q.tail, z.r);
    });
    return { odd, size: STD, L: L.map(({ q, it, r }) => { const up = FACE.up * r.size, dn = FACE.dn * r.size;
      return { it, up, dn, h: (up + dn) * 1.08, before: q.room, c: false, ch: q.ch, head: q.head, title: q.title }; }) };
  }
  /* ---------- changing the words and chords ---------- */
  // a song as text to change: each chord in brackets, right before the letter it is played on. A line of chords only stays as it is
  function typed(raw, own) {
    const bare = t => t.replace(/[\[\]]/g, ''), gaps = w => w.map((y, m) => { if (!m) return y.t; const g = y.a - w[m - 1].b; return ' '.repeat(g < y.sp * 1.9 ? 1 : Math.min(40, Math.max(3, Math.round(g / own / .6)))) + y.t; });
    const out = []; let title = '';
    raw.forEach(q => { if (q.w.length && !q.ch) q.w = q.w.map(y => Object.assign({}, y, { t: y.t.replace(/\[/g, '(').replace(/\]/g, ')') })); }); // [ ] is for chords here
    for (let i = 0; i < raw.length; i++) {
      const q = raw[i], nx = raw[i + 1]; if (q.title) { title = q.w.map(y => y.t).join(' '); continue; }
      if (!q.ch || !nx || !nx.w.length || nx.ch || nx.head) { out.push(q.ch ? bare(gaps(q.w).join('')) : gaps(q.w).join('')); continue; }
      const low = nx.w, tx = gaps(low), from = []; let n = 0; tx.forEach((t, m) => { from.push(n + t.length - low[m].t.length); n += t.length; }); const line = tx.join('');
      const col = x => {
        for (let m = 0; m < low.length; m++) { const y = low[m], z = low[m + 1]; if (x <= y.a) return from[m];
          if (x < y.b - .5) { let c = 0; y.at.forEach((a, k) => { if (Math.abs(a - x) < Math.abs(y.at[c] - x)) c = k; }); return z && z.a - y.b < y.sp * 1.9 && z.a - x < Math.abs(y.at[c] - x) ? from[m + 1] : from[m] + c; }
          if (z && x < z.a) { const g = z.a - y.b; return g < y.sp * 1.9 ? from[m + 1] : Math.min(from[m + 1], from[m] + y.t.length + Math.max(1, Math.round((x - y.b) / g * (from[m + 1] - from[m] - y.t.length)))); } }
        return line.length + Math.max(1, Math.round((x - low[low.length - 1].b) / own / .6));
      };
      let t = '', at = 0, over = 0; q.w.forEach((y, m) => { let c = col(y.a);
        // a chord that stands a little late, inside d-one or L-ord, belongs to the start of the word: nothing is sung before its first vowel
        const z = c < line.length ? line.slice(0, c).search(/[^\s(“"'‘-]+$/) : -1; if (z >= 0 && /\S/.test(line[c]) && !/[aeiou]|.y/i.test(line.slice(z, c)) && (!m || z > at)) c = z;
        if (c > at) { t += line.slice(at, c).padEnd(c - at - (at > line.length ? over : 0)); at = c; } t += '[' + bare(y.t) + ']'; if (c > line.length) over = 0; }); out.push(t + line.slice(at)); i++;
    }
    return { title, text: out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '') };
  }
  const textOf = async (bytes, name, was) => read(await open(bytes), await blankPdf(), { name, was, text: true });
  // one line of that text as [chords, words], or null when it has no chords in brackets
  function pair(l) {
    const x = l.split(/\[([^\[\]]*)\]/); if (x.length < 2 || !x.some((t, i) => i % 2 && isChords(t))) return null;
    let c = '', w = ''; x.forEach((t, i) => { if (!(i % 2)) { w += t; return; } if (!t.trim()) return; c = c.padEnd(Math.max(w.length, c ? c.length + 1 : 0)) + t.trim().replace(/\s+/g, '\u00a0'); });
    return [c, w.replace(/\s+$/, '')];
  }
  // what can't be read as a chord: [{ n: line, t: what it says }]
  const wrong = text => text.split('\n').flatMap((l, n) => pair(l) ? [...l.matchAll(/\[([^\[\]]*)\]/g)].map(m => m[1].trim()).filter(t => t && !isChords('C ' + t) && !/^[A-Za-z][A-Za-z -]*\d*\s*:$/.test(t)).map(t => ({ n: n + 1, t })) : []);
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
      const g = [L[i]], n = L[i + 1]; if (L[i].ch && n && n.it.length && !n.ch && !n.head) { g.push(n); i++; }
      if (!g[0].it.length) { out.push(g[0]); continue; }
      const in0 = begins(g); if (!g[0].c && in0 > 40 && ends(g) > CW) g.forEach(l => shift(l, 16 - in0)); // a deep indent is given up first
      fold(g).forEach(q => q.forEach((l, m) => { l.tie = m < q.length - 1 || l.head; out.push(l); }));
    }
    out.forEach((l, i) => { l.base = l.h - l.dn; if (l.head && out[i + 1] && !out[i + 1].it.length) out[i + 1].tie = true; if (l.c && l.it.length) shift(l, (CW - endOf(l) - l.it[0].x) / 2); });
    return { L: out, h: out.reduce((a, l, i) => a + (i ? l.before : 0) + l.h, 0) };
  }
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
      const r = fitted(s, SIZE[type]), under = pages.length && y + SEP + (r.h <= H ? r.h : 0) <= H && (r.h <= H || (!c && put(r.L, 0, y + SEP, true)));
      if (under) { pages[pages.length - 1].rules.push([SIDE + c * (CW + GAP), TOP + y + SEP / 2, c]); y += SEP; } else { if (r.h > H) c = 1; next(); }
      starts[n] = pages.length; odd.push(s.odd); [c, y] = put(r.L, c, y);
    });
    return { pages, starts, loose: odd };
  }

  /* ---------- Word: a page is a table row with two cells, so it opens the same in Word, Google Docs and on phones ---------- */
  const SPACE = f => f.face === 'times' ? .25 : f.cal ? .226 : .278 * f.k;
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
      settings: `<w:settings xmlns:w="${W}"><w:defaultTabStop w:val="720"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`
    }, names = Object.keys(parts), kind = n => n === 'document' ? 'document.main' : n;
    z.file('[Content_Types].xml', HD + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${names.map(n => `<Override PartName="/word/${n}.xml" ContentType="${CT}${kind(n)}+xml"/>`).join('')}</Types>`);
    z.file('_rels/.rels', HD + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>`);
    z.file('word/_rels/document.xml.rels', HD + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${names.slice(1).map((n, i) => `<Relationship Id="rId${i + 1}" Type="${R}/${n}" Target="${n}.xml"/>`).join('')}</Relationships>`);
    names.forEach(n => z.file('word/' + n + '.xml', HD + parts[n]));
    return z.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: CT + 'document' });
  }

  /* ---------- PDF ---------- */
  const blankPdf = async () => new jspdf.jsPDF({ unit: 'pt', format: 'a4', compress: true });
  // the thin lines between columns and between songs
  const lined = p => p.rules.map(([x, y]) => [x, y, x + CW, y]).concat(p.sep ? [[PW / 2, TOP, PW / 2, PH - TOP]] : []);
  function draw(pdf, pages) {
    pages.forEach((p, i) => {
      if (i) pdf.addPage([p.w, p.h], p.w > p.h ? 'l' : 'p'); else { pdf.addPage([p.w, p.h], p.w > p.h ? 'l' : 'p'); pdf.deletePage(1); }
      p.put.forEach(([l, x, y]) => l.it.forEach(it => {
        if (!it.t.trim()) return;
        const r = it.r, st = r.b ? (r.i ? 'bolditalic' : 'bold') : r.i ? 'italic' : 'normal', base = y + l.base - (r.pos || 0);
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
  // every word is put at its own place and made exactly as wide as in the PDF, whatever font this phone has
  function paint(canvas, p, px) {
    canvas.width = Math.round(px); canvas.height = Math.round(px * p.h / p.w); const g = canvas.getContext('2d'), z = canvas.width / p.w;
    g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height); g.textBaseline = 'alphabetic';
    p.put.forEach(([l, x, y]) => l.it.forEach(it => {
      if (!it.t.trim()) return;
      const r = it.r, base = y + l.base - (r.pos || 0), face = it.f.face === 'times' ? '"Times New Roman",Times,serif' : 'Arial,Helvetica,"Liberation Sans",Roboto,sans-serif';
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
  // files: [{ bytes, name, from, to }], from and to only when the chords are to move to another key; type: 'l' lyrics only, 'c' with chords
  async function set(files, type) { const pdf = await blankPdf(), songs = []; for (const f of files) songs.push(read(await open(f.bytes), pdf, f)); return [pdf, plan(songs, pdf, type)]; }
  // returns { pages: [{ w, h, paint(canvas, width in pixels) }], starts: [page number each song starts on], loose: [true where chords may sit a little off] }
  const parts = async (bytes, name, was) => read(await open(bytes), await blankPdf(), { name, was, parts: true });
  async function preview(files, type) {
    const [, p] = await set(files, type);
    return { pages: p.pages.map(q => ({ w: q.w, h: q.h, paint: (c, px) => paint(c, q, px) })), starts: p.starts, loose: p.loose };
  }
  // kind: 'pdf' or 'docx'; returns { blob, pages, starts, loose }
  async function make(files, kind, type) {
    const [pdf, p] = await set(files, type); let blob;
    if (kind === 'docx') blob = await word(p.pages); else { draw(pdf, p.pages); blob = pdf.output('blob'); }
    return { blob, pages: p.pages.length, starts: p.starts, loose: p.loose };
  }
  // words typed or pasted (or found on the web), as a Word file. Chords stand over the words, or in the words in brackets: [G]Amazing [C]grace
  function tidyText(text, type) {
    const out = [], plainLine = t => t.replace(/\s+$/, '');
    String(text).replace(/\r\n?/g, '\n').replace(/[\u00a0\u2007\u202f]/g, ' ').replace(/[\u200b\ufeff]/g, '').replace(/\t/g, '    ').split('\n').forEach(l => {
      const d = l.match(/^\s*\{\s*([\w ]+?)\s*(?::\s*(.*?))?\s*\}\s*$/);
      if (d) { if (/^(c|comment|start_of_\w+|so[cvb])$/i.test(d[1])) out.push(d[2] || (/v/i.test(d[1].slice(-5)) ? 'Verse' : /b/i.test(d[1]) ? 'Bridge' : /cho|soc/i.test(d[1]) ? 'Chorus' : '')); return; }
      const h = l.match(/^\s*\[([^\]]+)\]\s*$/); if (h && !CHORD.test(h[1])) { out.push(h[1].trim()); return; }
      if (/\[[^\]]+\]/.test(l) && [...l.matchAll(/\[([^\]]+)\]/g)].every(m => CHORD.test(m[1]))) {
        let c = '', w = ''; l.split(/(\[[^\]]+\])/).forEach((x, i) => { if (i % 2) { if (c.length > w.length) { if (/\S$/.test(w)) w += ' '; c = c.padEnd(c.length + 1); w = w.padEnd(c.length); } c = c.padEnd(w.length) + x.slice(1, -1); } else w += x; });
        out.push(c); if (w.trim()) out.push(plainLine(w)); return;
      }
      out.push(plainLine(l));
    });
    return out.filter(l => type !== 'l' || !l.trim() || !isChords(l)).join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '');
  }
  // the words of a song file, without its chords: section names stay when there are words under them, the title and its key are left out
  async function lyricsOf(bytes, name) {
    const s = await open(bytes), ps = kids(s.body).flatMap(n => n.localName === 'p' ? [n] : [...n.getElementsByTagNameNS(W, 'p')]);
    const l = ps.flatMap(p => [...p.getElementsByTagNameNS(W, '*')].map(n => n.parentNode.localName !== 'r' ? '' : n.localName === 't' ? n.textContent : n.localName === 'tab' ? ' ' : n.localName === 'br' || n.localName === 'cr' ? '\n' : n.localName === 'noBreakHyphen' ? '-' : '').join('').split('\n'));
    let t = tidyText(l.join('\n'), 'l').split('\n').map(x => x.replace(/\s+/g, ' ').trim());
    const same = x => { const a = plainName(x.replace(/\W*\bkey(?:\s+of)?\s*[:\-]?\s*[A-G][#b♯♭]?m?\b\W*/i, ' ')), b = plainName(name || ''); return !a || a === b; };
    const at = t.findIndex(Boolean); if (at >= 0 && same(t[at])) t[at] = ''; t = t.filter(x => !/^\W*key(\s+of)?\s*[:\-]?\s*[A-G][#b♯♭]?m?\W*$/i.test(x));
    // a time signature on its own, and a key or time beside a section name, say nothing without the chords
    t = t.map(x => x.replace(/\s*[([]\s*key(\s+of)?\s*[:\-]?\s*[A-G][#b♯♭]?m?\s*[)\]]/gi, '').replace(/^\W*\d{1,2}\s*[|\/]\s*\d{1,2}(?=\W|$)[\s,.;)]*/, '').trim());
    const next = i => { for (i++; i < t.length; i++) if (t[i]) return t[i]; return ''; };
    // Intro, Interlude and the like had only chords. A bare Chorus means: sing it again
    t = t.map((x, i) => /^\W*(intro|interlude|instrumental|outro|ending)\b.{0,12}$/i.test(x) && (!next(i) || HEAD.test(next(i)) || !t[i + 1]) ? '' : x);
    const text = t.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, ''); return text.split('\n').some(x => x && !HEAD.test(x)) ? text : '';
  }
  const fromTyped = (title, text, type) => fromText((title ? title + '\n\n' : '') + text.replace(/\r\n?/g, '\n').split('\n').map(l => { const p = type === 'l' ? null : pair(l); return p ? p[0] + (p[1].trim() ? '\n' + p[1] : '') : l; }).join('\n'), type);
  async function fromText(text, type) {
    const z = new JSZip(), x = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/[\u0000-\u0008\u000b-\u001f]/g, ''), H0 = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', T = 'application/vnd.openxmlformats-';
    const f = type === 'l' ? 'Arial' : 'Courier New', b = l => type !== 'l' && isChords(l) || HEAD.test(l.trim()) ? '<w:b/>' : '';
    z.file('[Content_Types].xml', `${H0}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="${T}package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="${T}officedocument.wordprocessingml.document.main+xml"/></Types>`);
    z.file('_rels/.rels', `${H0}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
    z.file('word/document.xml', `${H0}<w:document xmlns:w="${W}"><w:body>` + tidyText(text, type).split('\n').map(l => `<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr>${l ? `<w:r><w:rPr><w:rFonts w:ascii="${f}" w:hAnsi="${f}" w:cs="${f}"/>${b(l)}<w:sz w:val="20"/></w:rPr><w:t xml:space="preserve">${x(l)}</w:t></w:r>` : ''}</w:p>`).join('') +
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="720" w:right="567" w:bottom="720" w:left="720"/></w:sectPr></w:body></w:document>');
    return z.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  }
  const load = () => Promise.all([lib('vendor/jszip.min.js', () => window.JSZip), loadPdf()]);
  return { load, open, guess, make, preview, tidyText, fromText, lyricsOf, parts, moveKey, textOf, fromTyped, wrong };
})();
