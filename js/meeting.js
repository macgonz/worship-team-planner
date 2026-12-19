/* Meetings tab: a library of minutes of meetings.
   Full Access admins, the Super User and anyone with an Officers section (Finance, Survey or Meetings) can read them.
   The person given the Meetings section (and the Super User) uploads, changes and deletes them.
   Files are kept in the church's minutes folder on Google Drive. */
'use strict';
(function () {
  const MKEY = 'bhbc-min';
  const MAX_FILES = 5, MAX_MB = 10;
  const me = () => (BHBC.me && BHBC.me.name) || '';
  const canEdit = () => typeof window.hasTab === 'function' && hasTab('meetings');
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dOf = k => { const [y, m, d] = String(k).split('-').map(Number); return new Date(y, m - 1, d); };
  const kOf = d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  const iso = k => { const d = dOf(k); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); };
  const kind = m => /pdf/.test(m) ? 'pdf' : /^image\//.test(m) ? 'img' : 'doc';
  const link = f => 'https://drive.google.com/file/d/' + encodeURIComponent(f.fid) + '/view';
  const to64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = rej; r.readAsDataURL(blob); });
  const OK_TYPE = f => /^application\/pdf$|^image\/|msword|wordprocessingml/.test(f.type) || /\.(pdf|docx?)$/i.test(f.name);
  const mimeOf = f => f.type || (/\.pdf$/i.test(f.name) ? 'application/pdf' : /\.docx$/i.test(f.name) ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/msword');

  let list = [], q = '';
  const c0 = load(MKEY);
  if (c0 && c0.me === me() && Array.isArray(c0.list)) list = c0.list;
  let busyNow = 0;
  const keep = () => store(MKEY, { me: me(), list });

  document.addEventListener('bhbcdata', e => {
    const d = e.detail || {};
    if (busyNow) return;
    if (!Array.isArray(d.minutes)) { if (d.me) { list = []; keep(); } render(); return; }
    list = d.minutes; keep(); render();
  });
  const refresh = () => { if (typeof window.pull === 'function') window.pull(); };

  /* ---------- the list ---------- */
  function render() {
    $('mnAdd').hidden = !canEdit();
    const box = $('mnList'), words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const rows = list.filter(m => {
      const hay = (m.title + ' ' + m.note + ' ' + MON[dOf(m.k).getMonth()] + ' ' + dOf(m.k).getFullYear()).toLowerCase();
      return words.every(w => hay.includes(w));
    });
    if (!list.length) {
      box.innerHTML = `<div class="card pad mnempty"><p>No minutes yet.</p><p class="sub">${canEdit() ? 'Tap Upload minutes to add the first one.' : 'Minutes show here once they are uploaded.'}</p></div>`;
      return;
    }
    if (!rows.length) { box.innerHTML = `<div class="card pad mnempty"><p>No minutes match “${esc(q)}”.</p></div>`; return; }
    const years = [];
    rows.forEach(m => { const y = dOf(m.k).getFullYear(); let g = years.find(x => x.y === y); if (!g) years.push(g = { y, rows: [] }); g.rows.push(m); });
    box.innerHTML = years.map(g => `<h3 class="mnyr">${g.y} <span>${plural(g.rows.length, 'meeting')}</span></h3>` + g.rows.map(card).join('')).join('');
  }
  function card(m) {
    const d = dOf(m.k), one = m.files.length === 1;
    const files = m.files.map((f, i) => `<a class="mnf ${kind(f.mime)}" href="${link(f)}" target="_blank" rel="noopener" title="${esc(f.name)}">${one ? 'Minutes' : 'Page ' + (i + 1)}</a>`).join('');
    const on = m.on ? ' on ' + MON[dOf(m.on).getMonth()] + ' ' + dOf(m.on).getDate() : '';
    return `<article class="card mncard" data-id="${esc(m.id)}">
      <div class="mntile" aria-hidden="true"><i>${MON[d.getMonth()]}</i><b>${d.getDate()}</b></div>
      <div class="mnbody"><h4>${esc(m.title)}</h4><p class="sub mndate">${fmt(d, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</p>${m.note ? `<p class="mnnote">${esc(m.note)}</p>` : ''}
        <div class="mnfiles">${files}</div>
        ${canEdit() && m.by ? `<p class="mnby">Uploaded by ${esc(m.by)}${on}</p>` : ''}</div>
      ${canEdit() ? `<div class="mnacts"><button class="linkb" data-act="edit" aria-label="Change ${esc(m.title)}">Change</button><button class="linkb ghostwarn" data-act="del" aria-label="Delete ${esc(m.title)}">Delete</button></div>` : ''}
    </article>`;
  }
  $('mnSearch').addEventListener('input', e => { q = e.target.value.trim(); render(); });
  $('mnList').addEventListener('click', async e => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const m = list.find(x => x.id === b.closest('.mncard').dataset.id); if (!m) return;
    if (b.dataset.act === 'edit') openForm(m);
    else if (b.dataset.act === 'del') {
      if (!confirm('Delete the minutes of “' + m.title + '”? Its files are moved to the Drive trash.')) return;
      if (await save({ t: 'min', del: m.id }, b, 'Deleting…')) {
        list = list.filter(x => x !== m); keep(); render(); toast('Minutes deleted.'); refresh();
      }
    }
  });

  async function save(o, btn, label) {
    busyNow++;
    try {
      return await busy(btn, label, async () => {
        const j = await BHBC.call('save', { ops: [o] });
        if (!j.ok) throw Object.assign(new Error(j.error), { userMessage: j.error || 'Not saved. Please try again.' });
        if (j.rejected) { toast('Your account can’t change minutes.'); return false; }
        return true;
      });
    } finally { busyNow--; }
  }

  /* ---------- upload / change ---------- */
  let F = null; // the minutes being edited: { id, files: [{ fid, name, mime } | { file }] }
  function openForm(m) {
    F = m ? { id: m.id, files: m.files.map(f => Object.assign({}, f)) } : { id: '', files: [] };
    $('mnTitle').textContent = m ? 'Change minutes' : 'Upload minutes';
    $('mnSave').textContent = m ? 'Save' : 'Upload';
    $('mnDate').value = m ? iso(m.k) : iso(kOf(new Date()));
    $('mnName').value = m ? m.title : ''; $('mnNote').value = m ? m.note : '';
    $('mnMsg').textContent = ''; drawFiles();
    openModal('mnModal', m ? 'mnName' : 'mnDate');
  }
  function drawFiles() {
    $('mnFiles').innerHTML = F.files.map((f, i) => {
      const size = !f.file ? 'Saved' : f.file.size < 102400 ? Math.max(1, Math.round(f.file.size / 1024)) + ' KB' : (f.file.size / 1048576).toFixed(1) + ' MB';
      return `<div class="mnfl"><span class="mnf ${kind(f.mime)}">${esc(f.name)}</span><small>${size}</small><button class="linkb" data-i="${i}" type="button" aria-label="Remove ${esc(f.name)}">Remove</button></div>`;
    }).join('');
    $('mnUp').hidden = F.files.length >= MAX_FILES;
  }
  $('mnFiles').addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (!b) return; F.files.splice(+b.dataset.i, 1); drawFiles(); });
  $('mnPick').addEventListener('change', e => {
    const picked = [...e.target.files]; e.target.value = ''; $('mnMsg').textContent = '';
    for (const f of picked) {
      if (F.files.length >= MAX_FILES) { $('mnMsg').textContent = 'Up to ' + MAX_FILES + ' files.'; break; }
      if (!OK_TYPE(f)) { $('mnMsg').textContent = f.name + ' is not a PDF, Word file or picture.'; continue; }
      if (f.size > MAX_MB * 1048576) { $('mnMsg').textContent = f.name + ' is over ' + MAX_MB + ' MB.'; continue; }
      F.files.push({ file: f, name: f.name, mime: mimeOf(f) });
    }
    drawFiles();
  });
  $('mnAdd').onclick = () => openForm(null);
  $('mnCancel').onclick = () => closeModal('mnModal');
  $('mnSave').onclick = async () => {
    const msg = $('mnMsg'), dv = $('mnDate').value, title = $('mnName').value.trim();
    msg.textContent = '';
    if (!dv) { msg.textContent = 'Choose the meeting date.'; $('mnDate').focus(); return; }
    if (!title) { msg.textContent = 'Give the meeting a title.'; $('mnName').focus(); return; }
    if (!F.files.length) { msg.textContent = 'Add the minutes file.'; return; }
    const [y, mo, d] = dv.split('-').map(Number), k = y + '-' + mo + '-' + d;
    busyNow++;
    try {
      const ok = await busy($('mnSave'), 'Uploading…', async () => {
        for (const f of F.files) {
          if (!f.file) continue;
          const j = await BHBC.call('minfile', { name: f.name, mime: f.mime, data: await to64(f.file) });
          if (!j.ok) throw Object.assign(new Error(j.error), { userMessage: j.error || 'The file was not uploaded. Please try again.' });
          f.fid = j.fid; f.name = j.name || f.name; delete f.file;
        }
        const files = F.files.map(f => ({ fid: f.fid, name: f.name, mime: f.mime }));
        const o = { t: 'min', put: { id: F.id, k, title, note: $('mnNote').value.trim(), files } };
        const j = await BHBC.call('save', { ops: [o] });
        if (!j.ok) throw Object.assign(new Error(j.error), { userMessage: j.error || 'Not saved. Please try again.' });
        if (j.rejected) { toast('Your account can’t change minutes.'); return false; }
        return true;
      }, msg);
      if (!ok) return;
      const wasNew = !F.id;
      closeModal('mnModal'); toast(wasNew ? 'Minutes uploaded.' : 'Minutes saved.');
    } finally { busyNow--; }
    refresh();
  };

  render();
})();
