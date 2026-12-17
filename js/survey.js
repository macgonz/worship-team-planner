/* Surveys: people with "Survey" in the Access tab's Extra tabs column (and the Super User) make them.
   Everyone who logs in sees an open survey on the Me tab until they answer it or it closes.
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
  const TYPES = [['text', 'Short answer'], ['long', 'Long answer'], ['one', 'Choose one'], ['many', 'Choose any'], ['rating', 'Rating 1–5'], ['yesno', 'Yes / No']];
  const hasOpts = t => t === 'one' || t === 'many';

  let sv = { todo: [], edit: false, all: [] };
  const c0 = load(SKEY);
  if (c0 && c0.me === me() && c0.sv) sv = c0.sv;
  let busyNow = 0; // ignore incoming data while one of our own saves is on the way

  document.addEventListener('bhbcdata', e => {
    const d = e.detail || {};
    if (!d.surveys || busyNow) return;
    sv = Object.assign({ todo: [], edit: false, all: [] }, d.surveys);
    store(SKEY, { me: me(), sv });
    renderMe(); render();
  });
  const refresh = () => { if (typeof window.pull === 'function') window.pull(); };

  /* ---------- Me tab: surveys to answer ---------- */
  function renderMe() {
    const box = $('meSurvey');
    const n = me() ? sv.todo.length : 0, tab = $('t-me');
    tab.classList.toggle('svdot', n > 0);
    tab.setAttribute('aria-label', n ? 'Me, ' + n + (n === 1 ? ' survey' : ' surveys') + ' to answer' : 'Me');
    if (!me() || !sv.todo.length) { box.innerHTML = ''; return; }
    box.innerHTML = sv.todo.map(s =>
      `<div class="card svnote"><div class="svnb"><p class="eyebrow">New survey</p><b>${esc(s.title)}</b>` +
      `<p class="sub">${esc([s.desc, closesTxt(s.closes)].filter(Boolean).join(' · '))}</p></div>` +
      `<button class="pri" data-ans="${esc(s.id)}">Answer now</button></div>`).join('');
  }
  $('meSurvey').addEventListener('click', e => { const b = e.target.closest('[data-ans]'); if (b) openAnswer(b.dataset.ans); });

  /* ---------- answering ---------- */
  let A = null;
  function field(q, i) {
    const n = 'sva' + i, req = q.req ? ' <span class="svreq" aria-label="required">*</span>' : '';
    const legend = `<legend>${esc(q.q)}${req}</legend>`;
    const pick = (type, vals, labels) => `<fieldset class="svf" data-q="${esc(q.id)}">${legend}<div class="svchoices">` +
      vals.map((v, j) => `<label class="chip svc"><input type="${type}" name="${n}" value="${esc(v)}"> ${esc(labels ? labels[j] : v)}</label>`).join('') + '</div></fieldset>';
    if (q.type === 'one') return pick('radio', q.opts);
    if (q.type === 'many') return pick('checkbox', q.opts);
    if (q.type === 'yesno') return pick('radio', ['Yes', 'No']);
    if (q.type === 'rating') return pick('radio', ['1', '2', '3', '4', '5']).replace('<div class="svchoices">', '<div class="svchoices svrate">') .replace('</fieldset>', '<p class="hint">1 = low, 5 = high</p></fieldset>');
    const box = q.type === 'long' ? `<textarea id="${n}" rows="4" maxlength="2000"></textarea>` : `<input id="${n}" autocomplete="off" maxlength="2000">`;
    return `<div class="svf" data-q="${esc(q.id)}"><label for="${n}">${esc(q.q)}${req}</label>${box}</div>`;
  }
  function openAnswer(id) {
    const s = sv.todo.find(x => x.id === id); if (!s) return;
    A = s;
    $('svATitle').textContent = s.title;
    $('svADesc').textContent = s.desc || ''; $('svADesc').hidden = !s.desc;
    $('svANote').textContent = s.anon ? 'Anonymous: your name is not saved with your answers.' : 'Your name (' + me() + ') is saved with your answers.';
    $('svForm').innerHTML = s.qs.map(field).join('');
    $('svAMsg').textContent = '';
    openModal('svAnswer', s.qs.length ? null : 'svALater');
  }
  function collect() {
    const a = {}, missing = [];
    A.qs.forEach((q, i) => {
      const box = $('svForm').querySelector(`[data-q="${CSS.escape(q.id)}"]`);
      let v;
      if (q.type === 'many') v = [...box.querySelectorAll('input:checked')].map(x => x.value);
      else if (q.type === 'one' || q.type === 'yesno' || q.type === 'rating') { const c = box.querySelector('input:checked'); v = c ? c.value : ''; }
      else v = $('sva' + i).value.trim();
      const empty = Array.isArray(v) ? !v.length : !v;
      box.classList.toggle('bad', q.req && empty);
      if (q.req && empty) missing.push(box);
      a[q.id] = v;
    });
    return { a, missing };
  }
  $('svALater').onclick = () => closeModal('svAnswer');
  $('svASend').onclick = e => {
    if (!A) return;
    const { a, missing } = collect();
    if (missing.length) { $('svAMsg').textContent = 'Please answer the questions marked *.'; missing[0].scrollIntoView({ block: 'center' }); return; }
    $('svAMsg').textContent = '';
    const s = A;
    busy(e.currentTarget, 'Sending…', async () => {
      let j;
      busyNow++;
      try { j = await BHBC.call('save', { ops: [{ t: 'answer', id: s.id, a }] }); }
      catch (err) { $('svAMsg').textContent = 'Not sent. Check your internet and try again.'; return; }
      finally { busyNow--; }
      if (!j.ok) { $('svAMsg').textContent = j.error || 'Not sent. Please try again.'; return; }
      sv.todo = sv.todo.filter(x => x.id !== s.id); store(SKEY, { me: me(), sv });
      closeModal('svAnswer'); renderMe();
      toast(j.rejected ? 'This survey is closed, or you already answered it.' : 'Thank you! Your answers were sent.');
      refresh();
    });
  };

  /* ---------- Survey tab (for the people who make surveys) ---------- */
  function render() {
    const list = $('svList');
    $('svAdd').hidden = !sv.edit;
    if (!sv.edit) { list.innerHTML = '<div class="card pad"><p class="sub">Only people with Survey access can make surveys.</p></div>'; return; }
    const all = sv.all.slice().reverse();
    if (!all.length) { list.innerHTML = '<div class="card pad"><p><b>No surveys yet.</b></p><p class="sub">Tap <b>+ Add survey</b> to make one. It shows on everyone’s Me tab until they answer.</p></div>'; return; }
    list.innerHTML = all.map(s => {
      const n = s.resp.length;
      const meta = [n + (n === 1 ? ' response' : ' responses'), s.qs.length + (s.qs.length === 1 ? ' question' : ' questions'), s.anon ? 'Anonymous' : '', closesTxt(s.closes), s.by ? 'by ' + s.by : ''].filter(Boolean).join(' · ');
      const pill = s.isOpen ? '<span class="pill ok">Open</span>' : '<span class="pill w">Closed</span>';
      return `<div class="card svcard" data-id="${esc(s.id)}"><div class="svhead"><b>${esc(s.title)}</b>${pill}</div>` +
        (s.desc ? `<p class="sub">${esc(s.desc)}</p>` : '') + `<p class="sub svmeta">${esc(meta)}</p>` +
        `<div class="svbtns"><button class="pri" data-act="res">Results</button><button data-act="edit">Edit</button>` +
        `<button data-act="open">${s.open ? 'Close' : 'Reopen'}</button><button class="linkb ghostwarn" data-act="del">Delete</button></div></div>`;
    }).join('');
  }
  async function op(o, btn, label) {
    busyNow++;
    try {
      return await busy(btn, label, async () => {
        const j = await BHBC.call('save', { ops: [o] });
        if (!j.ok) throw Object.assign(new Error(j.error), { userMessage: j.error || 'Not saved. Please try again.' });
        if (j.rejected) { toast('Your account can’t change surveys.'); return false; }
        return true;
      });
    } finally { busyNow--; }
  }
  $('svList').addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const s = sv.all.find(x => x.id === b.closest('[data-id]').dataset.id); if (!s) return;
    const act = b.dataset.act;
    if (act === 'res') return openResults(s);
    if (act === 'edit') {
      if (s.resp.length && !confirm(s.resp.length + (s.resp.length === 1 ? ' person has' : ' people have') + ' already answered. Answers already sent stay as they are. Change the survey anyway?')) return;
      return openEdit(s);
    }
    if (act === 'open') {
      if (!s.open && s.closes && dOf(s.closes) < today()) { toast('Its close date has passed. Tap Edit to change the date first.'); return; }
      if (await op({ t: 'survey', id: s.id, open: !s.open }, b, s.open ? 'Closing…' : 'Opening…')) {
        s.open = !s.open; s.isOpen = s.open && (!s.closes || dOf(s.closes) >= today());
        store(SKEY, { me: me(), sv }); render(); toast(s.open ? 'Survey reopened.' : 'Survey closed. It no longer shows on the Me tab.'); refresh();
      }
      return;
    }
    if (act === 'del') {
      if (!confirm('Delete “' + s.title + '”? Its answers stay on the Surveys tab of the spreadsheet.')) return;
      if (await op({ t: 'survey', del: s.id }, b, 'Deleting…')) {
        sv.all = sv.all.filter(x => x !== s); sv.todo = sv.todo.filter(x => x.id !== s.id);
        store(SKEY, { me: me(), sv }); render(); renderMe(); toast('Survey deleted.'); refresh();
      }
    }
  });
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };

  /* ---------- making / changing a survey ---------- */
  let E = null;
  function openEdit(s) {
    E = s ? { id: s.id, isNew: false, open: s.open, qs: s.qs.map(q => Object.assign({}, q, { opts: (q.opts || []).slice() })) }
      : { id: newId(), isNew: true, open: true, qs: [{ id: 'q1', type: 'text', q: '', opts: [], req: true }] };
    $('svETitle').textContent = s ? 'Change survey' : 'New survey';
    $('svTitle').value = s ? s.title : ''; $('svDesc').value = s ? s.desc : '';
    $('svAnon').checked = !!(s && s.anon); $('svCloses').value = s && s.closes ? isoOf(dOf(s.closes)) : '';
    $('svCloses').min = isoOf(today());
    $('svESave').textContent = s ? 'Save' : 'Publish';
    $('svEMsg').textContent = '';
    drawQs(); openModal('svEdit', 'svTitle');
  }
  function drawQs() {
    $('svQs').innerHTML = E.qs.map((q, i) => `<div class="svq" data-i="${i}">` +
      `<div class="svqh"><b>Question ${i + 1}</b><span class="svqmove">` +
      `<button class="svmv" data-q="up" aria-label="Move question ${i + 1} up"${i ? '' : ' disabled'}>↑</button>` +
      `<button class="svmv" data-q="down" aria-label="Move question ${i + 1} down"${i < E.qs.length - 1 ? '' : ' disabled'}>↓</button>` +
      `<button class="linkb ghostwarn" data-q="rm"${E.qs.length > 1 ? '' : ' disabled'}>Remove</button></span></div>` +
      `<input class="svqq" aria-label="Question ${i + 1}" placeholder="Type the question" value="${esc(q.q)}" maxlength="300">` +
      `<div class="svqrow"><select class="svqt" aria-label="Answer type for question ${i + 1}">${TYPES.map(([v, l]) => `<option value="${v}"${v === q.type ? ' selected' : ''}>${l}</option>`).join('')}</select>` +
      `<label class="chip ck"><input type="checkbox" class="svqr"${q.req ? ' checked' : ''}> Required</label></div>` +
      `<textarea class="svqo" rows="3" aria-label="Choices for question ${i + 1}, one per line" placeholder="Choices, one per line"${hasOpts(q.type) ? '' : ' hidden'}>${esc(q.opts.join('\n'))}</textarea>` +
      '</div>').join('');
  }
  function readQs() {
    $('svQs').querySelectorAll('.svq').forEach(el => {
      const q = E.qs[+el.dataset.i];
      q.q = el.querySelector('.svqq').value.trim(); q.type = el.querySelector('.svqt').value; q.req = el.querySelector('.svqr').checked;
      q.opts = el.querySelector('.svqo').value.split('\n').map(x => x.trim()).filter(Boolean);
    });
  }
  $('svQs').addEventListener('change', e => { if (e.target.classList.contains('svqt')) e.target.closest('.svq').querySelector('.svqo').hidden = !hasOpts(e.target.value); });
  $('svQs').addEventListener('click', e => {
    const b = e.target.closest('[data-q]'); if (!b) return;
    readQs(); const i = +b.closest('.svq').dataset.i, a = b.dataset.q;
    if (a === 'rm') E.qs.splice(i, 1);
    else { const j = a === 'up' ? i - 1 : i + 1; [E.qs[i], E.qs[j]] = [E.qs[j], E.qs[i]]; }
    drawQs();
  });
  $('svAddQ').onclick = () => {
    readQs();
    let n = E.qs.length + 1; while (E.qs.some(q => q.id === 'q' + n)) n++;
    E.qs.push({ id: 'q' + n, type: 'text', q: '', opts: [], req: false });
    drawQs(); const last = $('svQs').lastElementChild; last.querySelector('.svqq').focus(); last.scrollIntoView({ block: 'nearest' });
  };
  $('svAdd').onclick = () => openEdit(null);
  $('svECancel').onclick = () => closeModal('svEdit');
  $('svESave').onclick = async e => {
    readQs();
    const title = $('svTitle').value.trim(), closes = $('svCloses').value, msg = t => { $('svEMsg').textContent = t; };
    if (!title) { msg('Give the survey a title.'); $('svTitle').focus(); return; }
    const bad = E.qs.findIndex(q => !q.q);
    if (bad >= 0) { msg('Question ' + (bad + 1) + ' needs some text.'); return; }
    const few = E.qs.findIndex(q => hasOpts(q.type) && q.opts.length < 2);
    if (few >= 0) { msg('Question ' + (few + 1) + ' needs at least 2 choices, one per line.'); return; }
    if (closes && dOf(closes) < today()) { msg('The close date has already passed.'); return; }
    const k = closes ? (d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate())(dOf(closes)) : '';
    const put = { id: E.id, title, desc: $('svDesc').value.trim(), anon: $('svAnon').checked, closes: k, open: E.open,
      qs: E.qs.map(q => ({ id: q.id, type: q.type, q: q.q, req: q.req, opts: hasOpts(q.type) ? q.opts : [] })) };
    if (!(await op({ t: 'survey', put }, e.currentTarget, E.isNew ? 'Publishing…' : 'Saving…'))) return;
    const was = sv.all.find(x => x.id === put.id);
    const s = Object.assign(was || { resp: [], by: me() }, put, { isOpen: put.open && (!k || dOf(k) >= today()) });
    if (!was) sv.all.push(s);
    // the maker sees it on their own Me tab too (until they answer)
    const t = sv.todo.find(x => x.id === s.id), td = { id: s.id, title: s.title, desc: s.desc, anon: s.anon, closes: s.closes, qs: s.qs };
    if (t) Object.assign(t, td); else if (!was && s.isOpen) sv.todo.push(td);
    renderMe();
    store(SKEY, { me: me(), sv });
    closeModal('svEdit'); render();
    toast(E.isNew ? 'Survey published. Everyone will see it on their Me tab.' : 'Survey saved.');
    refresh();
  };

  /* ---------- results ---------- */
  let R = null;
  function summary(s) {
    return s.qs.map(q => {
      const vals = s.resp.map(r => ({ v: String(r.a[q.q] == null ? '' : r.a[q.q]), name: r.name })).filter(x => x.v !== '');
      const out = { q, n: vals.length, rows: [], text: [] };
      if (hasOpts(q.type) || q.type === 'yesno' || q.type === 'rating') {
        const keys = q.type === 'yesno' ? ['Yes', 'No'] : q.type === 'rating' ? ['5', '4', '3', '2', '1'] : q.opts.slice();
        const cnt = {}; keys.forEach(k => { cnt[k] = 0; });
        vals.forEach(x => (q.type === 'many' ? q.opts.filter(o => (', ' + x.v + ', ').includes(', ' + o + ', ')) : [x.v]).forEach(k => { cnt[k] = (cnt[k] || 0) + 1; }));
        out.rows = Object.keys(cnt).map(k => [k, cnt[k]]);
        if (q.type === 'rating' && vals.length) out.avg = Math.round(vals.reduce((a, x) => a + Number(x.v), 0) / vals.length * 10) / 10;
      } else out.text = vals;
      return out;
    });
  }
  function openResults(s) {
    R = s; const n = s.resp.length;
    $('svRTitle').textContent = s.title;
    $('svRSub').textContent = [n + (n === 1 ? ' response' : ' responses'), s.anon ? 'Anonymous' : '', s.isOpen ? 'Open' : 'Closed'].filter(Boolean).join(' · ');
    $('svRes').innerHTML = !n ? '<p class="sub">No answers yet.</p>' : summary(s).map(x => {
      let body;
      if (x.rows.length) {
        const max = Math.max(1, ...x.rows.map(r => r[1]));
        body = (x.avg != null ? `<p class="svavg">Average <b>${x.avg}</b> out of 5</p>` : '') + x.rows.map(([k, c]) =>
          `<div class="svbar"><span class="svbl">${esc(x.q.type === 'rating' ? k + ' ★' : k)}</span><span class="svbt"><i style="width:${Math.round(c / max * 100)}%"></i></span><b>${c}</b></div>`).join('');
      } else body = x.text.length ? '<ul class="svtext">' + x.text.map(t => `<li>${esc(t.v)}${t.name ? ` <small>— ${esc(t.name)}</small>` : ''}</li>`).join('') + '</ul>' : '<p class="sub">No answers.</p>';
      return `<div class="svr"><h3>${esc(x.q.q)}</h3><p class="sub">${x.n} of ${n} answered</p>${body}</div>`;
    }).join('') + (!s.anon ? `<div class="svr"><h3>Who answered</h3><p class="sub">${esc(s.resp.map(r => r.name).filter(Boolean).join(', '))}</p></div>` : '');
    openModal('svResults', 'svRClose');
  }
  $('svRClose').onclick = () => closeModal('svResults');
  $('svRCopy').onclick = async () => {
    if (!R) return;
    const n = R.resp.length, lines = [R.title, n + (n === 1 ? ' response' : ' responses') + (R.anon ? ' (anonymous)' : ''), ''];
    summary(R).forEach(x => {
      lines.push(x.q.q);
      if (x.avg != null) lines.push('  Average: ' + x.avg + ' out of 5');
      x.rows.forEach(([k, c]) => lines.push('  ' + k + ': ' + c));
      x.text.forEach(t => lines.push('  - ' + t.v + (t.name ? ' (' + t.name + ')' : '')));
      lines.push('');
    });
    toast((await copyText(lines.join('\n'))) ? 'Results copied.' : 'Could not copy.');
  };

  renderMe(); render();
  window.BHBC_SURV = { get data() { return sv; } };
})();
