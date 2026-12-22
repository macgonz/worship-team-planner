/* Pictures (JPG) of the birthdays and wedding anniversaries of a month, a quarter or a year.
   Birthdays: a balloon for each person, with the date in it. Anniversaries: an invitation card in teal and gold.
   Used by calendar.js. Fonts are the app's own files, so the pictures look the same everywhere. */
'use strict';
window.BHBC_OCC = (() => {
  const W = 1080, NAVY = '#1f325a';
  const MON = m => fmt(new Date(2026, m, 1), { month: 'long' });
  const ready = fs => Promise.all(fs.map(f => document.fonts.load(f))).catch(() => { /* system font */ });
  function tools(c) {
    const rr = (x, y, w, h, r) => { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); };
    // up to n lines; one long word gets smaller type instead of running out of its space
    const wrap = (t, w, n) => {
      const L = []; let l = '';
      String(t).split(/\s+/).forEach(x => { const tt = l ? l + ' ' + x : x; if (c.measureText(tt).width > w && l) { L.push(l); l = x; } else l = tt; }); L.push(l);
      if (L.length > n) { let last = L.slice(n - 1).join(' '); while (c.measureText(last + '…').width > w && last.length > 1) last = last.slice(0, -1); return L.slice(0, n - 1).concat(last.trim() + '…'); }
      return L;
    };
    const fitFont = (t, w, sz, font) => { const longest = String(t).split(/\s+/); let s = sz; for (;;) { c.font = font(s); if (s <= 16 || longest.every(x => c.measureText(x).width <= w)) return s; s -= 2; } };
    const line1 = (t, w, sz, font, min) => { let s = sz; c.font = font(s); while (c.measureText(t).width > w && s > min) { s -= 1; c.font = font(s); } while (c.measureText(t).width > w && t.length > 2) t = t.slice(0, -2).trimEnd() + '…'; return t; };
    return { rr, wrap, fitFont, line1 };
  }
  const canvas = h => { const cv = document.createElement('canvas'); cv.width = W; cv.height = Math.round(h); return cv; };
  const months = list => { const g = []; list.forEach(o => { const k = o.d.getFullYear() * 12 + o.d.getMonth(); let m = g.find(x => x.k === k); if (!m) g.push(m = { k, d: o.d, l: [] }); m.l.push(o); }); return g; };

  /* ---------- birthdays ---------- */
  const PARTY = ['#ea5492', '#f69a55', '#ffc845', '#1f9e9c', '#4a63b5'];
  const onParty = col => col === '#ffc845' || col === '#f69a55' ? NAVY : '#fff';
  function balloon(c, x, y, col, sway) {
    c.strokeStyle = '#b9a99a'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(x, y + 100); c.bezierCurveTo(x + 16 * sway, y + 118, x - 14 * sway, y + 134, x + 4 * sway, y + 152); c.stroke();
    c.fillStyle = col; c.beginPath(); c.moveTo(x, y + 86); c.lineTo(x - 12, y + 104); c.lineTo(x + 12, y + 104); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(x, y + 94); c.bezierCurveTo(x - 58, y + 70, x - 80, y + 20, x - 78, y - 14); c.bezierCurveTo(x - 74, y - 64, x - 38, y - 90, x, y - 90); c.bezierCurveTo(x + 38, y - 90, x + 74, y - 64, x + 78, y - 14); c.bezierCurveTo(x + 80, y + 20, x + 58, y + 70, x, y + 94); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 8; c.lineCap = 'round'; c.beginPath(); c.arc(x, y - 12, 60, Math.PI * 1.08, Math.PI * 1.34); c.stroke();
  }
  function cake(c, x, y) { // x: middle, y: the plate
    const { rr } = tools(c);
    c.fillStyle = '#fff'; rr(x - 128, y - 6, 256, 14, 7); c.fill();
    c.fillStyle = '#ffc845'; rr(x - 104, y - 78, 208, 72, 12); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x - 104, y - 66); c.arcTo(x - 104, y - 78, x - 92, y - 78, 12); c.lineTo(x + 92, y - 78); c.arcTo(x + 104, y - 78, x + 104, y - 66, 12); for (let i = 0; i < 6; i++) { const w = 208 / 6, r = x + 104 - i * w; c.quadraticCurveTo(r - w / 2, y - 26 - (i % 2) * 10, r - w, y - 62); } c.fill();
    c.fillStyle = '#1f9e9c'; rr(x - 68, y - 138, 136, 60, 12); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x - 68, y - 126); c.arcTo(x - 68, y - 138, x - 56, y - 138, 12); c.lineTo(x + 56, y - 138); c.arcTo(x + 68, y - 138, x + 68, y - 126, 12); for (let i = 0; i < 4; i++) { const w = 34, r = x + 68 - i * w; c.quadraticCurveTo(r - w / 2, y - 92 - (i % 2) * 8, r - w, y - 122); } c.fill();
    [-36, 0, 36].forEach((dx, i) => { c.fillStyle = [NAVY, '#f69a55', NAVY][i]; rr(x + dx - 5, y - 180, 10, 42, 3); c.fill(); c.fillStyle = '#ffc845'; c.beginPath(); c.moveTo(x + dx, y - 210); c.quadraticCurveTo(x + dx + 13, y - 190, x + dx, y - 183); c.quadraticCurveTo(x + dx - 13, y - 190, x + dx, y - 210); c.fill(); });
  }
  async function birthdays({ list, per, label, church, logo }) {
    const F = (w, s) => w + ' ' + s + 'px Figtree, system-ui, sans-serif', M = 64, HH = 396, FH = 96;
    await ready([F(500, 30), F(600, 30)]);
    const m0 = canvas(10).getContext('2d'), T0 = tools(m0), g = months(list), COL = (W - 2 * M) / 3;
    // lay out
    let body = 0; const parts = [];
    if (per === 'y') {
      const RH = 40, all = Array.from({ length: 12 }, (_, m) => list.filter(o => o.d.getMonth() === m));
      for (let r = 0; r < 4; r++) { const h = 84 + Math.max(3, ...all.slice(r * 3, r * 3 + 3).map(l => l.length)) * RH + 22; parts.push({ year: r, h, all, RH }); body += h + 24; }
      body += 44;
    } else {
      g.forEach(m => {
        if (per === 'q') { parts.push({ head: fmt(m.d, { month: 'long' }), h: 92 }); body += 92; }
        for (let i = 0; i < m.l.length; i += 3) {
          const row = m.l.slice(i, i + 3).map(o => { const s = T0.fitFont(o.name, COL - 28, 36, z => F(600, z)); return { o, s, L: T0.wrap(o.name, COL - 28, 2) }; });
          const h = 262 + Math.max(...row.map(x => x.L.length)) * 42 + 24; parts.push({ row, h }); body += h;
        }
      });
      body = body ? body + 60 : 340;
    }
    const H = HH + body + FH, cv = canvas(H), c = cv.getContext('2d'), { rr, line1 } = tools(c);
    c.fillStyle = '#fff8ee'; c.fillRect(0, 0, W, H);
    // header: bunting, confetti and a cake
    c.fillStyle = '#ea5492'; c.fillRect(0, 0, W, HH);
    const conf = ['#ffc845', '#ffffff', '#ffb3d1', '#8fe0dc'];
    for (let i = 0; i < 46; i++) { const x = (i * 263 + 71) % W, y = 104 + (i * 97) % (HH - 130); if (x > 40 && x < 760 && y > 120 && y < 350) continue; c.save(); c.translate(x, y); c.rotate(i * 1.3); c.fillStyle = conf[i % 4]; if (i % 3) c.fillRect(-7, -3.5, 14, 7); else { c.beginPath(); c.arc(0, 0, 5.5, 0, 7); c.fill(); } c.restore(); }
    c.strokeStyle = '#fff'; c.lineWidth = 3; const sag = x => 14 + 38 * Math.sin(Math.PI * ((x % 540) / 540));
    c.beginPath(); for (let x = 0; x <= W; x += 6) c.lineTo(x, sag(x)); c.stroke();
    for (let i = 0; i < 14; i++) { const x = 18 + i * 77.2, y = sag(x + 23); c.fillStyle = ['#ffc845', '#fff', '#1f9e9c', '#f69a55', NAVY][i % 5]; c.beginPath(); c.moveTo(x, y - 1); c.lineTo(x + 46, y - 1); c.lineTo(x + 23, y + 50); c.closePath(); c.fill(); }
    cake(c, W - 190, 352);
    if (logo) { c.fillStyle = '#fff'; c.beginPath(); c.arc(M + 38, 158, 40, 0, 7); c.fill(); c.drawImage(logo, M + 2, 122, 72, 72); }
    c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = '#fff';
    c.fillText(line1(church, 560, 27, z => F(600, z), 18), M + 96, 160);
    c.font = F(600, 104); c.textBaseline = 'alphabetic'; c.fillText('Birthdays', M - 5, 290);
    c.font = F(600, 30); const pw = c.measureText(label).width + 52; c.fillStyle = '#ffc845'; rr(M, 316, pw, 54, 27); c.fill(); c.fillStyle = NAVY; c.textBaseline = 'middle'; c.fillText(label, M + 26, 345);
    // body
    let y = HH + 34, n = 0;
    if (!list.length) { balloon(c, W / 2, y + 100, '#ffc845', 1); c.textAlign = 'center'; c.fillStyle = NAVY; c.font = F(600, 32); c.fillText('No birthdays in ' + label, W / 2, y + 290 - 10); }
    parts.forEach(p => {
      if (p.head) { c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = NAVY; c.font = F(600, 44); c.fillText(p.head, M, y + 36); y += p.h; return; }
      if (p.row) {
        const x0 = M + (3 - p.row.length) * COL / 2; // a short row sits in the middle
        p.row.forEach((r, i) => {
          const x = x0 + COL * (i + .5), col = PARTY[n % PARTY.length], by = y + 96 + (i % 2) * 10; n++;
          balloon(c, x, by, col, i % 2 ? -1 : 1);
          c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = onParty(col); c.font = F(600, 74); c.fillText(r.o.d.getDate(), x, by - 6); c.font = F(600, 25); c.fillText(fmt(r.o.d, { weekday: 'short' }), x, by + 46);
          c.fillStyle = NAVY; c.font = F(600, r.s); r.L.forEach((l, j) => c.fillText(l, x, y + 282 + j * 42));
        });
        y += p.h; return;
      }
      const gap = 22, w = (W - 2 * M - 2 * gap) / 3;
      for (let i = 0; i < 3; i++) {
        const m = p.year * 3 + i, x = M + i * (w + gap), col = PARTY[(m + p.year) % PARTY.length], l = p.all[m];
        c.fillStyle = '#fff'; rr(x, y, w, p.h, 24); c.fill();
        c.save(); rr(x, y, w, p.h, 24); c.clip(); c.fillStyle = col; c.fillRect(x, y, w, 62); c.restore();
        c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = onParty(col); c.font = F(600, 31); c.fillText(MON(m), x + 24, y + 33);
        l.forEach((o, j) => { const ly = y + 62 + 34 + j * p.RH; c.textAlign = 'right'; c.fillStyle = '#c43a76'; c.font = F(600, 26); c.fillText(o.d.getDate(), x + 54, ly); c.textAlign = 'left'; c.fillStyle = NAVY; c.fillText(line1(o.name, w - 86, 26, z => F(500, z), 19), x + 70, ly); });
      }
      y += p.h + 24;
    });
    c.fillStyle = NAVY; c.fillRect(0, H - FH, W, FH); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.font = F(500, 27); c.fillText('The Lord bless you and keep you. Numbers 6:24', W / 2, H - FH / 2);
    return cv;
  }

  /* ---------- wedding anniversaries ---------- */
  const TEAL = '#0d5560', GOLD = '#a67c2d', TINT = '#f3f8f7';
  function rings(c, x, y, r) {
    const ring = (cx, a0, a1) => { c.lineWidth = r * .17; c.strokeStyle = GOLD; c.beginPath(); c.arc(cx, y, r, a0, a1); c.stroke(); c.lineWidth = r * .045; c.strokeStyle = '#ecd9a6'; c.beginPath(); c.arc(cx, y, r + r * .02, a0, a1); c.stroke(); };
    const d = r * .62; c.lineCap = 'butt'; ring(x - d, 0, 7); ring(x + d, 0, 7);
    ring(x - d, -1.25, -.45); // the left ring passes over at the top, so the two are linked
    c.save(); c.translate(x - d, y - r * 1.13); c.fillStyle = '#7cc4c6'; c.strokeStyle = GOLD; c.lineWidth = 2; const s = r * .3; c.beginPath(); c.moveTo(-s * .6, -s); c.lineTo(s * .6, -s); c.lineTo(s, -s * .4); c.lineTo(0, s * .55); c.lineTo(-s, -s * .4); c.closePath(); c.fill(); c.stroke(); c.beginPath(); c.moveTo(-s, -s * .4); c.lineTo(s, -s * .4); c.stroke(); c.restore();
  }
  function sprig(c, x, y, dir, len, col) { // a leafy branch growing sideways
    c.save(); c.translate(x, y); c.scale(dir, 1); c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 3; c.lineCap = 'round';
    const at = t => [len * t, -Math.sin(t * Math.PI * .8) * len * .14]; c.beginPath(); for (let t = 0; t <= 1; t += .05) c.lineTo(...at(t)); c.stroke();
    const leaf = (px, py, a, l) => { c.save(); c.translate(px, py); c.rotate(a); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(l * .5, -l * .34, l, 0); c.quadraticCurveTo(l * .5, l * .34, 0, 0); c.fill(); c.restore(); };
    for (let i = 1; i <= 6; i++) { const t = i / 7, [px, py] = at(t), l = len * (.21 - t * .06); leaf(px, py, -.85, l); leaf(px, py, .75, l); } leaf(...at(1), .1, len * .15); c.restore();
  }
  async function anniversaries({ list, per, label, church, logo }) {
    const S = (w, s) => w + ' ' + s + 'px Fraunces, Georgia, serif', I = (w, s) => w + ' ' + s + 'px Figtree, system-ui, sans-serif', M = 110, HH = 560, FH = 190, TW = W - 2 * M - 40;
    await ready([S(400, 40), S(600, 40), I(500, 30), I(600, 30)]);
    const m0 = canvas(10).getContext('2d'), T0 = tools(m0), g = months(list), parts = []; let body = 0;
    if (per === 'y') {
      const cols = [[], []], hs = [0, 0], hOf = m => 74 + m.l.reduce((s, o) => s + 58 + (o.note ? 32 : 0), 0) + 34, tot = g.reduce((s, m) => s + hOf(m), 0);
      g.forEach(m => { const i = hs[0] + hOf(m) / 2 <= tot / 2 && !cols[1].length ? 0 : 1; cols[i].push(m); hs[i] += hOf(m); }); // reads down, then across
      parts.push({ cols }); body = Math.max(...hs) + 10;
    } else {
      g.forEach(m => m.l.forEach((o, i) => { const s = T0.fitFont(o.name, TW, 66, z => S(600, z)), L = T0.wrap(o.name, TW, 2), h = 74 + L.length * 74 + (o.note ? 42 : 0) + 66; parts.push({ o, s, L, h }); body += h; }));
    }
    if (!list.length) body = 150;
    const H = Math.max(1350, HH + body + FH), cv = canvas(H), c = cv.getContext('2d'), { rr, line1 } = tools(c);
    // the card: teal edge, gold double line
    c.fillStyle = TEAL; c.fillRect(0, 0, W, H); c.fillStyle = TINT; rr(34, 34, W - 68, H - 68, 10); c.fill();
    c.strokeStyle = GOLD; c.lineWidth = 4; rr(54, 54, W - 108, H - 108, 4); c.stroke(); c.lineWidth = 1.5; rr(66, 66, W - 132, H - 132, 2); c.stroke();
    rings(c, W / 2, 218, 66); sprig(c, W / 2 - 150, 238, -1, 210, '#6fa39c'); sprig(c, W / 2 + 150, 238, 1, 210, '#6fa39c');
    c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = TEAL; c.font = S(400, 72); c.fillText('Wedding Anniversaries', W / 2, 396);
    c.fillStyle = GOLD; c.font = I(600, 34); c.fillText(label, W / 2, 456);
    // when the list is short it sits in the middle of the card
    let y = HH + Math.max(0, (H - HH - FH - body) / 2) - 20;
    if (!list.length) { c.fillStyle = TEAL; c.font = S(400, 38); c.fillText('No wedding anniversaries in ' + label, W / 2, y + 80); }
    parts.forEach((p, i) => {
      if (p.cols) {
        const w = (W - 2 * M - 60) / 2;
        p.cols.forEach((ms, ci) => { let yy = y; const x = M + ci * (w + 60); ms.forEach(m => {
          c.textAlign = 'left'; c.fillStyle = GOLD; c.font = S(600, 34); c.fillText(MON(m.d.getMonth()), x, yy + 36); c.fillStyle = '#d9c48e'; c.fillRect(x, yy + 52, w, 2); yy += 74;
          m.l.forEach(o => { c.fillStyle = TEAL; c.textAlign = 'right'; c.font = I(600, 30); c.fillText(o.d.getDate(), x + 40, yy + 32); c.textAlign = 'left'; c.fillText(line1(o.name, w - 62, 36, z => S(600, z), 22), x + 60, yy + 33); yy += 58; if (o.note) { c.fillStyle = '#4d6f74'; c.fillText(line1(o.note, w - 62, 23, z => I(500, z), 18), x + 60, yy + 6); yy += 32; } }); yy += 34; }); });
        return;
      }
      c.textAlign = 'center'; c.fillStyle = GOLD; c.font = I(600, 31); c.fillText(fmt(p.o.d, { weekday: 'long', month: 'long', day: 'numeric' }), W / 2, y + 40);
      c.fillStyle = TEAL; c.font = S(600, p.s); p.L.forEach((l, j) => c.fillText(l, W / 2, y + 114 + j * 74));
      if (p.o.note) { c.fillStyle = '#4d6f74'; c.fillText(line1(p.o.note, TW, 28, z => I(500, z), 20), W / 2, y + 114 + p.L.length * 74 - 26); }
      y += p.h;
      if (i < parts.length - 1) { const q = y - 34; c.fillStyle = '#d9c48e'; c.fillRect(W / 2 - 110, q, 84, 2); c.fillRect(W / 2 + 26, q, 84, 2); c.save(); c.translate(W / 2, q + 1); c.rotate(Math.PI / 4); c.fillStyle = GOLD; c.fillRect(-7, -7, 14, 14); c.restore(); }
    });
    c.textAlign = 'center'; c.fillStyle = TEAL; c.font = S(400, 34); c.fillText('Love never fails. 1 Corinthians 13:8', W / 2, H - 146);
    c.fillStyle = '#4d6f74'; c.fillText(line1(church, TW, 25, z => I(500, z), 18), W / 2, H - 100);
    return cv;
  }
  return { draw: o => o.kind === 'bday' ? birthdays(o) : anniversaries(o) };
})();
