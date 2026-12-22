/* Like button with a counter, for announcements and Pastor's Corner. It changes at once; the script gets the last choice.
   A script from before likes sends no number: then there is no button. */
'use strict';
(function () {
  const want = new Map(), busy = new Set(); // want: post id -> liked, while it is not saved yet
  const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.3S3.5 15.4 3.5 9.3A4.7 4.7 0 0 1 12 6.6a4.7 4.7 0 0 1 8.5 2.7c0 6.1-8.5 11-8.5 11z"/></svg>';
  const say = p => 'Like ' + p.title + ', ' + p.nl + (p.nl === 1 ? ' like' : ' likes');
  const btn = p => p.nl === undefined ? '' : `<button type="button" class="likeb" data-like="${esc(p.id)}" aria-pressed="${!!p.liked}" aria-label="${esc(say(p))}">${HEART}<span>Like</span><b>${p.nl || ''}</b></button>`;
  function paint(p) {
    if (p.nl === undefined) return;
    document.querySelectorAll('[data-like]').forEach(b => { if (b.dataset.like !== p.id) return; b.setAttribute('aria-pressed', String(!!p.liked)); b.setAttribute('aria-label', say(p)); b.querySelector('b').textContent = p.nl || ''; });
  }
  function set(p, on) { if (p.nl === undefined || !!p.liked === on) return; p.liked = on; p.nl = Math.max(0, p.nl + (on ? 1 : -1)); }
  // new data may be older than a tap that is still being saved
  const fresh = list => list.forEach(p => { if (want.has(p.id)) set(p, want.get(p.id)); paint(p); });
  async function send(id, find, keep) {
    if (busy.has(id)) return; busy.add(id);
    let on;
    try {
      do {
        on = want.get(id); const j = await BHBC.call('save', { ops: [{ t: 'like', id, on }] });
        if (!j.ok || j.rejected) throw new Error('like');
      } while (want.get(id) !== on);
      want.delete(id);
    } catch (e) {
      const w = want.get(id); want.delete(id); const p = find(id);
      if (p) { set(p, !w); paint(p); keep(); } toast('Not saved. Check your internet connection, then try again.');
    } finally { busy.delete(id); }
  }
  // find: post by id; keep: remember the list on this phone
  function wire(box, find, keep) {
    box.addEventListener('click', e => {
      const b = e.target.closest('[data-like]'); if (!b) return; const p = find(b.dataset.like); if (!p) return;
      if (!BHBC.online) { toast('You need internet to like this.'); return; }
      const on = !p.liked; set(p, on); want.set(p.id, on); paint(p); keep(); send(p.id, find, keep);
    });
  }
  window.LIKES = { btn, paint, fresh, wire };
})();
