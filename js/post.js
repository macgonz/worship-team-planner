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
  window.BHBC_POST = { when, low, text };
})();
