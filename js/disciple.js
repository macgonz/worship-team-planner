/* Hopefuls tab: Discipleship Groups. Study Lessons (#study): three booklets, read and answered page by page. Bible Reading Journal (#bible):
   the whole Bible in a year, two readings a day to tick. The lessons come from a text file in the church's Drive, not from this code.
   What a person writes or ticks is kept on the phone at once, sent to the spreadsheet right after, and only ever shown to that person.
   Individual Progress (#dgprog) shows leaders how much each person has done, never what was written. */
'use strict';
(function () {
  const KEY = 'bhbc-dg', MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const me = () => (BHBC.me && BHBC.me.name) || '', plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const fresh = () => ({ me: me(), v: '', text: '', ans: {}, bible: {}, pend: { ans: {}, bible: {} } });
  let d = fresh(), ro = false, state = '', asked = 0; // state: '' | old | error
  const keep = () => store(KEY, d);
  const mine = () => { if (d.me === me()) return; const k = load(KEY); d = k && k.me === me() && k.pend ? k : fresh(); ro = false; state = ''; asked = 0; books = null; };

  /* ---------- to and from the spreadsheet ---------- */
  const waiting = () => Object.keys(d.pend.ans).length + Object.keys(d.pend.bible).length > 0;
  async function get() {
    if (!me() || Date.now() - asked < 60000) return; asked = Date.now(); const who = me();
    try {
      await send();
      const j = await BHBC.call('dgget', { have: d.text ? d.v : '' }); if (who !== me()) return;
      if (!j.ok) { state = /Unknown action/.test(j.error) ? 'old' : 'error'; asked = 0; draw(); return; }
      state = ''; ro = !!j.ro; if (j.text) { d.text = j.text; d.v = j.v; books = null; } d.added = j.added || [];
      // what is still on its way from this phone is newer than what came back
      d.ans = Object.assign(j.ans, d.pend.ans); d.bible = j.bible; Object.keys(d.pend.bible).forEach(y => Object.entries(d.pend.bible[y]).forEach(([k, on]) => put(y, +k, on)));
      if (!ro) keep(); draw();
    } catch (e) { asked = 0; if (!d.text) { state = 'error'; draw(); } }
  }
  let timer = 0, sending = null, note = '';
  const say = s => { note = s; document.querySelectorAll('.dgsave').forEach(e => { e.textContent = s; }); };
  function later(ms) { clearTimeout(timer); timer = setTimeout(send, ms); }
  function send() {
    clearTimeout(timer); if (sending) return sending.then(() => waiting() && !/phone/.test(note) ? send() : 0);
    if (!waiting() || ro || !me()) return Promise.resolve();
    const p = d.pend, who = d; d.pend = { ans: {}, bible: {} }; say('Saving…');
    return sending = BHBC.call('dgsave', p).then(j => { if (!j.ok) throw new Error(j.error); if (who === d) { keep(); if (!waiting()) say('Saved'); } })
      .catch(() => { // kept on this phone and sent again later; anything changed since then stays as it is
        who.pend.ans = Object.assign(p.ans, who.pend.ans); Object.keys(p.bible).forEach(y => { who.pend.bible[y] = Object.assign(p.bible[y], who.pend.bible[y]); });
        if (who === d) { keep(); say('Kept on this phone. It will be saved when you are online.'); later(30000); } })
      .finally(() => { sending = null; });
  }
  addEventListener('online', () => later(500));
  document.addEventListener('visibilitychange', () => { if (document.hidden) send(); });

  /* ---------- the booklets ---------- */
  let books = null;
  function parse() { // the first line of the file explains its marks
    if (books) return books; books = []; let b, l, p;
    d.text.split(/\r?\n/).slice(1).forEach(x => {
      x = x.trim(); let m; if (!x) return;
      if ((m = x.match(/^# (.+)/))) { b = { n: m[1], l: [] }; books.push(b); return; }
      if (!b) return;
      if ((m = x.match(/^## (.+)/))) { p = []; l = { n: m[1], p: [p], q: [] }; b.l.push(l); return; }
      if (!l) return;
      if (/^===/.test(x)) { p = []; l.p.push(p); return; }
      if ((m = x.match(/^\[(\d+)\] (.+)/))) { l.q.push(m[1]); p.push(['q', m[2], m[1], l.q.length]); return; }
      m = x.match(/^(#{3,4}|[?>@-]) (.+)/); p.push(m ? [m[1], m[2]] : ['', x]);
    });
    books = books.map(x => Object.assign(x, { q: x.l.flatMap(y => y.q) })); return books;
  }
  const done = q => q.filter(id => (d.ans[id] || '').trim()).length;
  // every Bible reference opens that passage
  const BOOK = '(?:[123] )?(?:Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|Samuel|Kings|Chronicles|Ezra|Nehemiah|Esther|Job|Psalms?|Proverbs|Ecclesiastes|Isaiah|Jeremiah|Lamentations|Ezekiel|Daniel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Matthew|Mark|Luke|John|Acts|Romans|Rom\\.|Corinthians|Galatians|Ephesians|Philippians|Colossians|Thessalonians|Timothy|Titus|Philemon|Hebrews|James|Peter|Pet\\.|Jude|Revelation|Rev\\.)';
  const NUM = '\\d+(?::\\s?\\d+[ab]?)?(?:\\s?[-–]\\s?\\d+)?', REF = new RegExp(BOOK + ' ' + NUM + '(?:\\s?[,;&]\\s?(?!\\d [A-Z])' + NUM + ')*', 'g');
  const refs = s => { let out = '', at = 0; s.replace(REF, (m, i) => { out += esc(s.slice(at, i)) + open(m); at = i + m.length; return m; }); return out + esc(s.slice(at)); };
  const words = s => refs(s).replace(/_{3,}/g, '<span class="dgblank" role="img" aria-label="blank"></span>');
  const bar = (n, of) => `<span class="dgbar" aria-hidden="true"><i style="width:${of ? Math.round(n / of * 100) : 0}%"></i></span>`;
  const count = (n, of) => of && n === of ? 'Finished' : n ? n + ' of ' + of + ' answered' : plural(of, 'question');
  const link = (b, l, p) => '#study?b=' + b + (l ? '&l=' + l : '') + (p > 1 ? '&p=' + p : '');
  const at = () => { const q = new URLSearchParams(location.hash.split('?')[1] || ''); return ['b', 'l', 'p'].map(k => +q.get(k) || 0); };
  const PRIV = '<p class="sub dgpriv">Only you can read your answers in the app. Super Users and DGroup Leaders can see how many you have done.</p>';
  const blank = (t, s) => `<div class="card pad mnempty"><p>${t}</p>${s ? `<p class="sub">${s}</p>` : ''}</div>`;

  let shown = '';
  const sup = () => !ro && !!BHBC.me && BHBC.me.access === 'super' && !BHBC.me.viewAs;
  function study() {
    const box = $('dgStudy'), [bi, li, pi] = at(), B = d.text ? parse() : [], b = B[bi - 1], l = b && b.l[li - 1], qs = new URLSearchParams(location.hash.split('?')[1] || ''), form = sup() && B.length && (qs.get('add') || qs.get('edit')), where = form ? 'form' + form : [bi, li, pi].join();
    if (form) { const go = shown !== where; shown = where; BHBC_LESSON.draw(box, qs.get('edit') || ''); if (go) scrollTo(0, 0); return; } BHBC_LESSON.left();
    const moved = where !== shown; shown = where;
    if (!B.length) { box.innerHTML = state === 'old' ? oldScript('Study Lessons are') : state === 'error' ? blank('The lessons could not be loaded.', 'Check your internet connection, then open this page again.') : asked && !sending && d.v === '' && state === '' && loaded ? blank('There are no lessons yet.') : blank('Loading…'); return; }
    // a page being written on is not drawn again under the person's fingers
    if (!moved && box.contains(document.activeElement) && document.activeElement.tagName === 'TEXTAREA') return;
    if (!b) box.innerHTML = `<p class="dglead">Choose a booklet. Read each question, open the Bible verse, and write your answer.</p><div class="card dglist">` + B.map((x, i) => { const n = done(x.q);
      return `<a href="${link(i + 1)}"><span class="dgcover" aria-hidden="true"><i>${i + 1}</i></span><span class="dgt"><b>Book ${i + 1}: ${esc(x.n)}</b><small>${plural(x.l.length, 'lesson')}</small><small>${count(n, x.q.length)}</small>${bar(n, x.q.length)}</span></a>`; }).join('') + '</div>' + (sup() ? '<a class="dgpdf dgaddb" href="#study?add=1">Add Lesson</a>' : '') + (ro ? ONLY : PRIV);
    else if (!l) { const next = b.l.findIndex(x => done(x.q) < x.q.length), n = done(b.q);
      box.innerHTML = `<a class="tlback" href="#study">All booklets</a><h2 class="dgh">Book ${bi}: ${esc(b.n)}</h2>` + (n && next >= 0 ? `<p class="dgnum">${count(n, b.q.length)}</p>` : '') + (ro ? '' : '<button class="dgpdf" type="button">Preview in PDF</button>') +
        `<div class="card dglist dgles">` + b.l.map((x, i) => { const n = done(x.q); return `<a href="${link(bi, i + 1, n && n < x.q.length ? first(x) : 1)}"><span class="dgn">${i + 1}</span><span class="dgt"><b>${esc(x.n)}</b><small>${count(n, x.q.length)}</small></span>${n === x.q.length ? CHECK : ''}</a>`; }).join('') + '</div>'; }
    else { const p = Math.min(Math.max(pi, 1), l.p.length), last = p === l.p.length, more = b.l[li];
      box.innerHTML = `<a class="tlback" href="${link(bi)}">Book ${bi}: ${esc(b.n)}</a><article class="card dgpage"><div class="dgtop"><h2>${esc(l.n)}</h2><p>Page ${p} of ${l.p.length}</p></div><p class="dghint">Tap a verse to read it here.</p>${page(l.p[p - 1])}</article>
        ${ro ? ONLY : `<p class="dgsave" role="status">${esc(note)}</p>`}<div class="dgturn">${p > 1 ? `<a href="${link(bi, li, p - 1)}">Back</a>` : '<span></span>'}${last ? more ? `<a class="go" href="${link(bi, li + 1)}">Next lesson</a>` : `<a class="go" href="${link(bi)}">Finish</a>` : `<a class="go" href="${link(bi, li, p + 1)}">Next page</a>`}</div>`;
      const own = sup() && (d.added || []).find(x => x.b === bi - 1 && x.l === li - 1); if (own) box.insertAdjacentHTML('beforeend', `<div class="dgown"><p>This lesson was added in the app.</p><a href="#study?edit=${esc(own.id)}">Edit lesson</a><button type="button" data-del="${esc(own.id)}">Delete lesson</button></div>`);
      box.querySelectorAll('textarea').forEach(grow); }
    if (moved) scrollTo(0, 0);
  }
  const ONLY = '<p class="sub dgpriv">Answers and ticks are private. You can’t see them when you view as someone else.</p>';
  const CHECK = '<svg class="dgok" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Finished"><path d="m5 12.500 4.500 4.500L19 7.500"/></svg>';
  const first = l => l.p.findIndex(p => p.some(x => x[0] === 'q' && !(d.ans[x[2]] || '').trim())) + 1;
  function page(p) {
    let out = '', list = false; const end = () => { if (list) out += '</ul>'; list = false; };
    p.forEach(([k, t, id, n]) => {
      if (k !== '-') end();
      if (k === 'q') out += `<div class="dgq"><label for="dg${id}"><span>${n}.</span> <span>${words(t)}</span></label><textarea id="dg${id}" data-q="${id}" rows="2" maxlength="5000"${ro ? ' readonly' : ''}>${esc(d.ans[id] || '')}</textarea></div>`;
      else if (k === '-') { if (!list) out += '<ul>'; list = true; const m = t.match(/^(.{3,45}?)(:| –) (.+)$/); out += '<li>' + (m ? `<b>${esc(m[1])}</b> ${refs(m[3].charAt(0).toUpperCase() + m[3].slice(1))}` : refs(t)) + '</li>'; }
      else if (k === '###' || k === '####') out += `<h${k.length}>${esc(t)}</h${k.length}>`;
      else if (k === '>') out += `<blockquote>${refs(t)}</blockquote>`;
      else out += `<p${k === '?' ? ' class="dgask"' : k === '@' ? ' class="dgref"' : ''}>${refs(t)}</p>`;
    }); end(); return out;
  }
  const grow = t => { t.style.height = 'auto'; t.style.height = Math.max(t.scrollHeight, 72) + 'px'; };
  $('dgStudy').addEventListener('input', e => { const t = e.target, id = t.dataset.q; if (!id || ro) return; grow(t); d.ans[id] = d.pend.ans[id] = t.value; keep(); say('Saving…'); later(1200); });
  $('dgStudy').addEventListener('change', () => send());
  $('dgStudy').addEventListener('click', e => { const t = e.target.closest('[data-del]'), [bi, li] = at(), b = t && parse()[bi - 1], l = b && b.l[li - 1]; if (!l || !confirm('Delete “' + l.n + '”? It is removed for everyone, and answers to it will no longer show.')) return;
    busy(t, 'Deleting…', async () => { const j = await BHBC.call('dgdel', { id: t.dataset.del }); if (!j.ok) throw Object.assign(new Error(j.error), { userMessage: j.error }); await window.BHBC_DG.reload(); location.hash = parse()[bi - 1] ? link(bi) : '#study'; toast('Lesson deleted.'); }); });
  $('dgStudy').addEventListener('click', e => { const t = e.target.closest('.dgpdf'), i = at()[0], b = t && parse()[i - 1]; if (b) busy(t, 'Opening…', () => BHBC_DGPDF(Object.assign({ no: i }, b), d.ans, me())); });

  /* ---------- the verses, in a window: King James Version (public domain; one file for each book in bible/), with a link to the ESV on bible.com ---------- */
  const BOOKS = 'Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|1 Samuel|2 Samuel|1 Kings|2 Kings|1 Chronicles|2 Chronicles|Ezra|Nehemiah|Esther|Job|Psalms|Proverbs|Ecclesiastes|Song of Solomon|Isaiah|Jeremiah|Lamentations|Ezekiel|Daniel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Matthew|Mark|Luke|John|Acts|Romans|1 Corinthians|2 Corinthians|Galatians|Ephesians|Philippians|Colossians|1 Thessalonians|2 Thessalonians|1 Timothy|2 Timothy|Titus|Philemon|Hebrews|James|1 Peter|2 Peter|1 John|2 John|3 John|Jude|Revelation'.split('|');
  const CODES = 'GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV'.split(' ');
  const CHAP = '50,40,27,36,34,24,21,4,31,24,22,25,29,36,10,13,10,42,150,31,12,8,66,52,5,48,12,14,3,9,1,4,7,3,3,3,2,14,4,28,16,24,21,28,16,16,13,6,6,4,4,5,3,6,4,3,1,13,5,5,3,5,1,1,1,22'.split(',').map(Number);
  const bookOf = n => { n = n.replace('Rom.', 'Romans').replace('Pet.', 'Peter').replace('Rev.', 'Revelation').replace(/^Psalm$/, 'Psalms').replace('Song of Songs', 'Song of Solomon'); return BOOKS.includes(n) ? n : ''; };
  const ONE = ['Obadiah', 'Philemon', '2 John', '3 John', 'Jude']; // one chapter: a number is a verse
  // "Hosea 6:1-2, 5-6, 4:6" -> { book, parts: [[6,1,2],[6,5,6],[4,6,6]] }; a whole chapter has no verses, a whole book no parts. Several books are split by ";"
  function spots(ref) {
    return ref.split(/; (?=\d? ?[A-Z])/).map(s => {
      const m = s.match(/^((?:[123] )?[A-Z][A-Za-z ]*?\.?)(?: (\d.*))?$/), b = m && bookOf(m[1]); if (!b) return null;
      let ch = ONE.includes(b) ? 1 : 0; const parts = [];
      (m[2] || '').split(/[,;&]/).map(x => x.replace(/\s+/g, '')).filter(Boolean).forEach(x => {
        const k = x.match(/^(?:(\d+):)?(\d+)[ab]?(?:[-–](\d+))?/); if (!k) return; const from = +k[2], to = +(k[3] || k[2]);
        if (k[1]) ch = +k[1];
        if (ch) parts.push([ch, from, to]); else for (let c = from; c <= to; c++) parts.push([c]);
      }); return { b, parts };
    }).filter(Boolean);
  }
  const chapters = b => CHAP[BOOKS.indexOf(b)], shortName = b => b === 'Psalms' ? 'Psalm' : b;
  const title = x => shortName(x.b) + (chapters(x.b) > 1 ? ' ' + x.c : '');
  const esv = x => `https://www.bible.com/bible/59/${CODES[BOOKS.indexOf(x.b)]}.${x.c}.ESV`; // bible.com opens the whole chapter
  const open = (ref, text, label) => `<a href="${esv(pages(ref)[0][0])}" data-ref="${esc(ref)}"${label ? ` data-name="${esc(label)}" aria-label="Read ${esc(label)}"` : ''} target="_blank" rel="noopener">${esc(text || ref)}</a>`;
  // one page of the window holds a question's verses, or one chapter
  function pages(ref) {
    const all = spots(ref).flatMap(x => x.parts.length ? x.parts.map(([c, a, z]) => ({ b: x.b, c, a, z })) : Array.from({ length: chapters(x.b) }, (_, k) => ({ b: x.b, c: k + 1 })));
    return all.every(x => x.a) ? [all] : all.map(x => [x]);
  }
  const got = {}, file = b => got[b] || (got[b] = fetch('bible/' + b.replace(/ /g, '') + '.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(e => { delete got[b]; throw e; }));
  const kjv = page => Promise.all(page.map(async x => { const C = (await file(x.b))[x.c - 1] || [], out = []; for (let v = x.a || 1; v <= Math.min(x.z || C.length, C.length); v++) out.push([v, C[v - 1]]); return out; }));
  let vwant = 0, vp = null; // vp: { title, pages, at, hit }
  function verses(ref, label) { vp = { title: nice(label || ref), pages: pages(ref), at: 0 }; openModal('dgVerse', 'dgVX'); turn(); }
  async function turn(focus) {
    const n = ++vwant, o = vp, page = o.pages[o.at], many = o.pages.length > 1, box = $('dgVB');
    $('dgVT').textContent = o.title; $('dgVW').hidden = true; box.innerHTML = '<p class="sub">Loading…</p>';
    $('dgVP').hidden = !o.at; $('dgVN').textContent = o.at === o.pages.length - 1 ? 'Close' : 'Next chapter'; if (focus) $('dgVT').focus({ preventScroll: true });
    const to = (x, t) => `<a href="${esv(x)}" target="_blank" rel="noopener" aria-label="Read ${esc(title(x))} in ESV on bible.com">${esc(t)}</a>`;
    const chs = page.filter((x, i) => page.findIndex(y => y.b === x.b && y.c === x.c) === i);
    $('dgVE').innerHTML = chs.length === 1 ? to(chs[0], 'Read in ESV') : '<span>Read in ESV:</span>' + chs.map(x => to(x, title(x))).join('');
    $('dgVerse').querySelector('.sheet').scrollTop = $('dgVerse').scrollTop = 0;
    let parts; try { parts = await kjv(page); } catch (e) { parts = null; } if (n !== vwant) return;
    if (!parts) { box.innerHTML = '<p>The verses could not be loaded. Check your internet connection, then try again.</p>'; return; }
    let was = ''; const head = many || page.length > 1;
    box.innerHTML = parts.map((l, i) => { const t = title(page[i]), h = t === was ? '<hr>' : head && !(many && t === o.title) ? `<h3>${esc(t)}</h3>` : ''; was = t;
      return h + l.map(([v, s]) => `<p${o.hit && o.hit.some(y => v >= y.a && v <= y.z) ? ' class="hit"' : ''}><b>${v}</b>${esc(s)}</p>`).join(''); }).join('');
    const one = page[0].a && page.every(x => x.b === page[0].b && x.c === page[0].c); $('dgVW').hidden = !one;
    if (one) $('dgVW').onclick = () => { vp = { title: title(page[0]), pages: [[{ b: page[0].b, c: page[0].c }]], at: 0, hit: page }; turn(true); };
    const hit = box.querySelector('.hit'); if (hit) hit.scrollIntoView({ block: 'center' });
  }
  $('dgVN').onclick = () => { if (vp.at < vp.pages.length - 1) { vp.at++; turn(true); } else closeModal('dgVerse'); };
  $('dgVP').onclick = () => { vp.at--; turn(true); };
  $('dgVX').onclick = () => closeModal('dgVerse');
  document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('.dgp a[data-ref]'); if (!a || e.ctrlKey || e.metaKey) return; e.preventDefault(); verses(a.dataset.ref, a.dataset.name); });

  /* ---------- the Bible Reading Journal ---------- */
  // Book-at-a-Time Bible Reading Plan, (c) 2001, 2004 Mark Bogart and Peter Mayberry. Free to reprint for noncommercial use.
  // Each month has the first and the second reading of 25 days; days 7, 14 and 21 are for reflection, after day 28 there is nothing new.
  const PLAN = [
    ['Genesis 1-2,3-5,6-9,10-11,12-14,15-17,18-20,21-23,24-26,27-29,30-32,33-36,37-39,40-42,43-46,47-50;Mark 1-3,4-6,7-9,10-12,13-16;Exodus 1-4,5-8,9-11,12-14','Psalm 1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18:1-24,18:25-50,19,20,21,22:1-11,22:12-31,23'],
    ['Exodus 15-17,18-20,21-24,25-27,28-31,32-34,35-37,38-40;Acts 1-3,4-6,7-9,10-12,13-15,16-18,19-21,22-25,26-28;Leviticus 1-4,5-8,9-11,12-14,15-18,19-21,22-24,25-27','Proverbs 1,2,3,4,5,6,7,8,9,10:1-16,10:17-32,11:1-15,11:16-31,12:1-14,12:15-28,13:1-12,13:13-25,14:1-18,14:19-35,15:1-17,15:18-33,16:1-16,16:17-33,17:1-14,17:15-28'],
    ['Hebrews 1-3,4-6,7-10,11-13;Numbers 1-3,4-7,8-10,11-14,15-17,18-21,22-24,25-27,28-30,31-33,34-36;Galatians 1-3,4-6;Deuteronomy 1-4,5-7,8-10,11-13,14-16,17-19,20-22,23-26','Psalm 24,25,26,27,28,29,30,31,32,33,34,35,36,37:1-22,37:23-40,38,39,40,41,42,43,44,45,46,47'],
    ['Deuteronomy 27-30,31-34;James 1-2,3-5;Joshua 1-3,4-6,7-9,10-12,13-15,16-18,19-21,22-24;Matthew 1-4,5-7,8-10,11-13,14-16,17-19,20-22,23-25,26-28;Judges 1-3,4-6,7-9,10-12','Psalm 48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69:1-18,69:19-36,70,71'],
    ['Judges 13-15,16-18,19-21;Romans 1-3,4-5,6-8,9-11,12-13,14-16;Ruth;Ephesians 1-3,4-6;1 Samuel 1-3,4-6,7-9,10-12,13-15,16-19,20-22,23-25,26-28,29-31;Philippians;2 Samuel 1-3,4-7','Proverbs 18,19:1-14,19:15-29,20:1-15,20:16-30,21:1-16,21:17-31,22:1-16,22:17-29,23:1-18,23:19-35,24:1-22,24:23-34,25:1-14,25:15-28,26:1-16,26:17-28,27:1-14,27:15-27,28:1-14,28:15-28,29:1-14,29:15-27,30,31'],
    ['2 Samuel 8-10,11-13,14-17,18-20,21-24;Colossians;1 Kings 1-3,4-6,7-9,10-12,13-15,16-19,20-22;Jonah;Philemon;2 Kings 1-4,5-7,8-11,12-14,15-18,19-21,22-25;Luke 1-3,4-6,7-9','Psalm 72,73,74,75,76,77,78:1-39,78:40-72,79,80,81,82,83,84,85,86,87,88,89:1-18,89:19-52,90,91,92,93,94'],
    ['Luke 10-12,13-15,16-18,19-21,22-24;Amos 1-3,4-6,7-9;1 Chronicles 1-4,5-8,9-11,12-14,15-17,18-20,21-23,24-26,27-29;Hosea 1-4,5-8,9-11,12-14;1 Corinthians 1-2,3-5,6-8,9-11','Ecclesiastes 1,2,3,4,5,6,7,8,9,10,11,12;Song of Songs 1,2,3,4,5,6,7,8;Psalm 95,96,97,98,99'],
    ['1 Corinthians 12-14,15-16;2 Chronicles 1-4,5-7,8-11,12-15,16-18,19-21,22-24,25-27,28-30,31-33,34-36;Obadiah;2 Corinthians 1-3,4-6,7-9,10-13;Ezra 1-4,5-7,8-10;Nehemiah 1-3,4-7,8-10,11-13','Psalm 100,101,102,103,104:1-23,104:24-35,105,106:1-23,106:24-48,107,108,109,110,111,112,113,114,115,116,117,118:1-14,118:15-29,119:1-16,119:17-32,119:33-48'],
    ['1 Timothy 1-3,4-6;Esther 1-3,4-7,8-10;2 Timothy;Job 1-3,4-6,7-9,10-12,13-15,16-18,19-21,22-24,25-27,28-30,31-33,34-36,37-39,40-42;Titus;Jeremiah 1-3,4-6,7-9,10-12','Psalm 119:49-64,119:65-80,119:81-96,119:97-112,119:113-128,119:129-144,119:145-160,119:161-176,120,121,122;Isaiah 1,2,3,4,5,6,7,8,9,10,11,12,13,14'],
    ['Jeremiah 13-15,16-18,19-21,22-24,25-27,28-30,31-33,34-36,37-39,40-42,43-46,47-49,50-52;Lamentations 1-2,3-5;1 John 1-3,4-5;2 & 3 John;1 Peter 1-3,4-5;Ezekiel 1-4,5-7,8-11,12-15,16-19','Isaiah 15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39'],
    ['Ezekiel 20-23,24-26,27-30,31-34,35-38,39-42,43-45,46-48;John 1-3,4-6,7-9,10-12,13-15,16-18,19-21;Daniel 1-3,4-6,7-9,10-12;1 Thessalonians 1-2,3-5;Joel;Micah 1-3,4-5,6-7','Psalm 123-124,125-126,127,128-129,130-131,132,133-134,135,136,137,138,139,140,141,142,143,144,145,146,147,148,149,150;Isaiah 40,41'],
    ['2 Thessalonians;Nahum;2 Peter;Habakkuk;Zephaniah;Jude;Haggai;Zechariah 1-3,4-6,7-9,10-12,13-14;Malachi 1-2,3-4;Revelation 1-2,3-4,5-6,7-8,9-10,11-12,13-14,15-16,17-18,19-20,21-22','Isaiah 42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66']];
  const READ = PLAN.map(m => m.map(c => c.split(';').flatMap(s => { const k = s.match(/^(.*?)(?: (\d[\d:,-]*))?$/); return k[2] ? k[2].split(',').map(r => k[1] + ' ' + r) : [k[1]]; })));
  const rest = n => n === 7 || n === 14 || n === 21, nth = n => n - 1 - Math.min(3, Math.floor(n / 7)); // day of the month -> which of the 25
  const ALL = 600, place = (m, n, i) => m * 56 + (n - 1) * 2 + i;
  const today = () => { const t = new Date(); return [String(t.getFullYear()), t.getMonth(), t.getDate()]; };
  let mon = -1, pick = null; // the month on screen; the day in the card on top, when it isn't today
  const ticks = y => d.bible[y] || '', on = (y, k) => ticks(y)[k] === '1', total = s => s.split('1').length - 1;
  function put(y, k, v) { const l = ticks(y).padEnd(672, '0').split(''); l[k] = v ? '1' : '0'; d.bible[y] = l.join(''); }
  const nice = s => s.replace(/-/g, '\u2060–\u2060');
  const reads = r => open(r === '2 & 3 John' ? '2 John; 3 John' : r, 'Read', r);
  const box = (y, m, n, i, big) => { const k = place(m, n, i), r = READ[m][i][nth(n)];
    return `<label class="dgtick"><input type="checkbox" data-k="${k}"${on(y, k) ? ' checked' : ''}${ro ? ' disabled' : ''}><span>${esc(nice(r))}</span></label>` + (big ? reads(r) : ''); };
  function firstOpen(y) { for (let m = 0; m < 12; m++) for (let n = 1; n <= 28; n++) if (!rest(n) && !(on(y, place(m, n, 0)) && on(y, place(m, n, 1)))) return [m, n]; return null; }
  const before = (a, b) => a[0] * 40 + a[1] < b[0] * 40 + b[1];
  function bible() {
    const el = $('dgBible'), [y, tm, td] = today(); if (mon < 0) mon = tm;
    if (state === 'old') { el.innerHTML = oldScript('The Bible Reading Journal is'); return; }
    const [m, n] = pick || [tm, td], isToday = m === tm && n === td, s = ticks(y), all = total(s), f = firstOpen(y);
    const focus = el.contains(document.activeElement) && document.activeElement.dataset, back = focus && (focus.k != null ? `[data-k="${focus.k}"]` : focus.m != null ? `[data-m="${focus.m}"]` : focus.step != null ? `[data-step="${focus.step}"]` : '');
    const inTop = back && document.activeElement.closest('.dgday');
    const day = n > 28 ? '<p class="dgrest">No new reading today. Catch up on a reading you missed, or read a favorite passage again.</p>' : rest(n) ? '<p class="dgrest">Reflection day. Think again about a passage that spoke to you this week, or catch up on a reading you missed.</p>'
      : `<div class="dgtwo">${box(y, m, n, 0, 1)}</div><div class="dgtwo">${box(y, m, n, 1, 1)}</div>`;
    let rows = ''; for (let k = 1; k <= 28; k++) rows += `<li${k === td && mon === tm ? ' class="now"' : ''}><button type="button" data-day="${k}" aria-label="Show ${MONTH[mon]} ${k}">${k}</button>` + (rest(k) ? '<span class="dgref2">Reflection</span>' : box(y, mon, k, 0) + box(y, mon, k, 1)) + '</li>';
    const mine2 = total(s.slice(mon * 56, mon * 56 + 56));
    el.innerHTML = `<p class="dglead">Read the whole Bible in ${y}. There are two readings a day. Tick each one when you have read it.</p>
      <div class="card dgday"><div class="dgdh"><button type="button" data-step="-1" aria-label="Day before"${m === 0 && n === 1 ? ' disabled' : ''}>‹</button><h3>${isToday ? 'Today, ' : ''}${MONTH[m]} ${n}</h3><button type="button" data-step="1" aria-label="Day after"${m === 11 && n >= 28 ? ' disabled' : ''}>›</button></div>${day}</div>
      ${!isToday ? '<button type="button" class="dglink" data-today="1">Back to today</button>' : f && before(f, [tm, td]) ? '<button type="button" class="dglink" data-first="1">Show the first day not finished yet</button>' : ''}
      <p class="dgnum">${all === ALL ? 'You have read the whole Bible this year.' : all + ' of ' + ALL + ' readings done'}</p>${bar(all, ALL)}
      <div class="dgmon" role="group" aria-label="Month">${MONTH.map((x, i) => `<button type="button" data-m="${i}" aria-pressed="${i === mon}" aria-label="${x}${total(s.slice(i * 56, i * 56 + 56)) === 50 ? ', finished' : ''}">${x.slice(0, 3)}${total(s.slice(i * 56, i * 56 + 56)) === 50 ? CHECK : ''}</button>`).join('')}</div>
      <div class="dgmh"><h3>${MONTH[mon]}</h3><span>${mine2 === 50 ? 'Finished' : mine2 + ' of 50'}</span></div>
      <ol class="card dgrows">${rows}</ol>${ro ? ONLY : `<p class="dgsave" role="status">${esc(note)}</p>`}
      <details class="dgabout"><summary>About this plan</summary><p>The first reading alternates between Old and New Testament books, three or four chapters a day. The Gospels are spread throughout the year.</p><p>The second reading takes you through a chapter or so of the wisdom books and Isaiah.</p><p>Each month has only 25 readings, so you have several days to think more deeply about a passage, to catch up, or to read a favorite passage again.</p><p>The list starts again every January.</p><p class="sub">Book-at-a-Time Bible Reading Plan, © 2001, 2004 Mark Bogart and Peter Mayberry. For noncommercial use.</p></details>`;
    if (back) { const e = (el.querySelector(inTop ? '.dgday' : '.dgrows,.dgmon') || el).querySelector(back) || el.querySelector((inTop ? '.dgday ' : '') + back); if (e) e.focus({ preventScroll: true }); }
  }
  $('dgBible').addEventListener('change', e => { const k = e.target.dataset.k; if (k == null || ro) return;
    const y = today()[0]; put(y, +k, e.target.checked); (d.pend.bible[y] = d.pend.bible[y] || {})[k] = e.target.checked ? 1 : 0; keep(); later(900); const o = $('dgBible').querySelector('.dgabout').open; bible(); $('dgBible').querySelector('.dgabout').open = o; });
  $('dgBible').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const [, tm, td] = today(), x = b.dataset;
    if (x.m != null) mon = +x.m;
    else if (x.today) { pick = null; mon = tm; }
    else if (x.first) { pick = firstOpen(today()[0]); mon = pick[0]; }
    else if (x.day) { pick = [mon, +x.day]; bible(); $('dgBible').querySelector('.dgday').scrollIntoView({ block: 'center' }); return; }
    else if (x.step) { let [m, n] = pick || [tm, td]; n += +x.step; if (n < 1) { m--; n = 28; } else if (n > 28 && !(m === tm && n <= td)) { m++; n = 1; } if (m < 0 || m > 11) return; pick = m === tm && n === td ? null : [m, n]; mon = m; }
    else return; bible();
  });

  /* ---------- Individual Progress (#dgprog?p=name): how much each person has done, for Super Users and DGroup Leaders. Never the answers ---------- */
  let prog = null, pstate = '', pasked = 0, pwho = '', find = '', pshown = '';
  async function getProg() {
    if (pwho !== me()) { prog = null; pstate = ''; pasked = 0; pwho = me(); find = ''; } if (!me() || Date.now() - pasked < 15000) return; pasked = Date.now(); const who = pwho;
    try { const j = await BHBC.call('dgprog', {}); if (who !== me()) return; if (j.ok) { prog = j; pstate = ''; } else { pstate = /Unknown action/.test(j.error) ? 'old' : 'error'; pasked = 0; } }
    catch (e) { pstate = 'error'; pasked = 0; }
    draw();
  }
  const lastOn = t => { const x = new Date(t), y = new Date(); return 'Last active ' + x.getDate() + ' ' + MONTH[x.getMonth()] + (x.getFullYear() === y.getFullYear() ? '' : ' ' + x.getFullYear()); };
  const line = (t, n, of, what) => `<small>${t}: ${n === of ? 'finished' : n + ' of ' + of + (what ? ' ' + what : '')}</small>${bar(n, of)}`;
  function progress() {
    const el = $('dgProg'), B = d.text ? parse() : [];
    if (!prog || (!B.length && !loaded)) { el.innerHTML = pstate === 'old' ? oldScript('Individual Progress is') : pstate === 'error' ? blank('The progress could not be loaded.', 'Check your internet connection, then open this page again.') : blank('Loading…'); return; }
    const all = B.flatMap(b => b.q), sum = l => l.reduce((a, b) => a + b, 0), P = prog.people.map(p => { const s = new Set(p.q.map(String)); return { p, s, q: all.filter(x => s.has(x)).length, b: sum(p.b) }; }).sort((x, y) => x.p.name.localeCompare(y.p.name));
    const name = new URLSearchParams(location.hash.split('?')[1] || '').get('p'), one = name && P.find(x => x.p.name === name), to = x => '#dgprog?p=' + encodeURIComponent(x.p.name);
    const moved = pshown !== (name || ''); pshown = name || '';
    if (one) { const inB = q => q.filter(x => one.s.has(x)).length;
      el.innerHTML = `<a class="tlback" href="#dgprog">Everyone</a><div class="dgwho">${BHBC_AVL(one.p.name)}<div><h2>${esc(one.p.name)}</h2><p>${one.p.at ? lastOn(one.p.at) : 'Not started yet'}</p></div></div>
        ${B.length ? `<div class="dgmh"><h3>Study Lessons</h3><span>${one.q} of ${all.length} answered</span></div>` + B.map((b, i) => `<details class="card dgbk"><summary><span class="dgt"><b>Book ${i + 1}: ${esc(b.n)}</b>${(n => `<small>${n ? count(n, b.q.length) : 'Not started yet'}</small>${bar(n, b.q.length)}`)(inB(b.q))}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary><ul>${b.l.map(l => { const n = inB(l.q); return `<li><span>${esc(l.n)}</span><em>${n === l.q.length ? 'Finished' : n + ' of ' + l.q.length}</em></li>`; }).join('')}</ul></details>`).join('') : ''}
        <div class="dgmh"><h3>Bible Reading ${esc(prog.year)}</h3><span>${one.b} of ${ALL} readings</span></div><div class="card dgbk"><ul>${MONTH.map((m, i) => { const n = one.p.b[i] || 0; return `<li><span>${m}</span><em>${n === 50 ? 'Finished' : n + ' of 50'}</em></li>`; }).join('')}</ul></div>`;
    } else { const on = P.filter(x => x.q || x.b), off = P.filter(x => !x.q && !x.b);
      if (moved || !$('dgFind')) el.innerHTML = `<p class="dglead">See how far each person is. Their answers stay private.</p><p class="dgnum">${on.length} of ${plural(P.length, 'person').replace('persons', 'people')} started</p>${bar(on.length, P.length)}<label class="vh" for="dgFind">Find a person</label><input id="dgFind" type="search" autocomplete="off" placeholder="Find a person" value="${esc(find)}"><div id="dgPeople"></div>`;
      const f = find.trim().toLowerCase(), hit = l => l.filter(x => x.p.name.toLowerCase().includes(f)), a = hit(on), z = hit(off);
      $('dgPeople').innerHTML = (a.length ? '<div class="card dglist dgppl">' + a.map(x => `<a href="${to(x)}">${BHBC_AVL(x.p.name)}<span class="dgt"><b>${esc(x.p.name)}</b>${all.length ? line('Study Lessons', x.q, all.length) : ''}${line('Bible Reading', x.b, ALL)}<small class="dgat">${lastOn(x.p.at)}</small></span></a>`).join('') + '</div>' : '') +
        (z.length ? `<div class="dgmh"><h3>Not started yet</h3><span>${z.length}</span></div><div class="card dglist dgnone">${z.map(x => `<div>${BHBC_AVL(x.p.name)}<b>${esc(x.p.name)}</b></div>`).join('')}</div>` : '') + (a.length || z.length ? '' : blank('No one with that name.'));
    }
    if (window.BHBC_PIC) BHBC_PIC.rest(el); if (moved) scrollTo(0, 0);
  }
  $('dgProg').addEventListener('input', e => { if (e.target.id === 'dgFind') { find = e.target.value; progress(); } });

  // for Add Lesson (js/dglesson.js)
  window.BHBC_DG = { books: () => d.text ? parse() : [], added: () => d.added || [], page, reload: () => { asked = 0; return get(); },
    link: id => { const a = (d.added || []).find(x => x.id === id); return a ? link(a.b + 1, a.l + 1) : '#study'; }, onlyRefs: s => /\d/.test(s) && !/[A-Za-z]{2}/.test(s.replace(REF, '').replace(/\b(and|cf|see|read|vv?)\b/gi, '')) && s.replace(REF, '') !== s };
  let loaded = false;
  function draw() { loaded = loaded || asked > 0; const v = document.body.dataset.view; if (v === 'study') study(); else if (v === 'bible') bible(); else if (v === 'dgprog') progress(); }
  function show(e) { const v = document.body.dataset.view; if (e && e.type === 'viewchange' && note === 'Saved') note = ''; if (v !== 'study') shown = ''; if (v !== 'dgprog') pshown = ''; if (v !== 'study' && v !== 'bible' && v !== 'dgprog') { if (waiting()) send(); return; } mine(); if (v === 'bible' && !$('dgBible').dataset.on) { $('dgBible').dataset.on = 1; } draw(); get(); if (v === 'dgprog') getProg(); }
  document.addEventListener('viewchange', show);
  document.addEventListener('bhbcdata', () => { mine(); if (waiting()) later(500); show(); });
  show();
})();
