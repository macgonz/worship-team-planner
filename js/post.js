/* Dates and links in posts, for announcements, Pastor's Corner and comments. */
'use strict';
(function () {
  const when = ms => {
    const t = new Date(ms), n = new Date(), day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()), diff = Math.round((day(n) - day(t)) / 864e5);
    const hm = t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    return (diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : diff === -1 ? 'Tomorrow' : fmt(t, Object.assign({ month: 'short', day: 'numeric' }, t.getFullYear() === n.getFullYear() ? {} : { year: 'numeric' }))) + ', ' + hm;
  };
  const low = s => s.replace(/^(Today|Yesterday|Tomorrow)/, w => w.toLowerCase());
  // the message as typed, with web links that open
  const text = s => String(s).split(/(https?:\/\/[^\s<>"]+)/).map((p, i) => {
    if (!(i % 2)) return esc(p);
    const u = p.replace(/[.,;:!?)]+$/, ''); return `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u)}</a>${esc(p.slice(u.length))}`; }).join('');

  /* Delete without a question: the post leaves the page at once, and Undo brings it back. The spreadsheet hears about it when the
     message closes, or as soon as the app is left. ids in 'gone' stay out of the lists, also when older data comes in meanwhile. */
  const WAIT = 6000, gone = new Set(), waiting = new Map();
  function remove(o) { // o: { id, title, op, hide(), back(), done() }
    let timer = 0;
    const back = () => { gone.delete(o.id); o.back(); };
    const go = async () => {
      if (!waiting.delete(o.id)) return; clearTimeout(timer); if ($('toast').dataset.del === o.id) hideToast();
      try {
        const j = await BHBC.call('save', { ops: [o.op] });
        if (!j.ok || j.rejected) throw new Error('delete');
        o.done();
      } catch (e) { back(); toast('Not deleted. Check your internet connection, then try again.'); }
    };
    gone.add(o.id); waiting.set(o.id, go); o.hide();
    toastAction('“' + (o.title.length > 40 ? o.title.slice(0, 38).trim() + '…' : o.title) + '” deleted.', 'Undo', () => { if (waiting.delete(o.id)) { clearTimeout(timer); back(); } }, WAIT);
    $('toast').dataset.del = o.id; timer = setTimeout(go, WAIT);
  }
  const flush = () => [...waiting.values()].forEach(go => go());
  addEventListener('pagehide', flush); document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  /* The lists of announcements and of Preachers' Corner: one short row for each post; the rest is on its own page.
     r: { id, href, title, lead (the picture or face in front), lines [text], dot (new), end (a picture behind), del (with a trash button) } */
  const svg = d => '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const PEN = svg('<path d="M12.5 20H21"/><path d="M16.6 3.9a2.1 2.1 0 0 1 3 3L7.5 19 3.5 20l1-4z"/>'), BIN = svg('<path d="M4 7h16M9.500 7V4.500h5V7M6.500 7l.8 12.500h9.400L17.500 7M10.200 11v5M13.800 11v5"/>');
  const bin = (id, title) => `<button class="pbtn del" type="button" data-del="${esc(id)}" aria-label="Delete ${esc(title)}" title="Delete">${BIN}</button>`;
  const pen = (id, title, off) => `<button class="pbtn" type="button" data-edit="${esc(id)}" aria-label="Change ${esc(title)}" title="Change"${off ? ' disabled' : ''}>${PEN}</button>`;
  const row = r => `<article class="psr${r.dot ? ' new' : ''}" data-id="${esc(r.id)}"><a href="${r.href}">${r.lead}<span class="pst"><b>${esc(r.title)}</b>${r.lines.filter(Boolean).map((l, i, a) => `<small>${r.dot && i === a.length - 1 ? '<i class="andot" role="img" aria-label="New"></i>' : ''}${esc(l)}</small>`).join('')}</span>${r.end || ''}</a>${r.del ? bin(r.id, r.title) : ''}</article>`;
  // new ones first under their own title, when there are both
  const rows = (l, make) => { const a = l.map(make), n = a.filter(r => r.dot), o = a.filter(r => !r.dot), box = (t, x) => x.length ? `<section class="card pss">${t ? `<h3>${t}</h3>` : ''}${x.map(row).join('')}</section>` : ''; return n.length ? box('New', n) + box('Earlier', o) : box('', o); };
  const day = ms => when(ms).replace(/, [^,]*$/, '');
  window.BHBC_POST = { when, low, day, text, remove, gone, rows, bin, pen };
})();
