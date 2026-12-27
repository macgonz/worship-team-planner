/* Surveys: people with "Survey" in the Access tab's Extra tabs column (and the Super User) make them.
   Everyone who logs in sees an open survey on the Me tab until they answer it or it closes.
   The tools follow Google Forms: 12 question types, titles, pictures, videos, sections with "go to",
   response checks, shuffling, file uploads (saved in Drive), and settings for answering.
   Data: "Survey Setup" (one row per survey) and "Surveys" (one row per answer). */
'use strict';
(function () {
  if (!(window.BHBC && BHBC.online)) return;
  const SKEY = 'bhbc-surv';
  const me = () => (BHBC.me && BHBC.me.name) || '';
  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  const dOf = k => { const [y, m, d] = String(k).split('-').map(Number); return new Date(y, m - 1, d); };
  const isoOf = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  const closesTxt = k => k ? 'Closes ' + fmt(dOf(k), { month: 'short', day: 'numeric', year: 'numeric' }) : '';
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };

  /* ---------- question types ---------- */
  const P = { // line icons (24 × 24)
    text: 'M4 9h16M4 15h10', long: 'M4 6h16M4 10h16M4 14h16M4 18h10',
    one: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z', many: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8 12l3 3 5-6',
    drop: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 11l4 4 4-4', file: 'M12 16V4M7 9l5-5 5 5M4 20h16',
    scale: 'M3 12h18M6 9v6M12 9v6M18 9v6', stars: 'm12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z',
    grid1: 'M3 4h18v16H3zM3 10h18M3 15h18M9 4v16', gridm: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM3 12h18M12 4v16',
    date: 'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM16 2v4M8 2v4M3 10h18', time: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
    yesno: 'M20 6 9 17l-5-5', title: 'M4 7V4h16v3M9 20h6M12 4v16', image: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM9 7a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM21 15l-5-5L5 21',
    video: 'M4 5h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM17 10l5-3v10l-5-3', section: 'M4 3h16a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM4 14h16a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1z',
    add: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8v8M8 12h8', imp: 'M12 3v12M7 10l5 5 5-5M4 21h16',
    copy: 'M10 8h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2zM4 16V5a2 2 0 0 1 2-2h11', del: 'M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15',
    more: 'M12 4.5v.01M12 12v.01M12 19.5v.01', chev: 'm6 9 6 6 6-6', up: 'm6 15 6-6 6 6', down: 'm6 9 6 6 6-6', x: 'M18 6 6 18M6 6l12 12', check: 'M20 6 9 17l-5-5',
    eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'
  };
  const ic = (k, cls) => `<svg class="svi${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[k]}"/></svg>`;
  const TYPES = [['text', 'Short answer'], ['long', 'Paragraph'], 0, ['one', 'Multiple choice'], ['many', 'Checkboxes'], ['drop', 'Dropdown'], 0,
    ['file', 'File upload'], 0, ['scale', 'Linear scale'], ['stars', 'Rating'], ['grid1', 'Multiple choice grid'], ['gridm', 'Checkbox grid'], 0,
    ['date', 'Date'], ['time', 'Time'], 0, ['yesno', 'Yes / No']];
  const TNAME = Object.fromEntries(TYPES.filter(Boolean).concat([['rating', 'Rating 1–5']]));
  const BLOCKS = ['title', 'image', 'video', 'section'];
  const isQ = t => BLOCKS.indexOf(t) < 0;
  const hasOpts = t => t === 'one' || t === 'many' || t === 'drop';
  const isGrid = t => t === 'grid1' || t === 'gridm';
  const CHOICE = ['one', 'many', 'drop', 'scale', 'stars', 'grid1', 'gridm', 'yesno', 'rating'];
  const KINDS = [['image', 'Images'], ['pdf', 'PDF'], ['doc', 'Documents'], ['sheet', 'Spreadsheets'], ['slide', 'Presentations'], ['audio', 'Audio'], ['video', 'Video']];
  const ACCEPT = { image: 'image/*', pdf: '.pdf,application/pdf', doc: '.doc,.docx,.odt,.txt,.rtf', sheet: '.xls,.xlsx,.ods,.csv', slide: '.ppt,.pptx,.odp', audio: 'audio/*', video: 'video/*' };
  const KIND_RE = { image: /^image\//, pdf: /^application\/pdf$/, doc: /(msword|wordprocessing|opendocument\.text|text\/plain|rtf)/, sheet: /(excel|spreadsheet|csv)/, slide: /(powerpoint|presentation)/, audio: /^audio\//, video: /^video\// };
  const FILE_MAX = 10 * 1024 * 1024;
  const ytId = u => { const m = String(u || '').trim().match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/) || String(u || '').trim().match(/^([\w-]{11})$/); return m ? m[1] : ''; };
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

  let sv = { todo: [], done: [], edit: false, all: [] };
  const c0 = load(SKEY);
  let seen = new Set();
  if (c0 && c0.me === me() && c0.sv) { sv = Object.assign({ done: [] }, c0.sv); seen = new Set(c0.seen || []); }
  let busyNow = 0; // ignore incoming data while one of our own saves is on the way
  const keep = () => store(SKEY, { me: me(), sv, seen: [...seen] });

  document.addEventListener('bhbcdata', e => {
    const d = e.detail || {};
    if (!d.surveys || busyNow) return;
    sv = Object.assign({ todo: [], done: [], edit: false, all: [] }, d.surveys);
    keep(); renderMe(); render();
  });
  const refresh = () => { if (typeof window.pull === 'function') window.pull(); };

  /* ---------- Notifications: surveys to answer, and ones you answered ---------- */
  function renderMe() {
    if (!me()) { BHBC_NOTE.set('surv', []); return; }
    const end = Date.now(); // a survey has no date of its own: those to answer stand on top
    BHBC_NOTE.set('surv', sv.todo.map((s, i) => ({ id: 's.' + s.id, at: end - i, fresh: !s.seen && !seen.has('s.' + s.id), act: 'Answer', t: 'New survey', s: [s.title, closesTxt(s.closes)], go: () => { markSeen('s.' + s.id); openAnswer(s); } }))
      .concat((sv.done || []).map((s, i) => { const t = s.set || {}, btns = [];
        if (t.edit) btns.push(['Change answer', () => openAnswer(s, { change: true })]);
        if (t.summary) btns.push(['See results', () => openResults(Object.assign({}, s, { resp: s.sum || [] }), true)]);
        if (t.multi) btns.push(['Answer again', () => openAnswer(s, { again: true })]);
        return { id: 'd.' + s.id, at: end - 100 - i, fresh: false, t: 'You answered', s: [s.title, closesTxt(s.closes) || 'Open'], btns, go: btns[0] ? btns[0][1] : () => {} }; })), readIds);
  }
  const readIds = ids => { ids.forEach(id => seen.add(id)); keep(); renderMe(); };
  function markSeen(id) { if (seen.has(id) || !BHBC.online || !me()) return; readIds([id]); BHBC.call('save', { ops: [{ t: 'annseen', ids: [id] }] }).catch(() => {}); }

  /* ---------- answering ---------- */
  let A = null;
  const answerQs = s => s.qs.filter(q => isQ(q.type));
  function pagesOf(s) {
    const pages = [{ sec: null, items: [] }];
    s.qs.forEach(q => { if (q.type === 'section') pages.push({ sec: q, items: [] }); else pages[pages.length - 1].items.push(q); });
    if (s.set && s.set.shuffle) pages.forEach(p => { // questions change places; titles, pictures and videos stay put
      const spots = [], qs = []; p.items.forEach((q, i) => { if (isQ(q.type)) { spots.push(i); qs.push(q); } });
      shuffle(qs).forEach((q, k) => { p.items[spots[k]] = q; });
    });
    return pages.filter((p, i) => i > 0 || p.items.length || pages.length === 1);
  }
  const chip = (type, name, v, label, extra) => `<label class="chip svc"><input type="${type}" name="${name}" value="${esc(v)}"${extra || ''}> ${esc(label)}</label>`;
  function field(q) {
    const n = 'sva-' + q.id, req = q.req ? ' <span class="svreq" aria-label="required">*</span>' : '';
    const desc = q.desc ? `<p class="svqdesc">${esc(q.desc)}</p>` : '';
    const err = '<p class="svferr" hidden></p>';
    if (q.type === 'title') return `<div class="svblk"><h3>${esc(q.q)}</h3>${desc}</div>`;
    if (q.type === 'image') return `<figure class="svpic"><img src="${esc(q.url)}" alt="${esc(q.q || 'Picture')}" loading="lazy">${q.q ? `<figcaption>${esc(q.q)}</figcaption>` : ''}</figure>`;
    if (q.type === 'video') return `<div class="svvid">${q.q ? `<p class="svvt">${esc(q.q)}</p>` : ''}<div class="svvf"><iframe src="https://www.youtube-nocookie.com/embed/${esc(q.yt)}" title="${esc(q.q || 'Video')}" loading="lazy" allow="encrypted-media; picture-in-picture" allowfullscreen></iframe></div></div>`;
    const set = (body, cls) => `<fieldset class="svf${cls ? ' ' + cls : ''}" data-q="${esc(q.id)}"><legend>${esc(q.q)}${req}</legend>${desc}${body}${err}</fieldset>`;
    let opts = (q.opts || []).slice(); if (q.shuffle) opts = shuffle(opts);
    if (q.type === 'one' || q.type === 'many') {
      const t = q.type === 'one' ? 'radio' : 'checkbox';
      return set('<div class="svchoices">' + opts.map(o => chip(t, n, o, o)).join('') +
        (q.other ? `<label class="chip svc svoth"><input type="${t}" name="${n}" value="__other"> Other: <input class="svothx" aria-label="Other answer for ${esc(q.q)}" maxlength="300"></label>` : '') + '</div>');
    }
    if (q.type === 'drop') return set(`<select id="${n}" aria-label="${esc(q.q)}"><option value="">Choose</option>${opts.map(o => `<option>${esc(o)}</option>`).join('')}</select>`);
    if (q.type === 'yesno') return set('<div class="svchoices">' + chip('radio', n, 'Yes', 'Yes') + chip('radio', n, 'No', 'No') + '</div>');
    if (q.type === 'scale' || q.type === 'rating') {
      const lo = q.type === 'rating' ? 1 : q.min, hi = q.type === 'rating' ? 5 : q.max, vals = []; for (let v = lo; v <= hi; v++) vals.push(String(v));
      const ends = q.type === 'rating' ? ['Low', 'High'] : [q.lo, q.hi];
      return set(`<div class="svscale">${ends[0] ? `<span class="svend">${esc(ends[0])}</span>` : ''}<div class="svchoices svrate">${vals.map(v => chip('radio', n, v, v)).join('')}</div>${ends[1] ? `<span class="svend">${esc(ends[1])}</span>` : ''}</div>`);
    }
    if (q.type === 'stars') {
      let h = '<div class="svstars">'; for (let v = 1; v <= q.max; v++) h += `<label class="svstl"><input type="radio" name="${n}" value="${v}" aria-label="${plural(v, 'star')}">${ic('stars')}</label>`;
      return set(h + '</div>');
    }
    if (isGrid(q.type)) {
      const t = q.type === 'grid1' ? 'radio' : 'checkbox';
      return set(`<div class="svgridw"><table class="svgrid"><thead><tr><th></th>${q.cols.map(c => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>` +
        q.rows.map((r, i) => `<tr data-row="${esc(r)}"><th scope="row">${esc(r)}</th>${q.cols.map(c => `<td><input type="${t}" name="${n}-${i}" value="${esc(c)}" aria-label="${esc(r)}: ${esc(c)}"></td>`).join('')}</tr>`).join('') + '</tbody></table></div>');
    }
    if (q.type === 'date') return set(`<input type="date" id="${n}" aria-label="${esc(q.q)}">`);
    if (q.type === 'time') return set(`<input type="time" id="${n}" aria-label="${esc(q.q)}">`);
    if (q.type === 'file') {
      const acc = (q.kinds || []).map(k => ACCEPT[k]).join(',');
      const what = q.kinds && q.kinds.length ? KINDS.filter(k => q.kinds.includes(k[0])).map(k => k[1].toLowerCase()).join(', ') : 'any file';
      return set(`<ul class="svflist"></ul><label class="svup">${ic('file')}<span>Add file</span><input type="file" class="vh" ${acc ? `accept="${acc}"` : ''}${q.maxn > 1 ? ' multiple' : ''}></label>` +
        `<p class="hint">${esc(what)} · up to ${plural(q.maxn || 1, 'file')}, 10 MB each</p>`);
    }
    if (q.type === 'long') return set(`<textarea id="${n}" rows="4" maxlength="2000" aria-label="${esc(q.q)}"></textarea>`);
    return set(`<input id="${n}" autocomplete="off" maxlength="2000" aria-label="${esc(q.q)}">`);
  }
  // answers already sent (they come back keyed by question text) into the form's own shape
  function fromSent(s, a) {
    const out = {};
    answerQs(s).forEach(q => {
      if (isGrid(q.type)) { const g = {}; q.rows.forEach(r => { const v = a[q.q + ' [' + r + ']']; if (v) g[r] = q.type === 'gridm' ? String(v).split(', ') : String(v); }); out[q.id] = g; return; }
      const v = a[q.q]; if (v == null || v === '') return;
      if (q.type === 'many') {
        const parts = String(v).split(', '), picked = parts.filter(p => q.opts.includes(p)), rest = parts.filter(p => !q.opts.includes(p));
        out[q.id] = picked.concat(rest.length ? [rest.join(', ')] : []);
      } else if (q.type === 'file') out[q.id] = { sent: String(v).split(/\s+/).filter(Boolean) };
      else out[q.id] = String(v);
    });
    return out;
  }
  function openAnswer(s, how) {
    if (!s) return;
    how = how || {};
    const set = s.set || {};
    $('svASend').hidden = false; $('svALater').textContent = how.preview ? 'Close preview' : 'Later';
    A = { s, how, pages: pagesOf(s), idx: 0, hist: [], ans: how.change && s.mine ? fromSent(s, s.mine) : {}, files: {} };
    $('svAKind').textContent = how.preview ? 'Preview' : how.change ? 'Change your answer' : 'Survey';
    $('svATitle').textContent = s.title;
    $('svADesc').textContent = s.desc || ''; $('svADesc').hidden = !s.desc;
    $('svANote').textContent = how.preview ? 'This is how people will see it. Nothing is sent.' : s.anon ? 'Anonymous: your name is not saved with your answers.' : 'Your name (' + me() + ') is saved with your answers.';
    $('svAProg').hidden = !(set.progress !== false && A.pages.length > 1);
    $('svADone').hidden = true; $('svForm').hidden = false; $('svAMsg').textContent = '';
    drawPage();
    if (how.preview) { A.back = lastFocusEl(); $('svAnswer').hidden = false; $('svALater').focus(); }
    else openModal('svAnswer', 'svALater');
  }
  const lastFocusEl = () => document.activeElement;
  function drawPage() {
    const p = A.pages[A.idx];
    $('svForm').innerHTML = (p.sec ? `<div class="svsech"><h3>${esc(p.sec.q || 'Section ' + (A.idx + 1))}</h3>${p.sec.desc ? `<p class="svqdesc">${esc(p.sec.desc)}</p>` : ''}</div>` : '') +
      (p.items.length ? p.items.map(field).join('') : '<p class="sub">Nothing to answer on this page.</p>');
    p.items.forEach(q => { if (isQ(q.type)) fill(q); });
    const many = A.pages.length > 1;
    $('svAPage').hidden = !many; $('svAPage').textContent = 'Page ' + (A.idx + 1) + ' of ' + A.pages.length;
    $('svAProg').firstElementChild.style.width = Math.round(A.idx / A.pages.length * 100) + '%';
    $('svABack').hidden = !A.hist.length;
    nextLabel();
  }
  const box = q => $('svForm').querySelector(`[data-q="${CSS.escape(q.id)}"]`);
  function fill(q) {
    const el = box(q), v = A.ans[q.id]; if (!el) return;
    if (q.type === 'file') return drawFiles(q);
    if (v == null) return;
    if (isGrid(q.type)) { el.querySelectorAll('tr[data-row]').forEach(tr => { const x = v[tr.dataset.row]; tr.querySelectorAll('input').forEach(i => { i.checked = Array.isArray(x) ? x.includes(i.value) : x === i.value; }); }); return; }
    if (q.type === 'many' || q.type === 'one') {
      const vals = Array.isArray(v) ? v : [v]; let other = '';
      vals.forEach(x => { const i = [...el.querySelectorAll('input[name]')].find(i => i.value === x); if (i) i.checked = true; else other = x; });
      if (other && q.other) { el.querySelector('input[value="__other"]').checked = true; el.querySelector('.svothx').value = other; }
      return;
    }
    if (q.type === 'yesno' || q.type === 'scale' || q.type === 'rating' || q.type === 'stars') {
      const i = [...el.querySelectorAll('input')].find(i => i.value === String(v)); if (i) i.checked = true;
      if (q.type === 'stars') starPaint(el); return;
    }
    const inp = $('sva-' + q.id); if (inp) inp.value = v;
  }
  function read(q) {
    const el = box(q);
    if (isGrid(q.type)) {
      const g = {}; el.querySelectorAll('tr[data-row]').forEach(tr => {
        const on = [...tr.querySelectorAll('input:checked')].map(i => i.value);
        if (on.length) g[tr.dataset.row] = q.type === 'gridm' ? on : on[0];
      }); return g;
    }
    if (q.type === 'many' || q.type === 'one') {
      const on = [...el.querySelectorAll('input[name]:checked')].map(i => i.value === '__other' ? '\u0000' + el.querySelector('.svothx').value.trim() : i.value);
      return q.type === 'many' ? on : (on[0] || '');
    }
    if (q.type === 'yesno' || q.type === 'scale' || q.type === 'rating' || q.type === 'stars') { const c = el.querySelector('input:checked'); return c ? c.value : ''; }
    if (q.type === 'file') return A.ans[q.id];
    const inp = $('sva-' + q.id); return inp ? inp.value.trim() : '';
  }
  // a Google Forms "response check"; returns what is wrong, or ''
  function check(q, v) {
    const c = q.valid; if (!c || v === '' || v == null || (Array.isArray(v) && !v.length)) return '';
    const say = d => c.msg || d, a = Number(c.a), b = Number(c.b);
    if (c.k === 'num') {
      const x = Number(v); if (!/^-?\d+(\.\d+)?$/.test(String(v).trim())) return say('Type a number.');
      const ok = { gt: x > a, ge: x >= a, lt: x < a, le: x <= a, eq: x === a, ne: x !== a, between: x >= a && x <= b, whole: Number.isInteger(x), any: true }[c.op];
      return ok === false ? say({ gt: 'Must be more than ' + c.a + '.', ge: 'Must be at least ' + c.a + '.', lt: 'Must be less than ' + c.a + '.', le: 'Must be at most ' + c.a + '.', eq: 'Must be ' + c.a + '.', ne: 'Can’t be ' + c.a + '.', between: 'Must be between ' + c.a + ' and ' + c.b + '.', whole: 'Type a whole number.' }[c.op]) : '';
    }
    if (c.k === 'text') {
      const s = String(v), low = s.toLowerCase(), t = String(c.a || '').toLowerCase();
      if (c.op === 'has' && !low.includes(t)) return say('Must include “' + c.a + '”.');
      if (c.op === 'not' && t && low.includes(t)) return say('Can’t include “' + c.a + '”.');
      if (c.op === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return say('Type an email address.');
      if (c.op === 'url' && !/^(https?:\/\/)?[^\s.]+\.[^\s]+$/i.test(s)) return say('Type a web address.');
      return '';
    }
    if (c.k === 'len') {
      const n = String(v).length;
      if (c.op === 'max' && n > a) return say('Use at most ' + plural(a, 'character') + '.');
      if (c.op === 'min' && n < a) return say('Use at least ' + plural(a, 'character') + '.');
      return '';
    }
    if (c.k === 'many') {
      const n = v.length;
      if (c.op === 'min' && n < a) return say('Choose at least ' + a + '.');
      if (c.op === 'max' && n > a) return say('Choose at most ' + a + '.');
      if (c.op === 'eq' && n !== a) return say('Choose exactly ' + a + '.');
    }
    return '';
  }
  // read and check this page; returns false (and shows why) when something needs fixing
  function takePage() {
    const p = A.pages[A.idx]; let first = null;
    p.items.filter(q => isQ(q.type)).forEach(q => {
      const v = read(q), el = box(q); let why = '';
      const blankOther = (Array.isArray(v) ? v : [v]).some(x => x === '\u0000');
      const val = Array.isArray(v) ? v.map(x => String(x).replace('\u0000', '')) : typeof v === 'string' ? v.replace('\u0000', '') : v;
      A.ans[q.id] = val;
      const empty = val == null || val === '' || (Array.isArray(val) && !val.length) ||
        (q.type === 'file' && !(val && ((val.sent && val.sent.length && !val.files) || (val.files && val.files.length))));
      if (blankOther) why = 'Type your “Other” answer.';
      else if (q.req && isGrid(q.type) && q.rows.some(r => !val[r] || (Array.isArray(val[r]) && !val[r].length))) why = 'Answer every row.';
      else if (q.req && empty) why = 'This question needs an answer.';
      else why = check(q, val);
      el.classList.toggle('bad', !!why);
      const e = el.querySelector('.svferr'); e.textContent = why; e.hidden = !why;
      if (why && !first) first = el;
    });
    if (first) { $('svAMsg').textContent = 'Please fix the questions marked in red.'; first.scrollIntoView({ block: 'center' }); const f = first.querySelector('input,select,textarea'); if (f) f.focus({ preventScroll: true }); return false; }
    $('svAMsg').textContent = ''; return true;
  }
  // where "Next" goes: a "go to" on a chosen answer, then the section's own "after", then the next page
  function target(live) {
    const p = A.pages[A.idx]; let t = '';
    p.items.forEach(q => {
      if (!q.go) return;
      let v = live ? read(q) : A.ans[q.id]; if (typeof v === 'string') v = v.replace('\u0000', '');
      const k = (q.opts || []).includes(v) ? v : (q.other && v ? '__other' : '');
      if (k && q.go[k]) t = q.go[k];
    });
    if (!t && p.sec && p.sec.after) t = p.sec.after;
    if (t === 'submit') return -1;
    if (t) { const i = A.pages.findIndex(x => x.sec && x.sec.id === t); if (i >= 0) return i; }
    return A.idx + 1 < A.pages.length ? A.idx + 1 : -1;
  }
  function nextLabel() { const end = target(true) < 0; $('svASend').textContent = end ? (A.how.preview ? 'Finish' : 'Send') : 'Next'; }
  $('svForm').addEventListener('change', e => {
    if (!A) return;
    const st = e.target.closest('.svstars'); if (st) starPaint(st);
    if (e.target.classList.contains('svothx')) return;
    if (e.target.type === 'file') return addFiles(e.target);
    nextLabel();
  });
  $('svForm').addEventListener('input', e => { // typing an "Other" answer picks "Other"
    if (e.target.classList.contains('svothx') && e.target.value) { const r = e.target.closest('label').querySelector('input[value="__other"]'); if (!r.checked) { r.checked = true; nextLabel(); } }
  });
  function starPaint(el) { const box = el.classList.contains('svstars') ? el : el.querySelector('.svstars'); const c = box.querySelector('input:checked'), v = c ? +c.value : 0; box.querySelectorAll('label').forEach((l, i) => l.classList.toggle('f', i < v)); }
  /* files people attach: kept here until "Send", then saved to Drive one by one */
  function addFiles(inp) {
    const q = A.s.qs.find(x => x.id === inp.closest('[data-q]').dataset.q), cur = A.ans[q.id] && A.ans[q.id].files ? A.ans[q.id] : { files: [], sent: (A.ans[q.id] && A.ans[q.id].sent) || [] };
    const bad = [];
    [...inp.files].forEach(f => {
      if (f.size > FILE_MAX) bad.push(f.name + ' is over 10 MB');
      else if (q.kinds && q.kinds.length && !q.kinds.some(k => KIND_RE[k].test(f.type || ''))) bad.push(f.name + ' isn’t an allowed kind of file');
      else if (cur.files.length >= (q.maxn || 1)) bad.push('Up to ' + plural(q.maxn || 1, 'file'));
      else cur.files.push(f);
    });
    inp.value = ''; A.ans[q.id] = cur; drawFiles(q);
    if (bad.length) toast(bad.join('. ') + '.');
  }
  function drawFiles(q) {
    const el = box(q), v = A.ans[q.id] || {}, files = v.files || [];
    el.querySelector('.svflist').innerHTML = (!files.length && v.sent && v.sent.length ? `<li class="sub">${plural(v.sent.length, 'file')} already sent. Add new ones to replace them.</li>` : '') +
      files.map((f, i) => `<li>${ic('file')}<span>${esc(f.name)}</span><small>${(f.size / 1048576).toFixed(1)} MB</small><button type="button" class="linkb" data-xf="${i}" aria-label="Remove ${esc(f.name)}">${ic('x')}</button></li>`).join('');
    el.querySelector('.svup').hidden = files.length >= (q.maxn || 1);
  }
  $('svForm').addEventListener('click', e => {
    const b = e.target.closest('[data-xf]'); if (!b) return;
    const q = A.s.qs.find(x => x.id === b.closest('[data-q]').dataset.q); A.ans[q.id].files.splice(+b.dataset.xf, 1); drawFiles(q);
  });
  function closeAnswer() {
    if (A && A.how.preview) { $('svAnswer').hidden = true; if (A.back && A.back.focus) A.back.focus(); A = null; return; }
    closeModal('svAnswer'); A = null;
  }
  $('svALater').onclick = closeAnswer;
  // Escape in the preview closes only the preview, not the survey being made underneath
  $('svAnswer').addEventListener('keydown', e => { if (e.key === 'Escape' && A && A.how.preview) { e.stopPropagation(); closeAnswer(); } });
  $('svAnswer').addEventListener('click', e => { if (e.target === $('svAnswer') && A && A.how.preview) { e.stopPropagation(); closeAnswer(); } }, true);
  $('svABack').onclick = () => { if (!A.hist.length) return; takePageQuiet(); A.idx = A.hist.pop(); drawPage(); $('svAnswer').querySelector('.sheet').scrollTop = 0; };
  function takePageQuiet() { A.pages[A.idx].items.filter(q => isQ(q.type)).forEach(q => { const v = read(q); A.ans[q.id] = typeof v === 'string' ? v.replace('\u0000', '') : Array.isArray(v) ? v.map(x => String(x).replace('\u0000', '')) : v; }); }
  $('svASend').onclick = e => {
    if (!A || !takePage()) return;
    const nx = target(false);
    if (nx >= 0) { A.hist.push(A.idx); A.idx = nx; drawPage(); $('svAnswer').querySelector('.sheet').scrollTop = 0; return; }
    if (A.how.preview) { thanks(); return; }
    send(e.currentTarget);
  };
  function send(btn) {
    const st = A, s = st.s, seen = new Set(st.hist.concat([st.idx]));
    const a = {}, uploads = [];
    st.pages.forEach((p, i) => { if (!seen.has(i)) return; p.items.forEach(q => { if (!isQ(q.type)) return; const v = st.ans[q.id];
      if (q.type === 'file') { if (v && v.files && v.files.length) uploads.push([q, v.files]); else if (st.how.change && v && v.sent && v.sent.length) a[q.id] = 'keep'; else a[q.id] = []; }
      else if (v != null) a[q.id] = v; }); });
    busy(btn, 'Sending…', async () => {
      busyNow++;
      try {
        let n = 0; const total = uploads.reduce((x, u) => x + u[1].length, 0);
        for (const [q, files] of uploads) {
          a[q.id] = [];
          for (const f of files) {
            n++; btn.textContent = 'Uploading ' + n + ' of ' + total + '…';
            const j = await BHBC.call('svfile', { id: s.id, qid: q.id, name: f.name, mime: f.type || 'application/octet-stream', data: await to64(f) });
            if (!j.ok) { $('svAMsg').textContent = (j.error || 'A file was not sent.') + ' (' + f.name + ')'; return; }
            a[q.id].push(j.fid);
          }
        }
        btn.textContent = 'Sending…';
        const j = await BHBC.call('save', { ops: [Object.assign({ t: 'answer', id: s.id, a }, st.how.change ? { change: true } : {})] });
        if (!j.ok) { $('svAMsg').textContent = j.error || 'Not sent. Please try again.'; return; }
        if (j.rejected) { toast(st.how.change ? 'This survey is closed, or changing answers is off.' : 'This survey is closed, or you already answered it.'); closeAnswer(); refresh(); return; }
        sv.todo = sv.todo.filter(x => x.id !== s.id); keep(); renderMe();
        thanks(); refresh();
      } catch (err) { $('svAMsg').textContent = 'Not sent. Check your internet and try again.'; }
      finally { busyNow--; }
    });
  }
  const to64 = blob => new Promise((res, rej) => { const f = new FileReader(); f.onload = () => res(String(f.result).split(',')[1] || ''); f.onerror = rej; f.readAsDataURL(blob); });
  function thanks() {
    const s = A.s, set = s.set || {};
    $('svForm').hidden = true; $('svAProg').hidden = true; $('svAPage').hidden = true; $('svABack').hidden = true; $('svAMsg').textContent = '';
    $('svADone').hidden = false;
    $('svADone').innerHTML = `<div class="svthx">${ic('check')}<h3>${A.how.preview ? 'End of preview' : A.how.change ? 'Your answer was changed' : 'Thank you!'}</h3>` +
      `<p>${esc(set.thanks || 'Your answers were sent.')}</p>` +
      (!A.how.preview && (set.summary || set.edit) ? `<p class="sub">${esc([set.summary ? 'See the results' : '', set.edit ? 'change your answer' : ''].filter(Boolean).join(' or '))} from your Me tab.</p>` : '') +
      (set.multi || A.how.preview ? `<button id="svAAgain">${A.how.preview ? 'Start again' : 'Send another answer'}</button>` : '') + '</div>';
    $('svASend').hidden = true; $('svALater').textContent = 'Close'; $('svALater').focus();
    const ag = $('svAAgain'); if (ag) ag.onclick = () => { const s2 = A.s, h = A.how; $('svASend').hidden = false; $('svALater').textContent = 'Later'; openAnswer(s2, h.preview ? h : { again: true }); };
  }

  /* ---------- Survey tab (for the people who make surveys) ---------- */
  const wide = matchMedia('(min-width:1000px)'); wide.addEventListener('change', () => render());
  function render() {
    const list = $('svList');
    $('svAdd').hidden = !sv.edit;
    if (!sv.edit) { list.innerHTML = '<div class="card pad"><p class="sub">Only people with Survey access can make surveys.</p></div>'; return; }
    const all = sv.all.slice().reverse();
    if (!all.length) { list.innerHTML = '<div class="card pad"><p><b>No surveys yet.</b></p><p class="sub">Tap <b>+ Add survey</b> to make one. It shows on everyone’s Me tab until they answer.</p></div>'; return; }
    list.innerHTML = all.map(s => {
      const n = s.resp.length, qn = answerQs(s).length;
      const meta = [plural(n, 'response'), plural(qn, 'question'), s.anon ? 'Anonymous' : '', closesTxt(s.closes), s.by ? 'by ' + s.by : ''].filter(Boolean).join(' · ');
      const pill = s.isOpen ? '<span class="pill ok">Open</span>' : '<span class="pill w">Closed</span>';
      return `<div class="card svcard" data-id="${esc(s.id)}"><div class="svhead"><b>${esc(s.title)}</b>${pill}</div>` +
        (s.desc ? `<p class="sub">${esc(s.desc)}</p>` : '') + (wide.matches ? `<dl class="svfacts"><div><dt>Responses</dt><dd>${n}</dd></div><div><dt>Questions</dt><dd>${qn}</dd></div></dl>` + [closesTxt(s.closes) || 'No closing date', s.anon ? 'Anonymous' : '', s.by ? 'Made by ' + s.by : ''].filter(Boolean).map(x => `<p class="sub svmeta">${esc(x)}</p>`).join('') : `<p class="sub svmeta">${esc(meta)}</p>`) +
        `<div class="svbtns"><button class="pri" data-act="res">Answers</button><button data-act="edit">Edit</button>` +
        `<button data-act="open">${s.open ? 'Close' : 'Reopen'}</button><button class="linkb ghostwarn" data-act="del">Delete</button></div></div>`;
    }).join('');
    // a wide screen has room for the answers of the newest survey that has some
    const last = wide.matches && all.find(s => s.resp.length);
    if (last) list.innerHTML += `<h3 class="svlast">Latest answers: ${esc(last.title)}</h3><div class="svlastb">${summaryHtml(last)}</div>`;
  }
  async function op(o, btn, label) {
    busyNow++;
    const run = btn ? f => busy(btn, label, f) : async f => { try { return await f(); } catch (err) { toast(err.userMessage || 'Not saved. Check your internet and try again.'); return false; } };
    try {
      return await run(async () => {
        const j = await BHBC.call('save', { ops: [o] });
        if (!j.ok) throw Object.assign(new Error(j.error), { userMessage: j.error || 'Not saved. Please try again.' });
        if (j.rejected) { toast('Your account can’t change surveys.'); return false; }
        return true;
      });
    } finally { busyNow--; }
  }
  async function setOpen(s, on, btn) {
    if (on && s.closes && dOf(s.closes) < today()) { toast('Its close date has passed. Tap Edit to change the date first.'); return false; }
    if (!(await op({ t: 'survey', id: s.id, open: on }, btn, on ? 'Opening…' : 'Closing…'))) return false;
    s.open = on; s.isOpen = on && (!s.closes || dOf(s.closes) >= today());
    keep(); render(); toast(on ? 'Survey reopened.' : 'Survey closed. It no longer shows on the Me tab.'); refresh();
    return true;
  }
  $('svList').addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const s = sv.all.find(x => x.id === b.closest('[data-id]').dataset.id); if (!s) return;
    const act = b.dataset.act;
    if (act === 'res') return openResults(s);
    if (act === 'edit') {
      if (s.resp.length && !confirm(plural(s.resp.length, 'person') .replace('persons', 'people') + (s.resp.length === 1 ? ' has' : ' have') + ' already answered. Answers already sent stay as they are. Change the survey anyway?')) return;
      return openEdit(s);
    }
    if (act === 'open') return setOpen(s, !s.open, b);
    if (act === 'del') {
      if (!confirm('Delete “' + s.title + '”? Its answers stay on the Surveys tab of the spreadsheet.')) return;
      if (await op({ t: 'survey', del: s.id }, b, 'Deleting…')) {
        sv.all = sv.all.filter(x => x !== s); sv.todo = sv.todo.filter(x => x.id !== s.id);
        keep(); render(); renderMe(); toast('Survey deleted.'); refresh();
      }
    }
  });

  /* ---------- making / changing a survey ---------- */
  let E = null;
  const qid = () => { let id; do id = 'q' + Math.random().toString(36).slice(2, 8); while (E && E.qs.some(q => q.id === id)); return id; };
  const blankQ = t => fixType({ id: qid(), type: t || 'one', q: '', req: false }, t || 'one');
  // give a question what its type needs, and drop what it doesn't
  function fixType(q, t) {
    const was = q.type; q.type = t;
    if (hasOpts(t)) { if (!q.opts || !q.opts.length) q.opts = q.rows && q.rows.length ? q.rows.slice() : ['Option 1']; } else delete q.opts;
    if (t === 'drop' || !hasOpts(t)) delete q.other;
    if (!hasOpts(t)) delete q.shuffle;
    if (t !== 'one' && t !== 'drop') delete q.go;
    if (isGrid(t)) { if (!q.rows || !q.rows.length) q.rows = ['Row 1']; if (!q.cols || !q.cols.length) q.cols = ['Column 1']; } else { delete q.rows; delete q.cols; }
    if (t === 'scale') { if (q.min == null) q.min = 1; if (!q.max || was !== 'scale') q.max = was === 'stars' ? q.max : 5; if (q.lo == null) q.lo = ''; if (q.hi == null) q.hi = ''; } else { delete q.min; delete q.lo; delete q.hi; }
    if (t === 'stars') q.max = q.max >= 3 && q.max <= 10 ? q.max : 5; else if (t !== 'scale') delete q.max;
    if (t === 'file') { q.kinds = q.kinds || []; q.maxn = q.maxn || 1; } else { delete q.kinds; delete q.maxn; }
    const vk = { text: ['num', 'text', 'len'], long: ['len'], many: ['many'] }[t];
    if (q.valid && !(vk && vk.includes(q.valid.k))) delete q.valid;
    return q;
  }
  function openEdit(s) {
    const copy = x => JSON.parse(JSON.stringify(x));
    E = s ? { id: s.id, isNew: false, open: s.open, qs: copy(s.qs), set: Object.assign({ progress: true }, s.set || {}), cur: -1 }
      : { id: newId(), isNew: true, open: true, qs: [], set: { progress: true }, cur: 0 };
    if (!s) E.qs.push(Object.assign(blankQ('one'), { req: true }));
    E.qs.forEach(q => { if (q.type === 'rating') fixType(Object.assign(q, { min: 1, max: 5, lo: 'Low', hi: 'High' }), 'scale'); });
    $('svETitle').textContent = s ? 'Change survey' : 'New survey';
    $('svTitle').value = s ? s.title : ''; $('svDesc').value = s ? s.desc : '';
    $('svAnon').checked = !!(s && s.anon); $('svCloses').value = s && s.closes ? isoOf(dOf(s.closes)) : '';
    $('svCloses').min = isoOf(today());
    $('svOne').checked = !E.set.multi; $('svEditA').checked = !!E.set.edit; $('svProg').checked = E.set.progress !== false;
    $('svShuf').checked = !!E.set.shuffle; $('svSum').checked = !!E.set.summary; $('svThanks').value = E.set.thanks || '';
    $('svESave').textContent = s ? 'Save' : 'Publish';
    $('svEMsg').textContent = '';
    tab('q'); drawQs(); openModal('svEdit', 'svTitle');
  }
  function tab(t) {
    document.querySelectorAll('#svETabs [role=tab]').forEach(b => { const on = b.dataset.tab === t; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
    $('svEQ').hidden = t !== 'q'; $('svES').hidden = t !== 's'; $('svRail').hidden = t !== 'q';
  }
  $('svETabs').addEventListener('click', e => { const b = e.target.closest('[role=tab]'); if (b) tab(b.dataset.tab); });
  $('svETabs').addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const t = $('svES').hidden ? 's' : 'q'; tab(t); $('svETabs').querySelector(`[data-tab="${t}"]`).focus();
  });
  const secs = () => E.qs.filter(q => q.type === 'section');
  const secName = (q, i) => q.q || 'Section ' + (i + 2);
  function goSel(q, key, label) {
    const v = (q.go || {})[key] || '';
    return `<select class="svgo" data-f="go" data-k="${esc(key)}" aria-label="After “${esc(label)}”, go to"><option value="">Continue to next section</option>` +
      secs().map((s, i) => `<option value="${esc(s.id)}"${v === s.id ? ' selected' : ''}>Go to ${esc(secName(s, i))}</option>`).join('') +
      `<option value="submit"${v === 'submit' ? ' selected' : ''}>Submit form</option></select>`;
  }
  function optList(q) {
    const mark = j => q.type === 'one' ? '<span class="svmk rd"></span>' : q.type === 'many' ? '<span class="svmk sq"></span>' : `<span class="svmk n">${j + 1}.</span>`;
    const goOn = !!q.go;
    return '<div class="svol">' + q.opts.map((o, j) => `<div class="svorow">${mark(j)}<input class="svo" data-l="opts" data-o="${j}" value="${esc(o)}" aria-label="Option ${j + 1}" maxlength="150">` +
      (goOn ? goSel(q, o, o || 'Option ' + (j + 1)) : '') + `<button type="button" class="svx" data-q="xo" data-o="${j}" aria-label="Remove option ${j + 1}"${q.opts.length > 1 ? '' : ' disabled'}>${ic('x')}</button></div>`).join('') +
      (q.other ? `<div class="svorow">${mark(q.opts.length)}<span class="svoth0">Other…</span>${goOn ? goSel(q, '__other', 'Other') : ''}<button type="button" class="svx" data-q="xother" aria-label="Remove Other">${ic('x')}</button></div>` : '') +
      `<div class="svorow svadd">${mark(q.opts.length + (q.other ? 1 : 0))}<button type="button" class="linkb" data-q="addo">Add option</button>` +
      (q.type !== 'drop' && !q.other ? `<span class="sub">or</span><button type="button" class="linkb acc" data-q="addother">add “Other”</button>` : '') + '</div></div>';
  }
  function gridList(q, l, name) {
    return `<div class="svgl"><p class="svlh">${name}</p>` + q[l].map((o, j) => `<div class="svorow"><span class="svmk n">${j + 1}.</span><input class="svo" data-l="${l}" data-o="${j}" value="${esc(o)}" aria-label="${name.slice(0, -1)} ${j + 1}" maxlength="150">` +
      `<button type="button" class="svx" data-q="x${l}" data-o="${j}" aria-label="Remove ${name.slice(0, -1).toLowerCase()} ${j + 1}"${q[l].length > 1 ? '' : ' disabled'}>${ic('x')}</button></div>`).join('') +
      `<button type="button" class="linkb" data-q="add${l}">Add ${name.slice(0, -1).toLowerCase()}</button></div>`;
  }
  function validRow(q) {
    const c = q.valid; if (!c) return '';
    const ops = { num: [['gt', 'Greater than'], ['ge', 'At least'], ['lt', 'Less than'], ['le', 'At most'], ['eq', 'Equal to'], ['ne', 'Not equal to'], ['between', 'Between'], ['whole', 'Whole number'], ['any', 'Is a number']],
      text: [['has', 'Contains'], ['not', 'Doesn’t contain'], ['email', 'Email address'], ['url', 'Web address']], len: [['max', 'Most characters'], ['min', 'Fewest characters']],
      many: [['min', 'Select at least'], ['max', 'Select at most'], ['eq', 'Select exactly']] };
    const kinds = q.type === 'text' ? [['num', 'Number'], ['text', 'Text'], ['len', 'Length']] : q.type === 'long' ? [['len', 'Length']] : [['many', 'Choices']];
    const needA = !(c.k === 'num' && (c.op === 'whole' || c.op === 'any')) && !(c.k === 'text' && (c.op === 'email' || c.op === 'url'));
    const sel = (f, list, v, lab) => `<select data-f="valid.${f}" aria-label="${lab}">${list.map(([k, l]) => `<option value="${k}"${k === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
    return `<div class="svval"><p class="svlh">Response check</p><div class="svvr">` + (kinds.length > 1 ? sel('k', kinds, c.k, 'Check kind') : '') + sel('op', ops[c.k], c.op, 'Check') +
      (needA ? `<input data-f="valid.a" value="${esc(c.a || '')}" aria-label="Value" placeholder="${c.k === 'text' ? 'Text' : 'Number'}"${c.k === 'text' ? '' : ' inputmode="numeric"'}>` : '') +
      (c.k === 'num' && c.op === 'between' ? `<input data-f="valid.b" value="${esc(c.b || '')}" aria-label="And" placeholder="and" inputmode="numeric">` : '') +
      `</div><input data-f="valid.msg" value="${esc(c.msg || '')}" aria-label="Message when it’s wrong" placeholder="Message when it’s wrong (optional)" maxlength="150"></div>`;
  }
  function body(q) {
    const t = q.type;
    if (hasOpts(t)) return optList(q);
    if (isGrid(t)) return `<div class="svgg">${gridList(q, 'rows', 'Rows')}${gridList(q, 'cols', 'Columns')}</div>`;
    if (t === 'scale') {
      const o = (a, b, v) => { let h = ''; for (let i = a; i <= b; i++) h += `<option${i === v ? ' selected' : ''}>${i}</option>`; return h; };
      return `<div class="svsr"><select data-f="min" data-num="1" aria-label="Scale starts at">${o(0, 1, q.min)}</select><span>to</span><select data-f="max" data-num="1" aria-label="Scale ends at">${o(2, 10, q.max)}</select></div>` +
        `<div class="svsl"><span>${q.min}</span><input data-f="lo" value="${esc(q.lo || '')}" placeholder="Label (optional)" aria-label="Label for ${q.min}" maxlength="50"></div>` +
        `<div class="svsl"><span>${q.max}</span><input data-f="hi" value="${esc(q.hi || '')}" placeholder="Label (optional)" aria-label="Label for ${q.max}" maxlength="50"></div>`;
    }
    if (t === 'stars') { let o = ''; for (let i = 3; i <= 10; i++) o += `<option${i === q.max ? ' selected' : ''}>${i}</option>`; let st = ''; for (let i = 0; i < q.max; i++) st += ic('stars'); return `<div class="svsr"><select data-f="max" data-num="1" aria-label="Number of stars">${o}</select><span class="svst0">${st}</span></div>`; }
    if (t === 'file') {
      return `<label class="chip ck"><input type="checkbox" data-q="kindsOn"${q.kinds.length ? ' checked' : ''}> Only allow some kinds of files</label>` +
        (q.kinds.length ? '<div class="svkinds">' + KINDS.map(([k, l]) => `<label class="chip ck"><input type="checkbox" data-kind="${k}"${q.kinds.includes(k) ? ' checked' : ''}> ${l}</label>`).join('') + '</div>' : '') +
        `<div class="svsr"><span>Most files</span><select data-f="maxn" data-num="1" aria-label="Most files">${[1, 5, 10].map(n => `<option${n === q.maxn ? ' selected' : ''}>${n}</option>`).join('')}</select><span>· 10 MB each</span></div>` +
        '<p class="hint">Files are saved in the church’s survey uploads folder in Drive, in a folder for this survey.</p>';
    }
    const ph = { text: 'Short answer', long: 'Long answer', date: 'Month, day, year', time: 'Time', yesno: 'Yes · No' }[t];
    return ph ? `<p class="svph">${ph}</p>` : '';
  }
  function card(q, i) {
    const on = i === E.cur ? ' on' : '', n = E.qs.slice(0, i + 1).filter(x => isQ(x.type)).length;
    const mv = `<span class="svqmove"><button type="button" class="svmv" data-q="up" aria-label="Move up"${i ? '' : ' disabled'}>${ic('up')}</button><button type="button" class="svmv" data-q="down" aria-label="Move down"${i < E.qs.length - 1 ? '' : ' disabled'}>${ic('down')}</button></span>`;
    const foot = (extra) => `<div class="svqf"><button type="button" class="svib" data-q="dup" aria-label="Copy">${ic('copy')}</button><button type="button" class="svib" data-q="rm" aria-label="Delete"${E.qs.length > 1 ? '' : ' disabled'}>${ic('del')}</button>${extra || ''}</div>`;
    if (q.type === 'section') {
      const k = secs().indexOf(q), S = secs().length + 1;
      const after = `<label class="svafter">After this section<select data-f="after"><option value="">Continue to next section</option>${secs().filter(s => s !== q).map(s => `<option value="${esc(s.id)}"${q.after === s.id ? ' selected' : ''}>Go to ${esc(secName(s, secs().indexOf(s)))}</option>`).join('')}<option value="submit"${q.after === 'submit' ? ' selected' : ''}>Submit form</option></select></label>`;
      return `<div class="svsect" data-i="${i}"><span class="svsecl">Section ${k + 2} of ${S}</span><div class="svq svqs${on}" data-i="${i}"><div class="svqh"><b>Section</b>${mv}</div>` +
        `<input class="svqq" data-f="q" value="${esc(q.q)}" placeholder="Section title" aria-label="Section title" maxlength="300">` +
        `<textarea class="svqd" data-f="desc" rows="1" placeholder="Description (optional)" aria-label="Section description" maxlength="1000">${esc(q.desc || '')}</textarea>${after}${foot()}</div></div>`;
    }
    if (q.type === 'title') return `<div class="svq${on}" data-i="${i}"><div class="svqh"><b>${ic('title')} Title and description</b>${mv}</div>` +
      `<input class="svqq big" data-f="q" value="${esc(q.q)}" placeholder="Title" aria-label="Title" maxlength="300"><textarea class="svqd" data-f="desc" rows="2" placeholder="Description (optional)" aria-label="Description" maxlength="1000">${esc(q.desc || '')}</textarea>${foot()}</div>`;
    if (q.type === 'image') return `<div class="svq${on}" data-i="${i}"><div class="svqh"><b>${ic('image')} Picture</b>${mv}</div>` +
      (q.url ? `<img class="svimgp" src="${esc(q.url)}" alt="">` : '') +
      `<div class="svimgb"><label class="svupb">${ic('file')}<span>${q.url ? 'Change picture' : 'Upload picture'}</span><input type="file" class="vh" accept="image/*" data-q="imgup"></label><span class="sub">or</span>` +
      `<input data-f="url" value="${esc(q.url || '')}" placeholder="Paste a picture link (https://…)" aria-label="Picture link"></div>` +
      `<input class="svqq" data-f="q" value="${esc(q.q)}" placeholder="Caption (optional)" aria-label="Caption" maxlength="300">${foot()}</div>`;
    if (q.type === 'video') { const id = ytId(q.yt); return `<div class="svq${on}" data-i="${i}"><div class="svqh"><b>${ic('video')} YouTube video</b>${mv}</div>` +
      `<input data-f="yt" value="${esc(q.yt || '')}" placeholder="Paste a YouTube link" aria-label="YouTube link">` +
      (id ? `<img class="svimgp" src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="">` : q.yt ? '<p class="fieldmsg">That doesn’t look like a YouTube link.</p>' : '') +
      `<input class="svqq" data-f="q" value="${esc(q.q)}" placeholder="Video title (optional)" aria-label="Video title" maxlength="300">${foot()}</div>`; }
    const showD = q.desc != null && (q.desc !== '' || q._d);
    return `<div class="svq${on}" data-i="${i}"><div class="svqh"><b>Question ${n}</b>${mv}</div>` +
      `<input class="svqq" data-f="q" value="${esc(q.q)}" placeholder="Question" aria-label="Question ${n}" maxlength="300">` +
      (showD ? `<textarea class="svqd" data-f="desc" rows="1" placeholder="Description" aria-label="Description for question ${n}" maxlength="1000">${esc(q.desc || '')}</textarea>` : '') +
      `<button type="button" class="svtype" data-q="type" aria-haspopup="menu" aria-label="Question type: ${TNAME[q.type]}">${ic(q.type)}<span>${TNAME[q.type]}</span>${ic('chev')}</button>` +
      body(q) + validRow(q) +
      foot(`<span class="svvr0"></span><label class="svreqs">Required<input type="checkbox" class="svsw" data-f="req"${q.req ? ' checked' : ''}></label><button type="button" class="svib" data-q="more" aria-haspopup="menu" aria-label="More options for question ${n}">${ic('more')}</button>`) + '</div>';
  }
  function drawQs(focusI, sel) {
    $('svQs').innerHTML = E.qs.map(card).join('');
    if (focusI != null) {
      const el = $('svQs').querySelector(`.svq[data-i="${focusI}"]`);
      if (el) { const f = el.querySelector(sel || '.svqq, input'); if (f) f.focus(); el.scrollIntoView({ block: 'nearest' }); }
    }
  }
  const qAt = el => { const c = el.closest('.svq'); return c ? E.qs[+c.dataset.i] : null; };
  function setF(q, f, v) { if (f.startsWith('valid.')) q.valid[f.slice(6)] = v; else q[f] = v; }
  $('svQs').addEventListener('focusin', e => {
    const c = e.target.closest('.svq'); if (!c || +c.dataset.i === E.cur) return;
    $('svQs').querySelectorAll('.svq.on').forEach(x => x.classList.remove('on')); c.classList.add('on'); E.cur = +c.dataset.i;
  });
  $('svQs').addEventListener('input', e => {
    const el = e.target, q = qAt(el); if (!q) return;
    if (el.dataset.l) {
      const j = +el.dataset.o, old = q[el.dataset.l][j]; q[el.dataset.l][j] = el.value;
      if (el.dataset.l === 'opts' && q.go && q.go[old] != null) { q.go[el.value] = q.go[old]; delete q.go[old]; el.closest('.svorow').querySelector('.svgo') && (el.closest('.svorow').querySelector('.svgo').dataset.k = el.value); }
      return;
    }
    const f = el.dataset.f; if (!f || el.tagName === 'SELECT' || el.type === 'checkbox') return;
    setF(q, f, el.value);
    if (el.classList.contains('svqd')) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; }
  });
  $('svQs').addEventListener('change', async e => {
    const el = e.target, q = qAt(el); if (!q) return;
    const i = E.qs.indexOf(q);
    if (el.dataset.q === 'imgup') return upPic(q, el);
    if (el.dataset.q === 'kindsOn') { q.kinds = el.checked ? ['image'] : []; return drawQs(i, '[data-q="kindsOn"]'); }
    if (el.dataset.kind) { q.kinds = q.kinds.filter(k => k !== el.dataset.kind).concat(el.checked ? [el.dataset.kind] : []); if (!q.kinds.length) drawQs(i, '[data-q="kindsOn"]'); return; }
    const f = el.dataset.f; if (!f) return;
    if (f === 'go') { q.go = q.go || {}; if (el.value) q.go[el.dataset.k] = el.value; else delete q.go[el.dataset.k]; return; }
    if (el.type === 'checkbox') { setF(q, f, el.checked); return; }
    const v = el.dataset.num ? Number(el.value) : el.value;
    setF(q, f, v);
    if (f === 'valid.k') { q.valid.op = { num: 'gt', text: 'has', len: 'max', many: 'min' }[v]; q.valid.a = ''; q.valid.b = ''; }
    if (f === 'min' || f === 'max' || f === 'valid.k' || f === 'valid.op' || f === 'yt' || f === 'url') drawQs(i, `[data-f="${f}"]`);
  });
  async function upPic(q, inp) {
    const f = inp.files[0]; if (!f) return;
    const lab = inp.closest('label').querySelector('span'), was = lab.textContent; lab.textContent = 'Uploading…';
    try {
      const blob = await shrink(f);
      const j = await BHBC.call('svimg', { name: f.name.replace(/\.\w+$/, '') + '.jpg', mime: blob.type, data: await to64(blob) });
      if (!j.ok) { toast(j.error || 'The picture was not saved.'); lab.textContent = was; return; }
      q.url = j.url; drawQs(E.qs.indexOf(q), '[data-f="q"]');
    } catch (err) { toast('The picture was not saved. Check your internet.'); lab.textContent = was; }
  }
  // pictures are made smaller (1600 px wide at most) before they are sent
  function shrink(f) {
    return new Promise((res, rej) => {
      const img = new Image(); img.onload = () => {
        const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(img.src); c.toBlob(b => b ? res(b) : rej(new Error('picture')), 'image/jpeg', 0.85);
      }; img.onerror = rej; img.src = URL.createObjectURL(f);
    });
  }
  $('svQs').addEventListener('click', e => {
    const b = e.target.closest('[data-q]'); if (!b || b.tagName === 'INPUT') return;
    const q = qAt(b); if (!q) return;
    const i = E.qs.indexOf(q), a = b.dataset.q, j = +b.dataset.o;
    if (a === 'up' || a === 'down') { const k = a === 'up' ? i - 1 : i + 1; [E.qs[i], E.qs[k]] = [E.qs[k], E.qs[i]]; E.cur = k; drawQs(); const nb = $('svQs').querySelector(`.svq[data-i="${k}"] [data-q="${a}"]`); (nb && !nb.disabled ? nb : $('svQs').querySelector(`.svq[data-i="${k}"] .svqq`)).focus(); return; }
    if (a === 'rm') { E.qs.splice(i, 1); if (q.type === 'section') E.qs.forEach(x => { if (x.go) for (const k in x.go) if (x.go[k] === q.id) delete x.go[k]; if (x.after === q.id) x.after = ''; }); E.cur = Math.min(i, E.qs.length - 1); drawQs(E.cur); toast('Deleted.'); return; }
    if (a === 'dup') { const c = JSON.parse(JSON.stringify(q)); c.id = qid(); E.qs.splice(i + 1, 0, c); E.cur = i + 1; drawQs(i + 1); return; }
    if (a === 'addo') { q.opts.push('Option ' + (q.opts.length + 1)); drawQs(i); const ins = $('svQs').querySelectorAll(`.svq[data-i="${i}"] .svo`); const l = ins[ins.length - 1]; l.focus(); l.select(); return; }
    if (a === 'addother') { q.other = true; drawQs(i, '[data-q="xother"]'); return; }
    if (a === 'xother') { q.other = false; if (q.go) delete q.go.__other; drawQs(i, '[data-q="addo"]'); return; }
    if (a === 'xo') { const o = q.opts.splice(j, 1)[0]; if (q.go) delete q.go[o]; drawQs(i, '[data-q="addo"]'); return; }
    if (a === 'addrows' || a === 'addcols') { const l = a.slice(3); q[l].push((l === 'rows' ? 'Row ' : 'Column ') + (q[l].length + 1)); drawQs(i); const ins = $('svQs').querySelectorAll(`.svq[data-i="${i}"] [data-l="${l}"]`); const x = ins[ins.length - 1]; x.focus(); x.select(); return; }
    if (a === 'xrows' || a === 'xcols') { q[a.slice(1)].splice(j, 1); drawQs(i, `[data-q="add${a.slice(1)}"]`); return; }
    if (a === 'type') return pop(b, TYPES.map(t => t ? { id: t[0], label: t[1], icon: t[0], on: t[0] === q.type } : 0), id => { fixType(q, id); drawQs(i, '.svtype'); });
    if (a === 'more') {
      const items = [{ id: 'desc', label: 'Description', on: q.desc != null && (q.desc !== '' || q._d) }];
      if (q.type === 'one' || q.type === 'drop') items.push({ id: 'go', label: 'Go to section based on answer', on: !!q.go });
      if (q.type === 'text' || q.type === 'long' || q.type === 'many') items.push({ id: 'valid', label: 'Response check', on: !!q.valid });
      if (hasOpts(q.type)) items.push({ id: 'shuffle', label: 'Shuffle option order', on: !!q.shuffle });
      return pop(b, items, id => {
        if (id === 'desc') { if (q.desc != null && (q.desc !== '' || q._d)) { delete q.desc; delete q._d; drawQs(i, '[data-q="more"]'); } else { q.desc = ''; q._d = true; drawQs(i, '.svqd'); } return; }
        if (id === 'go') { if (q.go) delete q.go; else { q.go = {}; if (!secs().length) toast('Add a section first, then choose where each answer goes.'); } }
        if (id === 'valid') { if (q.valid) delete q.valid; else q.valid = { k: q.type === 'text' ? 'num' : q.type === 'long' ? 'len' : 'many', op: q.type === 'text' ? 'gt' : 'min', a: '', b: '', msg: '' }; }
        if (id === 'shuffle') { q.shuffle = !q.shuffle; toast(q.shuffle ? 'Choices will be shown in a random order.' : 'Choices will be shown in this order.'); }
        drawQs(i, id === 'valid' && q.valid ? '[data-f^="valid"]' : '[data-q="more"]');
      }, true);
    }
  });
  /* a small menu (question type, ⋮) */
  let popDone = null;
  function pop(btn, items, pick, checks) {
    const m = $('svPop');
    m.innerHTML = items.map(it => it ? `<button type="button" role="${checks ? 'menuitemcheckbox' : 'menuitemradio'}" aria-checked="${!!it.on}" data-pick="${it.id}" class="${it.on ? 'on' : ''}">${it.icon ? ic(it.icon) : `<span class="svck">${it.on ? ic('check') : ''}</span>`}<span>${esc(it.label)}</span></button>` : '<hr>').join('');
    m.hidden = false;
    popDone = { btn, pick, checks };
    place();
    (m.querySelector('.on') || m.querySelector('button')).focus({ preventScroll: true });
  }
  // keeps the menu next to its button (also while the page scrolls)
  function place() {
    if (!popDone) return;
    const m = $('svPop'), r = popDone.btn.getBoundingClientRect(), h = m.offsetHeight, w = Math.min(300, innerWidth - 24), below = innerHeight - r.bottom - 12;
    m.style.width = w + 'px'; m.style.left = Math.max(12, Math.min(innerWidth - w - 12, popDone.checks ? r.right - w : r.left)) + 'px';
    m.style.top = (below >= h || below > r.top ? Math.min(r.bottom + 6, innerHeight - h - 12) : Math.max(12, r.top - h - 6)) + 'px';
  }
  function unpop(back) { const m = $('svPop'); if (m.hidden) return; m.hidden = true; if (back && popDone && popDone.btn.isConnected) popDone.btn.focus(); popDone = null; }
  $('svPop').addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (!b) return; const p = popDone; unpop(); p.pick(b.dataset.pick); });
  $('svPop').addEventListener('keydown', e => {
    const bs = [...$('svPop').querySelectorAll('button')], k = bs.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.stopPropagation(); unpop(true); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); bs[(k + (e.key === 'ArrowDown' ? 1 : bs.length - 1)) % bs.length].focus(); }
    else if (e.key === 'Tab') unpop();
  });
  document.addEventListener('pointerdown', e => { if (!$('svPop').hidden && !e.target.closest('#svPop')) unpop(); });
  $('svEdit').addEventListener('scroll', e => { if (!(e.target.closest && e.target.closest('#svPop'))) place(); }, true);
  addEventListener('resize', place);
  /* the side toolbar: adds after the question you are on */
  function insert(item, sel) { const at = E.cur >= 0 && E.cur < E.qs.length ? E.cur + 1 : E.qs.length; E.qs.splice(at, 0, item); E.cur = at; drawQs(at, sel); }
  $('svRail').addEventListener('click', e => {
    const b = e.target.closest('[data-add]'); if (!b) return;
    const a = b.dataset.add;
    if (a === 'q') insert(blankQ('one'));
    if (a === 'title') insert({ id: qid(), type: 'title', q: '', desc: '' });
    if (a === 'image') insert({ id: qid(), type: 'image', q: '', url: '' }, '[data-q="imgup"]');
    if (a === 'video') insert({ id: qid(), type: 'video', q: '', yt: '' }, '[data-f="yt"]');
    if (a === 'section') insert({ id: qid(), type: 'section', q: '', desc: '', after: '' });
    if (a === 'imp') openImport();
  });
  /* import questions from another survey */
  let IMP = null;
  function openImport() {
    const others = sv.all.filter(s => s.id !== E.id && answerQs(s).length);
    if (!others.length) { toast('There are no other surveys to take questions from yet.'); return; }
    $('svISel').innerHTML = others.slice().reverse().map(s => `<option value="${esc(s.id)}">${esc(s.title)}</option>`).join('');
    impList(); IMP = document.activeElement; $('svImp').hidden = false; $('svISel').focus();
  }
  function impList() {
    const s = sv.all.find(x => x.id === $('svISel').value);
    $('svIList').innerHTML = answerQs(s).map((q, i) => `<label class="svir"><input type="checkbox" value="${i}"> <span><b>${esc(q.q)}</b><small>${TNAME[q.type] || ''}</small></span></label>`).join('');
    $('svIAdd').textContent = 'Add questions';
  }
  $('svISel').onchange = impList;
  $('svIList').addEventListener('change', () => { const n = $('svIList').querySelectorAll(':checked').length; $('svIAdd').textContent = n ? 'Add ' + plural(n, 'question') : 'Add questions'; });
  const closeImp = () => { $('svImp').hidden = true; if (IMP && IMP.focus) IMP.focus(); };
  $('svICancel').onclick = closeImp;
  $('svImp').addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); closeImp(); } });
  $('svIAdd').onclick = () => {
    const s = sv.all.find(x => x.id === $('svISel').value), qs = answerQs(s), pick = [...$('svIList').querySelectorAll(':checked')].map(x => qs[+x.value]);
    if (!pick.length) { toast('Tick the questions to add.'); return; }
    closeImp();
    let at = E.cur >= 0 && E.cur < E.qs.length ? E.cur + 1 : E.qs.length;
    pick.forEach(q => { const c = JSON.parse(JSON.stringify(q)); c.id = qid(); delete c.go; if (c.type === 'rating') fixType(Object.assign(c, { min: 1, max: 5, lo: 'Low', hi: 'High' }), 'scale'); E.qs.splice(at++, 0, c); });
    E.cur = at - 1; drawQs(E.cur); toast('Added ' + plural(pick.length, 'question') + '.');
  };
  /* what gets saved, after checking it */
  function draft(strict) {
    const msg = t => { if (strict) { $('svEMsg').textContent = t; } return null; };
    const title = $('svTitle').value.trim(), closes = $('svCloses').value;
    if (strict && !title) { $('svTitle').focus(); return msg('Give the survey a title.'); }
    const qs = [];
    for (let i = 0; i < E.qs.length; i++) {
      const q = Object.assign({}, E.qs[i]); delete q._d; q.q = String(q.q || '').trim();
      const n = 'Question ' + E.qs.slice(0, i + 1).filter(x => isQ(x.type)).length;
      if (q.desc != null) { q.desc = String(q.desc).trim(); if (!q.desc) delete q.desc; }
      if (q.type === 'image') { if (!/^https:\/\//.test(String(q.url || '').trim())) { if (strict) { tab('q'); drawQs(i, '[data-f="url"]'); return msg('Picture ' + (qs.filter(x => x.type === 'image').length + 1) + ' needs a picture: upload one or paste a link starting with https://'); } continue; } q.url = q.url.trim(); }
      if (q.type === 'video') { const id = ytId(q.yt); if (!id) { if (strict) { tab('q'); drawQs(i, '[data-f="yt"]'); return msg('Add a YouTube link to the video, or delete it.'); } continue; } q.yt = id; }
      if (q.type === 'title' && !q.q && !q.desc) continue;
      if (isQ(q.type)) {
        if (!q.q) { if (strict) { tab('q'); drawQs(i); return msg(n + ' needs some text.'); } q.q = 'Untitled question'; }
        if (hasOpts(q.type)) {
          q.opts = q.opts.map(o => String(o).trim()).filter(Boolean);
          const dup = q.opts.find((o, k) => q.opts.indexOf(o) !== k);
          if (strict && dup) { tab('q'); drawQs(i, '.svo'); return msg(n + ' has “' + dup + '” twice. Each choice must be different.'); }
          if (q.opts.length < (q.other ? 1 : 2) && q.type !== 'drop' || (q.type === 'drop' && q.opts.length < 2)) { if (strict) { tab('q'); drawQs(i, '.svo'); return msg(n + ' needs at least 2 choices.'); } }
          if (q.go) { const g = {}; q.opts.concat(q.other ? ['__other'] : []).forEach(o => { if (q.go[o]) g[o] = q.go[o]; }); q.go = g; }
        }
        if (isGrid(q.type)) {
          q.rows = q.rows.map(o => String(o).trim()).filter(Boolean); q.cols = q.cols.map(o => String(o).trim()).filter(Boolean);
          if (strict && (!q.rows.length || !q.cols.length)) { tab('q'); drawQs(i); return msg(n + ' needs at least 1 row and 1 column.'); }
        }
        if (q.valid) {
          const c = q.valid, needA = !(c.k === 'num' && (c.op === 'whole' || c.op === 'any')) && !(c.k === 'text' && (c.op === 'email' || c.op === 'url'));
          if (needA && (c.k === 'text' ? !String(c.a).trim() : !/^-?\d+(\.\d+)?$/.test(String(c.a).trim()))) { if (strict) { tab('q'); drawQs(i, '[data-f="valid.a"]'); return msg(n + ': the response check needs ' + (c.k === 'text' ? 'some text.' : 'a number.')); } delete q.valid; }
        }
      }
      qs.push(q);
    }
    if (strict && !qs.some(q => isQ(q.type))) return msg('Add at least one question.');
    if (strict && closes && dOf(closes) < today()) { tab('s'); return msg('The close date has already passed.'); }
    const k = closes ? (d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate())(dOf(closes)) : '';
    const set = { multi: !$('svOne').checked, edit: $('svEditA').checked, progress: $('svProg').checked, shuffle: $('svShuf').checked, summary: $('svSum').checked, thanks: $('svThanks').value.trim() };
    return { id: E.id, title: title || 'Untitled survey', desc: $('svDesc').value.trim(), anon: $('svAnon').checked, closes: k, open: E.open, qs, set };
  }
  $('svEPrev').onclick = () => { const d = draft(false); if (!answerQs(d).length && !d.qs.length) { toast('Add a question first.'); return; } openAnswer(d, { preview: true }); };
  $('svAdd').onclick = () => openEdit(null);
  $('svECancel').onclick = () => closeModal('svEdit');
  $('svESave').onclick = async e => {
    $('svEMsg').textContent = '';
    const put = draft(true); if (!put) return;
    if (!(await op({ t: 'survey', put }, e.currentTarget, E.isNew ? 'Publishing…' : 'Saving…'))) return;
    const was = sv.all.find(x => x.id === put.id), k = put.closes;
    const s = Object.assign(was || { resp: [], by: me() }, put, { isOpen: put.open && (!k || dOf(k) >= today()) });
    if (!was) sv.all.push(s);
    // the maker sees it on their own Me tab too (until they answer)
    const t = sv.todo.find(x => x.id === s.id), td = { id: s.id, title: s.title, desc: s.desc, anon: s.anon, closes: s.closes, qs: s.qs, set: s.set };
    if (t) Object.assign(t, td); else if (!was && s.isOpen) sv.todo.push(td);
    renderMe(); keep();
    closeModal('svEdit'); render();
    toast(E.isNew ? 'Survey published. Everyone will see it on their Me tab.' : 'Survey saved.');
    refresh();
  };

  /* ---------- answers ---------- */
  const COL = ['#3f68b5', '#f69a55', '#2fb07a', '#9b7ad1', '#e2b93b', '#e05d5d', '#4bb3c8', '#8a96a8', '#c4621c', '#5c7a3a'];
  let R = null;
  const ansOf = (r, k) => { const v = r.a[k]; return v == null ? '' : String(v); };
  // one entry per question (grids: per row), with every person's answer
  function cols(s) {
    const out = [];
    answerQs(s).forEach(q => { if (isGrid(q.type)) q.rows.forEach(rw => out.push({ q, row: rw, key: q.q + ' [' + rw + ']', label: q.q + ' [' + rw + ']' })); else out.push({ q, key: q.q, label: q.q }); });
    return out;
  }
  function counts(q, vals) {
    const keys = q.type === 'yesno' ? ['Yes', 'No'] : q.type === 'scale' ? range(q.min, q.max) : q.type === 'rating' ? range(1, 5) : q.type === 'stars' ? range(1, q.max) : isGrid(q.type) ? q.cols.slice() : (q.opts || []).slice();
    const cnt = new Map(keys.map(k => [k, 0])); let other = 0;
    vals.forEach(v => {
      const parts = q.type === 'many' || q.type === 'gridm' ? splitPicks(q, v) : [v];
      parts.forEach(p => { if (cnt.has(p)) cnt.set(p, cnt.get(p) + 1); else other++; });
    });
    const rows = [...cnt.entries()]; if (other) rows.push(['Other', other]);
    return rows;
  }
  const range = (a, b) => { const r = []; for (let i = a; i <= b; i++) r.push(String(i)); return r; };
  function splitPicks(q, v) { // "Sun, Mon, my own words" → known choices, and the rest as one Other answer
    const list = q.type === 'gridm' ? q.cols : q.opts, parts = String(v).split(', '), known = parts.filter(p => list.includes(p)), rest = parts.filter(p => !list.includes(p));
    return known.concat(rest.length ? [rest.join(', ')] : []);
  }
  function pie(rows, total) {
    const sum = rows.reduce((x, r) => x + r[1], 0) || 1; let at = 0; const segs = rows.map(([k, c], i) => [c, i]).filter(x => x[0]).map(([c, i]) => { const a = at; at += c / sum * 100; return `${COL[i % COL.length]} ${a.toFixed(2)}% ${at.toFixed(2)}%`; });
    return `<div class="svpie"><div class="svpc" style="background:conic-gradient(${segs.join(',') || 'var(--line) 0 100%'})" role="img" aria-label="${esc(rows.map(([k, c]) => k + ' ' + c).join(', '))}"></div><ul class="svleg">` +
      rows.map(([k, c], i) => `<li><i style="background:${COL[i % COL.length]}"></i><span>${esc(k)}</span><b>${c}</b><small>${total ? Math.round(c / total * 100) : 0}%</small></li>`).join('') + '</ul></div>';
  }
  function bars(rows, star) {
    const max = Math.max(1, ...rows.map(r => r[1]));
    return rows.map(([k, c]) => `<div class="svbar"><span class="svbl">${esc(star ? k + ' ★' : k)}</span><span class="svbt"><i style="width:${Math.round(c / max * 100)}%"></i></span><b>${c}</b></div>`).join('');
  }
  function columns(rows) {
    const max = Math.max(1, ...rows.map(r => r[1]));
    return `<div class="svcols" role="img" aria-label="${esc(rows.map(([k, c]) => k + ': ' + c).join(', '))}">` + rows.map(([k, c]) => `<div><b>${c || ''}</b><i style="height:${Math.max(3, Math.round(c / max * 100))}%"></i><span>${esc(k)}</span></div>`).join('') + '</div>';
  }
  const fileLinks = v => String(v).split(/\s+/).filter(Boolean).map((u, i) => `<a href="${esc(u)}" target="_blank" rel="noopener">File ${i + 1}</a>`).join(' · ');
  function summaryHtml(s, pub) {
    const n = s.resp.length;
    return answerQs(s).map(q => {
      if (pub && CHOICE.indexOf(q.type) < 0) return '';
      let inner = '', answered;
      if (isGrid(q.type)) {
        answered = s.resp.filter(r => q.rows.some(rw => ansOf(r, q.q + ' [' + rw + ']'))).length;
        inner = `<div class="svgridw"><table class="svgres"><thead><tr><th></th>${q.cols.map((c, i) => `<th scope="col"><i style="background:${COL[i % COL.length]}"></i>${esc(c)}</th>`).join('')}</tr></thead><tbody>` +
          q.rows.map(rw => { const rows = counts(q, s.resp.map(r => ansOf(r, q.q + ' [' + rw + ']')).filter(Boolean)), max = Math.max(1, ...rows.map(x => x[1]));
            return `<tr><th scope="row">${esc(rw)}</th>${q.cols.map(c => { const v = (rows.find(x => x[0] === c) || [0, 0])[1]; return `<td><span class="svheat" style="--k:${(v / max).toFixed(2)}">${v}</span></td>`; }).join('')}</tr>`; }).join('') + '</tbody></table></div>';
      } else {
        const vals = s.resp.map(r => ({ v: ansOf(r, q.q), name: r.name })).filter(x => x.v !== ''); answered = vals.length;
        if (q.type === 'one' || q.type === 'drop' || q.type === 'yesno') inner = pie(counts(q, vals.map(x => x.v)), vals.length);
        else if (q.type === 'many') inner = bars(counts(q, vals.map(x => x.v)));
        else if (q.type === 'scale' || q.type === 'stars' || q.type === 'rating') {
          const avg = vals.length ? Math.round(vals.reduce((a, x) => a + Number(x.v), 0) / vals.length * 10) / 10 : 0;
          inner = (vals.length ? `<p class="svavg">Average <b>${avg}</b> out of ${q.type === 'rating' ? 5 : q.max}${q.type === 'stars' ? ' ★' : ''}</p>` : '') + columns(counts(q, vals.map(x => x.v)));
          if (q.type === 'scale' && (q.lo || q.hi)) inner += `<p class="hint svends"><span>${q.min} = ${esc(q.lo || '')}</span><span>${q.max} = ${esc(q.hi || '')}</span></p>`;
        } else if (q.type === 'file') inner = vals.length ? '<ul class="svtext">' + vals.map(t => `<li>${fileLinks(t.v)}${t.name ? ` <small>— ${esc(t.name)}</small>` : ''}</li>`).join('') + '</ul>' : '';
        else {
          const list = q.type === 'date' || q.type === 'time' ? vals.slice().sort((a, b) => a.v < b.v ? -1 : 1) : vals;
          inner = list.length ? '<ul class="svtext">' + list.map(t => `<li>${esc(nice(q, t.v))}${t.name ? ` <small>— ${esc(t.name)}</small>` : ''}</li>`).join('') + '</ul>' : '';
        }
      }
      return `<div class="svr"><h3>${esc(q.q)}</h3><p class="sub">${answered} of ${plural(n, 'response')}</p>${inner || '<p class="sub">No answers.</p>'}</div>`;
    }).join('') + (pub ? '<p class="hint">Written answers are only shown to the people who made the survey.</p>' : '');
  }
  function nice(q, v) {
    if (q.type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return fmt(dOf(v), { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
    if (q.type === 'time' && /^\d{2}:\d{2}$/.test(v)) { const [h, m] = v.split(':').map(Number); return (h % 12 || 12) + ':' + pad2(m) + ' ' + (h < 12 ? 'AM' : 'PM'); }
    return v;
  }
  const when = (r, anon) => { const d = new Date(r.on); return isNaN(d) ? '' : fmt(d, { month: 'short', day: 'numeric', year: 'numeric' }) + (anon ? '' : ', ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })); };
  function openResults(s, pub) {
    R = { s, pub, view: 'sum', qi: 0, pi: 0 }; const n = s.resp.length;
    $('svRTitle').textContent = s.title;
    $('svRSub').textContent = pub ? plural(n, 'response') : [plural(n, 'response'), s.anon ? 'Anonymous' : ''].filter(Boolean).join(' · ');
    $('svRAccW').hidden = !!pub; $('svRAcc').checked = !!s.open;
    $('svRTabs').hidden = !!pub || !n; $('svRCsv').hidden = !!pub || !n; $('svRCopy').hidden = !!pub || !n;
    drawRes();
    openModal('svResults', 'svRClose');
  }
  function drawRes() {
    const s = R.s, n = s.resp.length, C = cols(s);
    document.querySelectorAll('#svRTabs [role=tab]').forEach(b => { const on = b.dataset.v === R.view; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
    if (!n) { $('svRes').innerHTML = '<p class="sub">No answers yet.</p>'; return; }
    if (R.view === 'sum' || R.pub) { $('svRes').innerHTML = summaryHtml(s, R.pub); return; }
    if (R.view === 'q') {
      const c = C[R.qi] || C[0];
      $('svRes').innerHTML = `<select id="svRQ" aria-label="Question">${C.map((x, i) => `<option value="${i}"${i === R.qi ? ' selected' : ''}>${esc(x.label)}</option>`).join('')}</select>` +
        `<ul class="svlist">${s.resp.map((r, i) => { const v = ansOf(r, c.key); return `<li><span class="svwho">${esc(r.name || 'Response ' + (i + 1))}</span>${v ? (c.q.type === 'file' ? fileLinks(v) : esc(nice(c.q, v))) : '<span class="sub">No answer</span>'}</li>`; }).join('')}</ul>`;
      $('svRQ').onchange = e => { R.qi = +e.target.value; drawRes(); $('svRQ').focus(); };
      return;
    }
    const r = s.resp[R.pi];
    $('svRes').innerHTML = `<div class="svpnav"><button type="button" id="svRPrev" aria-label="Previous response"${R.pi ? '' : ' disabled'}>${ic('up', 'l')}</button><span><b>${R.pi + 1}</b> of ${n}</span><button type="button" id="svRNext" aria-label="Next response"${R.pi < n - 1 ? '' : ' disabled'}>${ic('up', 'r')}</button></div>` +
      `<div class="svperson"><h3>${esc(r.name || 'Anonymous')}</h3><p class="sub">${esc(when(r, s.anon))}</p>` +
      C.map(c => { const v = ansOf(r, c.key); return `<div class="svpa"><p class="svpq">${esc(c.label)}</p><p>${v ? (c.q.type === 'file' ? fileLinks(v) : esc(nice(c.q, v))) : '<span class="sub">No answer</span>'}</p></div>`; }).join('') + '</div>';
    $('svRPrev').onclick = () => { R.pi--; drawRes(); ($('svRPrev').disabled ? $('svRNext') : $('svRPrev')).focus(); };
    $('svRNext').onclick = () => { R.pi++; drawRes(); ($('svRNext').disabled ? $('svRPrev') : $('svRNext')).focus(); };
  }
  $('svRTabs').addEventListener('click', e => { const b = e.target.closest('[role=tab]'); if (b) { R.view = b.dataset.v; drawRes(); } });
  $('svRTabs').addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const v = ['sum', 'q', 'p'], k = (v.indexOf(R.view) + (e.key === 'ArrowRight' ? 1 : 2)) % 3; R.view = v[k]; drawRes(); $('svRTabs').querySelector(`[data-v="${v[k]}"]`).focus();
  });
  $('svRAcc').onchange = async e => {
    const s = sv.all.find(x => x.id === R.s.id); if (!s) return;
    const on = e.target.checked;
    if (!(await setOpen(s, on, null))) e.target.checked = !on;
  };
  $('svRClose').onclick = () => closeModal('svResults');
  $('svRCsv').onclick = () => {
    const s = R.s, C = cols(s), q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const head = ['Answered on'].concat(s.anon ? [] : ['Name'], C.map(c => c.label));
    const lines = [head.map(q).join(',')].concat(s.resp.map(r => [when(r, s.anon)].concat(s.anon ? [] : [r.name], C.map(c => ansOf(r, c.key))).map(q).join(',')));
    saveFile(safeName(s.title) + ' answers.csv', new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv' }));
    toast('Answers saved as a spreadsheet file (CSV).');
  };
  $('svRCopy').onclick = async () => {
    if (!R) return;
    const s = R.s, n = s.resp.length, lines = [s.title, plural(n, 'response') + (s.anon ? ' (anonymous)' : ''), ''];
    answerQs(s).forEach(q => {
      if (isGrid(q.type)) { lines.push(q.q); q.rows.forEach(rw => { lines.push('  ' + rw + ':'); counts(q, s.resp.map(r => ansOf(r, q.q + ' [' + rw + ']')).filter(Boolean)).forEach(([k, c]) => lines.push('    ' + k + ': ' + c)); }); lines.push(''); return; }
      const vals = s.resp.map(r => ({ v: ansOf(r, q.q), name: r.name })).filter(x => x.v !== '');
      lines.push(q.q);
      if (CHOICE.includes(q.type)) {
        if (vals.length && (q.type === 'scale' || q.type === 'stars' || q.type === 'rating')) lines.push('  Average: ' + Math.round(vals.reduce((a, x) => a + Number(x.v), 0) / vals.length * 10) / 10);
        counts(q, vals.map(x => x.v)).forEach(([k, c]) => lines.push('  ' + k + ': ' + c));
      } else vals.forEach(t => lines.push('  - ' + nice(q, t.v) + (t.name ? ' (' + t.name + ')' : '')));
      lines.push('');
    });
    toast((await copyText(lines.join('\n'))) ? 'Results copied.' : 'Could not copy.');
  };

  renderMe(); render();
  window.BHBC_SURV = { get data() { return sv; } };
})();
