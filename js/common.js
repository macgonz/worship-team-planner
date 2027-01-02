/* Shared helpers: storage, downloads, PDF builder, Google Sheets, settings, tabs. */
'use strict';

const $ = id => document.getElementById(id);
// Bro. Ivan is still an I: titles don't count for the letters in the circle, its colour or the order of a list
const bareName = s => String(s == null ? '' : s).trim().replace(/^(?:bro|sis|ptr|pas|pstr|pastor|brother|sister|rev|elder|deacon|dr|mr|mrs|ms|mama|papa)(?:\.\s*|\s+)(?=\S)/i, '');
const byName = (a, b) => bareName(a).localeCompare(bareName(b)) || String(a).localeCompare(String(b));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmt = (d, o) => d.toLocaleDateString('en-US', o);
const pad2 = n => String(n).padStart(2, '0');
const todayStr = () => { const d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); };

const KEYS = { schedule: 'wtp-v3', meetings: 'wtp-meetings', settings: 'wtp-settings', apiKey: 'wtp-claude-key' };
function store(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { toast('Could not save. Your browser storage may be full or turned off.'); return false; } }
function load(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }

let toastTimer;
function hideToast() { const t = $('toast'); t.classList.remove('on'); t.style.pointerEvents = ''; clearTimeout(toastTimer); }
/* every pop-up gets a close button, so it never has to block the view */
function toastFill(msg) { const t = $('toast'); t.textContent = ''; const m = document.createElement('span'); m.className = 'tmsg'; m.textContent = msg; t.appendChild(m);
  const x = document.createElement('button'); x.className = 'tx'; x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.textContent = '✕'; x.onclick = hideToast; t.appendChild(x);
  t.style.pointerEvents = 'auto'; t.classList.add('on'); clearTimeout(toastTimer); return t; }
function toast(msg) { toastFill(msg); toastTimer = setTimeout(hideToast, 3000); }

/* ---------- settings ---------- */
const DEFAULT_FOLDER = '1_5UpnJeK9CEfjavur4L5IN2aGLwna8pK';
const settings = Object.assign({ name: '', time: '9:00 AM', gid: '', folder: DEFAULT_FOLDER, api: '' }, load(KEYS.settings) || {});
/* accepts a Drive folder link or a bare folder ID */
const folderId = v => { v = (v || '').trim(); const m = v.match(/folders\/([\w-]{10,})/) || v.match(/[?&]id=([\w-]{10,})/); return m ? m[1] : (/^[\w-]{10,}$/.test(v) ? v : ''); };
const serviceTime = () => settings.time || '9:00 AM';
function applyName() {
  const n = settings.name.trim() || 'BHBC Portal';
  $('appTitle').textContent = n; document.title = n === 'BHBC Portal' ? 'BHBC Portal' : 'BHBC Portal · ' + n;
}

/* ---------- light / dark theme ---------- */
const darkMQ = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => settings.theme === 'dark' || (settings.theme !== 'light' && darkMQ.matches);
function applyTheme() {
  const t = settings.theme === 'light' || settings.theme === 'dark' ? settings.theme : '';
  if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  const d = isDark();
  document.querySelectorAll('#setTheme button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.themeIs === t)));
  $('stTheme').textContent = t ? t[0].toUpperCase() + t.slice(1) : 'Same as device';
  barColor();
}
// the phone's own bar at the top takes the color of the page under it: light gray, peach at the waves of Me and of a person's page, navy at the log-in
function barColor() {
  const m = document.querySelector('meta[name=theme-color]'); if (!m) return;
  const lg = document.getElementById('login'), v = document.body.dataset.view, w = (v === 'me' || v === 'person') && document.querySelector('.mecover');
  const c = lg && !lg.hidden ? '#1e3257' : isDark() ? '#0a1222' : w && scrollY < w.offsetHeight * .9 ? '#ffe8d2' : '#f1f2f4';
  if (m.content !== c) m.content = c;
}
addEventListener('scroll', barColor, { passive: true });
document.addEventListener('viewchange', barColor);
if (document.getElementById('login')) new MutationObserver(barColor).observe(document.getElementById('login'), { attributes: true, attributeFilter: ['hidden'] });
darkMQ.addEventListener('change', applyTheme);
// in Settings; a tap changes the app at once and is kept
$('setTheme').onclick = e => { const b = e.target.closest('button'); if (!b) return; settings.theme = b.dataset.themeIs; store(KEYS.settings, settings); applyTheme(); };
applyTheme();

/* ---------- files ---------- */
function saveFile(name, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
const safeName = t => (String(t).replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim() || 'Export');

const libs = {};
function lib(src, ready) {
  if (ready()) return Promise.resolve();
  return libs[src] = libs[src] || new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = src; s.async = true;
    s.onload = ok; s.onerror = () => { delete libs[src]; no(new Error('Could not load ' + src)); };
    document.head.appendChild(s);
  });
}
const loadPdf = () => lib('vendor/jspdf.umd.min.js', () => window.jspdf);
const loadXlsx = () => lib('vendor/xlsx.full.min.js', () => window.XLSX);

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch (e) {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
    ta.remove(); return ok;
  }
}

/* Run an export with a busy button and a status line. */
async function busy(btn, label, fn, statusEl) {
  const old = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spin" aria-hidden="true"></span>' + esc(label);
  try { return await fn(); }
  catch (e) {
    console.error(e);
    const m = e && e.userMessage ? e.userMessage : 'That didn’t work. ' + (e && e.message ? e.message : 'Please try again.');
    if (statusEl) statusEl.textContent = m; else toast(m);
  }
  finally { btn.disabled = false; btn.innerHTML = old; }
}

/* ---------- PDF builder (jsPDF) ---------- */
const WINE = [30, 50, 87], ACC = [248, 154, 84], MUTE = [86, 100, 122], INK = [30, 42, 64], RULE = [219, 225, 234];

