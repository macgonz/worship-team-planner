/* Comment button with a counter, for announcements and Pastor's Corner. It opens the comments over the list, so a video goes on
   and the place in the list is kept. A script from before comments on announcements sends no number: then there is no button. */
'use strict';
(function () {
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8), me = () => (BHBC.me && BHBC.me.name) || '';
  const { when, text: links } = BHBC_POST, ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 11.6a8.1 8.1 0 0 1-8.5 7.7 9.4 9.4 0 0 1-3.2-.6L4 20.4l1.3-4a7.2 7.2 0 0 1-1.8-4.8A8.1 8.1 0 0 1 12 3.9a8.1 8.1 0 0 1 8.5 7.7z"/></svg>';
  const say = p => 'Comment on ' + p.title + ', ' + p.nc + (p.nc === 1 ? ' comment' : ' comments');
  const word = n => n > 1 ? 'Comments' : 'Comment'; // Comment, 1 Comment, 2 Comments
  const btn = p => p.nc === undefined || p.draft || (p.st && p.st !== 'live') ? '' : `<button type="button" class="cmb" data-cm="${esc(p.id)}" aria-label="${esc(say(p))}">${ICON}<b>${p.nc || ''}</b><span>${word(p.nc)}</span></button>`;
  const paint = p => document.querySelectorAll('[data-cm]').forEach(b => { if (b.dataset.cm === p.id) { b.setAttribute('aria-label', say(p)); b.querySelector('b').textContent = p.nc || ''; b.querySelector('span').textContent = word(p.nc); } });
  // the rows, as on the page of a post
  const rows = l => `<div class="pccms">${l.map(c => `<div class="pccm${c.wait ? ' wait' : ''}" data-c="${esc(c.id)}">${window.BHBC_AV ? BHBC_AV(c.by) : ''}<div><p class="pccw"><b>${esc(c.by)}</b><small>${c.wait ? 'Sending…' : esc(when(c.at))}</small></p><p class="pcct">${links(c.text)}</p></div>${c.del && !c.wait ? `<button class="linkb" type="button" data-cdel="${esc(c.id)}" aria-label="Delete the comment by ${esc(c.by)}">Delete</button>` : ''}</div>`).join('')}</div>`;

  let C = null; // the open one: { id, find, keep, list (null while loading), n: which request counts }
  const size = () => { const t = $('cmText'); t.style.height = 'auto'; t.style.height = Math.min(140, Math.max(48, t.scrollHeight + 3)) + 'px'; $('cmSend').disabled = !C || !C.list || !t.value.trim(); };
  function draw(err) {
    $('cmList').innerHTML = err ? `<p class="sub pcfirst">${esc(err)}</p><button type="button" id="cmAgain">Try again</button>` : !C.list ? '<p class="sub pcfirst">Loading…</p>' : C.list.length ? rows(C.list) : '<p class="sub pcfirst">Be the first to comment.</p>';
    $('cmTitle').textContent = C.list && C.list.length ? C.list.length + (C.list.length === 1 ? ' comment' : ' comments') : 'Comments'; size();
  }
  function count(c) { const p = c.find(c.id); if (!p || !c.list) return; p.cms = c.list.filter(x => !x.wait); p.nc = p.cms.length; paint(p); c.keep(); }
  const end = () => { $('cmList').scrollTop = $('cmList').scrollHeight; };
  async function get() {
    const c = C, n = ++c.n;
    if (!BHBC.online) { draw('You need internet to see the comments.'); return; }
    try {
      const j = await BHBC.call('pcget', { id: c.id }); if (c !== C || n !== c.n) return;
      if (!j.ok) { draw(j.gone ? 'This post is no longer here.' : j.error || 'Can’t load the comments.'); return; }
      const had = JSON.stringify(c.list), wait = (c.list || []).filter(x => x.wait && !j.comments.some(y => y.id === x.id));
      c.list = j.comments.concat(wait); count(c); if (JSON.stringify(c.list) !== had) { draw(); end(); }
    } catch (e) { if (c === C && n === c.n && !c.list) draw('Can’t load the comments. Check your internet connection.'); }
  }
  function open(p, find, keep) {
    // what this phone already has shows at once; the newest come right behind
    C = { id: p.id, find, keep, n: 0, list: p.nc ? (p.cms ? p.cms.slice() : null) : [] }; $('cmOn').textContent = p.title; $('cmText').value = ''; $('cmErr').textContent = '';
    draw(); openModal('cmModal', 'cmClose'); size(); if (C.list) end(); get();
  }
  const op1 = async op => { const j = await BHBC.call('save', { ops: [op] }); if (!j.ok) throw Object.assign(new Error(j.error), { userMessage: String(j.error || '').replace(/^Error: /, '') }); if (j.rejected) throw Object.assign(new Error('no'), { userMessage: 'Your account can’t do this.' }); if (j.later) BHBC.call('ssnotify').catch(() => {}); };
  $('cmText').oninput = () => { $('cmErr').textContent = ''; size(); };
  $('cmClose').onclick = () => closeModal('cmModal');
  // it shows at once; when it can't be sent, the words go back in the box
  $('cmSend').onclick = async () => {
    const t = $('cmText').value.trim(), c = C; if (!t || !c || !c.list) return;
    const x = { id: newId(), at: Date.now(), by: me(), text: t, del: true, wait: true };
    c.list.push(x); $('cmText').value = ''; $('cmErr').textContent = ''; draw(); end();
    try { await op1({ t: 'pcc', put: { id: x.id, post: c.id, text: t } }); delete x.wait; count(c); if (c === C) { draw(); get(); } }
    catch (e) {
      c.list = c.list.filter(y => y !== x);
      if (c === C && !$('cmModal').hidden) { draw(); if (!$('cmText').value.trim()) $('cmText').value = t; size(); $('cmErr').textContent = e.userMessage || 'Not sent. Check your internet connection, then tap Send again.'; } else toast('Your comment was not sent.');
    }
  };
  $('cmList').onclick = async e => {
    if (e.target.id === 'cmAgain') { draw(); get(); return; }
    const b = e.target.closest('[data-cdel]'), c = C, x = b && c.list.find(y => y.id === b.dataset.cdel);
    if (!x || !confirm(x.by === me() ? 'Delete your comment?' : 'Delete this comment by ' + x.by + '?')) return;
    await busy(b, '…', async () => { await op1({ t: 'pcc', del: x.id }); c.n++; c.list = c.list.filter(y => y.id !== x.id); count(c); if (c === C) draw(); toast('Comment deleted.'); }, $('cmErr'));
  };
  // box: the list; find: post by id; keep: remember the list on this phone
  function wire(box, find, keep) { box.addEventListener('click', e => { const b = e.target.closest('[data-cm]'), p = b && find(b.dataset.cm); if (p) open(p, find, keep); }); }
  window.COMMENTS = { open, btn, paint, rows, wire };
})();
