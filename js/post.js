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
  window.BHBC_POST = { when, low, text, remove, gone };
})();