/* Turn characters the built-in PDF fonts can't draw into close equivalents. */
const pdfSafe = s => String(s).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/[^\x09\x0A\x0D\x20-\x7E -ÿ]/g, '');

let logoCache;
async function logoData() {
  if (logoCache !== undefined) return logoCache;
  try { const b = await (await fetch('img/logo-mark.png')).blob(); logoCache = await new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(null); r.readAsDataURL(b); }); }
  catch (e) { logoCache = null; }
  return logoCache;
}
async function pdfStart({ title, sub, landscape, format }) {
  await loadPdf();
  const logo = await logoData();
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'pt', format: format || 'letter', orientation: landscape ? 'landscape' : 'portrait' });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 48;
  const P = { doc, W, H, M, y: 0 };

  P.band = (t, s) => {
    doc.setFillColor(...WINE); doc.rect(0, 0, W, 104, 'F');
    if (logo) { const r = 36, cx = W - M - r, cy = 52; doc.setFillColor(255, 255, 255); doc.circle(cx, cy, r + 2, 'F'); try { doc.addImage(logo, 'PNG', cx - r, cy - r, 2 * r, 2 * r); } catch (e) { /* skip logo */ } }
    doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(21);
    doc.text(doc.splitTextToSize(pdfSafe(t), W * 0.64 - M).slice(0, 2), M, 52);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5); doc.setTextColor(201, 211, 230);
    doc.text(pdfSafe(s || ''), M, 88);
    P.y = 134; doc.setTextColor(...INK);
  };
  P.newPage = () => { doc.addPage(); P.y = M; };
  P.need = h => { if (P.y + h > H - 54) P.newPage(); };
  P.head = t => {
    P.need(40); doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(...WINE);
    doc.text(pdfSafe(t), M, P.y); doc.setDrawColor(...RULE); doc.setLineWidth(1); doc.line(M, P.y + 6, W - M, P.y + 6);
    P.y += 24; doc.setTextColor(...INK);
  };
  P.bullets = arr => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(11);
    arr.forEach(t => {
      const ls = doc.splitTextToSize(pdfSafe(t), W - 2 * M - 16); P.need(ls.length * 15 + 6);
      doc.setFillColor(...ACC); doc.circle(M + 4, P.y - 3.5, 2.2, 'F'); doc.setTextColor(...INK); doc.text(ls, M + 16, P.y); P.y += ls.length * 15 + 6;
    });
    P.y += 10;
  };
  /* cols: [{label, w (fraction)}]; rows: arrays of strings; opts.check adds a checkbox before column 0 */
  P.table = (cols, rows, opts = {}) => {
    const total = W - 2 * M, ws = cols.map(c => c.w * total), fs = opts.size || 11, lh = fs * 1.3;
    const xs = ws.map((_, i) => M + ws.slice(0, i).reduce((a, b) => a + b, 0));
    const indent0 = opts.check ? 18 : 0;
    const header = () => {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(...MUTE);
      cols.forEach((c, i) => doc.text(pdfSafe(c.label), xs[i] + (i === 0 ? indent0 : 0), P.y));
      P.y += 8; doc.setFont('helvetica', 'normal'); doc.setFontSize(fs); doc.setTextColor(...INK);
    };
    P.need(40); header();
    rows.forEach(r => {
      doc.setFontSize(fs);
      const cells = r.map((t, i) => doc.splitTextToSize(pdfSafe(t || ''), ws[i] - 8 - (i === 0 ? indent0 : 0)));
      const h = Math.max(1, ...cells.map(c => c.length)) * lh + 10;
      if (P.y + h + 4 > H - 54) { P.newPage(); header(); }
      doc.setDrawColor(...RULE); doc.setLineWidth(1); doc.line(M, P.y, W - M, P.y);
      const top = P.y + fs + 4;
      if (opts.check) { doc.setDrawColor(...WINE); doc.rect(M, top - fs + 2, 10, 10); }
      cells.forEach((c, i) => {
        const bad = opts.flag && opts.flag(r, i);
        if (bad) doc.setTextColor(180, 35, 24);
        if (i === 0 && opts.boldFirst) doc.setFont('helvetica', 'bold');
        doc.text(c, xs[i] + (i === 0 ? indent0 : 0), top);
        doc.setFont('helvetica', 'normal'); doc.setTextColor(...INK);
      });
      P.y += h;
    });
    doc.setDrawColor(...RULE); doc.line(M, P.y, W - M, P.y); P.y += 22;
  };
  P.para = (t, size = 11, color = INK) => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(size); doc.setTextColor(...color);
    const ls = doc.splitTextToSize(pdfSafe(t), W - 2 * M); P.need(ls.length * size * 1.35 + 4); doc.text(ls, M, P.y); P.y += ls.length * size * 1.35 + 6; doc.setTextColor(...INK);
  };
  P.finish = footer => {
    const n = doc.getNumberOfPages();
    for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...MUTE); doc.text(pdfSafe(footer), M, H - 28); doc.text('Page ' + i + ' of ' + n, W - M, H - 28, { align: 'right' }); }
    return doc.output('blob');
  };
  if (title) P.band(title, sub);
  return P;
}

