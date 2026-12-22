/* Combines song files (Word .docx) into one Word file or one PDF, on this device.
   Word: every song keeps its own page setup, columns and styles, as a section of the new file.
   PDF: the text is laid out from each song's own spacing, tabs and fonts, so a chord stays above its word.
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

  /* ---------- Word ---------- */
  const PARA = ['pStyle', 'rStyle', 'tblStyle', 'basedOn', 'next', 'link', 'styleLink', 'numStyleLink'];
  // songs: from open(); newPage[i]: song i starts on a new page
  async function word(songs, newPage) {
    const first = songs[0], out = first.doc, imp = n => out.importNode(n, true);
    const st = xml(`<w:styles xmlns:w="${W}"/>`), nb = xml(`<w:numbering xmlns:w="${W}"/>`), absN = [], numN = [], body = [];
    let nid = 0;
    songs.forEach((s, i) => {
      const pre = 's' + (i + 1) + '_', root = s.styles.documentElement, dd = kid(root, 'docDefaults');
      const dr = kid(kid(dd, 'rPrDefault'), 'rPr'), dp = kid(kid(dd, 'pPrDefault'), 'pPr');
      let normal = '';
      kids(root, 'style').forEach(x0 => {
        const x = st.importNode(x0, true), type = at(x, 'type'), id = at(x, 'styleId'), def = on0(at(x, 'default'));
        x.setAttributeNS(W, 'w:styleId', pre + id); x.removeAttributeNS(W, 'default');
        const nm = kid(x, 'name'); if (nm) nm.setAttributeNS(W, 'w:val', (at(nm, 'val') || id) + ' (song ' + (i + 1) + ')');
        PARA.forEach(t => kids(x, t).forEach(n => n.setAttributeNS(W, 'w:val', pre + at(n, 'val'))));
        if (type === 'paragraph' && def) normal = pre + id;
        // the file's own defaults go into its base styles, so songs with different defaults don't change each other
        if (type === 'paragraph' && !kid(x, 'basedOn')) { fill(x, 'pPr', dp); fill(x, 'rPr', dr); }
        st.documentElement.appendChild(x);
      });
      if (!normal) {
        normal = pre + 'Base'; const x = st.importNode(xml(`<w:style xmlns:w="${W}" w:type="paragraph" w:styleId="${normal}"><w:name w:val="Base (song ${i + 1})"/></w:style>`).documentElement, true);
        fill(x, 'pPr', dp); fill(x, 'rPr', dr); st.documentElement.appendChild(x);
      }
      // lists
      const map = {};
      if (s.numb) {
        const am = {};
        kids(s.numb.documentElement, 'abstractNum').forEach(a0 => { const a = nb.importNode(a0, true), id = ++nid; am[at(a, 'abstractNumId')] = id; a.setAttributeNS(W, 'w:abstractNumId', id);
          ['nsid', 'tmpl'].forEach(t => kids(a, t).forEach(n => n.remove())); PARA.forEach(t => [...a.getElementsByTagNameNS(W, t)].forEach(n => n.setAttributeNS(W, 'w:val', pre + at(n, 'val')))); absN.push(a); });
        kids(s.numb.documentElement, 'num').forEach(a0 => { const a = nb.importNode(a0, true), id = ++nid; map[at(a, 'numId')] = id; a.setAttributeNS(W, 'w:numId', id);
          const r = kid(a, 'abstractNumId'); if (r) r.setAttributeNS(W, 'w:val', am[at(r, 'val')] || 0); numN.push(a); });
      }
      const renum = n => [...n.getElementsByTagNameNS(W, 'numId')].forEach(x => { const v = at(x, 'val'); if (v !== '0') x.setAttributeNS(W, 'w:val', map[v] || 0); });
      [...st.documentElement.childNodes].filter(x => (at(x, 'styleId') || '').startsWith(pre)).forEach(renum);
      const nodes = kids(s.body).map(n => imp(n)), last = nodes.length && nodes[nodes.length - 1].localName === 'sectPr' ? nodes.pop() : imp(xml(`<w:sectPr xmlns:w="${W}"><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720" w:header="360" w:footer="360" w:gutter="0"/></w:sectPr>`).documentElement);
      nodes.forEach(n => {
        renum(n); ['pStyle', 'rStyle', 'tblStyle'].forEach(t => [...n.getElementsByTagNameNS(W, t)].forEach(x => x.setAttributeNS(W, 'w:val', pre + at(x, 'val'))));
        (n.localName === 'p' ? [n] : [...n.getElementsByTagNameNS(W, 'p')]).forEach(p => {
          let pp = kid(p, 'pPr'); if (!pp) { pp = out.createElementNS(W, 'w:pPr'); p.insertBefore(pp, p.firstChild); }
          if (!kid(pp, 'pStyle')) { const x = out.createElementNS(W, 'w:pStyle'); x.setAttributeNS(W, 'w:val', normal); pp.insertBefore(x, pp.firstChild); }
          [...p.attributes].filter(a => /paraId|textId|rsid/i.test(a.name)).forEach(a => p.removeAttributeNode(a));
        });
      });
      // how this song's section starts belongs to its first section
      const secs = nodes.flatMap(n => [...n.getElementsByTagNameNS(W, 'sectPr')]).concat(last);
      kids(secs[0], 'type').forEach(n => n.remove());
      const ty = out.createElementNS(W, 'w:type'); ty.setAttributeNS(W, 'w:val', i && !newPage[i] ? 'continuous' : 'nextPage'); secs[0].insertBefore(ty, secs[0].firstChild);
      if (i < songs.length - 1) {
        if (!newPage[i + 1]) { // some room before a song that follows on the same page
          // two empty lines: the one that ends a section can be left out when the file is shown
          [500, 20].forEach(line => { const g = out.createElementNS(W, 'w:p'), gp = out.createElementNS(W, 'w:pPr'), sp = out.createElementNS(W, 'w:spacing');
            Object.entries({ before: 0, after: 0, line, lineRule: 'exact' }).forEach(([k, v]) => sp.setAttributeNS(W, 'w:' + k, v)); gp.appendChild(sp); g.appendChild(gp); nodes.push(g); });
        }
        let p = nodes[nodes.length - 1];
        if (!p || p.localName !== 'p' || p.getElementsByTagNameNS(W, 'sectPr').length) { p = out.createElementNS(W, 'w:p'); p.appendChild(out.createElementNS(W, 'w:pPr')); nodes.push(p); }
        const pp = kid(p, 'pPr'), ch = kid(pp, 'pPrChange'); pp.insertBefore(last, ch); // after everything else in pPr
      } else nodes.push(last);
      body.push(...nodes);
    });
    while (first.body.firstChild) first.body.firstChild.remove();
    body.forEach(n => first.body.appendChild(n));
    absN.concat(numN).forEach(n => nb.documentElement.appendChild(n));
    const ser = d => { const t = new XMLSerializer().serializeToString(d); return /^<\?xml/.test(t) ? t : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + t; };
    const z = new JSZip(), R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', CT = 'application/vnd.openxmlformats-officedocument.wordprocessingml.', H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
    z.file('[Content_Types].xml', H + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/word/document.xml" ContentType="${CT}document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${CT}styles+xml"/><Override PartName="/word/numbering.xml" ContentType="${CT}numbering+xml"/><Override PartName="/word/settings.xml" ContentType="${CT}settings+xml"/></Types>`);
    z.file('_rels/.rels', H + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>`);
    z.file('word/_rels/document.xml.rels', H + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${R}/numbering" Target="numbering.xml"/><Relationship Id="rId3" Type="${R}/settings" Target="settings.xml"/></Relationships>`);
    z.file('word/settings.xml', H + `<w:settings xmlns:w="${W}"><w:defaultTabStop w:val="720"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`);
    z.file('word/document.xml', ser(out)); z.file('word/styles.xml', ser(st)); z.file('word/numbering.xml', ser(nb));
    return z.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: CT + 'document' });
  }
  const on0 = v => v != null && !/^(0|false|off)$/i.test(v);
  const PORDER = ['pStyle', 'keepNext', 'keepLines', 'pageBreakBefore', 'framePr', 'widowControl', 'numPr', 'suppressLineNumbers', 'pBdr', 'shd', 'tabs', 'suppressAutoHyphens', 'kinsoku', 'wordWrap', 'overflowPunct', 'topLinePunct', 'autoSpaceDE', 'autoSpaceDN', 'bidi', 'adjustRightInd', 'snapToGrid', 'spacing', 'ind', 'contextualSpacing', 'mirrorIndents', 'suppressOverlap', 'jc', 'textDirection', 'textAlignment', 'textboxTightWrap', 'outlineLvl'];
  const RORDER = ['rStyle', 'rFonts', 'b', 'bCs', 'i', 'iCs', 'caps', 'smallCaps', 'strike', 'dstrike', 'outline', 'shadow', 'emboss', 'imprint', 'noProof', 'snapToGrid', 'vanish', 'webHidden', 'color', 'spacing', 'w', 'kern', 'position', 'sz', 'szCs', 'highlight', 'u', 'effect', 'bdr', 'shd', 'fitText', 'vertAlign', 'rtl', 'cs', 'em', 'lang', 'eastAsianLayout', 'specVanish', 'oMath'];
  // add to a style's pPr or rPr the settings it doesn't have yet, keeping Word's fixed order
  function fill(style, name, from) {
    if (!from) return;
    const doc = style.ownerDocument; let box = kid(style, name);
    if (!box) { box = doc.createElementNS(W, 'w:' + name); const next = kids(style).find(n => ['tblPr', 'trPr', 'tcPr', 'tblStylePr'].concat(name === 'pPr' ? ['rPr'] : []).includes(n.localName)); style.insertBefore(box, next || null); }
    kids(from).forEach(f => { const h = kid(box, f.localName); if (!h) box.appendChild(doc.importNode(f, true)); else [...f.attributes].forEach(a => { if (!h.hasAttributeNS(a.namespaceURI, a.localName) && a.namespaceURI !== XMLNS) h.setAttributeNS(a.namespaceURI, a.name, a.value); }); });
    const ord = name === 'pPr' ? PORDER : RORDER, ix = n => { const i = ord.indexOf(n.localName); return i < 0 ? 999 : i; };
    kids(box).map((n, i) => [n, i]).sort((a, b) => ix(a[0]) - ix(b[0]) || a[1] - b[1]).forEach(x => box.appendChild(x[0]));
  }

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
      case 'jc': o.jc = at(n, 'val'); break; case 'contextualSpacing': o.ctx = on(n); break; case 'pageBreakBefore': o.pb = on(n); break;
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
    const paras = [], secs = []; let loose = false;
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
          case 'br': case 'cr': bits.push({ br: at(c, 'type') || 'line', r: q }); break; } });
      });
      p.bits = bits; p.mark = R(r, kid(pp, 'rPr')); paras.push(p);
      bits.forEach(b => { if (b.t && b.t.trim() && !fontOf(b.r.font).exact) loose = true; });
      const sp = kid(pp, 'sectPr'); if (sp) secs.push({ sp, end: paras.length });
    };
    kids(s.body).forEach(walk); secs.push({ sp: kid(s.body, 'sectPr'), end: paras.length });

    const T = v => v / 20; // twentieths of a point
    let from = 0;
    const parts = secs.map(({ sp, end }) => {
      const sz = kid(sp, 'pgSz'), mg = kid(sp, 'pgMar'), co = kid(sp, 'cols'), w = T(num(sz, 'w', 11906)), h = T(num(sz, 'h', 16838)), ml = T(num(mg, 'left', 720)) + T(num(mg, 'gutter', 0)), mr = T(num(mg, 'right', 720));
      const own = kids(co, 'col'), n = Math.max(1, Math.min(6, own.length || num(co, 'num', 1))), gap = T(num(co, 'space', 720)), inner = w - ml - mr; let x = ml;
      const cols = own.length && !on0(at(co, 'equalWidth')) ? own.map(c => { const o = { x, w: T(num(c, 'w', 1000)) }; x += o.w + T(num(c, 'space', 0)); return o; }) : Array.from({ length: n }, (_, i) => ({ x: ml + i * ((inner - gap * (n - 1)) / n + gap), w: (inner - gap * (n - 1)) / n }));
      const pg = { w, h, top: Math.abs(T(num(mg, 'top', 720))), bottom: Math.abs(T(num(mg, 'bottom', 720))), cols, cont: at(kid(sp, 'type'), 'val') === 'continuous' };
      const L = []; let prev = null;
      paras.slice(from, end).forEach(p => {
        const ctx = prev && p.ctx && prev.ctx && prev.sid === p.sid; // same style: no space between
        let gapB = T(p.before); if (prev) { if (ctx) gapB = 0; gapB = Math.max(gapB, prev.ctx && prev.sid === p.sid ? 0 : T(prev.after)); }
        const w0 = cols[0].w, left = T(p.left), right = w0 - T(p.right); let line = null, x0 = 0, nth = 0;
        const start = () => { line = { it: [], up: 0, dn: 0, before: nth ? 0 : gapB, brk: '' }; x0 = left + (nth ? 0 : T(p.firstL)); nth++; };
        const size = r => { const f = fontOf(r.font); line.up = Math.max(line.up, f.up * r.size + (r.pos || 0)); line.dn = Math.max(line.dn, f.dn * r.size); };
        const done = brk => {
          if (!line.up) size(p.mark);
          const mul = p.rule === 'auto' ? p.line / 240 : 0, H = line.up + line.dn; line.h = mul ? H * mul : p.rule === 'exact' ? T(p.line) : Math.max(H, T(p.line)); line.base = line.h - line.dn;
          const vis = line.it.filter(i => i.t.trim()), endX = vis.length ? vis[vis.length - 1].x + vis[vis.length - 1].w : left;
          const sh = p.jc === 'center' ? (right - endX - 0) / 2 - 0 : p.jc === 'right' || p.jc === 'end' ? right - endX : 0; if (sh > 0) { const lead = p.jc === 'center' ? 0 : 0; line.it.forEach(i => { i.x += sh + lead; }); }
          line.brk = brk || ''; L.push(line);
        };
        start();
        if (p.pb) line.pb = true;
        // words: split so that a line can only turn at a space
        const words = []; p.bits.forEach(b => { if (!b.t) { words.push(b); return; } b.t.split(/( +)/).forEach(t => { if (t) words.push({ t, r: b.r }); }); });
        for (let i = 0; i < words.length; i++) {
          const b = words[i];
          if (b.br) { size(b.r); done(b.br); start(); continue; }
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
    return { parts, loose };
  }
  const CHORD = /^[(\[|:]*[A-G][#b♯♭]?(?:m|maj|min|M|sus|add|dim|aug|\+)*\d*(?:sus\d?|add\d+|maj\d|b\d|#\d)*(?:\/[A-G][#b]?)?[)\]|:,.]*$/;
  const HEAD = /^[\[(]?(verse|chorus|refrain|koro|bridge|pre-?chorus|intro|interlude|instrumental|ending|outro|tag|coda|taludtod|stanza|unang|ikalawang|ikatlong)\b.{0,14}$/i, said = l => l.it.map(i => i.t).join('').trim();
  // a line of chords only: it must stay with the words under it
  const chords = l => { const w = l.it.map(i => i.t).join('').split(/[\s\xa0]+|-+/).filter(x => /[A-Za-z]/.test(x)); return w.length > 0 && w.every(x => CHORD.test(x)); };
  // put lines into columns no taller than H; next is the first line that did not fit on this page
  function pour(L, n, H, keep) {
    let c = 0, y = 0, most = 0, fresh = true, turned = false;
    for (let i = 0; i < L.length; i++) {
      const l = L[i];
      if (turned && fresh && blank(l) && !l.brk) continue; // no empty line at the top after an automatic turn
      const b = fresh && i ? 0 : l.before;
      // chords keep the words under them, and a heading keeps the first line under it
      let pair = 0;
      if (!fresh && !l.brk) for (let j = i; j < i + 3 && L[j + 1] && !blank(L[j]) && !blank(L[j + 1]) && !L[j].brk && ((j === i && HEAD.test(said(L[j]))) || (chords(L[j]) && !chords(L[j + 1]))); j++) pair += L[j + 1].before + L[j + 1].h;
      if (l.pb && i || (!fresh && y + b + l.h + pair > H + .5)) { if (++c >= n || l.pb && i) return { next: i, most }; y = 0; fresh = true; turned = true; i--; if (l.pb) l.pb = false; continue; }
      if (keep) keep(l, c, y + b);
      y += b + l.h; most = Math.max(most, y); fresh = false;
      if (l.brk === 'column') { if (++c >= n) return { next: i + 1, most }; y = 0; fresh = true; turned = false; } else if (l.brk === 'page') return { next: i + 1, most };
    }
    return { next: L.length, most };
  }
  const blank = l => !l.it.some(i => i.t.trim());
  // where everything goes: pages of { w, h, put: [line, x, y] }; flow: a song follows on the same page when all of it fits
  function plan(songs, pdf, flow) {
    const pages = [], starts = [], newPage = [], loose = []; let y = 0;
    songs.forEach((s, si) => {
      const lay = layout(s, pdf); loose.push(lay.loose);
      lay.parts.forEach(({ pg, L }, pi) => {
        const n = pg.cols.length, bottom = pg.h - pg.bottom, cur = pages[pages.length - 1], keep = top => (l, c, yy) => pages[pages.length - 1].put.push([l, pg.cols[c].x, top + yy]);
        if (cur && cur.w === pg.w && cur.h === pg.h && (pi ? pg.cont : flow)) {
          const top = y + (pi ? 0 : 26), room = bottom - top, fits = H => pour(L, n, H).next >= L.length;
          if (room > 40 && fits(room)) { // even columns, as short as they can be
            let lo = 0, hi = room; for (let k = 0; k < 24 && n > 1; k++) { const m = (lo + hi) / 2; if (fits(m)) hi = m; else lo = m; }
            const got = pour(L, n, hi, keep(top)); y = top + got.most; if (!pi) { starts[si] = pages.length; newPage[si] = false; } return;
          }
        }
        let i = 0; if (!pi) { starts[si] = pages.length + 1; newPage[si] = true; }
        do {
          pages.push({ w: pg.w, h: pg.h, put: [] });
          const got = pour(L.slice(i), n, bottom - pg.top, keep(pg.top)); y = pg.top + got.most; i += Math.max(1, got.next);
          if (L.slice(i).every(blank)) break; // no empty page at the end
        } while (i < L.length);
      });
    });
    return { pages, starts, newPage, loose };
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
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  // returns { pages: [{ w, h, paint(canvas, width in pixels) }], starts: [page number each song starts on], loose }
  async function preview(files, flow) {
    const songs = []; for (const f of files) songs.push(await open(f));
    const [pdf] = await Promise.all([blankPdf(), monoFont()]), p = plan(songs, pdf, flow);
    return { pages: p.pages.map(q => ({ w: q.w, h: q.h, paint: (c, px) => paint(c, q, px) })), starts: p.starts, loose: p.loose };
  }
  // files: [bytes]; kind: 'pdf' or 'docx'; returns { blob, pages, loose: [true where a font isn't one the PDF knows] }
  async function make(files, kind, flow) {
    const songs = []; for (const f of files) songs.push(await open(f));
    const pdf = await blankPdf(), p = plan(songs, pdf, flow);
    if (kind === 'docx') return { blob: await word(songs, p.newPage), pages: p.pages.length, loose: p.loose.map(() => false) };
    draw(pdf, p.pages);
    return { blob: pdf.output('blob'), pages: p.pages.length, starts: p.starts, loose: p.loose };
  }
  const load = () => Promise.all([lib('vendor/jszip.min.js', () => window.JSZip), loadPdf()]);
  return { load, open, guess, make, preview };
})();
