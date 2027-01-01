// The backgrounds of the line-up pictures (Schedules, preview): ten ready-made looks, drawn here so they stay sharp in any size.
// Each has its colors for the words and cards, and paint(c, W, H, R): R() is a random number that is the same every time.
const BACKS = (() => {
  const TAU = Math.PI * 2;
  const DARK = { ink: '#fff', soft: '#e9e4de', mute: '#93a0b8', acc: '#f8b380', dot: '#f89a54', open: '#ff8f7a', card: 'rgba(255,255,255,.055)', edge: 'rgba(255,255,255,.09)', rule: 'rgba(255,255,255,.12)', pill: 'rgba(255,255,255,.28)', w1: '#f8b380', w2: '#e8693a', on: '#0b1426', on2: 'rgba(11,20,38,.75)' };
  const LIGHT = { ink: '#14203a', soft: '#33405a', mute: '#55617a', acc: '#a8400f', dot: '#e8693a', open: '#b3261e', card: 'rgba(255,255,255,.78)', edge: 'rgba(20,32,58,.1)', rule: 'rgba(20,32,58,.16)', pill: 'rgba(20,32,58,.34)', w1: '#f8b380', w2: '#f08a4e', on: '#0b1426', on2: 'rgba(11,20,38,.8)' };
  const fill = (c, W, H, stops, x2) => { const g = c.createLinearGradient(0, 0, x2 || 0, H); stops.forEach(([p, k]) => g.addColorStop(p, k)); c.fillStyle = g; c.fillRect(0, 0, W, H); };
  const glow = (c, W, H, x, y, r, stops) => { const g = c.createRadialGradient(x, y, 0, x, y, r); stops.forEach(([p, k]) => g.addColorStop(p, k)); c.fillStyle = g; c.fillRect(0, 0, W, H); };
  const disc = (c, x, y, r, k) => { c.fillStyle = k; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
  // a soft line of hills or water from edge to edge, filled down to the bottom
  const ridge = (c, W, H, y, amp, len, off, k, sharp) => {
    c.fillStyle = k; c.beginPath(); c.moveTo(0, H);
    for (let x = 0; x <= W + 6; x += 6) { const a = x / len + off, v = sharp ? Math.abs((a % 2 + 2) % 2 - 1) * 1.5 - .75 + Math.sin(a * 5.3) * .13 + Math.sin(a * 11.7) * .06 : Math.sin(a) * .6 + Math.sin(a * 2.3 + off) * .4; c.lineTo(x, y + v * amp); }
    c.lineTo(W, H); c.closePath(); c.fill();
  };
  const rays = (c, W, x, y, k, n) => { c.fillStyle = k; for (let i = 0; i < n; i++) { const a = Math.PI * (.5 + (i + .5) / n), b = a + Math.PI / n * .4; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 3000 * Math.cos(a), y + 3000 * Math.sin(a)); c.lineTo(x + 3000 * Math.cos(b), y + 3000 * Math.sin(b)); c.closePath(); c.fill(); } };
  // a branch with leaves on both sides
  const branch = (c, x, y, len, turn, n, k, stem) => {
    c.save(); c.translate(x, y); c.rotate(turn); c.strokeStyle = stem; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(len * .5, -len * .1, len, 0); c.stroke();
    for (let i = 1; i <= n; i++) for (const s of [-1, 1]) {
      const t = i / (n + .4), px = len * t, py = -len * .2 * t * (1 - t), l = len * .3 * (1 - t * .55); c.save(); c.translate(px, py); c.rotate(s * (.95 - t * .35)); c.fillStyle = k[(i + (s > 0 ? 1 : 0)) % k.length];
      c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(l * .45, -l * .26, l, 0); c.quadraticCurveTo(l * .45, l * .26, 0, 0); c.fill(); c.restore();
    }
    c.restore();
  };
  const cloud = (c, x, y, s, k) => { [[-1.5, .12, .55], [-.8, -.25, .8], [.1, -.5, 1], [1, -.18, .78], [1.65, .14, .5]].forEach(([a, b, r]) => { const X = x + a * s, Y = y + b * s, q = r * s, g = c.createRadialGradient(X, Y, 0, X, Y, q); g.addColorStop(0, k + '.95)'); g.addColorStop(.6, k + '.7)'); g.addColorStop(1, k + '0)'); c.fillStyle = g; c.beginPath(); c.arc(X, Y, q, 0, TAU); c.fill(); }); };
  const deep = { card: 'rgba(6,12,26,.46)', edge: 'rgba(255,255,255,.13)', mute: '#b9c3d6' };
  const L = [
    { id: 'light', name: 'Lighthouse', paint(c, W, H) {
      fill(c, W, H, [[0, '#101c36'], [1, '#070d1a']]); rays(c, W, W - 70, 60, 'rgba(248,179,128,.05)', 10);
      glow(c, W, H, W - 70, 60, 420, [[0, 'rgba(248,154,84,.42)'], [.5, 'rgba(232,105,58,.12)'], [1, 'rgba(232,105,58,0)']]);
      glow(c, W, H, 40, H, 500, [[0, 'rgba(90,120,200,.16)'], [1, 'rgba(90,120,200,0)']]);
    } },
    { id: 'sunrise', name: 'Sunrise', ...deep, card: 'rgba(30,10,32,.64)', mute: '#f0d9df', acc: '#ffd0a0', dot: '#ffb56b', open: '#ffb3a3', paint(c, W, H) {
      fill(c, W, H, [[0, '#2a1845'], [.38, '#6a2a5c'], [.66, '#c2504f'], [.84, '#f09a5a'], [1, '#f7c07c']]);
      const y = H * .83; glow(c, W, H, W * .72, y, H * .5, [[0, 'rgba(255,226,170,.75)'], [.35, 'rgba(255,180,110,.28)'], [1, 'rgba(255,170,100,0)']]);
      c.fillStyle = 'rgba(255,214,150,.09)'; for (let i = 0; i < 11; i++) { const a = -Math.PI * (i + .3) / 11, b = a - .12; c.beginPath(); c.moveTo(W * .72, y); c.lineTo(W * .72 + 3000 * Math.cos(a), y + 3000 * Math.sin(a)); c.lineTo(W * .72 + 3000 * Math.cos(b), y + 3000 * Math.sin(b)); c.closePath(); c.fill(); }
      ridge(c, W, H, H * .86, 16, 120, .4, '#7a3352'); ridge(c, W, H, H * .885, 15, 90, 2.2, '#4a2145'); ridge(c, W, H, H * .92, 12, 140, 4.1, '#2a1537');
    } },
    { id: 'sea', name: 'Still waters', ...deep, card: 'rgba(2,28,38,.44)', mute: '#a9d0d3', acc: '#c2f5ec', dot: '#5fd6c4', w1: '#a5efe2', w2: '#48b9ae', on: '#04222b', on2: 'rgba(4,34,43,.85)', paint(c, W, H) {
      fill(c, W, H, [[0, '#0e5566'], [.5, '#0a3c4e'], [1, '#062430']]); glow(c, W, H, W * .85, -20, 460, [[0, 'rgba(160,240,225,.34)'], [1, 'rgba(160,240,225,0)']]);
      for (let i = 0; i < 7; i++) ridge(c, W, H, H * (.5 + i * .078), 17 - i, 105 + i * 17, i * 1.7, 'rgba(' + (i % 2 ? '90,205,200' : '20,120,135') + ',' + (.07 + i * .012) + ')');
    } },
    { id: 'night', name: 'Starry night', ...deep, card: 'rgba(12,12,40,.44)', mute: '#b7b8dc', acc: '#d9ccff', dot: '#b9a6ff', w1: '#e0d6ff', w2: '#a58ff0', on: '#15103a', on2: 'rgba(21,16,58,.85)', paint(c, W, H, R, side) {
      fill(c, W, H, [[0, '#0b0d2b'], [.55, '#201c55'], [1, '#41306f']]); glow(c, W, H, W * .3, H * .42, H * .6, [[0, 'rgba(140,110,230,.24)'], [1, 'rgba(140,110,230,0)']]);
      const n = Math.round(W * H / 3000); for (let i = 0; i < n; i++) { const x = R() * W, y = R() * H * .9, r = .5 + R() * R() * 1.5; disc(c, x, y, r, 'rgba(255,255,255,' + (.25 + R() * .6) + ')'); }
      const X = W - 56 - (side || 0), Y = 41; /* in the corner, above a long title; beside the logo when there is one */ glow(c, W, H, X, Y, 130, [[0, 'rgba(255,246,214,.32)'], [1, 'rgba(255,246,214,0)']]); const a = Math.atan2(-11, 13); c.fillStyle = '#fff4d2'; c.beginPath(); c.arc(X, Y, 20, a + 1.128, a - 1.128 + TAU); c.arc(X + 9.6, Y - 8.1, 18.5, a - 1.791, a + 1.791 - TAU, true); c.closePath(); c.fill();
      ridge(c, W, H, H * .925, 15, 110, 1.2, '#1a1544'); ridge(c, W, H, H * .955, 10, 80, 3, '#0f0d30');
    } },
    { id: 'hills', name: 'Mountains', ...deep, card: 'rgba(12,26,38,.52)', mute: '#c0ced8', acc: '#ffd9a8', dot: '#f5b26c', paint(c, W, H) {
      fill(c, W, H, [[0, '#31556d'], [.45, '#5f8496'], [.8, '#8fa9b0'], [1, '#a9bcbf']]); fill(c, W, H, [[0, 'rgba(14,34,48,.62)'], [.4, 'rgba(14,34,48,.1)'], [1, 'rgba(14,34,48,0)']]);
      ridge(c, W, H, H * .3, 58, 150, .35, '#4d7387', 1); ridge(c, W, H, H * .47, 62, 118, 1.5, '#38596d', 1); ridge(c, W, H, H * .65, 52, 135, .8, '#274354', 1); ridge(c, W, H, H * .83, 40, 100, 1.9, '#172d3b', 1);
    } },
    { id: 'olive', name: 'Olive branch', ...deep, card: 'rgba(8,28,20,.42)', mute: '#b3cbb9', acc: '#e6d9a0', dot: '#cfc073', w1: '#eee3b0', w2: '#c3b25f', on: '#14261b', on2: 'rgba(20,38,27,.88)', paint(c, W, H) {
      fill(c, W, H, [[0, '#1f4a37'], [1, '#0d271c']], W * .4); glow(c, W, H, W * .8, 0, 480, [[0, 'rgba(214,214,140,.24)'], [1, 'rgba(214,214,140,0)']]);
      const k = ['rgba(150,184,130,.5)', 'rgba(112,154,108,.5)', 'rgba(186,206,150,.42)'], s = 'rgba(170,190,140,.55)';
      branch(c, W + 14, 24, 235, Math.PI * .82, 7, k, s); branch(c, W + 10, 175, 175, Math.PI * .93, 6, k, s); const f = ['rgba(130,170,120,.13)', 'rgba(110,150,106,.13)'], t = 'rgba(150,180,130,.16)'; branch(c, -12, H - 6, 270, -.5, 7, f, t); branch(c, 40, H + 14, 220, -1.15, 6, f, t);
    } },
    { id: 'glass', name: 'Stained glass', ...deep, card: 'rgba(9,10,28,.68)', edge: 'rgba(255,255,255,.2)', mute: '#c3c6da', acc: '#ffd58a', dot: '#ffb84d', paint(c, W, H, R) {
      const S = 86, nx = Math.ceil(W / S) + 1, ny = Math.ceil(H / S) + 1, P = [], K = ['#7a1f3d', '#b5472f', '#c98a2b', '#1f5b8f', '#23406f', '#2f6f62', '#5b2d74', '#8c2b4e', '#1b7a8c'];
      for (let j = 0; j <= ny; j++) { P[j] = []; for (let i = 0; i <= nx; i++) P[j][i] = [(i - .5 + (R() - .5) * .62) * S, (j - .5 + (R() - .5) * .62) * S]; }
      c.lineJoin = 'round'; c.lineWidth = 3; c.strokeStyle = '#0b0b18'; const tri = (a, b, d) => { c.fillStyle = K[Math.floor(R() * K.length)]; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.lineTo(...d); c.closePath(); c.fill(); c.stroke(); };
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = P[j][i], b = P[j][i + 1], d = P[j + 1][i], e = P[j + 1][i + 1]; if (R() > .5) { tri(a, b, d); tri(b, d, e); } else { tri(a, b, e); tri(a, d, e); } }
      glow(c, W, H, W - 60, 40, 380, [[0, 'rgba(255,226,160,.3)'], [1, 'rgba(255,226,160,0)']]);
      glow(c, W, H, 0, 60, Math.min(W, 640), [[0, 'rgba(9,10,28,.8)'], [.72, 'rgba(9,10,28,.66)'], [1, 'rgba(9,10,28,.1)']]); const g = c.createLinearGradient(0, H - 150, 0, H); g.addColorStop(0, 'rgba(9,10,28,0)'); g.addColorStop(.4, 'rgba(9,10,28,.8)'); g.addColorStop(1, 'rgba(9,10,28,.86)'); c.fillStyle = g; c.fillRect(0, H - 150, W, 150);
    } },
    { id: 'stage', name: 'Stage lights', ...deep, card: 'rgba(10,8,22,.5)', mute: '#bdb6d4', acc: '#ffa9d0', dot: '#ff6fae', w1: '#ffb3d5', w2: '#f0609f', on: '#2a0a1d', on2: 'rgba(42,10,29,.9)', paint(c, W, H, R) {
      fill(c, W, H, [[0, '#17102e'], [.6, '#120c24'], [1, '#0a0716']]); const K = ['255,90,160', '110,110,255', '70,190,255', '190,90,255', '255,130,110'], n = Math.max(5, Math.round(W / 125));
      c.globalCompositeOperation = 'lighter'; for (let i = 0; i < n; i++) { const x = W * (i + .5) / n, t = (i % 2 ? 1 : -1) * W * .13 * 540 / Math.max(540, W), k = K[i % 5], g = c.createLinearGradient(0, 0, 0, H * .95); g.addColorStop(0, 'rgba(' + k + ',.42)'); g.addColorStop(.35, 'rgba(' + k + ',.15)'); g.addColorStop(1, 'rgba(' + k + ',0)'); c.fillStyle = g; c.beginPath(); c.moveTo(x - 5, -4); c.lineTo(x + 5, -4); c.lineTo(x + t + 95, H); c.lineTo(x + t - 95, H); c.closePath(); c.fill(); glow(c, W, H, x, 0, 34, [[0, 'rgba(' + k + ',.9)'], [1, 'rgba(' + k + ',0)']]); }
      for (let i = 0; i < W / 14; i++) disc(c, R() * W, H * (.25 + R() * .75), 2 + R() * 9, 'rgba(' + K[Math.floor(R() * 5)] + ',' + (.04 + R() * .07) + ')'); c.globalCompositeOperation = 'source-over';
    } },
    { id: 'sky', name: 'Morning sky', ...LIGHT, acc: '#12436b', dot: '#2f86c5', w1: '#bfe0f7', w2: '#7fbce6', paint(c, W, H) {
      fill(c, W, H, [[0, '#8cc4ea'], [.5, '#c3e0f3'], [1, '#f3f8fb']]); glow(c, W, H, W - 60, 40, 330, [[0, 'rgba(255,250,225,.95)'], [.3, 'rgba(255,246,210,.45)'], [1, 'rgba(255,246,210,0)']]);
      const k = 'rgba(255,255,255,'; for (let x = 0; x < W + 200; x += 430) { cloud(c, x + 330, 165, 60, k); cloud(c, x + 40, H * .47, 66, k); cloud(c, x + 420, H * .72, 74, k); cloud(c, x + 110, H - 24, 84, k); }
    } },
    { id: 'paper', name: 'Plain light', ...LIGHT, card: '#fff', paint(c, W, H) {
      c.fillStyle = '#f7f8fa'; c.fillRect(0, 0, W, H); c.save(); c.globalAlpha = 1; rays(c, W, W - 40, 30, 'rgba(240,138,78,.075)', 12); c.restore(); glow(c, W, H, W - 40, 30, 330, [[0, 'rgba(248,170,110,.55)'], [.5, 'rgba(248,179,128,.16)'], [1, 'rgba(248,179,128,0)']]);
    } },
  ].map(b => ({ ...DARK, ...b }));
  const KEY = 'bhbc-lineup-back'; // the prayer meeting picture keeps a choice of its own
  const now = key => L.find(b => b.id === load(key || KEY)) || L[0];
  const paint = (b, c, W, H, side) => { let s = 7; c.save(); b.paint(c, W, H, () => (s = s * 16807 % 2147483647) / 2147483647, side); c.restore(); };
  // the row of small pictures to pick from
  function picker(el, done, key) { // key: for a picture on its side
    const mark = () => el.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.b === now(key).id)));
    if (!el.children.length) {
      L.forEach(b => { const x = document.createElement('button'), cv = document.createElement('canvas'); x.type = 'button'; x.dataset.b = b.id; const c = cv.getContext('2d');
        if (key) { cv.width = 192; cv.height = 136; c.scale(192 / 877, 192 / 877); paint(b, c, 877, 620, 130); c.fillStyle = b.ink; c.fillRect(42, 60, 400, 42); [0, 1, 2].forEach(i => { const y = 180 + i * 125; c.fillStyle = b.w2; c.fillRect(42, y, 170, 95); c.fillStyle = b.card; c.fillRect(232, y, 600, 95); c.fillStyle = b.ink; c.fillRect(290, y + 36, 180, 24); c.fillRect(560, y + 36, 180, 24); }); x.append(cv, b.name); el.append(x); return; }
        cv.width = 144; cv.height = 180; c.scale(144 / 540, 144 / 540); paint(b, c, 540, 675); c.fillStyle = b.card; c.fillRect(42, 215, 456, 330); c.fillStyle = b.ink; c.fillRect(42, 90, 300, 42); [0, 1, 2].forEach(i => { c.fillRect(74, 265 + i * 90, 150, 24); c.fillRect(290, 265 + i * 90, 150, 24); }); x.append(cv, b.name); el.append(x); });
      el.onclick = e => { const x = e.target.closest('button'); if (!x) return; store(key || KEY, x.dataset.b); mark(); done(); };
    }
    mark(); const on = el.querySelector('[aria-pressed=true]'); requestAnimationFrame(() => { el.scrollLeft = on.offsetLeft - el.offsetLeft - (el.clientWidth - on.offsetWidth) / 2; });
  }
  return { now, paint, picker, all: L };
})();