/* ---------- Excel workbook (SheetJS) ---------- */
async function makeWorkbook(tabs) {
  await loadXlsx();
  const X = window.XLSX, wb = X.utils.book_new();
  tabs.forEach(t => {
    const ws = X.utils.aoa_to_sheet(t.rows);
    if (t.widths) ws['!cols'] = t.widths.map(w => ({ wch: w }));
    X.utils.book_append_sheet(wb, ws, t.name.slice(0, 31));
  });
  return new Blob([X.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

/* ---------- Google Sheets (Google Identity Services + Sheets API) ---------- */
const GIS_SRC = 'https://accounts.google.com/gsi/client';
const SCOPE_FILE = 'https://www.googleapis.com/auth/drive.file', SCOPE_DRIVE = 'https://www.googleapis.com/auth/drive';
const gTok = {}, gCli = {};
function preloadGoogle() { if (settings.gid) lib(GIS_SRC, () => window.google && google.accounts && google.accounts.oauth2).catch(() => {}); }
function googleReady() { return !!(window.google && google.accounts && google.accounts.oauth2); }

/* Must be called straight from a click so the sign-in pop-up isn't blocked. */
function googleToken(scope) {
  scope = scope || SCOPE_FILE;
  return new Promise((ok, no) => {
    if (!settings.gid) { const e = new Error('no client id'); e.userMessage = 'Add your Google OAuth client ID in Settings first.'; return no(e); }
    const t = gTok[scope];
    if (t && Date.now() < t.exp - 60000) return ok(t.token);
    if (!googleReady()) { preloadGoogle(); const e = new Error('gis'); e.userMessage = 'Google sign-in is still loading. Try again in a moment.'; return no(e); }
    let c = gCli[scope];
    if (!c || c.id !== settings.gid) c = gCli[scope] = { id: settings.gid, client: google.accounts.oauth2.initTokenClient({ client_id: settings.gid, scope, callback: () => {} }) };
    c.client.callback = r => {
      if (r.error) { const e = new Error(r.error); e.userMessage = 'Google sign-in didn’t finish (' + r.error + ').'; return no(e); }
      gTok[scope] = { token: r.access_token, exp: Date.now() + (r.expires_in || 3600) * 1000 }; ok(r.access_token);
    };
    c.client.error_callback = err => { const e = new Error(err && err.type || 'popup'); e.userMessage = err && err.type === 'popup_closed' ? 'Google sign-in was closed.' : 'Google sign-in was blocked. Allow pop-ups for this site and try again.'; no(e); };
    c.client.requestAccessToken({ prompt: t ? '' : undefined });
  });
}

async function gfetch(url, token, body) {
  const r = await fetch(url, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401) { for (const k in gTok) delete gTok[k]; }
    const e = new Error(j.error && j.error.message || ('HTTP ' + r.status));
    e.userMessage = 'Google Sheets said: ' + (j.error && j.error.message || 'error ' + r.status) + (r.status === 403 ? ' Check that the Google Sheets API is turned on for your project.' : '');
    throw e;
  }
  return j;
}

/* tabs: [{name, rows:[[...]], widths:[chars]}]. Returns the new sheet's URL. */
async function createGoogleSheet(title, tabs, tokenPromise) {
  const token = await tokenPromise;
  const s = await gfetch('https://sheets.googleapis.com/v4/spreadsheets', token, {
    properties: { title },
    sheets: tabs.map((t, i) => ({ properties: { sheetId: i, title: t.name.slice(0, 99), gridProperties: { frozenRowCount: t.freeze === 0 ? 0 : 1 } } }))
  });
  const clean = rows => rows.map(r => r.map(v => v == null ? '' : String(v)));
  await gfetch('https://sheets.googleapis.com/v4/spreadsheets/' + s.spreadsheetId + '/values:batchUpdate', token, {
    valueInputOption: 'RAW',
    data: tabs.map(t => ({ range: "'" + t.name.replace(/'/g, "''") + "'!A1", values: clean(t.rows) }))
  });
  const requests = [];
  tabs.forEach((t, i) => {
    if (t.freeze !== 0) requests.push({ repeatCell: { range: { sheetId: i, startRowIndex: 0, endRowIndex: 1 }, cell: { userEnteredFormat: { textFormat: { bold: true } } }, fields: 'userEnteredFormat.textFormat.bold' } });
    (t.widths || []).forEach((w, c) => requests.push({ updateDimensionProperties: { range: { sheetId: i, dimension: 'COLUMNS', startIndex: c, endIndex: c + 1 }, properties: { pixelSize: Math.round(w * 7.5) }, fields: 'pixelSize' } }));
  });
  if (requests.length) await gfetch('https://sheets.googleapis.com/v4/spreadsheets/' + s.spreadsheetId + ':batchUpdate', token, { requests }).catch(() => {});
  return s.spreadsheetUrl;
}

/* Show a finished-sheet link inside a status element (text only, URL checked). */
/* ---------- Google Drive: save and open JSON files in one folder ---------- */
async function driveCall(url, token, init) {
  const r = await fetch(url, Object.assign({}, init, { headers: Object.assign({ Authorization: 'Bearer ' + token }, (init && init.headers) || {}) }));
  if (r.ok) return r;
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) for (const k in gTok) delete gTok[k];
  const msg = j.error && j.error.message || 'error ' + r.status;
  const e = new Error(msg);
  e.userMessage = r.status === 404 ? 'Google Drive couldn’t find the folder. Check the folder link in Settings, and that your Google account can open it.'
    : r.status === 403 && /has not been used|is disabled/i.test(msg) ? 'Turn on the Google Drive API for your Google Cloud project, then try again.'
    : r.status === 403 ? 'Google Drive said you don’t have permission: ' + msg
    : 'Google Drive said: ' + msg;
  throw e;
}
async function driveSaveJson(name, data, tokenPromise) {
  const token = await tokenPromise, folder = folderId(settings.folder);
  if (!folder) { const e = new Error('folder'); e.userMessage = 'Add the Google Drive folder link in Settings first.'; throw e; }
  const b = 'wtp' + Math.random().toString(36).slice(2);
  const body = '--' + b + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify({ name, mimeType: 'application/json', parents: [folder] }) +
    '\r\n--' + b + '\r\nContent-Type: application/json\r\n\r\n' + JSON.stringify(data, null, 1) + '\r\n--' + b + '--';
  const r = await driveCall('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,name,createdTime,webViewLink', token,
    { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body });
  return r.json();
}
async function driveLatestJson(tokenPromise) {
  const token = await tokenPromise, folder = folderId(settings.folder);
  if (!folder) { const e = new Error('folder'); e.userMessage = 'Add the Google Drive folder link in Settings first.'; throw e; }
  const q = encodeURIComponent("'" + folder + "' in parents and trashed = false and mimeType = 'application/json'");
  const list = await (await driveCall('https://www.googleapis.com/drive/v3/files?q=' + q + '&orderBy=createdTime%20desc&pageSize=1&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=files(id,name,createdTime)', token)).json();
  const f = list.files && list.files[0];
  if (!f) return null;
  const data = await (await driveCall('https://www.googleapis.com/drive/v3/files/' + f.id + '?alt=media&supportsAllDrives=true', token)).json();
  return { file: f, data };
}

/* a toast with one button, e.g. Undo */
function toastAction(msg, label, fn, ms) {
  const t = toastFill(msg);
  const b = document.createElement('button'); b.className = 'tbtn'; b.textContent = label;
  b.onclick = () => { hideToast(); fn(); };
  t.insertBefore(b, t.lastChild);
  toastTimer = setTimeout(hideToast, ms || 6000);
}

function showSheetLink(el, url, lead) {
  el.textContent = (lead || 'Saved to Google Sheets.') + ' ';
  if (/^https:\/\/docs\.google\.com\//.test(url)) {
    const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Open the sheet';
    el.appendChild(a);
    window.open(url, '_blank', 'noopener');
  }
}

/* ---------- tabs ---------- */
// Schedules, Hopefuls (id: ministries) and Officers hold sections (the row of pills); a section with more than one page has its own sub-tabs.
const TABS = [
  ['me', [['', [['me', 'Me']]], ['', [['notes', 'Notifications']]], ['', [['find', 'Search']]], ['', [['person', 'Person']]]]],
  ['schedules', [['Worship Speaker', [['smonth', 'Month'], ['steam', 'Team']]],
    ['Worship Team', [['sunday', 'Sunday'], ['month', 'Month'], ['team', 'Team']]],
    ['Teaching', [['tmonth', 'Month'], ['tyear', 'Year'], ['tteam', 'Team']]],
    ['Ushers', [['umonth', 'Month'], ['uyear', 'Year'], ['uteam', 'Team']]],
    ['Prayer Meeting', [['prayer', 'Prayer Meeting']]],
    ['Sunday Summary', [['ssum', 'Sunday Summary']]]]],
  ['calendar', [['Calendar', [['calendar', 'Calendar']]]]],
  ['ministries', [['Announcement', [['announce', 'Announcement']]], ['Preachers’ Corner', [['pastor', 'Preachers’ Corner']]], ['Children’s Sunday School', [['sschool', 'Children’s Sunday School']]], ['Discipleship Groups', [['study', 'Study Lessons'], ['bible', 'Bible Reading Journal'], ['dgprog', 'Individual Progress']]], ['Worship Team Tools', [['tools', 'Worship Team Tools']]], ['Printing Request', [['print', 'Printing Request']]]]],
  ['officers', [['Finance', [['finance', 'Finance']]], ['Surveys', [['survey', 'Surveys']]], ['Meetings', [['meetings', 'Meetings']]]]],
  ['admin', [['Admin', [['admin', 'People'], ['groups', 'Groups'], ['logins', 'Login History']]]]]];
const VIEWS = TABS.flatMap(t => t[1].flatMap(s => s[1].map(v => v[0])));
// the Team pages of Worship Speaker, Worship Team, Teaching and Ushers share one page on screen
const PAGE = { tteam: 'team', uteam: 'team', steam: 'team' };
const tabOf = v => (TABS.find(t => t[1].some(s => s[1].some(x => x[0] === v))) || [v])[0];
const secOf = v => { for (const t of TABS) for (const s of t[1]) if (s[1].some(x => x[0] === v)) return s; return null; };
// which pages this person may open (set by the schedule code once we know who is logged in)
let viewOk = () => true, homeView = () => 'sunday';
function setViews(ok, home) { viewOk = ok; homeView = home; layoutTabs(); route(); }
const firstOk = list => (list.find(x => viewOk(x[0])) || [])[0];
function layoutTabs() {
  const shown = TABS.filter(t => t[1].some(s => firstOk(s[1])));
  TABS.forEach(t => { const a = $('t-' + t[0]); a.hidden = !shown.includes(t); a.classList.toggle('inmore', shown.length > 5 && shown.indexOf(t) >= 4);
    const sec = t[1].find(s => firstOk(s[1])); if (sec) a.setAttribute('href', '#' + firstOk(sec[1])); });
  $('t-more').hidden = shown.length <= 5;
  $('moreMenu').innerHTML = shown.slice(4).map(t => { const a = $('t-' + t[0]); return `<a href="${a.getAttribute('href')}" data-tab="${t[0]}">${a.innerHTML}</a>`; }).join('');
}
// a list that closes folds back into its tab: a copy does the moving, so the real one is gone at once and nothing waits for it
const calm = matchMedia('(prefers-reduced-motion:reduce)');
function foldAway(...els) {
  if (!phone() || calm.matches) return;
  els.forEach(e => { if (e.hidden || !e.offsetWidth) return;
    const c = e.cloneNode(true); c.removeAttribute('id'); c.removeAttribute('role'); c.setAttribute('aria-hidden', 'true'); c.inert = true; c.classList.add('folding');
    e.after(c); setTimeout(() => c.remove(), 170); });
}
function closeMore() { foldAway($('moreMenu')); $('moreMenu').hidden = true; $('t-more').setAttribute('aria-expanded', 'false'); }
$('t-more').onclick = e => { e.stopPropagation(); if (!$('secPop').hidden) { closeSecPop(); return; } if (!$('moreMenu').hidden) { closeMore(); return; }
  const m = $('moreMenu'), r = $('t-more').getBoundingClientRect(); m.hidden = false; $('t-more').setAttribute('aria-expanded', 'true');
  m.style.setProperty('--px', (r.left + r.width / 2 - m.offsetLeft) + 'px'); };
document.addEventListener('click', e => { if (!$('moreMenu').hidden && !e.target.closest('#moreMenu')) closeMore(); });
$('moreMenu').addEventListener('click', e => {
  const a = e.target.closest('a'); if (!a) return;
  closeMore();
  if (secsOf(a.dataset.tab).length > 1) { e.preventDefault(); e.stopPropagation(); openSecPop(a.dataset.tab); } // Officers: choose the section, as from the tab bar
});
$('secBar').addEventListener('click', e => { const b = e.target.closest('[data-to]'); if (b) location.hash = '#' + b.dataset.to; });
// Phones: Schedules and Officers open a menu of their sections above the tab bar.
// line icons in the tab bar's style; praying hands from Phosphor Icons (MIT, vendor/licenses)
const SECICON = {
  'Printing Request': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 8V3h10v5M7 17H4V9.5A1.5 1.5 0 0 1 5.5 8h13A1.5 1.5 0 0 1 20 9.5V17h-3"/><path d="M7 14h10v7H7z"/></svg>',
  'Preachers’ Corner': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v18H6.5A1.5 1.5 0 0 1 5 19.5zM12 7v8M9 10h6"/></svg>',
  'Children’s Sunday School': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="7" r="3"/><circle cx="17" cy="10" r="2.4"/><path d="M2.5 20v-1.500A5.500 5.500 0 0 1 8 13a5.500 5.500 0 0 1 5.500 5.500V20M16 15.200a4.500 4.500 0 0 1 5.500 4.300v.5"/></svg>',
  'Discipleship Groups': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6.5C10 4.800 7 4 3 4v14.500c4 0 7 .8 9 2.500 2-1.700 5-2.500 9-2.500V4c-4 0-7 .8-9 2.500zM12 6.500V21"/></svg>',
  'Worship Team Tools': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>',
  Announcement: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10v4h3l8 4V6l-8 4zM18.5 9a4 4 0 0 1 0 6"/></svg>',
  'Worship Speaker': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5M8.5 21.5h7"/></svg>',
  'Sunday Summary': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
  'Worship Team': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
  Teaching: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/></svg>',
  Ushers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  'Prayer Meeting': '<svg viewBox="0 0 256 256" fill="currentColor"><path d="M238.15,177.18l-35.53-35.53L166.45,22.3A25.75,25.75,0,0,0,128,8,25.75,25.75,0,0,0,89.55,22.3L53.38,141.65,17.85,177.18a20,20,0,0,0,0,28.28l32.69,32.69a20,20,0,0,0,28.28,0l48.29-48.28c.31-.31.6-.62.89-.94.29.32.58.63.89.94l48.29,48.28a20,20,0,0,0,28.28,0l32.69-32.69A20,20,0,0,0,238.15,177.18ZM64.68,218.35l-27-27,11-11,27,27ZM116,158.75a19.85,19.85,0,0,1-5.86,14.14L92.68,190.35l-27-27,6.83-6.83a11.94,11.94,0,0,0,3-5l37-122.23a1.78,1.78,0,0,1,3.48.52Zm47.5,31.78-17.64-17.64A19.85,19.85,0,0,1,140,158.75v-129a1.78,1.78,0,0,1,3.48-.52l37,122.23a11.94,11.94,0,0,0,3,5l7.6,7.6Zm27.82,27.82-10.85-10.84,27.63-26.44,10.25,10.25Z"/></svg>',
  Finance: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/></svg>',
  Surveys: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/></svg>',
  Meetings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M19 10v1a7 7 0 0 1-14 0v-1M12 18v4M8 22h8"/></svg>'
};
const phone = () => matchMedia('(max-width:760px)').matches;
const secsOf = tab => { const t = TABS.find(x => x[0] === tab); return t ? t[1].filter(s => s[0] && firstOk(s[1])) : []; };
function closeSecPop() { if ($('secPop').hidden) return; foldAway($('secPop'), $('secShade')); $('secPop').hidden = true; document.body.classList.remove('secunder'); $('t-more').setAttribute('aria-expanded', 'false'); $('secShade').hidden = true; document.querySelectorAll('nav.tabs a[aria-expanded]').forEach(a => a.removeAttribute('aria-expanded')); }
function openSecPop(tab, under) {
  const t0 = $('t-' + tab), a = t0.classList.contains('inmore') && phone() ? $('t-more') : t0, secs = secsOf(tab), cur = tabOf(document.body.dataset.view || '') === tab ? secOf(document.body.dataset.view) : null;
  $('secPop').innerHTML = secs.map(s => { const ic = SECICON[s[0]] || '';
    return `<a href="#${firstOk(s[1])}" role="menuitem"${s === cur ? ' class="on" aria-current="true"' : ''}><span class="spic" aria-hidden="true">${ic}</span><span class="spt"><b>${esc(s[0])}</b></span>${s === cur ? '<span class="spck" aria-hidden="true">✓</span>' : ''}</a>`; }).join('');
  $('secPop').setAttribute('aria-label', t0.textContent.trim());
  $('secPop').hidden = false; $('secShade').hidden = false; a.setAttribute('aria-expanded', 'true');
  $('secPop').classList.toggle('under', !!under); document.body.classList.toggle('secunder', !!under);
  if (under) { $('secPop').style.top = ($('secTitle').getBoundingClientRect().bottom + 6) + 'px'; $('secPop').style.left = '12px'; ($('secPop').querySelector('a.on') || $('secPop').querySelector('a')).focus({ preventScroll: true }); return; }
  $('secPop').style.top = '';
  // the pointer sits over the tab; the card stays on screen
  const r = a.getBoundingClientRect(), w = $('secPop').offsetWidth, cx = r.left + r.width / 2;
  const left = Math.max(10, Math.min(innerWidth - w - 10, cx - w / 2));
  $('secPop').style.left = left + 'px'; $('secPop').style.setProperty('--px', (cx - left) + 'px');
  ($('secPop').querySelector('a.on') || $('secPop').querySelector('a')).focus({ preventScroll: true });
}
['schedules', 'ministries', 'officers'].forEach(tab => $('t-' + tab).addEventListener('click', e => {
  if (!phone() || secsOf(tab).length < 2) return;
  e.preventDefault(); e.stopPropagation();
  if (!$('secPop').hidden && $('t-' + tab).hasAttribute('aria-expanded')) closeSecPop(); else { closeSecPop(); openSecPop(tab); }
}));
$('secTitle').addEventListener('click', e => { e.stopPropagation(); const t = tabOf(document.body.dataset.view); if (secsOf(t).length > 1) openSecPop(t, TOPTABS.includes(t)); });
// Phones, Schedules pages: one line on top holds the section name, the page's main button and a ⋯ menu.
// These stand in for the page's own buttons (hidden by the theme on phones), so what a person may use stays decided in one place.
const TOPTABS = ['schedules', 'ministries', 'calendar', 'officers', 'admin'];
const TOPACT = {
  announce: [['anAdd'], []],
  pastor: [['pcAdd'], []],
  tools: [['tlAdd'], []],
  print: [['prAdd'], []],
  sschool: [['ssAddL', 'ssAddN', 'ssAddC'], []],
  finance: [['fnAddEx'], ['fnOpen', 'fnCats', 'fnReport']],
  survey: [['svAdd'], []],
  meetings: [['mnAdd'], []],
  admin: [['adAdd'], []],
  groups: [['grAdd'], []],
  sunday: [['wsum'], ['shareSun', 'auto', 'clear', 'dopen']],
  month: [['msum'], ['segWho', 'segDays', 'rebuildMonth', 'buildYear', 's-pdf', 's-xlsx', 's-gsheet', 's-copy']],
  team: [['addPeople'], []],
  ssum: [['ssPv', 'ssShare'], ['ssShare']],
  prayer: [['pmShare'], ['pmAuto', 'pmN']]
};
['s', 't', 'u'].forEach(k => { TOPACT[k + 'month'] = [[k + 'mPv', k + 'mShare'], [k + 'mAuto', k + 'mEmpty', k + 'mShare']]; if (k !== 's') TOPACT[k + 'year'] = [[k + 'yShare'], [k + 'yAuto']]; });
const TOPNAME = { addPeople: '+ Add', mnAdd: '+ Upload', segDays: 'Show Sundays' };
const topOf = h => TOPTABS.includes(tabOf(h)) ? TOPACT[PAGE[h] || h] : null;
// allowed for this person: neither it nor anything around it on the page is switched off
const topOn = id => { let e = $(id); if (!e) return false; for (; e && e.tagName !== 'SECTION'; e = e.parentElement) if (e.hidden || e.classList.contains('nope')) return false; return true; };
function topBar() {
  const h = document.body.dataset.view, t = topOf(h);
  const go = t && t[0].find(topOn), more = t ? t[1].filter(id => id !== go && topOn(id) && !(/^seg/.test(id) && $(id).getAttribute('aria-pressed') === 'true')) : [];
  $('topGo').hidden = !go;
  if (go) { const full = $(go).textContent.trim(); $('topGo').dataset.for = go; $('topGo').disabled = $(go).disabled;
    $('topGo').textContent = TOPNAME[go] || (/preview/i.test(full) ? 'Preview' : /^share/i.test(full) ? 'Share' : full); $('topGo').setAttribute('aria-label', full); }
  $('topMore').hidden = !more.length;
  const html = more.map(id => { const e = $(id);
    return e.tagName === 'SELECT' ? `<label class="toppick">${esc(e.getAttribute('aria-label'))}<select data-for="${id}">${e.innerHTML}</select></label>`
      : `<button type="button" data-for="${id}"${e.disabled ? ' disabled' : ''}>${esc(TOPNAME[id] || e.textContent.trim())}</button>`; }).join('');
  if ($('topList').dataset.html !== html) { $('topList').innerHTML = html; $('topList').dataset.html = html; }
  more.forEach(id => { if ($(id).tagName === 'SELECT') $('topList').querySelector('select').value = $(id).value; });
}
$('topGo').onclick = e => $(e.currentTarget.dataset.for).click();
$('topList').addEventListener('click', e => { const b = e.target.closest('button[data-for]'); if (b) $(b.dataset.for).click(); });
$('topList').addEventListener('change', e => { const o = $(e.target.dataset.for); o.value = e.target.value; o.dispatchEvent(new Event('change')); $('topMore').open = false; topBar(); });
$('topMore').addEventListener('toggle', () => { if ($('topMore').open) topBar(); });
document.addEventListener('viewchange', topBar);
{ // follow the page's own buttons as they are switched on, off or relabelled
  let q = 0; const mo = new MutationObserver(() => { if (!q) q = requestAnimationFrame(() => { q = 0; topBar(); }); });
  new Set(Object.values(TOPACT).flat(2)).forEach(id => { const o = { attributes: true, attributeFilter: ['hidden', 'class', 'disabled', 'aria-pressed'] }; for (let e = $(id); e && e.tagName !== 'SECTION'; e = e.parentElement) mo.observe(e, o); });
}
// on phones the status lines sit under the date, between the arrows; on wider screens they keep their own line
const STATS = [['hstat', 'spkLine']].concat(['smStat', 'tmStat', 'tyStat', 'umStat', 'uyStat', 'ssStat'].map(x => [x])).map(ids => { const els = ids.map($); return { els, head: els[0].previousElementSibling.classList.contains('shead') ? els[0].previousElementSibling : els[0].parentElement.querySelector('.shead'), mark: els[0].parentElement.insertBefore(document.createComment('status'), els[0]) }; });
const placeStats = () => STATS.forEach(s => phone() ? s.head.querySelector('.hd').append(...[...s.els].reverse()) : s.mark.after(...s.els));
placeStats(); matchMedia('(max-width:760px)').addEventListener('change', placeStats);
// a soft shadow under the title bar once it sticks to the top
addEventListener('scroll', () => $('secBar').classList.toggle('stuck', scrollY > 40), { passive: true });
// Phones: the main tabs slide away while a finger moves down the page and come back on the way up. Only a real swipe hides them:
// a refresh, a page change or a jump made by the app never does, and they always show at the top and at the end of a page.
let tabY = scrollY, swiping = false;
const showTabs = () => { swiping = false; tabY = scrollY; document.body.classList.remove('tabsoff'); };
addEventListener('touchstart', () => { swiping = false; }, { passive: true });
addEventListener('touchmove', () => { swiping = true; }, { passive: true });
addEventListener('scroll', () => {
  const end = document.documentElement.scrollHeight - innerHeight, y = Math.max(0, Math.min(scrollY, end)), dy = y - tabY;
  if (y < 60 || y > end - 40) { tabY = y; document.body.classList.remove('tabsoff'); return; }
  if (Math.abs(dy) < 12) return; tabY = y;
  if (dy < 0) document.body.classList.remove('tabsoff');
  else if (swiping && $('moreMenu').hidden && $('secPop').hidden) document.body.classList.add('tabsoff');
}, { passive: true });
['hashchange', 'pageshow'].forEach(n => addEventListener(n, showTabs));
let tabW = innerWidth; // turning the phone; not the browser's own bar growing or shrinking during a swipe
addEventListener('resize', () => { if (innerWidth !== tabW || document.documentElement.scrollHeight - innerHeight < 100) { tabW = innerWidth; showTabs(); } });
document.addEventListener('visibilitychange', showTabs);
$('secShade').addEventListener('click', closeSecPop);
$('secPop').addEventListener('click', e => { if (e.target.closest('a')) closeSecPop(); });
addEventListener('keydown', e => { if (e.key === 'Escape') closeSecPop(); });
addEventListener('resize', closeSecPop);
// the section pills and sub-tabs for the page on screen
function secBar(h) {
  const t = TABS.find(x => x[0] === tabOf(h)), secs = t ? t[1].filter(s => s[0] && firstOk(s[1])) : [], sec = secOf(h);
  const pages = sec ? sec[1].filter(x => viewOk(x[0])) : [];
  const titled = !!(sec && sec[0]);
  $('secBar').hidden = !titled && secs.length < 2 && pages.length < 2;
  $('secBar').classList.toggle('only', secs.length < 2 && pages.length < 2); // just the title: phones only
  $('secPills').hidden = secs.length < 2;
  $('secTitle').hidden = !titled; $('secTitle').classList.toggle('one', secs.length < 2);
  if (sec) $('secTitle').innerHTML = `<b>${esc(sec[0])}</b>${secs.length > 1 ? '<span class="vh">, change section</span>' : ''}`;
  // wide screens: the sections sit under their tab in the side menu
  const side = $('sideSecs'), at = $('t-' + tabOf(h));
  side.hidden = secs.length < 2; if (at) at.after(side);
  side.innerHTML = secs.map(s => `<a href="#${firstOk(s[1])}"${s === sec ? ' aria-current="page"' : ''}>${esc(s[0])}</a>`).join('');
  document.querySelectorAll('nav.tabs>a').forEach(a => a.classList.toggle('open', a === at && secs.length > 1));
  $('secPills').innerHTML = secs.map(s => `<button type="button" data-to="${firstOk(s[1])}" aria-pressed="${s === sec}">${esc(s[0])}</button>`).join('');
  $('subNav').hidden = pages.length < 2;
  $('subNav').setAttribute('aria-label', sec && sec[0] || 'Page');
  $('subNav').innerHTML = pages.map(x => `<button type="button" data-to="${x[0]}" aria-pressed="${x[0] === h}">${esc(x[1])}</button>`).join('');
  { const n = $('subNav'), on = n.querySelector('[aria-pressed=true]'); if (on && n.scrollWidth > n.clientWidth) n.scrollLeft += on.getBoundingClientRect().right - n.getBoundingClientRect().right + 20; } // on a narrow phone: the chosen page's name is in full view
}
function route() {
  let h = location.hash.slice(1).split('?')[0];
  if (h === 'schedule' || !VIEWS.includes(h) || !viewOk(h)) h = homeView();
  if (document.body.dataset.view && document.body.dataset.view !== h) scrollTo(0, 0);
  const pg = PAGE[h] || h;
  document.querySelectorAll('main section[id^="p-"]').forEach(s => { s.hidden = s.id !== 'p-' + pg; });
  const tab = tabOf(h);
  TABS.forEach(t => { const a = $('t-' + t[0]); if (t[0] === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  const inMore = $('t-' + tab) && $('t-' + tab).classList.contains('inmore');
  if (inMore) $('t-more').setAttribute('aria-current', 'page'); else $('t-more').removeAttribute('aria-current');
  [...$('moreMenu').children].forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
  secBar(h); closeSecPop();
  document.body.dataset.view = h; document.body.dataset.tab = tab;
  document.dispatchEvent(new CustomEvent('viewchange', { detail: h }));
}
addEventListener('hashchange', route);
// launching the app starts on Me (from a phone notice, on Notifications); a refresh stays on the page you were on (logging in goes to Me too, see sync.js)
const navType = ((performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || {}).type;
if (navType !== 'reload' && location.hash !== '#me' && location.hash !== '#notes') history.replaceState(null, '', location.pathname + location.search + '#me');
layoutTabs();

/* ---------- modals ---------- */
let lastFocus = null;
function openModal(id, focusId) { lastFocus = document.activeElement; $(id).hidden = false; ($(focusId) || $(id).querySelector('button')).focus(); }
function closeModal(id) { $(id).hidden = true; if (lastFocus && lastFocus.focus) lastFocus.focus(); }
addEventListener('keydown', e => { if (e.key !== 'Escape') return; for (const m of document.querySelectorAll('.modal')) if (!m.hidden) closeModal(m.id); for (const d of document.querySelectorAll('details.menu[open]')) d.open = false; });
// a choice in a ⋯ / More menu closes the menu
document.addEventListener('click', e => { const b = e.target.closest('details.menu .list button'); if (b) setTimeout(() => { const d = b.closest('details'); if (d) d.open = false; }, 0); });
document.addEventListener('click', e => { if (e.target.classList && e.target.classList.contains('modal')) closeModal(e.target.id); for (const d of document.querySelectorAll('details.menu[open]')) if (!d.contains(e.target)) d.open = false; });

/* ---------- settings dialog ---------- */
const APP_VERSION = '4.51';
const PM_HINT = 'Shown as Join online on Me and Calendar, to people who are logged in. Kept in your spreadsheet.';
function fillSettings() {
  $('appVer').textContent = 'BHBC Portal, version ' + APP_VERSION;
  $('setName').value = settings.name; $('setTime').value = settings.time; $('setGid').value = settings.gid; $('setFolder').value = settings.folder ? 'https://drive.google.com/drive/folders/' + folderId(settings.folder) : '';
  $('setApi').value = settings.api || window.BHBC_API || '';
  const pm = window.BHBC_JOIN && BHBC_JOIN.raw(); $('setPm').value = pm || ''; $('setPmHint').textContent = PM_HINT;
  ['setMsg', 'setApiMsg', 'setGMsg', 'setPwMsg', 'setPwOld', 'setPwNew'].forEach(i => { const e = $(i); if (e.tagName === 'INPUT') e.value = ''; else e.textContent = ''; });
}
$('setPm').oninput = () => { $('setPmHint').textContent = PM_HINT; };
// the list and its pages are in settings.js; each page with typing boxes has its own Save
$('openSettings').onclick = () => { fillSettings(); if (window.BHBC_SET) BHBC_SET.page(''); openModal('settings', 'setTitle'); };
$('setClose').onclick = () => closeModal('settings');
const setDone = () => { store(KEYS.settings, settings); applyName(); preloadGoogle(); document.dispatchEvent(new CustomEvent('settingschange')); BHBC_SET.page(''); toast('Saved.'); };
$('setSave').onclick = () => {
  const pmv = $('setPm').value.trim(); if (pmv && !/^https:\/\/\S+$/i.test(pmv)) { $('setPmHint').textContent = 'That doesn’t look like a link. It starts with https://'; $('setPm').focus(); return; }
  if (window.BHBC_JOIN) BHBC_JOIN.want(!pmv && BHBC_JOIN.raw() === undefined ? null : pmv);
  settings.name = $('setName').value.trim(); settings.time = $('setTime').value.trim() || '9:00 AM'; setDone();
};
$('setGGo').onclick = () => {
  const fv = $('setFolder').value.trim(); if (fv && !folderId(fv)) { $('setGMsg').textContent = 'That doesn’t look like a Google Drive folder link.'; $('setFolder').focus(); return; }
  settings.gid = $('setGid').value.trim(); settings.folder = folderId(fv); setDone();
};
$('setApiGo').onclick = () => {
  const api = $('setApi').value.trim(), apiWas = settings.api || window.BHBC_API || '';
  if (api && api !== apiWas && !/^https:\/\/script\.google(usercontent)?\.com\//.test(api)) { $('setApiMsg').textContent = 'That doesn’t look like an Apps Script web app address. It starts with https://script.google.com/'; $('setApi').focus(); return; }
  settings.api = api === (window.BHBC_API || '') ? '' : api;
  if (api !== apiWas) { store(KEYS.settings, settings); toast('Connecting…'); setTimeout(() => location.reload(), 400); return; }
  setDone();
};
$('backup').onclick = () => {
  const data = { app: 'worship-team-planner', version: 1, saved: new Date().toISOString(), schedule: load(KEYS.schedule), meetings: load(KEYS.meetings), settings: load(KEYS.settings) };
  saveFile('Worship team backup ' + todayStr() + '.json', new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
  $('setMsg').textContent = 'Backup downloaded.';
};
$('restoreBtn').onclick = () => $('restoreFile').click();
$('restoreFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (!d || d.app !== 'worship-team-planner') throw new Error('not a backup');
    if (d.schedule) store(KEYS.schedule, d.schedule);
    if (Array.isArray(d.meetings)) store(KEYS.meetings, d.meetings);
    if (d.settings) store(KEYS.settings, d.settings);
    $('setMsg').textContent = 'Restored. Reloading…'; setTimeout(() => location.reload(), 600);
  } catch (err) { $('setMsg').textContent = 'That file isn’t a backup from this site.'; }
};
applyName(); preloadGoogle();

/* ---------- installable app (BHBCapp) ---------- */
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  const had = !!navigator.serviceWorker.controller; let done = false;
  // when a new version takes over, reload once so the new files show right away
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !done) { done = true; location.reload(); } });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => {});
}

// shown by a page whose part of the spreadsheet's script is not running yet; Super Users get the steps
window.oldScript = what => `<div class="card pad mnempty"><p>${what} not switched on yet.</p>` + (window.BHBC && BHBC.me && BHBC.me.access === 'super' ?
  '<p class="sub">The new script has to be deployed first. No new tab is needed in the spreadsheet.</p><ol class="steps"><li>In the spreadsheet, open Extensions, then Apps Script.</li><li>Replace everything in Code.gs with the new script and save it.</li><li>Choose Deploy, then Manage deployments.</li><li>Tap the pencil, choose New version, then Deploy.</li><li>Come back to this page.</li></ol>' :
  '<p class="sub">Please check again later.</p>') + '</div>';
