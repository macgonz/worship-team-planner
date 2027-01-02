/* Discipleship Groups: one booklet with the person's own answers, as A4 pages to look at and to save as a PDF. It is all made on this device.
   The pages are drawn, so every alphabet the device can show (Thai, emoji) also prints, and the preview and the PDF are the same pages. */
'use strict';
(function () {
  const W = 595, H = 842, M = 54, TOP = 58, END = H - 62, INK = '#171B26', MUTE = '#5B6475', ANS = '#1D3F8A', ACC = '#FF7A00', RULE = '#C9CFDB';
  const font = (size, w) => `${w || 400} ${size}px Jakarta, Figtree, system-ui, sans-serif`;
  const meter = document.createElement('canvas').getContext('2d');
  const seg = (t, granularity) => window.Intl && Intl.Segmenter ? [...new Intl.Segmenter(undefined, { granularity }).segment(t)].map(x => x.segment) : Array.from(t);
  // Thai and Chinese have no spaces between words, so the device is asked where a word ends
  const split = t => /[\u0E00-\u0EFF\u1000-\u109F\u1780-\u17FF\u3040-\u9FFF]/.test(t) ? seg(t, 'word') : t.match(/\s+|\S+/g) || [];
  function wrap(t, f, width) {
    meter.font = f; const w = s => meter.measureText(s).width, out = [];
    t.split(/\r?\n/).forEach(par => { let line = '';
      split(par).forEach(x => {
        if (w((line + x).trimEnd()) <= width) { line += x; return; }
        if (line.trim()) out.push(line.trimEnd()); line = x.trimStart();
        if (w(line) > width) { let s = ''; seg(line, 'grapheme').forEach(c => { if (w(s + c) > width) { out.push(s); s = c; } else s += c; }); line = s; }
      }); out.push(line.trimEnd()); });
    return out;
  }

  // b: { no, n: name, l: lessons }, ans: answers by question number -> a list of pages, each a list of things to draw
  function layout(b, ans, who, when) {
    const P = []; let pg, y;
    const fresh = () => { P.push(pg = []); y = TOP; }, need = h => { if (y + h > END) fresh(); };
    const text = (t, x, size, w, c, at) => pg.push({ t, x, y: at == null ? y : at, f: font(size, w), c });
    const block = (t, o) => { const ls = wrap(t, font(o.s, o.w), W - M * 2 - (o.x || 0)), h = o.s * 1.45; if (o.keep || ls.length < 7) need(Math.min(ls.length * h + (o.keep || 0), END - TOP));
      ls.forEach(l => { need(h); y += h; text(l, M + (o.x || 0), o.s, o.w, o.c || INK, y - h * .28); }); y += o.after || 0; };
    b.l.forEach((l, li) => {
      if (!li) fresh(); else { y += 22; need(200); } // a lesson starts on the same page when there is room for it
      if (!li) { block(`Book ${b.no}: ${b.n}`, { s: 27, w: 600, after: 6 }); block(who, { s: 12.5, c: MUTE }); block(when, { s: 12.5, c: MUTE, after: 14 }); pg.push({ r: [M, y, 56, 4], c: ACC }); y += 26; }
      block(`Lesson ${li + 1}: ${l.n}`, { s: 19, w: 600, after: 6 }); pg.push({ r: [M, y, W - M * 2, .8], c: RULE }); y += 14;
      l.p.flat().forEach(([k, t, id, n]) => {
        if (k === 'q') {
          const num = n + '.', a = (ans[id] || '').trim(), x = 24, f = font(11.5, 600), q = wrap(t, f, W - M * 2 - x); need(Math.min(q.length * 16.7 + 50, END - TOP));
          q.forEach((s, i) => { need(16.7); y += 16.7; if (!i) text(num, M, 11.5, 600, INK, y - 4.7); text(s, M + x, 11.5, 600, INK, y - 4.7); }); y += 6;
          if (!a) { for (let i = 0; i < 2; i++) { need(20); y += 20; pg.push({ r: [M + x, y - 2, W - M * 2 - x, .8], c: RULE }); } y += 13; return; }
          wrap(a, font(11.5), W - M * 2 - x - 12).forEach(s => { need(17.5); pg.push({ r: [M + x, y, 2.5, 17.6], c: ACC }); y += 17.5; text(s, M + x + 12, 11.5, 400, ANS, y - 5); }); y += 16; return;
        }
        if (k === '###') { y += 8; block(t, { s: 14.5, w: 600, after: 6, keep: 70 }); }
        else if (k === '####') { y += 4; block(t, { s: 12.5, w: 600, after: 3, keep: 50 }); }
        else if (k === '?') { y += 2; block(t, { s: 11.5, w: 600, after: 8, keep: 60 }); }
        else if (k === '-') { need(17); text('•', M + 8, 11.5, 600, INK, y + 12); block(t, { s: 11.5, x: 24, after: 5 }); }
        else if (k === '>') block(t, { s: 11.5, x: 24, c: MUTE, after: 12 });
        else if (k === '@') block(t, { s: 11, c: MUTE, after: 8 });
        else block(t, { s: 11.5, after: 11 });
      });
    });
    P.forEach((p, i) => { p.push({ r: [M, H - 46, W - M * 2, .8], c: RULE }, { t: `Book ${b.no}: ${b.n}`, x: M, y: H - 30, f: font(9.5), c: MUTE }, { t: `Page ${i + 1} of ${P.length}`, x: W - M, y: H - 30, f: font(9.5), c: MUTE, right: 1 }); });
    return P;
  }
  function paint(c, page, width) {
    const k = width / W; c.width = Math.round(width); c.height = Math.round(H * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.scale(k, k);
    page.forEach(o => { g.fillStyle = o.c; if (o.r) return g.fillRect(...o.r); g.font = o.f; g.textAlign = o.right ? 'right' : 'left'; g.fillText(o.t, o.x, o.y); });
  }

  let V = null, eye = null;
  const box = $('dgPages'), sharp = c => paint(c, V.pages[+c.dataset.i], Math.min(2400, c.clientWidth * Math.max(2, devicePixelRatio || 1)));
  const isBig = () => box.classList.contains('big');
  function zoom(on, c, fx, fy) { // keeps the place that was tapped in the middle
    box.classList.toggle('big', on); $('dgPvZ').textContent = on ? 'Zoom out' : 'Zoom in'; $('dgPvZ').setAttribute('aria-pressed', String(on));
    if (c) { const r = c.getBoundingClientRect(), b = box.getBoundingClientRect(); box.scrollBy(r.left + r.width * fx - (b.left + b.width / 2), r.top + r.height * fy - (b.top + b.height / 2)); }
    box.querySelectorAll('canvas').forEach(x => { if (x.width) sharp(x); });
  }
  async function show(b, ans, who) {
    try { await Promise.all([document.fonts.load(font(12)), document.fonts.load(font(12, 600))]); } catch (e) { /* the system font */ }
    const q = b.q, n = q.filter(id => (ans[id] || '').trim()).length;
    V = { b, pages: layout(b, ans, who, new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })) };
    $('dgPvT').textContent = 'Book ' + b.no; $('dgPvN').textContent = `${n} of ${q.length} answered. Your answers are in this PDF, so share it only with people you trust.`;
    if (eye) eye.disconnect();
    box.innerHTML = V.pages.map((p, i) => `<figure><figcaption>Page ${i + 1} of ${V.pages.length}</figcaption><canvas data-i="${i}" role="img" aria-label="Page ${i + 1}: ${esc(p.filter(o => o.t).map(o => o.t).join(' '))}" width="0" height="0" style="aspect-ratio:${W}/${H}"></canvas></figure>`).join('');
    zoom(false); openModal('dgView', 'dgPvX'); box.scrollTo(0, 0);
    eye = new IntersectionObserver(es => es.forEach(e => { const c = e.target; if (e.isIntersecting) sharp(c); else c.width = c.height = 0; }), { root: box, rootMargin: '60% 0px' });
    box.querySelectorAll('canvas').forEach(c => eye.observe(c));
  }
  box.addEventListener('click', e => { const c = e.target.closest('canvas'); if (!c) return; const r = c.getBoundingClientRect(); zoom(!isBig(), c, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); });
  $('dgPvZ').onclick = () => { const b = box.getBoundingClientRect(), mid = b.top + b.height / 2, c = [...box.querySelectorAll('canvas')].find(x => x.getBoundingClientRect().bottom > mid), r = c && c.getBoundingClientRect();
    zoom(!isBig(), c, isBig() ? .5 : .25, r ? Math.max(0, (mid - r.top) / r.height) : 0); };
  $('dgPvX').onclick = () => closeModal('dgView');
  $('dgPvS').onclick = e => busy(e.currentTarget, 'Making PDF…', async () => {
    await loadPdf(); const doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4' }), c = document.createElement('canvas'), w = doc.internal.pageSize.getWidth(), h = doc.internal.pageSize.getHeight();
    V.pages.forEach((p, i) => { if (i) doc.addPage(); paint(c, p, W * 2.5); doc.addImage(c.toDataURL('image/jpeg', .9), 'JPEG', 0, 0, w, h); }); c.width = c.height = 0;
    saveFile(safeName(`Book ${V.b.no} ${V.b.n} - my answers`) + '.pdf', doc.output('blob')); toast('PDF downloaded.');
  });
  window.BHBC_DGPDF = show;
})();
