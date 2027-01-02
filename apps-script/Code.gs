/**
 * BHBCapp data source.
 *
 * This script lives inside the "BHBC Worship Team" spreadsheet. It is the only thing
 * that reads or writes the sheet for the app: it checks log-ins, sends each person the
 * data they may see, saves changes (checking what each person may change), and saves
 * files into the BHBCapp Drive folder.
 *
 * Setup (once): Extensions > Apps Script, paste this file, run setupSheet, then
 * Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
 * The README in the apps-script folder walks through it.
 */

// The Drive folder that holds the app's files. Subfolders are made inside it.
var ROOT_FOLDER_ID = '1BsQ5yyFwyy6Z0LVPSYQ1vdKiBCvzf6sB';
// The BHBC Worship Team spreadsheet. Used when the script isn't opened from inside the sheet.
var SHEET_ID = '17N2hulnu-mWfvqjB-poVqqaiLfTbnRDj8HCWGgygiIg';
function ss_() { return SpreadsheetApp.getActive() || SpreadsheetApp.openById(SHEET_ID); }
// A pop-up when run from the sheet; otherwise the message goes to the Execution log.
function say_(m) { try { SpreadsheetApp.getUi().alert(m); } catch (e) { Logger.log(m); } }
var SUBFOLDERS = { meetings: 'Meetings', lineups: 'Line-ups', backups: 'Backups', finance: 'Finance', teamsongs: 'Team Songs' };
// The Drive folder for survey uploads: one folder per survey inside it, and Pictures for pictures put in surveys.
var SURVEY_FOLDER_ID = '104irHuVcleUSaUURGnVsv-bK9yBuOf71';
// The Drive folder for minutes of meetings uploaded on the Meetings tab.
var MINUTES_FOLDER_ID = '1REXk7RvRo3O1q8MKRNbxrrhvJkXahfws';
// The Drive folder for files (receipts and the like) attached to Finance income and expenses.
var FIN_FILES_FOLDER_ID = '1x-w0e8MSRUUDLcbAChBi5q6FJRGvnZTP';
// The Drive folder for photos and files attached to announcements (Hopefuls tab).
var ANN_FOLDER_ID = '1Ivw7h0gC4iYy65L2yY9idhs4UlLxP7Vq';
var PASTOR_FOLDER_ID = '1QWtII8pNGBJr1Cq-CKP64Aa8CyBGqfYN'; // photos of Pastor's Corner
var SS_FOLDER_ID = '1Fs5P166XpgSK-ilrQRc1DxSKifYDS-t7'; // Children's Sunday School: lesson photos and files (never shared by link)
var PIC_FOLDER_ID = '1KW4IdztoVlnpvA302wh7NWTG6BXhbhjM'; // profile photos
var PRINT_FOLDER_ID = '1AjSyEgez-Tn12gzn6Z3A_avhB_55XZxe'; // Printing Files (never shared by link)
var SONG_FOLDER_ID = '19L0L3Sad62bM_jI_G5Idr0RsOJ0H58sk'; // Worship Songs (with chords)
var LYRICS_FOLDER_ID = '1QH-NuQNSriXpEcaniJjqRZXtBqfGWBtm'; // Songs Lyrics (lyrics only)

// Roles, in the order of the Schedule columns. n = slots per Sunday.
var ROLES = [
  { id: 'lead', team: 'Worship leader', one: 'Worship leader', n: 1 },
  { id: 'guitar', team: 'Guitar', one: 'Guitar', n: 2 },
  { id: 'bass', team: 'Bass', one: 'Bass', n: 1 },
  { id: 'piano', team: 'Piano', one: 'Piano', n: 1 },
  { id: 'cajon', team: 'Cajon', one: 'Cajon', n: 1 },
  { id: 'singers', team: 'Singer', one: 'Singer', n: 3 },
  { id: 'rehearsal', team: 'Rehearsal leader', one: 'Rehearsal leader', n: 1 },
  { id: 'kids', team: 'Kids teacher', one: 'Kids teacher', n: 1 },
  { id: 'juniors', team: 'Juniors teacher', one: 'Juniors teacher', n: 1 },
  { id: 'ushers', team: 'Usher', one: 'Usher', n: 2 },
  { id: 'speaker', team: 'Speaker', one: 'Speaker', n: 1 } // Worship Speaker: may be on the Worship Team, never on the same Sunday
];
var WT = ['lead', 'guitar', 'bass', 'piano', 'cajon', 'singers', 'rehearsal'];
// What each kind of admin may change on the line-up.
// Super User can do everything Full Access can, and also sees every setting in the app.
var TEACH = ['kids', 'juniors']; // the Teaching section's roles
// Teaching and Ushers: everyone on the list sees the whole year; their admin keeps the list (who serves, limits, away dates)
var OWN = { ss: TEACH, us: ['ushers'] };
var DUTIES = [TEACH, ['ushers']];
function isFull_(a) { return a === 'full' || a === 'super'; }

var EDIT = { full: null, super: null, wt: WT.concat(['speaker']), ss: ['kids', 'juniors'], us: ['ushers'], user: [] };

var T_START = 'Start here', T_TEAM = 'Team', T_ACCESS = 'Access', T_SCHED = 'Schedule',
  T_OUT = "Can't make it", T_RULES = 'Rules', T_LOG = 'Change log', T_MEET = 'Meetings', T_MIN = 'Minutes', T_LISTS = '_lists',
  T_PM = 'Prayer Meeting', T_PMS = 'Prayer Meeting Schedule', T_FIN = 'Finance', T_FINCAT = 'Finance Categories', T_FINOPEN = 'Finance Opening Balance',
  T_SURV = 'Surveys', T_SURVDEF = 'Survey Setup', T_CAL = 'Calendar', T_CALLINK = 'Calendar Links',
  T_ANN = 'Announcements', T_GRP = 'Groups', T_PC = 'Pastor\'s Corner', T_PCC = 'Comments', T_LIKE = 'Likes', T_PIC = 'Profile Photos', T_VERSE = 'Life Verses', T_PRN = 'Printing Requests', T_TSO = 'Team Songs',
  T_SSC = 'Sunday School Children', T_SSL = 'Sunday School Lessons', T_SSN = 'Sunday School News', T_SSW = 'Sunday School Work';

var NAVY = '#1e3257', ORANGE = '#f89a54', SOFT = '#fff1e6', BAND = '#f4f6fa', RED = '#fde2e0', AMBER = '#fff0c2';
var SESSION_DAYS = 60;

/* ===================== web app ===================== */

function doGet() {
  return ContentService.createTextOutput('BHBCapp data source is running.');
}

function doPost(e) {
  MEMO_ = {};
  var out;
  try {
    var req = JSON.parse(e.postData.contents || '{}');
    out = handle_(req);
  } catch (err) {
    out = { ok: false, error: String(err && err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

// Script properties. While someone logs in or opens the app they are read all at once instead of about 20 times one by one.
// As soon as anything is written or locked, every reading is fresh again.
function props_() {
  var p = PropertiesService.getScriptProperties(), q = MEMO_.quick; if (!q) return p;
  return { getProperty: function (k) { return !MEMO_.quick ? p.getProperty(k) : Object.prototype.hasOwnProperty.call(q, k) ? q[k] : null; }, getProperties: function () { return p.getProperties(); },
    setProperty: function (k, v) { MEMO_.quick = null; return p.setProperty(k, v); }, deleteProperty: function (k) { MEMO_.quick = null; return p.deleteProperty(k); } };
}
function lock_() { MEMO_.quick = MEMO_.ss = MEMO_.ssv = null; return LockService.getScriptLock(); }

function handle_(req) {
  if (/^(login|load|save|ssfile|ssget|ssnotify|prn|prnfile|prnget|prndrop|prnqr|picget|person|meverse|dgget|dgprog|dgsave|dgadd|dgdel)$/.test(req.action)) MEMO_.quick = PropertiesService.getScriptProperties().getProperties();
  if (req.action === 'admin') MEMO_.quick = PropertiesService.getScriptProperties().getProperties(); // all settings in one go
  if (req.action === 'admin' && /^(list|logins)$/.test(req.op)) MEMO_.grid = []; // only reading: each tab once
  if (req.action === 'login') { MEMO_.grid = []; ensureTabsCol_(); } // the Access tab is read once
  speakerSetup_();
  pmImport27_();
  linkOnce_();
  if (/^(load|save)$/.test(req.action)) try { linkDue_(req.action === 'load'); } catch (e) { console.error('link: ' + e); } // when the app was closed before it could ask; never stops the opening
  if (/^(ver|load|notes)$/.test(req.action)) annTick_();
  switch (req.action) {
    // the log-in screen asks this while the person types: the data is then ready for them
    case 'ver': if (req.warm) try { base_(); } catch (e) { console.error('warm: ' + e); }
      return { ok: true, ver: ver_(), cm: cm_() };
    case 'login': return login_(req);
    case 'logout': {
      // this phone stops getting the person's notices
      if (req.endpoint) { var who = session_(req.token); if (who && !who.ro) pushUnsub_(who, req); }
      endSession_(req.token); return { ok: true };
    }
  }
  var me = session_(req.token);
  if (!me) return { ok: false, error: 'login', message: 'Please log in again.' };
  // a Super User viewing as someone else sees what they see but can't change anything
  if (me.ro && /^(save|password|file|svfile|svimg|minfile|finfile|annfile|pcfile|ssfile|ssdrop|ssnotify|mepic|meverse|prn|prnfile|prndrop|prnqrset|songsave|songname|songedit|songdel|tsadd|tsdel|dgsave|dgadd|dgdel|pushsub|pushunsub|admin)$/.test(req.action)) return { ok: false, error: 'View only. You are viewing as ' + me.name + '.' };
  // a child's log-in opens only the Juniors class: everything else is refused here, whatever the app shows
  if (me.access === 'student' && !studentMay_(req)) return { ok: false, error: 'Your account can’t do this.' };
  switch (req.action) {
    case 'load': {
      // the phone says which copy it has; when nothing has changed since, it keeps that copy (a tiny answer)
      var st = stamp_(me);
      if (req.have && req.have === st) {
        var same = { ok: true, same: true, stamp: st, ver: ver_(), cm: cm_(), wtAdd: true, me: { name: me.name, access: me.access, tabs: me.tabs } };
        return same;
      }
      return loadAll_(me, st);
    }
    case 'seen': { var lc = accessCols_().last; if (lc && !me.ro) sheet_(T_ACCESS).getRange(me.row, lc).setValue(new Date()); return { ok: true }; }
    case 'save': return save_(me, req.ops || [], !!req.bg);
    case 'password': return changePassword_(me, req);
    case 'file': return saveFile_(me, req);
    case 'svfile': return survFile_(me, req);
    case 'svimg': return survImg_(me, req);
    case 'minfile': return minFile_(me, req);
    case 'finfile': return finFile_(me, req);
    case 'annfile': return annFile_(me, req);
    case 'pcfile': return pcFile_(me, req);
    case 'mepic': return mePic_(me, req);
    case 'meverse': return meVerse_(me, req);
    case 'person': return person_(me, req);
    case 'prn': return prn_(me, req);
    case 'prnfile': return prnFile_(me, req);
    case 'prnget': return prnGet_(me, req);
    case 'prndrop': return prnDrop_(me, req);
    case 'prnqr': return prnQr_(req);
    case 'prnqrset': return prnQrSet_(me, req);
    case 'picget': return picGet_(me, req);
    case 'pcget': return pcGet_(me, req);
    case 'ssfile': return ssFile_(me, req);
    case 'ssget': return ssGet_(me, req);
    case 'ssdrop': return ssDrop_(me, req);
    case 'ssnotify': return ssNotify_(me);
    case 'songs': return songList_(me, req);
    case 'songfiles': return songFiles_(me, req);
    case 'songsave': return songSave_(me, req);
    case 'dgget': return dgGet_(me, req);
    case 'dgprog': return dgProg_(me);
    case 'dgsave': return dgSave_(me, req);
    case 'dgadd': return dgAdd_(me, req);
    case 'dgdel': return dgDel_(me, req);
    case 'tslist': return songNoOr_(me, function () { return { ok: true, files: tsFor_(me) }; });
    case 'songedit': return songEdit_(me, req);
    case 'songname': return songName_(me, req);
    case 'songdel': return songDel_(me, req);
    case 'tsadd': return tsAdd_(me, req);
    case 'tsget': return tsGet_(me, req);
    case 'tsdel': return tsDel_(me, req);
    case 'pushsub': return pushSub_(me, req);
    case 'pushunsub': return pushUnsub_(me, req);
    case 'notes': { var nt = notes_(me); return { ok: true, n: nt.n, all: nt.all, text: nt.text }; }
    case 'admin': return admin_(me, req);
  }
  return { ok: false, error: 'Unknown action.' };
}

/* ===================== speed: a ready-made copy of the data ===================== */
// Reading everything from the sheet takes about 100 calls (4 to 5 seconds). The copy below is built once and kept
// in the script cache under the version number, which every save and every edit in the sheet raises, so a change
// shows at once. A save builds the new copy before it answers (the app doesn't wait for saves), and the 30-minute
// timer builds a fresh one, so opening the app finds it ready. What each person may see is still worked out per request.
var MEMO_ = {}; // things looked up once per request
var BASE_SECS = 2400; // longer than the timer, so the copy is always there
// big values are kept in 90 KB pieces (the cache takes at most 100 KB a value)
function cacheGet_(key) {
  try {
    var c = CacheService.getScriptCache(), n = +c.get(key);
    if (!n) return null;
    var keys = []; for (var i = 0; i < n; i++) keys.push(key + '_' + i);
    var parts = c.getAll(keys), s = '';
    for (var j = 0; j < n; j++) { if (parts[keys[j]] == null) return null; s += parts[keys[j]]; }
    return JSON.parse(s);
  } catch (e) { return null; }
}
function cachePut_(key, obj, secs) {
  var s = JSON.stringify(obj), size = 90000, n = Math.max(1, Math.ceil(s.length / size)), vals = {};
  if (n > 40) return; // too big to keep: read the sheet next time
  for (var i = 0; i < n; i++) vals[key + '_' + i] = s.substr(i * size, size);
  vals[key] = String(n);
  try { CacheService.getScriptCache().putAll(vals, secs); } catch (e) { /* cache full: read the sheet next time */ }
}
/* While the app's data is being rebuilt, each tab is read once (one call for the whole tab) and the readers
   below take their rows from that copy. At any other time they read the sheet as before. */
function grid_(sh) {
  for (var i = 0; i < MEMO_.grid.length; i++) if (MEMO_.grid[i].sh === sh) return MEMO_.grid[i].v;
  var v = sh.getDataRange().getValues(); MEMO_.grid.push({ sh: sh, v: v }); return v;
}
function lastRow_(sh) { return MEMO_.grid ? grid_(sh).length : sh.getLastRow(); }
function vals_(sh, r, c, n, w) {
  if (!MEMO_.grid) return sh.getRange(r, c, n, w).getValues();
  return grid_(sh).slice(r - 1, r - 1 + n).map(function (row) { var o = []; for (var i = 0; i < w; i++) { var v = row[c - 1 + i]; o.push(v == null ? '' : v); } return o; });
}
// true when the tab has no header yet (the caller then writes one, so the copy is dropped)
function blank_(sh) {
  if (!MEMO_.grid) return sh.getLastRow() < 1 || !String(sh.getRange(1, 1).getValue()).trim();
  var a1 = grid_(sh)[0][0], b = !String(a1 == null ? '' : a1).trim();
  if (b) MEMO_.grid = MEMO_.grid.filter(function (g) { return g.sh !== sh; });
  return b;
}
function base_(fresh) {
  var v = ver_(), key = 'base3_' + STAMP_V + '_' + v, // a new script never uses a copy an older one made
     b = fresh ? null : cacheGet_(key);
  if (b) return b;
  pmSeed_();
  MEMO_.grid = [];
  b = { ver: v, all: readAll_(), pm: pmRead_(), pmLists: pmLists_(), fin: finRead_(), survDefs: survDefs_().list, survAns: survAnswers_(), mins: minRead_(),
    cal: calRead_().map(function (e) { delete e.row; return e; }), links: linksRead_(), ann: annRead_(), grps: grpRead_(), pc: pcRead_() };
  MEMO_.ss = null; ssAll_(); MEMO_.cms = null; pccAll_(); pcFull_(true); // read from the same copy of the tabs, ready for whoever opens a post
  MEMO_.grid = null;
  annNext_(b.ann);
  cachePut_(key, b, BASE_SECS);
  return JSON.parse(JSON.stringify(b)); // the same shape as a copy from the cache
}

/* ===================== log-in ===================== */

function accessOf_(role, access) {
  role = String(role || '').trim().toLowerCase();
  access = String(access || '').trim().toLowerCase();
  if (role.indexOf('super') === 0 || access.indexOf('super') === 0) return 'super';
  if (role !== 'admin') return /^(junior|student)/.test(access) ? 'student' : 'user'; // student: a child of the Juniors class with an own log-in
  if (access.indexOf('full') === 0) return 'full';
  if (access.indexOf('worship') === 0) return 'wt';
  if (access.indexOf('sunday') === 0 || access.indexOf('teach') === 0) return 'ss';
  if (access.indexOf('usher') === 0) return 'us';
  return 'user';
}

/* Columns are found by their header, so columns can be moved or added in the sheet. */
function heads_(sh) {
  var w = Math.max(MEMO_.grid ? grid_(sh)[0].length : sh.getLastColumn(), 1), m = { _w: w };
  vals_(sh, 1, 1, 1, w)[0].forEach(function (h, i) { var k = String(h).trim().toLowerCase(); if (k && !m[k]) m[k] = i + 1; });
  return m;
}
// the first header that matches one of the names (a name ending in * matches the start of a header)
function col_(m, names) {
  for (var i = 0; i < names.length; i++) {
    var n = names[i];
    if (n.slice(-1) === '*') { for (var k in m) if (k !== '_w' && k.indexOf(n.slice(0, -1)) === 0) return m[k]; }
    else if (m[n]) return m[n];
  }
  return 0;
}
function accessCols_() {
  var m = heads_(sheet_(T_ACCESS));
  return { w: m._w, user: col_(m, ['user name', 'username', 'user']), name: col_(m, ['display name', 'name']),
    role: col_(m, ['role']), acc: col_(m, ['admin access', 'access']), last: col_(m, ['last log-in', 'last login']), pw: col_(m, ['password*']),
    tabs: col_(m, ['extra tabs', 'tabs']) };
}
function teamCols_() {
  var m = heads_(sheet_(T_TEAM)), c = { w: m._w, user: col_(m, ['user name', 'username', 'user']), name: col_(m, ['display name', 'name']),
    maxM: col_(m, ['max a month']), maxY: col_(m, ['max a year']), away: col_(m, ['away dates', 'away']), notes: col_(m, ['notes']), roles: {} };
  ROLES.forEach(function (r) { c.roles[r.id] = col_(m, [r.team.toLowerCase()]); });
  return c;
}
var normUser_ = function (u) { return String(u || '').trim().replace(/\s+/g, ' ').toLowerCase(); };

// The Access tab, kept in the script cache under the current version (an edit in the sheet raises it).
// Anything that writes to a row (passwords, last log-in) reads the tab fresh, so a moved row is never written wrong.
function accessRows_(fresh) {
  if (!fresh && MEMO_.acc) return MEMO_.acc;
  var key = 'acc_' + ver_(), hit = fresh ? null : cacheGet_(key);
  if (hit) return (MEMO_.acc = hit);
  var rows = accessRead_();
  cachePut_(key, rows, 600);
  return (MEMO_.acc = rows);
}
function accReset_() { delete MEMO_.acc; try { CacheService.getScriptCache().remove('acc_' + ver_()); } catch (e) { /* no cache */ } }
function accessRead_() {
  var sh = sheet_(T_ACCESS), last = lastRow_(sh), c = accessCols_();
  if (last < 2) return [];
  var get = function (r, i) { return i ? r[i - 1] : ''; };
  return vals_(sh, 2, 1, last - 1, c.w).map(function (r, i) {
    var name = String(get(r, c.name)).trim(), user = normUser_(get(r, c.user));
    var access = accessOf_(get(r, c.role), get(r, c.acc));
    return { row: i + 2, user: user, name: name || String(get(r, c.user)).trim(), access: access, hash: String(get(r, c.pw) || ''),
      tabs: access === 'super' ? EXTRA_TABS.slice() : access === 'student' ? [] : tabsOf_(get(r, c.tabs)) };
  }).filter(function (a) { return a.user; });
}

// Stored passwords look like v1$salt$hash. Anything else was typed into the sheet by hand.
function isHashed_(stored) { return /^v1\$[^$]+\$[^$]+$/.test(stored); }
// A reset code from the Admin tab looks like code$expiry$salt$hash.
function isCode_(stored) { return /^code\$\d+\$[^$]+\$[^$]+$/.test(String(stored || '')); }

function pwOk_(stored, pw) {
  if (isHashed_(stored)) { var p = stored.split('$'); return hash_(p[1], pw) === p[2]; }
  return String(stored).trim() !== '' && String(stored).trim() === String(pw).trim();
}

function setPw_(row, pw) {
  var salt = Utilities.getUuid();
  var c = accessCols_();
  if (!c.pw) throw new Error('The Access tab has no Password column.');
  sheet_(T_ACCESS).getRange(row, c.pw).setValue('v1$' + salt + '$' + hash_(salt, String(pw)));
  accReset_();
}

// SHA-256 worked out here. Asking Google for it 300 times made every log-in wait; the answer is the same.
var K256_ = (function () {
  var k = [], n = 2, p; for (; k.length < 64; n++) { for (p = 2; p * p <= n && n % p; p++); if (p * p > n) k.push((Math.pow(n, 1 / 3) % 1) * 4294967296 | 0); }
  return k;
})();
function sha64_(s) {
  s = unescape(encodeURIComponent(s)); // UTF-8
  var len = s.length, w = [], H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19], i, t, n = ((len + 8 >> 6) + 1) * 16;
  for (i = 0; i < n; i++) w[i] = 0;
  for (i = 0; i < len; i++) w[i >> 2] |= s.charCodeAt(i) << 24 - i % 4 * 8;
  w[len >> 2] |= 0x80 << 24 - len % 4 * 8; w[n - 1] = len * 8;
  for (var b = 0; b < n; b += 16) {
    var x = w.slice(b, b + 16), h = H.slice();
    for (t = 0; t < 64; t++) {
      if (t > 15) { var p = x[t - 15], q = x[t - 2]; x[t] = x[t - 16] + ((p >>> 7 | p << 25) ^ (p >>> 18 | p << 14) ^ p >>> 3) + x[t - 7] + ((q >>> 17 | q << 15) ^ (q >>> 19 | q << 13) ^ q >>> 10) | 0; }
      var e = h[4], a = h[0], t1 = h[7] + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + (e & h[5] ^ ~e & h[6]) + K256_[t] + x[t] | 0,
        t2 = ((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + (a & h[1] ^ a & h[2] ^ h[1] & h[2]) | 0;
      h = [t1 + t2 | 0, a, h[1], h[2], h[3] + t1 | 0, e, h[5], h[6]];
    }
    for (t = 0; t < 8; t++) H[t] = H[t] + h[t] | 0;
  }
  var A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', by = [], o = '';
  H.forEach(function (v) { by.push(v >>> 24, v >>> 16 & 255, v >>> 8 & 255, v & 255); });
  for (i = 0; i < 32; i += 3) { var c = by[i] << 16 | (by[i + 1] || 0) << 8 | (by[i + 2] || 0); o += A[c >> 18] + A[c >> 12 & 63] + A[c >> 6 & 63] + (i + 2 < 32 ? A[c & 63] : '='); }
  return o;
}
function hash_(salt, pw) {
  var v = salt + '|' + pw;
  for (var i = 0; i < 300; i++) {
    v = sha64_(v);
  }
  return v;
}

function login_(req) {
  var user = normUser_(req.user != null ? req.user : req.name), pw = String(req.password || '');
  var WRONG = 'User name or password is wrong.';
  if (!user) return { ok: false, error: 'Type your user name.' };
  var found = accessRows_(true).filter(function (x) { return x.user === user; });
  if (found.length > 1) return { ok: false, error: 'That user name is on the Access tab more than once. Ask Bro. Mac to fix it.' };
  var a = found[0];
  if (!a) return { ok: false, error: WRONG };
  var cache = CacheService.getScriptCache(), fk = 'fail_' + a.user, fails = +(cache.get(fk) || 0);
  if (fails >= 5) return { ok: false, error: 'Too many wrong passwords. Try again in 10 minutes.' };
  if (isCode_(a.hash)) {
    // a reset code from the Admin tab: it works once, then the person makes their own password
    var cp = a.hash.split('$'), code = String(req.create ? req.code : pw).replace(/\s+/g, '');
    if (Date.now() > +cp[1]) return { ok: false, error: 'That code has expired. Ask Bro. Mac for a new one.' };
    if (hash_(cp[2], code) !== cp[3]) { cache.put(fk, String(fails + 1), 600); return { ok: false, error: WRONG }; }
    if (!req.create) return { ok: false, needNew: true, code: true, name: a.name, error: 'Code accepted. Now make your own password, then type it again.' };
    if (pw.length < 4) return { ok: false, needNew: true, code: true, error: 'Use at least 4 characters.' };
    setPw_(a.row, pw);
  } else if (!a.hash) {
    // first log-in: the person makes their password
    if (!req.create) return { ok: false, needNew: true, name: a.name };
    if (pw.length < 4) return { ok: false, needNew: true, error: 'Use at least 4 characters.' };
    setPw_(a.row, pw);
  } else {
    if (!pwOk_(a.hash, pw)) {
      cache.put(fk, String(fails + 1), 600);
      return { ok: false, error: WRONG };
    }
    // a password typed straight into the sheet is scrambled once it has worked
    if (!isHashed_(a.hash)) setPw_(a.row, pw);
  }
  cache.remove(fk);
  var lc = accessCols_().last, out = { ok: true, name: a.name, access: a.access, tabs: a.tabs };
  MEMO_.grid = null;
  // The app asks for its data in the same go, so there is one trip instead of two; it reports the log-in time ('seen') after that.
  if (req.load) try {
    linkDue_(true); annTick_();
    out.data = loadAll_({ user: a.user, name: a.name, access: a.access, row: a.row, tabs: a.tabs, by: '', ro: false });
  } catch (e) { console.error('login data: ' + e); } // then the app asks for it by itself
  if (lc && !out.data) sheet_(T_ACCESS).getRange(a.row, lc).setValue(new Date());
  var token = Utilities.getUuid() + Utilities.getUuid().slice(0, 8);
  var put = {}; put['s_' + token] = JSON.stringify({ user: a.user, exp: Date.now() + SESSION_DAYS * 864e5 });
  try { put.loginHist = histAdd_(a); } catch (e) { console.error('login history: ' + e); } // never stops a log-in
  MEMO_.quick = null; PropertiesService.getScriptProperties().setProperties(put); // both in one go
  out.token = token; return out;
}
// Login History (Admin, Super Users only): the last 50 log-ins, newest first: [[user name, time, display name]].
// A log-in is typing the password. Opening the app again while still logged in is not one, and neither is "View as".
var HIST_MAX = 50;
function hist_() { var l = json_(props_().getProperty('loginHist'), []); return Array.isArray(l) ? l : []; }
function histAdd_(a) {
  var l = [[a.user, Date.now(), a.name.slice(0, 40)]].concat(hist_()).slice(0, HIST_MAX), s;
  while ((s = JSON.stringify(l)).length > 6000 && l.length > 1) l.pop(); // one property holds 9 KB
  return s;
}
// People who logged in before the history started show with their time from the "Last log-in" column.
function histList_() {
  var l = hist_(), name = {}, had = {}, sh = sheet_(T_ACCESS), c = accessCols_(), last = lastRow_(sh);
  l.forEach(function (h) { had[h[0]] = had[' ' + h[2]] = 1; });
  if (last >= 2) vals_(sh, 2, 1, last - 1, c.w).forEach(function (r) {
    var u = normUser_(r[c.user - 1]), n = String(r[c.name - 1] || '').trim() || u, t = c.last ? r[c.last - 1] : ''; if (!u) return; name[u] = n;
    if (!had[u] && !had[' ' + n] && t instanceof Date) l.push([u, t.getTime(), n]);
  });
  l.sort(function (a, b) { return b[1] - a[1]; });
  return { ok: true, max: HIST_MAX, log: l.slice(0, HIST_MAX).map(function (h) { return { n: name[h[0]] || h[2], t: h[1] }; }) };
}

function session_(token) {
  if (!token) return null;
  var props = props_(), raw = props.getProperty('s_' + token);
  if (!raw) return null;
  var s = JSON.parse(raw);
  if (s.exp < Date.now()) { props.deleteProperty('s_' + token); return null; }
  // access is read fresh each time, so a change on the Access tab applies at once
  // sessions from before user names have no user: they log in again once
  if (!s.user) { props.deleteProperty('s_' + token); return null; }
  var a = accessRows_().filter(function (x) { return x.user === s.user; })[0];
  if (!a) return null;
  return { user: a.user, name: a.name, access: a.access, row: a.row, hash: a.hash, tabs: a.tabs, by: s.by || '', ro: !!s.by };
}

function endSession_(token) {
  if (token) props_().deleteProperty('s_' + token);
}

function changePassword_(me, req) {
  var a = accessRows_(true).filter(function (x) { return x.user === me.user; })[0];
  if (!a) return { ok: false, error: 'Please log in again.' };
  me.row = a.row; me.hash = a.hash;
  if (me.hash && !isCode_(me.hash) && !pwOk_(me.hash, String(req.old || ''))) return { ok: false, error: 'Your current password is wrong.' };
  if (String(req.password || '').length < 4) return { ok: false, error: 'Use at least 4 characters.' };
  setPw_(me.row, req.password);
  return { ok: true };
}

/* ===================== reading ===================== */

function tz_() { return MEMO_.tz || (MEMO_.tz = ss_().getSpreadsheetTimeZone()); }
function key_(d) { return Utilities.formatDate(d, tz_(), 'yyyy-M-d'); }
function dateOf_(k) { var p = String(k).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
function ver_() { return MEMO_.ver || (MEMO_.ver = +(props_().getProperty('ver') || 1)); }
function bump_() { delete MEMO_.ver; MEMO_.quick = null; MEMO_.ss = null; var v = ver_() + 1; props_().setProperty('ver', String(v)); MEMO_.ver = v; return v; }

// Singers: three places a Sunday, up to six. Places 4 to 6 live in three columns at the far right of the Schedule tab
// (after "Set by hand"), so sheets set up before this keep their layout.
var XS = 3;
function xTag_(j) { return 'singers' + (j + 1); }
function ensureX_(sh) {
  if (MEMO_.xcols) return; MEMO_.xcols = 1;
  var width = slotIds_().length + 3, need = width + XS;
  if (sh.getMaxColumns() < need) sh.insertColumnsAfter(sh.getMaxColumns(), need - sh.getMaxColumns());
  var h = sh.getRange(1, width + 1, 1, XS);
  if (!String(h.getValues()[0][0] || '').trim()) h.setValues([[label_('singers', 3), label_('singers', 4), label_('singers', 5)]]);
}
function slotIds_() {
  var ids = [];
  ROLES.forEach(function (r) { for (var j = 0; j < r.n; j++) ids.push({ r: r.id, j: j, tag: r.n > 1 ? r.id + (j + 1) : r.id }); });
  return ids;
}

function readAll_() {
  var team = {}, limits = {}, away = {};
  ROLES.forEach(function (r) { team[r.id] = []; });
  var ts = sheet_(T_TEAM), tl = lastRow_(ts), tc = teamCols_();
  var at = function (r, i) { return i ? r[i - 1] : ''; };
  if (tl > 1 && tc.name) vals_(ts, 2, 1, tl - 1, tc.w).forEach(function (r) {
    var name = String(at(r, tc.name)).trim(); if (!name) return;
    ROLES.forEach(function (role) { if (at(r, tc.roles[role.id]) === true) team[role.id].push(name); });
    var m = +at(r, tc.maxM) || 0, y = +at(r, tc.maxY) || 0;
    if (m || y) limits[name] = { m: m || '', y: y || '' };
    if (String(at(r, tc.away)).trim()) away[name] = String(at(r, tc.away)).trim();
  });

  var rules = { rulesTxt: '', defM: 0, roleLim: {}, rl: { piano: true, first: '' } }, church = { name: '', time: '', pm: '' };
  var rs = sheet_(T_RULES), rlast = lastRow_(rs);
  if (rlast > 1) {
    vals_(rs, 2, 1, rlast - 1, 2).forEach(function (r) {
      var label = String(r[0]).trim().toLowerCase(), v = r[1];
      if (!label) return;
      if (label.indexOf(CHURCH_NAME.toLowerCase()) === 0) church.name = String(v || '').trim();
      else if (label.indexOf(CHURCH_TIME.toLowerCase()) === 0) church.time = v instanceof Date ? Utilities.formatDate(v, tz_(), 'h:mm a') : String(v || '').trim();
      else if (label.indexOf(CHURCH_PM.toLowerCase()) === 0) church.pm = /^https:\/\/\S+$/i.test(String(v || '').trim()) ? String(v).trim() : '';
      else if (label.indexOf('everyone serves at most') === 0) rules.defM = +v || 0;
      else if (label.indexOf('pianist leads rehearsal') === 0) rules.rl.piano = v === true || String(v).toLowerCase() === 'true' || String(v).toLowerCase() === 'yes';
      else if (label.indexOf('also leads rehearsal') === 0) rules.rl.first = String(v || '').trim();
      else ROLES.forEach(function (role) { if (label === (role.team + ', most a month').toLowerCase() && +v) rules.roleLim[role.id] = +v; });
    });
    rules.rulesTxt = vals_(rs, 2, 4, rlast - 1, 2)
      .filter(function (r) { return String(r[0]).trim() && String(r[1]).trim(); })
      .map(function (r) { return String(r[0]).trim() + ' and ' + String(r[1]).trim(); }).join('\n');
  }

  var sched = {}, pins = {}, slots = slotIds_();
  var ss = sheet_(T_SCHED), sl = lastRow_(ss);
  ensureX_(ss);
  if (sl > 1) vals_(ss, 2, 1, sl - 1, slots.length + 3 + XS).forEach(function (r) {
    if (!(r[0] instanceof Date)) return;
    var k = key_(r[0]), day = {};
    ROLES.forEach(function (role) { day[role.id] = []; });
    slots.forEach(function (s, i) { day[s.r][s.j] = String(r[1 + i] || '').trim(); });
    for (var xj = 0; xj < XS; xj++) day.singers[3 + xj] = String(r[slots.length + 3 + xj] || '').trim();
    sched[k] = day;
    String(r[slots.length + 2] || '').split(',').forEach(function (t) {
      t = t.trim(); var s = slots.filter(function (x) { return x.tag === t; })[0] || (/^singers[456]$/.test(t) ? { r: 'singers', j: +t.slice(7) - 1 } : null);
      if (s) pins[k + '|' + s.r + '|' + s.j] = true;
    });
  });

  var outs = {}, why = {};
  var os = sheet_(T_OUT), ol = lastRow_(os);
  if (ol > 1) vals_(os, 2, 1, ol - 1, 3).forEach(function (r) {
    if (!(r[0] instanceof Date) || !String(r[1]).trim()) return;
    var k = key_(r[0]), n = String(r[1]).trim();
    (outs[k] = outs[k] || []).push(n);
    if (String(r[2]).trim()) why[k + '|' + n] = String(r[2]).trim();
  });
  return { church: church, team: team, limits: limits, away: away, rules: rules, sched: sched, pins: pins, outs: outs, outWhy: why };
}

// what a person's load depends on: the data version, the linked calendars, today's date (what Users see and which
// surveys are open change with the date) and the person's access. The same stamp means the same load.
var STAMP_V = 's25'; // change this when 'load' answers with something new, so phones don't keep the copy they have
function loadAll_(me, st) {
  st = st || stamp_(me);
  var d = loadFor_(me); d.stamp = st; d.cm = cm_(); d.wtAdd = true; return d; // wtAdd: this script lets Worship Team admins add people
}
function stamp_(me) {
  // without the 30-minute timer (finishSetup not run yet), linked calendars count as changed every hour
  var fv = props_().getProperty('feedVer') || 'h' + Math.floor(Date.now() / 3600000);
  var seen = props_().getProperty('ms_' + me.user) || '';
  seen += props_().getProperty('as_' + me.user) || '';
  fv += '_' + likeVer_() + '_' + cmVer_() + '_' + picVer_() + '_' + verseVer_() + '_' + prnVer_() + '_' + ssVer_() + '_';
  return [ver_(), fv + STAMP_V, Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd'), me.name, me.access, (me.tabs || []).join(','), seen ? sha_(seen).slice(0, 4).join('.') : ''].join('|');
}
function loadFor_(me) {
  var b = base_(), d = b.all;
  if (me.access === 'student') return studentLoad_(me, b);
  d.ok = true; d.ver = b.ver; d.me = { name: me.name, access: me.access, tabs: me.tabs };
  d.pm = pmFor_(me, b);
  if (canFin_(me)) d.fin = b.fin;
  d.surveys = surveysFor_(me, b);
  d.cal = calFor_(me, b);
  d.ann = annFor_(me, b);
  d.pc = pcFor_(me, b);
  d.act = actFor_(me, b);
  d.ss = ssFor_(me, b);
  d.prn = prnFor_(me, b);
  d.ppl = people_(b, me); var lv = verseOut_(me, me.user); if (lv) d.verse = lv;
  d.pics = picsByName_(); d.pmr = ['speaker', 'song', 'leaders'].filter(function (l) { return ((b.pmLists || {})[l] || []).indexOf(me.name) >= 0; });
  if (canMinView_(me)) { d.minutes = b.mins; d.minSeen = minSeen_(me.user); }
  try { d.vapid = vapid_().pub; } catch (e) { /* no notices without the key */ }
  if (me.access === 'user') {
    // Users see the whole line-up for this month only (the month of the coming Sunday);
    // other months show only their own turns.
    var now = new Date(); now.setHours(0, 0, 0, 0);
    var next = Object.keys(d.sched).map(dateOf_).filter(function (x) { return x >= now; }).sort(function (a, b) { return a - b; })[0] || now;
    var y = next.getFullYear(), m = next.getMonth();
    // teachers and ushers see their whole schedule (the Month and Year pages of Teaching and Ushers)
    var mine = ['speaker']; // everyone sees who speaks
    DUTIES.forEach(function (ids) { if (ids.some(function (r) { return (d.team[r] || []).indexOf(me.name) >= 0; })) mine = mine.concat(ids); });
    Object.keys(d.sched).forEach(function (k) {
      var dt = dateOf_(k);
      if (dt.getFullYear() === y && dt.getMonth() === m) return;
      var day = d.sched[k];
      Object.keys(day).forEach(function (r) { if (mine.indexOf(r) >= 0) return; day[r] = day[r].map(function (p) { return p === me.name ? p : ''; }); });
    });
    // people who plan the prayer meetings also see who can't make a meeting
    var pmDays = canPM_(me) ? d.pm.days : {};
    Object.keys(d.outs).forEach(function (k) { if (pmDays[k]) return; d.outs[k] = d.outs[k].filter(function (p) { return p === me.name; }); if (!d.outs[k].length) delete d.outs[k]; });
    d.pins = {}; d.limits = {}; d.away = {}; d.rules.rulesTxt = '';
    Object.keys(d.outWhy).forEach(function (k) { if (k.split('|')[1] !== me.name && !pmDays[k.split('|')[0]]) delete d.outWhy[k]; });
  }
  return d;
}

/* ===================== saving ===================== */

// A changed turn or "can't make it" touches one Sunday. The ready copies of the data are then carried over to the new version with
// just that change in them, so nobody waits while every tab is read again. Only when the version went up by this save alone.
function carryGet_(ops) {
  if (!ops.length || !ops.every(function (o) { return o && (o.t === 'cell' || o.t === 'out'); })) return null;
  delete MEMO_.ver; MEMO_.ss = null; MEMO_.cms = null; delete MEMO_.ssv; delete MEMO_.cmv; // someone else may have saved while this waited for its turn
  var v = ver_(), b = cacheGet_('base3_' + STAMP_V + '_' + v), px = b && cacheGet_('pcx_' + v);
  if (!px || cells_(ops).some(function (o) { return !b.all.sched[o.k]; })) return null; // a new Sunday row: read the sheet
  return { v: v, b: b, px: px, acc: cacheGet_('acc_' + v), ss: ssAll_(), cms: pccAll_() };
}
function cells_(ops) { return ops.filter(function (o) { return o.t === 'cell'; }); }
function carryPut_(c, v, cells, outOps) {
  if (v !== c.v + 1) return false;
  var a = c.b.all, slots = slotIds_();
  cells.forEach(function (o) {
    if (!slots.some(function (s) { return s.r === o.r && s.j === o.j; }) && !(o.r === 'singers' && o.j >= 3 && o.j < 3 + XS)) return;
    var pk = o.k + '|' + o.r + '|' + o.j; a.sched[o.k][o.r][o.j] = String(o.p || '').trim(); if (o.hand) a.pins[pk] = true; else delete a.pins[pk];
  });
  outOps.forEach(function (o) {
    var l = (a.outs[o.k] || []).filter(function (n) { return n !== o.name; }), w = o.k + '|' + o.name; delete a.outWhy[w];
    if (o.on) { l.push(o.name); if (String(o.why || '').trim()) a.outWhy[w] = String(o.why).trim(); }
    if (l.length) a.outs[o.k] = l; else delete a.outs[o.k];
  });
  c.b.ver = v; MEMO_.ss = c.ss; MEMO_.cms = c.cms;
  cachePut_('pcx_' + v, c.px, BASE_SECS); cachePut_(pccKey_(), c.cms, 21600); cachePut_(ssKey_(), c.ss, 21600);
  if (c.acc) cachePut_('acc_' + v, c.acc, 600);
  cachePut_('base3_' + STAMP_V + '_' + v, c.b, BASE_SECS); return true;
}
// team, rules and line-ups as the sheet has them now, each tab read once
function allNow_() { var g = MEMO_.grid; MEMO_.grid = []; try { return readAll_(); } finally { MEMO_.grid = g || null; } }

// bg: the app doesn't need the new copy of the data in the answer's time; it asks for it right after ('ver' with warm)
function save_(me, ops, bg) {
  var lock = lock_(), res, pushAll = false, pushMine = false, later = false;
  lock.waitLock(25000);
  try {
    var log = [], soft = [], rejected = 0, cells = [], outOps = [], info = {}, carry = carryGet_(ops), carried = false;
    ops.forEach(function (op) {
      if (op.t === 'minseen') {
        if (!canMinView_(me)) { rejected++; return; }
        markMinSeen_(me, op.ids, base_()); pushMine = true;
      } else if (op.t === 'annseen') {
        markAnnSeen_(me, op.ids, base_()); pushMine = true;
      } else if (op.t === 'like') {
        if (!writeLike_(me, op)) rejected++;
      } else if (op.t === 'ann') {
        if (!canAnn_(me)) { rejected++; return; }
        var al = writeAnn_(me, op); if (!al) { rejected++; return; }
        log = log.concat(al.log); if (al.push) pushAll = true;
      } else if (op.t === 'pc') {
        var pl = writePC_(me, op); if (!pl) { rejected++; return; }
        log = log.concat(pl.log); if (pl.push) pushAll = true;
      } else if (op.t === 'pcc') {
        var cl = writePCC_(me, op); if (!cl) { rejected++; return; }
        soft = soft.concat(cl); // in the change log, without making everyone's data new
      } else if (/^ss[lncwgr]$/.test(op.t)) {
        var sl2 = writeSS_(me, op); if (!sl2) { rejected++; return; }
        soft = soft.concat(sl2.log); // in the change log, without making everyone's data new
        if (sl2.push) { if (op.bg) later = true; else pushAll = true; }
      } else if (op.t === 'grp') {
        if (me.access !== 'super') { rejected++; return; }
        log = log.concat(writeGrp_(me, op));
      } else if (op.t === 'cell') {
        var ok = isFull_(me.access) || (EDIT[me.access] || []).indexOf(op.r) >= 0;
        if (ok) cells.push(op); else rejected++;
      } else if (op.t === 'out') {
        if (me.access === 'user' && op.name !== me.name) rejected++; else outOps.push(op);
      } else if ((op.t === 'team' || op.t === 'rules') && !isFull_(me.access) && OWN[me.access]) {
        // the Teaching and Usher admins change only their own roles; everything else stays as the sheet has it
        if (op.t === 'team') { writeTeam_(ownTeam_(me.access, op)); log.push('Updated the ' + (me.access === 'ss' ? 'teachers' : 'ushers') + ' list'); }
        else { var cr = allNow_().rules, rl = {}; Object.keys(cr.roleLim || {}).forEach(function (r) { if (OWN[me.access].indexOf(r) < 0) rl[r] = cr.roleLim[r]; });
          OWN[me.access].forEach(function (r) { if ((op.roleLim || {})[r]) rl[r] = op.roleLim[r]; });
          writeRules_({ defM: cr.defM, rl: cr.rl, rulesTxt: cr.rulesTxt, roleLim: rl }); log.push('Updated the ' + (me.access === 'ss' ? 'teaching' : 'usher') + ' limits'); }
      } else if (op.t === 'teamadd') {
        if (me.access !== 'wt' && !isFull_(me.access)) { rejected++; return; }
        log = log.concat(addTeam_(op));
      } else if (op.t === 'team' || op.t === 'rules') {
        if (!isFull_(me.access)) { rejected++; return; }
        if (op.t === 'team') { writeTeam_(op); log.push('Updated the team list'); }
        else { writeRules_(op); log.push('Updated the rules'); }
      } else if (op.t === 'church' || op.t === 'claudeKey') {
        if (me.access !== 'super') { rejected++; return; }
        if (op.t === 'church') { if (op.pm && !/^https:\/\/\S+$/i.test(String(op.pm).trim())) { rejected++; return; }
          writeChurch_(op); log.push('Church name / service time: ' + (op.name || 'BHBCapp') + ' · ' + (op.time || '9:00 AM') + (op.pm === undefined ? '' : op.pm ? ' · prayer meeting link set' : ' · no prayer meeting link')); }
        else {
          var pr = props_(), kv = String(op.key || '').trim();
          if (kv) pr.setProperty('claudeKey', kv); else pr.deleteProperty('claudeKey');
          log.push(kv ? 'Set the Claude key for meeting summaries' : 'Removed the Claude key');
        }
      } else if (op.t === 'meeting') {
        if (!isFull_(me.access)) { rejected++; return; }
        sheet_(T_MEET).appendRow([op.date ? dateOf_(op.date) : new Date(), op.title || 'Team meeting', (op.kp || []).join('\n'), (op.dec || []).join('\n'),
          (op.acts || []).map(function (a) { return a.join(' · '); }).join('\n'), me.name]);
        log.push('Saved meeting summary: ' + (op.title || 'Team meeting'));
      } else if (op.t === 'survey') {
        if (!canSurvey_(me)) { rejected++; return; }
        var sl = writeSurvey_(me, op); log = log.concat(sl); if (sl.length) pushAll = true;
      } else if (op.t === 'answer') {
        var r = answer_(me, op); pushMine = true;
        if (!r) rejected++; else if (r !== 'anon') log.push(r); // anonymous answers are not in the change log
      } else if (op.t === 'min') {
        if (!canMinEdit_(me)) { rejected++; return; }
        var ml = writeMin_(me, op); log = log.concat(ml); if (ml.length) pushAll = true;
      } else if (op.t === 'fin') {
        if (!canFin_(me)) { rejected++; return; }
        log = log.concat(writeFin_(me, op));
      } else if (op.t === 'cal' || op.t === 'callink' || op.t === 'calimport') {
        if (!isFull_(me.access) && !calOwn_(me, op)) { rejected++; return; }
        log = log.concat(writeCal_(me, op, info));
      } else if (op.t === 'pm') {
        if (!canPM_(me)) { rejected++; return; }
        log = log.concat(writePM_(op));
      } else rejected++;
    });
    if (cells.length) log = log.concat(writeCells_(cells));
    outOps.forEach(function (op) { log.push(writeOut_(me, op)); });
    var all = log.concat(soft);
    if (all.length) {
      var ls = sheet_(T_LOG), now = new Date();
      var lines = all.length > 12 ? all.slice(0, 10).concat(['…and ' + (all.length - 10) + ' more changes']) : all;
      ls.insertRowsAfter(1, lines.length);
      ls.getRange(2, 1, lines.length, 3).setValues(lines.map(function (t) { return [now, me.name, t]; }));
    }
    if (log.length) SpreadsheetApp.flush(); // everything is in the sheet before the next save may start
    var v = log.length ? bump_() : ver_();
    if (carry && log.length) try { carried = carryPut_(carry, v, cells, outOps); } catch (e) { console.error('carry: ' + e); }
    res = { ok: true, ver: v, rejected: rejected, info: info };
    if (MEMO_.pushTo && pushLater_(MEMO_.pushTo)) res.later = true;
    if (later) { props_().setProperty('annPush', '1'); res.later = true; } // the app asks for the notices right after ('ssnotify'); if it was closed, the timer sends them
  } finally { lock.releaseLock(); }
  // phone notices, after the lock so other saves don't wait; a failure here never undoes the save
  try { if (pushAll) res.pushed = pushNew_(me); else if (pushMine) noteMine_(me); } catch (e) { console.error('push: ' + e); }
  // build the new copy of the data now, so the next time anyone opens the app it doesn't wait for the sheet
  if (log && log.length && !carried && bg && !pushAll) { res.warm = true; return res; }
  if (log && log.length && !carried) try { MEMO_.acc = null; base_(); } catch (e) { console.error('warm: ' + e); }
  return res;
}

function writeCells_(cells) {
  var sh = sheet_(T_SCHED), slots = slotIds_(), width = slots.length + 3, full = width + XS, last = sh.getLastRow();
  ensureX_(sh);
  var data = last > 1 ? sh.getRange(2, 1, last - 1, full).getValues() : [];
  var rowOf = {}, log = [], added = false, hit = {};
  data.forEach(function (r, i) { if (r[0] instanceof Date) rowOf[key_(r[0])] = i; });
  cells.forEach(function (op) {
    var i = rowOf[op.k];
    if (i == null) { var nr = [dateOf_(op.k)]; for (var c = 1; c < full; c++) nr.push(''); data.push(nr); i = rowOf[op.k] = data.length - 1; added = true; }
    var col = 0, tag = ''; slots.forEach(function (s, n) { if (s.r === op.r && s.j === op.j) { col = n + 1; tag = s.tag; } });
    if (!col && op.r === 'singers' && op.j >= 3 && op.j < 3 + XS) { col = width + (op.j - 3); tag = xTag_(op.j); }
    if (!col) return;
    hit[i] = 1; var was = String(data[i][col] || ''), now = String(op.p || '');
    data[i][col] = now;
    var tags = String(data[i][width - 1] || '').split(',').map(function (t) { return t.trim(); }).filter(String);
    tags = tags.filter(function (t) { return t !== tag; }); if (op.hand) tags.push(tag);
    data[i][width - 1] = tags.join(',');
    if (was !== now) log.push(Utilities.formatDate(dateOf_(op.k), tz_(), 'EEE MMM d') + ' · ' + label_(op.r, op.j) + ': ' + (was || 'open') + ' → ' + (now || 'open'));
  });
  if (added) data.sort(function (a, b) { return a[0] - b[0]; });
  data.forEach(function (r, i) { r[width - 2] = statusF_(i + 2); });
  var only = Object.keys(hit).map(Number);
  if (!added && only.length < 5) only.forEach(function (i) { sh.getRange(i + 2, 1, 1, full).setValues([data[i]]); }); // a few Sundays: only their rows
  else if (data.length) sh.getRange(2, 1, data.length, full).setValues(data);
  if (added) styleSchedule_(sh);
  return log;
}

// the Status cell of a Schedule row: how many places are still open
function statusF_(row) {
  var rg = 'B' + row + ':' + colL_(slotIds_().length + 1) + row;
  return '=IF(COUNTBLANK(' + rg + ')=0,"✓ All set",COUNTBLANK(' + rg + ')&" open")';
}
function colL_(n) { var s = ''; while (n) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = (n - 1 - m) / 26; } return s; }

/* Worship Speaker, added to a sheet set up before it existed: a Speaker column on the Schedule tab (after the
   Usher columns), a Speaker checkbox column on the Team tab with the church's speakers ticked, and its dropdown list. Runs once. */
var SPEAKERS = ['Ivan', 'Jeff', 'Mark Dexter', 'Jel', 'DJ'];
function speakerSetup_() {
  if (MEMO_.spk) return; MEMO_.spk = 1;
  var pr = props_();
  if (pr.getProperty('spk') === '1') return;
  var ss = ss_(), sc = ss.getSheetByName(T_SCHED), tm = ss.getSheetByName(T_TEAM);
  if (!sc || !tm) return; // not set up yet: setting up makes these columns
  var lock = lock_(); lock.waitLock(25000);
  try {
    if (pr.getProperty('spk') === '1') return;
    var at = slotIds_().length + 1; // the Speaker column of the Schedule tab
    if (String(sc.getRange(1, at).getValue()).trim().toLowerCase() !== 'speaker') {
      sc.insertColumnBefore(at); sc.getRange(1, at).setValue('Speaker');
      var last = sc.getLastRow();
      for (var row = 2; row <= last; row++) if (sc.getRange(row, 1).getValue() instanceof Date) sc.getRange(row, at + 1).setValue(statusF_(row));
    }
    var m = heads_(tm), c = col_(m, ['speaker']), nameC = col_(m, ['display name', 'name']), userC = col_(m, ['user name', 'username', 'user']);
    if (!c && nameC) {
      c = m._w + 1; tm.getRange(1, c).setValue('Speaker');
      var tl = tm.getLastRow(), names = tl > 1 ? tm.getRange(2, nameC, tl - 1, 1).getValues().map(function (r) { return String(r[0]).trim().toLowerCase(); }) : [];
      SPEAKERS.forEach(function (n) {
        var i = names.indexOf(n.toLowerCase()), row = i >= 0 ? i + 2 : 0;
        if (!row) { row = 2 + names.length; names.push(n.toLowerCase()); tm.getRange(row, nameC).setValue(n); if (userC) tm.getRange(row, userC).setValue(n.toLowerCase()); }
        tm.getRange(row, c).setValue(true);
      });
      styleTeam_(tm, Math.max(names.length + 20, 60));
    }
    var li = ss.getSheetByName(T_LISTS), ri = ROLES.length;
    if (li && c && nameC) {
      li.getRange(1, ri).setValue('Speaker');
      li.getRange(2, ri).setFormula('=IFERROR(SORT(FILTER(Team!' + colL_(nameC) + '2:' + colL_(nameC) + ',Team!' + colL_(c) + '2:' + colL_(c) + '=TRUE)),"")');
    }
    styleSchedule_(sc);
    pr.setProperty('spk', '1'); delete MEMO_.sheets; bump_();
  } finally { lock.releaseLock(); }
}

function label_(r, j) {
  var role = ROLES.filter(function (x) { return x.id === r; })[0];
  return role ? role.one + (role.n > 1 ? ' ' + (j + 1) : '') : r;
}

function writeOut_(me, op) {
  var sh = sheet_(T_OUT), last = sh.getLastRow(), d = dateOf_(op.k), when = Utilities.formatDate(d, tz_(), 'EEE MMM d');
  var rows = last > 1 ? sh.getRange(2, 1, last - 1, 2).getValues() : [];
  for (var i = rows.length - 1; i >= 0; i--) {
    if (rows[i][0] instanceof Date && key_(rows[i][0]) === op.k && String(rows[i][1]).trim() === op.name) sh.deleteRow(i + 2);
  }
  if (op.on) {
    sh.appendRow([d, op.name, op.why || '', new Date(), me.name]);
    return op.name + " can't make it on " + when;
  }
  return op.name + ' can make it after all on ' + when;
}

// a Teaching or Usher admin's team change, laid over the team as the sheet has it now
function ownTeam_(access, op) {
  var cur = allNow_(), own = OWN[access], team = {}, limits = {}, away = {};
  ROLES.forEach(function (r) { team[r.id] = (own.indexOf(r.id) >= 0 ? (op.team || {})[r.id] : cur.team[r.id]) || []; });
  // limits and away dates change only for people who serve nowhere else
  var onlyOwn = function (n) { return ROLES.every(function (r) { return own.indexOf(r.id) >= 0 || team[r.id].indexOf(n) < 0; }); };
  var names = {};
  [cur.limits, cur.away, op.limits || {}, op.away || {}].forEach(function (o) { Object.keys(o).forEach(function (n) { names[n] = 1; }); });
  Object.keys(names).forEach(function (n) {
    var src = onlyOwn(n) ? op : cur;
    if ((src.limits || {})[n]) limits[n] = src.limits[n];
    if ((src.away || {})[n]) away[n] = src.away[n];
  });
  return { team: team, limits: limits, away: away };
}

// op: { t:'teamadd', add: { role: [names] } }. Worship Team admins add people to the worship team roles; they can't change or remove anyone.
function addTeam_(op) {
  var cur = allNow_(), known = {}, added = [];
  ROLES.forEach(function (r) { cur.team[r.id].forEach(function (n) { known[n.toLowerCase()] = n; }); });
  WT.forEach(function (r) {
    var l = (op.add || {})[r]; if (!Array.isArray(l)) return;
    l.slice(0, 100).forEach(function (n) {
      n = String(n || '').replace(/\s+/g, ' ').replace(/^[\s=+@-]+/, '').trim().slice(0, 60); if (!n) return;
      n = known[n.toLowerCase()] || (known[n.toLowerCase()] = n); // the same person, whatever the capitals
      if (cur.team[r].indexOf(n) >= 0) return;
      cur.team[r].push(n); if (added.indexOf(n) < 0) added.push(n);
    });
  });
  if (!added.length) return [];
  writeTeam_({ team: cur.team, limits: cur.limits, away: cur.away });
  return ['Added to the worship team: ' + added.join(', ')];
}

function writeTeam_(op) {
  var sh = sheet_(T_TEAM), last = sh.getLastRow(), tc = teamCols_();
  if (!tc.name) throw new Error('The Team tab has no Display Name column.');
  // keep each person's other cells (User Name, Notes, anything added) and their order
  var old = last > 1 ? sh.getRange(2, 1, last - 1, tc.w).getValues() : [], byName = {}, order = [];
  old.forEach(function (r) { var n = String(r[tc.name - 1]).trim(); if (n && !byName[n]) { byName[n] = r; order.push(n); } });
  var names = {};
  ROLES.forEach(function (r) { (op.team[r.id] || []).forEach(function (n) { names[n] = 1; }); });
  Object.keys(op.limits || {}).concat(Object.keys(op.away || {})).forEach(function (n) { if (names[n] === undefined && order.indexOf(n) >= 0) names[n] = 1; });
  var list = order.filter(function (n) { return names[n]; }).concat(Object.keys(names).filter(function (n) { return order.indexOf(n) < 0; }).sort());
  var rows = list.map(function (n) {
    var row = (byName[n] || []).slice(); while (row.length < tc.w) row.push('');
    var l = (op.limits || {})[n] || {}, put = function (c, v) { if (c) row[c - 1] = v; };
    put(tc.name, n);
    if (!byName[n]) put(tc.user, n.toLowerCase());
    ROLES.forEach(function (r) { put(tc.roles[r.id], (op.team[r.id] || []).indexOf(n) >= 0); });
    put(tc.maxM, l.m || ''); put(tc.maxY, l.y || ''); put(tc.away, (op.away || {})[n] || '');
    return row;
  });
  if (last > 1) sh.getRange(2, 1, last - 1, tc.w).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, tc.w).setValues(rows);
  styleTeam_(sh, Math.max(rows.length + 20, 60));
}

// Church name, service time and the online link of the prayer meetings live on the Rules tab, under the limits. Only a Super User changes them from the app.
var CHURCH_NAME = 'Church name shown in the app', CHURCH_TIME = 'Sunday service time', CHURCH_PM = 'Prayer meeting online link';

function writeChurch_(op) {
  var sh = sheet_(T_RULES), last = Math.max(sh.getLastRow(), 1);
  var labels = sh.getRange(1, 1, last, 1).getValues().map(function (r) { return String(r[0]).trim().toLowerCase(); });
  [[CHURCH_NAME, String(op.name || '').trim()], [CHURCH_TIME, String(op.time || '').trim()]].concat(op.pm === undefined ? [] : [[CHURCH_PM, String(op.pm || '').trim()]]).forEach(function (p) {
    var i = labels.indexOf(p[0].toLowerCase()), row;
    if (i >= 0) row = i + 1;
    else { row = Math.max(16, labels.length + 1); while (labels.length < row) labels.push(''); labels[row - 1] = p[0].toLowerCase(); sh.getRange(row, 1).setValue(p[0]); }
    sh.getRange(row, 2).setNumberFormat('@').setValue(p[1]);
  });
}

function writeRules_(op) {
  var sh = sheet_(T_RULES);
  var vals = [['Everyone serves at most (Sundays a month, 0 = no limit)', +op.defM || 0],
    ['Pianist leads rehearsal', !!(op.rl && op.rl.piano)],
    ['Also leads rehearsal on any Sunday they serve', (op.rl && op.rl.first) || '']];
  ROLES.forEach(function (r) { vals.push([r.team + ', most a month', (op.roleLim || {})[r.id] || '']); });
  sh.getRange(2, 1, vals.length, 2).setValues(vals);
  var pairs = [];
  String(op.rulesTxt || '').split('\n').forEach(function (line) {
    var g = line.split(/\s*(?:,|;|&|\+|\/|\s+and\s+)\s*/i).map(function (x) { return x.trim(); }).filter(String);
    for (var a = 0; a < g.length; a++) for (var b = a + 1; b < g.length; b++) pairs.push([g[a], g[b]]);
  });
  var last = Math.max(sh.getLastRow(), 2);
  sh.getRange(2, 4, last, 2).clearContent();
  if (pairs.length) sh.getRange(2, 4, pairs.length, 2).setValues(pairs);
}

/* ===================== files in Drive ===================== */

function subfolder_(kind) {
  var root = DriveApp.getFolderById(ROOT_FOLDER_ID), name = SUBFOLDERS[kind];
  if (!name) throw new Error('Unknown folder.');
  var it = root.getFoldersByName(name);
  return it.hasNext() ? it.next() : root.createFolder(name);
}

function saveFile_(me, req) {
  var kind = req.folder;
  if (kind === 'surveys') return { ok: false, error: 'Survey files are saved with the survey answers.' };
  if (kind === 'finance') { if (!canFin_(me)) return { ok: false, error: 'Only Finance can save to the Finance folder.' }; }
  else if (me.access === 'user' && !(kind === 'lineups' && canPM_(me))) return { ok: false, error: 'Only admins can save files to the shared folder.' };
  if (kind === 'backups' && !isFull_(me.access)) return { ok: false, error: 'Only Full Access admins can save backups.' };
  var name = String(req.name || 'file').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 120);
  var blob = Utilities.newBlob(Utilities.base64Decode(req.data || ''), req.mime || 'application/octet-stream', name);
  var f = subfolder_(kind).createFile(blob);
  return { ok: true, url: f.getUrl(), name: f.getName() };
}

// Daily backup of everything into Backups (set up by setupSheet).
function dailyBackup() {
  try { ensureTriggers_(); } catch (e) { /* the backup still runs */ }
  var d = readAll_(), stamp = Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd');
  d.prayer = pmRead_(); d.finance = finRead_(); d.calendar = calRead_(); d.calendarLinks = linksRead_(); d.announcements = annRead_(); d.groups = grpRead_(); d.likes = likes_();
  d.app = 'worship-team-planner'; d.version = 2; d.saved = new Date().toISOString();
  subfolder_('backups').createFile('BHBCapp backup ' + stamp + '.json', JSON.stringify(d), 'application/json');
}

/* ===================== edits made in the sheet ===================== */

// Installable trigger: marks Schedule slots typed in the sheet as "set by hand",
// and tells the app something changed.
function onSheetEdit(e) {
  try {
    var sh = e.range.getSheet(), name = sh.getName();
    if (name === T_SCHED && e.range.getRow() > 1) {
      var slots = slotIds_(), width = slots.length + 3;
      for (var r = e.range.getRow(); r <= e.range.getLastRow(); r++) {
        var cell = sh.getRange(r, width), tags = String(cell.getValue() || '').split(',').map(function (t) { return t.trim(); }).filter(String);
        for (var c = Math.max(2, e.range.getColumn()); c <= Math.min(slots.length + 1, e.range.getLastColumn()); c++) {
          var tag = slots[c - 2].tag; if (tags.indexOf(tag) < 0) tags.push(tag);
        }
        cell.setValue(tags.join(','));
      }
    }
    if (name === T_ACCESS) {
      var ac_ = accessCols_();
      if (ac_.pw && ac_.user && e.range.getColumn() <= ac_.pw && e.range.getLastColumn() >= ac_.pw) {
        // a password set or cleared in the sheet also ends any lock-out for that person
        var cache = CacheService.getScriptCache();
        for (var ar = Math.max(2, e.range.getRow()); ar <= e.range.getLastRow(); ar++) {
          var nm = normUser_(sh.getRange(ar, ac_.user).getValue());
          if (nm) cache.remove('fail_' + nm);
        }
      }
    }
    if (name === T_ACCESS && e.range.getLastRow() > 1) try { accessNames_(e); } catch (er) { console.error('names: ' + er); }
    if (name !== T_LOG && name.charAt(0) !== '_') {
      bump_();
      var who = (Session.getActiveUser().getEmail() || 'Someone') + ' (in the sheet)';
      sheet_(T_LOG).insertRowsAfter(1, 1);
      sheet_(T_LOG).getRange(2, 1, 1, 3).setValues([[new Date(), who, 'Edited ' + name + ' ' + e.range.getA1Notation()]]);
    }
  } catch (err) { /* never block an edit */ }
}

/* ===================== extra tabs (Access tab) ===================== */

// Tabs some people get on top of the usual ones, from the "Extra tabs" column of the Access tab.
// A Super User gets all of them.
var EXTRA_TABS = ['schedules', 'survey', 'finance', 'meetings', 'pastor', 'announce', 'calendar', 'dgroup']; // calendar: may add events, and change or delete the ones they added; pastor: may post in Pastor's Corner; announce: may post announcements; dgroup: DGroup Leader, sees everyone's progress
function tabsOf_(v) {
  var out = [];
  String(v || '').toLowerCase().split(/[,;\/\n]+/).forEach(function (w) {
    w = w.trim();
    var t = /^(schedule|prayer|wednesday)/.test(w) ? 'schedules' : /^survey/.test(w) ? 'survey' : /^financ/.test(w) ? 'finance' : /^(meeting|minute)/.test(w) ? 'meetings' : /^pastor/.test(w) ? 'pastor' : /^announ/.test(w) ? 'announce' : /^calendar/.test(w) ? 'calendar' : /^(d ?group|disciple)/.test(w) ? 'dgroup' : '';
    if (t && out.indexOf(t) < 0) out.push(t);
  });
  return out;
}
// The column is added once, after the last column, with Ivan and Melcris filled in.
function ensureTabsCol_() {
  var c = accessCols_();
  if (c.tabs || !c.user) return;
  var sh = sheet_(T_ACCESS), col = c.w + 1, last = sh.getLastRow();
  sh.getRange(1, col).setValue('Extra tabs');
  sh.getRange(1, col).setBackground(NAVY).setFontColor('#ffffff').setFontWeight('bold').setVerticalAlignment('middle').setWrap(true);
  sh.setColumnWidth(col, 190);
  if (last >= 2) {
    var names = sh.getRange(2, c.name || c.user, last - 1, 1).getValues();
    var vals = names.map(function (r) { var n = String(r[0]).trim().toLowerCase(); return [n === 'ivan' ? 'Schedules, Survey' : n === 'melcris' ? 'Finance' : '']; });
    sh.getRange(2, col, last - 1, 1).setValues(vals);
  }
  sh.getRange(2, col, 500, 1).setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInList(['Schedules', 'Survey', 'Finance', 'Meetings', 'Pastor', 'Announcement', 'Calendar', 'DGroup Leader', 'Schedules, Survey', 'Schedules, Survey, Finance'], true).setAllowInvalid(true)
    .setHelpText('Tabs this person gets on top of the usual ones: Schedules, Survey, Finance, Meetings, Pastor, Announcement, Calendar, DGroup Leader (separate with commas).').build());
  accReset_();
}

/* ===================== Wednesday prayer meeting ===================== */

// "Prayer Meeting" tab: who can do each part (one column each). "Prayer Meeting Schedule": one row per meeting.
var PM_DEFAULT_N = 3;
function canPM_(me) { return me.access === 'super' || (me.tabs || []).indexOf('schedules') >= 0; }
function pmSheet_() {
  var ss = ss_(), sh = ss.getSheetByName(T_PMS);
  if (!sh) sh = ss.insertSheet(T_PMS);
  if (blank_(sh)) pmHeader_(sh, PM_DEFAULT_N);
  return sh;
}
function pmHeader_(sh, n) {
  var h = ['Date', 'Note', 'PM Speaker', 'Prayer Focus', 'Song Leader'];
  for (var i = 1; i <= n; i++) h.push('Prayer Leader ' + i);
  var w = Math.max(sh.getLastColumn(), h.length);
  sh.getRange(1, 1, 1, w).setValues([h.concat(Array(w - h.length).fill(''))]);
  header_(sh, h.length);
  sh.getRange('A2:A').setNumberFormat('ddd mmm d, yyyy').setFontWeight('bold');
  sh.setColumnWidth(1, 150); sh.setColumnWidth(2, 140); sh.setColumnWidths(3, h.length - 2, 140);
  sh.setFrozenColumns(1);
}
function pmCols_(sh) {
  var m = heads_(sh), c = { w: m._w, date: col_(m, ['date', 'wednesday']), note: col_(m, ['note', 'notes']), speaker: col_(m, ['pm speaker', 'speaker']),
    focus: col_(m, ['prayer focus', 'focus']), song: col_(m, ['song leader']), leaders: [] };
  for (var k in m) if (k !== '_w' && /^prayer leader/.test(k)) c.leaders.push(m[k]);
  c.leaders.sort(function (a, b) { return a - b; });
  return c;
}
function pmRead_() {
  var sh = pmSheet_(), c = pmCols_(sh), last = lastRow_(sh), days = {};
  if (last >= 2 && c.date) vals_(sh, 2, 1, last - 1, c.w).forEach(function (r) {
    var d = r[c.date - 1]; if (!(d instanceof Date)) return;
    var g = function (i) { return i ? String(r[i - 1] == null ? '' : r[i - 1]).trim() : ''; };
    days[key_(d)] = { note: g(c.note), speaker: g(c.speaker), focus: g(c.focus), song: g(c.song), leaders: c.leaders.map(g) };
  });
  return { days: days, n: c.leaders.length || PM_DEFAULT_N };
}
// the lists of who can do each part, from the Prayer Meeting tab
// nicknames on the Prayer Meeting tab, and the Display Name they stand for
var PM_ALIAS = { 'chacha': 'Chacha', 'cha cha': 'Chacha', 'emmie': 'Emme', 'neng': 'Neneng', 'mac': 'Macel', 'yvon': 'Yvonne',
  'anthony': 'Mark Anthony', 'nay tita': 'Tita', 'mel': 'Melcris', 'mec': 'Melcah', 'lisha': 'Licia', 'lishia': 'Licia' };
function pmLists_() {
  var sh = ss_().getSheetByName(T_PM), out = { focus: [], song: [], leaders: [], speaker: [] };
  if (!sh || lastRow_(sh) < 2) return out;
  var m = heads_(sh), v = vals_(sh, 2, 1, lastRow_(sh) - 1, m._w);
  var cols = { focus: col_(m, ['prayer focus', 'focus']), song: col_(m, ['song leader*']), leaders: col_(m, ['prayer leader*']), speaker: col_(m, ['pm speaker*', 'speaker*']) };
  Object.keys(cols).forEach(function (k) {
    if (!cols[k]) return;
    v.forEach(function (r) {
      var n = String(r[cols[k] - 1] || '').trim().replace(/\s+/g, ' ');
      if (n && k !== 'focus') n = PM_ALIAS[n.toLowerCase()] || n; // short names as they are in the app
      if (n && out[k].indexOf(n) < 0) out[k].push(n);
    });
  });
  return out;
}
function pmFor_(me, b) {
  if (!b) pmSeed_();
  var pm = b ? b.pm : pmRead_();
  if (canPM_(me)) { pm.edit = true; pm.lists = b ? b.pmLists : pmLists_(); return pm; }
  // everyone else: only the meetings they have a part in, with only their own name
  var mine = {};
  Object.keys(pm.days).forEach(function (k) {
    var d = pm.days[k], on = d.speaker === me.name || d.song === me.name || d.leaders.indexOf(me.name) >= 0;
    if (!on) return;
    var keep = function (p) { return p === me.name ? p : ''; };
    mine[k] = { note: d.note, focus: d.focus, speaker: keep(d.speaker), song: keep(d.song), leaders: d.leaders.map(keep) };
  });
  return { days: mine, n: pm.n, edit: false, lists: { focus: [], song: [], leaders: [], speaker: [] } };
}
// op: { t:'pm', n: leaders a meeting (optional), days: [{ k, was (old date when moved), del, note, speaker, focus, song, leaders }] }
function writePM_(op) {
  var sh = pmSheet_(), pm = pmRead_(), log = [], n = pm.n;
  if (op.n && +op.n >= 1 && +op.n <= 8 && +op.n !== n) { n = +op.n; log.push('Prayer meeting: ' + n + ' prayer leaders a meeting'); }
  var clean = function (x) { return String(x == null ? '' : x).trim().slice(0, 80); };
  (op.days || []).forEach(function (d) {
    if (!/^\d{4}-\d{1,2}-\d{1,2}$/.test(String(d.k || ''))) return;
    var lbl = Utilities.formatDate(dateOf_(d.k), tz_(), 'MMM d');
    if (d.was && d.was !== d.k && pm.days[d.was]) {
      if (!d.del) pm.days[d.k] = pm.days[d.was];
      delete pm.days[d.was];
      log.push('Prayer meeting moved from ' + Utilities.formatDate(dateOf_(d.was), tz_(), 'MMM d') + ' to ' + lbl);
    }
    if (d.del) { if (pm.days[d.k]) { delete pm.days[d.k]; log.push('Prayer meeting ' + lbl + ' removed'); } return; }
    var was = pm.days[d.k], now = { note: clean(d.note), speaker: clean(d.speaker), focus: clean(d.focus), song: clean(d.song), leaders: (d.leaders || []).map(clean) };
    if (JSON.stringify(was) === JSON.stringify(now)) return;
    pm.days[d.k] = now;
    log.push('Prayer meeting ' + lbl + (was ? ' updated' : ' added'));
  });
  if (!log.length) return log;
  // write the whole tab again, in date order
  var keys = Object.keys(pm.days).sort(function (a, b) { return dateOf_(a) - dateOf_(b); });
  var c = pmCols_(sh);
  if (c.leaders.length !== n || !c.date || !c.song) { pmHeader_(sh, n); c = pmCols_(sh); }
  var w = c.w, last = sh.getLastRow();
  if (last >= 2) sh.getRange(2, 1, last - 1, w).clearContent();
  if (keys.length) {
    var rows = keys.map(function (k) {
      var d = pm.days[k], row = Array(w).fill('');
      row[c.date - 1] = dateOf_(k);
      if (c.note) row[c.note - 1] = d.note; if (c.speaker) row[c.speaker - 1] = d.speaker;
      if (c.focus) row[c.focus - 1] = d.focus; row[c.song - 1] = d.song;
      c.leaders.forEach(function (col, i) { row[col - 1] = d.leaders[i] || ''; });
      return row;
    });
    sh.getRange(2, 1, rows.length, w).setValues(rows);
  }
  return log.length > 8 ? log.slice(0, 1).concat(['Prayer meeting: ' + (log.length - 1) + ' more changes']) : log;
}
// January to March 2027, from the printed schedules, added once when the Prayer Meeting Schedule is empty
var PM_SEED = [
  ['2027-1-6', '', 'Aldave Family', 'CJ', ['Chacha', 'Justine', 'Ces']],
  ['2027-1-13', '', 'Ancheta Family', 'Lorie', ['Venus', 'Jessa', 'Hydee']],
  ['2027-1-20', '', 'Bailes Family', 'Erica', ['Claire', 'Vhie', 'Marvin']],
  ['2027-1-27', '', 'Bem', 'John Fred', ['Macel', 'Licia', 'Emme']],
  ['2027-2-3', '', 'Beth', 'Dulce', ['Mike', 'Neneng', 'Alice']],
  ['2027-2-10', '', 'Bheb', 'Macel', ['Sila', 'Jane', 'Judith']],
  ['2027-2-17', '', 'Bobong', 'Yvonne', ['Joycel', 'Melcris', 'Mark Anthony']],
  ['2027-2-24', '', 'Ces', 'Ems', ['CJ', 'Melcah', 'Dev']],
  ['2027-3-3', '', 'Porio Family', 'Ella', ['Lorie', 'Grace', 'Beth']],
  ['2027-3-10', '', 'Ella', 'Emme', ['Bheb', 'Tita', 'John Fred']],
  ['2027-3-17', '', 'Erica', 'Tin', ['Dulce', 'Mafe', 'Ryan']],
  ['2027-3-26', 'Good Friday', 'NONE', 'Marvin', ['NONE', '', '']],
  ['2027-3-31', '', 'Gonzaga Family', 'Melcris', ['Ems', 'Yvonne', 'Erica']]
];
function pmSeed_() {
  var pr = props_();
  if (pr.getProperty('pmSeeded')) return;
  var sh = pmSheet_();
  if (sh.getLastRow() < 2) writePM_({ days: PM_SEED.map(function (r) { return { k: r[0], note: r[1], focus: r[2], song: r[3], speaker: '', leaders: r[4] }; }) });
  pr.setProperty('pmSeeded', '1');
}

// once: January to March 2027 from the printed schedules replace what is on the tab for those months.
// A PM speaker already set for that week stays.
function pmImport27_() {
  if (MEMO_.pm27) return; MEMO_.pm27 = 1;
  var pr = props_();
  if (pr.getProperty('pm27') === '1' || !ss_().getSheetByName(T_SCHED)) return;
  var lock = lock_(); lock.waitLock(25000);
  try {
    if (pr.getProperty('pm27') === '1') return;
    var pm = pmRead_(), from = dateOf_('2027-1-1'), to = dateOf_('2027-3-31'), week = function (k) { return Math.floor((dateOf_(k) - dateOf_('2026-12-27')) / 6048e5 + 0.01); }; // weeks from Sunday
    var old = Object.keys(pm.days).filter(function (k) { var d = dateOf_(k); return d >= from && d <= to; });
    var spk = {}; old.forEach(function (k) { var s = pm.days[k].speaker; if (s && s !== 'NONE') spk[week(k)] = s; });
    var keys = PM_SEED.map(function (r) { return r[0]; });
    var days = old.filter(function (k) { return keys.indexOf(k) < 0; }).map(function (k) { return { k: k, del: true }; });
    PM_SEED.forEach(function (r) { days.push({ k: r[0], note: r[1], focus: r[2], song: r[3], speaker: spk[week(r[0])] || '', leaders: r[4] }); });
    writePM_({ days: days });
    pr.setProperty('pm27', '1'); pr.setProperty('pmSeeded', '1'); bump_();
  } finally { lock.releaseLock(); }
}

/* ===================== Finance ===================== */

// "Finance" tab: one row per income or expense, in Thai Baht. "Finance Categories": the categories to pick from.
// Only people with Finance in Extra tabs (and the Super User) can read or change them.
var FIN_HEAD = ['Date', 'Type', 'Category', 'Description', 'Amount (THB)', 'Added by', 'Changed on', 'ID', 'Files', 'Files (for the app)'];
var FIN_CATS = { income: ['Tithes', 'Offerings', 'Love gifts', 'Other income'],
  expense: ['Rent', 'Utilities', 'Honorarium', 'Food and fellowship', 'Ministry supplies', 'Transportation', 'Events', 'Gifts', 'Other expenses'] };
function canFin_(me) { return me.access === 'super' || (me.tabs || []).indexOf('finance') >= 0; }
function finSheet_() {
  var ss = ss_(), sh = ss.getSheetByName(T_FIN);
  if (!sh) sh = ss.insertSheet(T_FIN);
  if (blank_(sh)) {
    sh.getRange(1, 1, 1, FIN_HEAD.length).setValues([FIN_HEAD]); header_(sh, FIN_HEAD.length);
    sh.getRange('A2:A').setNumberFormat('ddd mmm d, yyyy'); sh.getRange('E2:E').setNumberFormat('#,##0.00');
    sh.getRange('G2:G').setNumberFormat('mmm d, yyyy h:mm am/pm');
    sh.setColumnWidth(1, 150); sh.setColumnWidth(3, 170); sh.setColumnWidth(4, 320); sh.setColumnWidth(5, 120); sh.hideColumns(8); sh.hideColumns(10);
  }
  return sh;
}
function finCatSheet_() {
  var ss = ss_(), sh = ss.getSheetByName(T_FINCAT);
  if (!sh) {
    sh = ss.insertSheet(T_FINCAT);
    sh.getRange(1, 1, 1, 2).setValues([['Income categories', 'Expense categories']]); header_(sh, 2);
    var n = Math.max(FIN_CATS.income.length, FIN_CATS.expense.length), rows = [];
    for (var i = 0; i < n; i++) rows.push([FIN_CATS.income[i] || '', FIN_CATS.expense[i] || '']);
    sh.getRange(2, 1, n, 2).setValues(rows); sh.setColumnWidths(1, 2, 220);
  }
  return sh;
}
// "Finance Opening Balance": the money each fund had on one date, before any entry. Balances after it come from the entries.
var FIN_FUNDS = [['gen', 'General'], ['mis', 'Missions'], ['fp', 'Faith Promise']];
function finOpenSheet_(make) {
  var ss = ss_(), sh = ss.getSheetByName(T_FINOPEN);
  if (!sh && make) {
    sh = ss.insertSheet(T_FINOPEN);
    sh.getRange(1, 1, 1, 3).setValues([['Fund', 'Opening balance (THB)', 'As of']]); header_(sh, 3);
    sh.getRange('B2:B').setNumberFormat('#,##0.00'); sh.getRange('C2:C').setNumberFormat('mmm d, yyyy');
    sh.setColumnWidth(1, 160); sh.setColumnWidth(2, 190); sh.setColumnWidth(3, 140);
  }
  return sh;
}
function finOpenRead_() {
  var sh = finOpenSheet_(false); if (!sh || lastRow_(sh) < 2) return null;
  var o = { k: '', gen: 0, mis: 0, fp: 0 }, any = false;
  vals_(sh, 2, 1, lastRow_(sh) - 1, 3).forEach(function (r) {
    var n = String(r[0]).trim().toLowerCase(), f = /^gen/.test(n) ? 'gen' : /^miss/.test(n) ? 'mis' : /^faith/.test(n) ? 'fp' : '';
    if (!f) return;
    o[f] = Math.round((Number(String(r[1]).replace(/[^0-9.\-]/g, '')) || 0) * 100) / 100; any = true;
    var d = r[2]; if (!(d instanceof Date) && String(d).trim()) d = new Date(d);
    if (d instanceof Date && !isNaN(d) && !o.k) o.k = key_(d);
  });
  return any && o.k ? o : null;
}
function finCols_(sh) {
  var m = heads_(sh);
  return { w: m._w, date: col_(m, ['date']), type: col_(m, ['type']), cat: col_(m, ['category']), desc: col_(m, ['description']),
    amt: col_(m, ['amount*']), by: col_(m, ['added by']), on: col_(m, ['changed on']), id: col_(m, ['id']),
    files: col_(m, ['files']), fj: col_(m, ['files (for the app)']) };
}
// sheets made before files could be attached get the two columns at the end
function finFileCols_(sh) {
  var c = finCols_(sh);
  if (c.files && c.fj) return c;
  var w = sh.getLastColumn(), add = [];
  if (!c.files) add.push('Files'); if (!c.fj) add.push('Files (for the app)');
  sh.getRange(1, w + 1, 1, add.length).setValues([add]); header_(sh, w + add.length);
  c = finCols_(sh); if (c.fj) sh.hideColumns(c.fj);
  return c;
}
var FIN_MIME = /^(application\/pdf|image\/|application\/msword|application\/vnd\.openxmlformats-officedocument\.(wordprocessingml|spreadsheetml)|application\/vnd\.ms-excel)/;
// req: { name, mime, data (base64) }. A receipt or other file for an income or expense entry.
function finFile_(me, req) {
  if (!canFin_(me)) return { ok: false, error: 'Only people with Finance can attach files.' };
  var bytes = Utilities.base64Decode(req.data || ''), mime = str_(req.mime, 120);
  if (!bytes.length) return { ok: false, error: 'That file is empty.' };
  if (bytes.length > FILE_MAX) return { ok: false, error: 'Files can be up to 10 MB.' };
  if (!FIN_MIME.test(mime)) return { ok: false, error: 'Attach a PDF, a picture, or a Word or Excel file.' };
  var name = str_(req.name, 100).replace(/[\\/:*?"<>|]+/g, '-') || 'Receipt';
  var f = DriveApp.getFolderById(FIN_FILES_FOLDER_ID).createFile(Utilities.newBlob(bytes, mime, name));
  try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
  return { ok: true, fid: f.getId(), name: f.getName() };
}
function finFileOk_(fid) {
  try {
    var f = DriveApp.getFileById(fid), ps = f.getParents();
    while (ps.hasNext()) if (ps.next().getId() === FIN_FILES_FOLDER_ID) { try { f.setTrashed(false); } catch (e) {} return true; } // back from Undo
  } catch (e) {}
  return false;
}
function finRead_() {
  var sh = finSheet_(), c = finCols_(sh), last = lastRow_(sh), rows = [];
  if (last >= 2) vals_(sh, 2, 1, last - 1, c.w).forEach(function (r, i) {
    var d = r[c.date - 1]; if (!(d instanceof Date) && String(d).trim()) d = new Date(d);
    if (!(d instanceof Date) || isNaN(d)) return;
    var g = function (x) { return x ? r[x - 1] : ''; }, amt = Number(String(g(c.amt)).replace(/[^0-9.\-]/g, '')) || 0;
    var type = /^inc|^in$|cash in/i.test(String(g(c.type)).trim()) ? 'income' : 'expense';
    var files = []; if (c.fj) try { files = JSON.parse(g(c.fj) || '[]'); } catch (e) {}
    rows.push({ id: String(g(c.id) || ('row' + (i + 2))), k: key_(d), type: type, cat: String(g(c.cat)).trim(), desc: String(g(c.desc)).trim(), amt: Math.abs(amt), files: files });
  });
  var cs = finCatSheet_(), cats = { income: [], expense: [] };
  if (lastRow_(cs) >= 2) vals_(cs, 2, 1, lastRow_(cs) - 1, 2).forEach(function (r) {
    if (String(r[0]).trim()) cats.income.push(String(r[0]).trim());
    if (String(r[1]).trim()) cats.expense.push(String(r[1]).trim());
  });
  return { rows: rows, cats: cats, open: finOpenRead_() };
}
// op: { t:'fin', put: [{ id, k, type, cat, desc, amt }], del: [id], cats: { income: [], expense: [] }, open: { k, gen, mis, fp } }
function writeFin_(me, op) {
  var sh = finSheet_(), c = finFileCols_(sh), cur = finRead_(), log = [], byId = {}, money = function (n) { return '฿' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }); };
  cur.rows.forEach(function (r) { byId[r.id] = r; });
  var changed = false, now = new Date(), touched = {};
  (op.del || []).forEach(function (id) { if (byId[id]) { log.push('Finance: removed ' + byId[id].desc + ' ' + money(byId[id].amt)); (byId[id].files || []).forEach(function (f) { minTrash_(f.fid); }); delete byId[id]; changed = true; } });
  (op.put || []).forEach(function (x) {
    if (!/^\d{4}-\d{1,2}-\d{1,2}$/.test(String(x.k || '')) || !x.id) return;
    var r = { id: String(x.id).slice(0, 60), k: x.k, type: x.type === 'income' ? 'income' : 'expense', cat: String(x.cat || '').trim().slice(0, 60),
      desc: String(x.desc || '').trim().slice(0, 200), amt: Math.round(Math.abs(Number(x.amt) || 0) * 100) / 100,
      files: (Array.isArray(x.files) ? x.files : []).slice(0, 5).map(function (f) { return { fid: str_(f.fid, 80), name: str_(f.name, 100), mime: str_(f.mime, 120) }; }).filter(function (f) { return f.fid; }) };
    var was = byId[r.id], had = {};
    ((was && was.files) || []).forEach(function (f) { had[f.fid] = 1; });
    r.files = r.files.filter(function (f) { return had[f.fid] || finFileOk_(f.fid); }); // only files in the Finance files folder
    var keepF = {}; r.files.forEach(function (f) { keepF[f.fid] = 1; });
    ((was && was.files) || []).forEach(function (f) { if (!keepF[f.fid]) minTrash_(f.fid); });
    if (was && JSON.stringify(was) === JSON.stringify(r)) return;
    log.push('Finance: ' + (was ? 'changed ' : 'added ') + (r.type === 'income' ? 'income ' : 'expense ') + (r.desc || r.cat) + ' ' + money(r.amt));
    byId[r.id] = r; touched[r.id] = 1; changed = true;
  });
  if (changed) {
    // keep "Added by" and "Changed on" of rows that didn't change
    var keep = {}, last = sh.getLastRow();
    if (last >= 2 && c.id) sh.getRange(2, 1, last - 1, c.w).getValues().forEach(function (r) { keep[String(r[c.id - 1])] = r; });
    var rows = Object.keys(byId).map(function (id) { return byId[id]; }).sort(function (a, b) { return dateOf_(a.k) - dateOf_(b.k); }).map(function (r) {
      var old = keep[r.id], row = Array(c.w).fill('');
      if (old) row = old.slice();
      row[c.date - 1] = dateOf_(r.k); row[c.type - 1] = r.type === 'income' ? 'Income' : 'Expense'; row[c.cat - 1] = r.cat;
      row[c.desc - 1] = r.desc; row[c.amt - 1] = r.amt; row[c.id - 1] = r.id;
      row[c.files - 1] = (r.files || []).map(function (f) { return 'https://drive.google.com/file/d/' + f.fid + '/view'; }).join('\n');
      row[c.fj - 1] = (r.files || []).length ? JSON.stringify(r.files) : '';
      if (touched[r.id] || !old) { row[c.by - 1] = me.name; row[c.on - 1] = now; }
      return row;
    });
    if (last >= 2) sh.getRange(2, 1, last - 1, c.w).clearContent();
    if (rows.length) sh.getRange(2, 1, rows.length, c.w).setValues(rows);
  }
  if (op.open && /^\d{4}-\d{1,2}-\d{1,2}$/.test(String(op.open.k || ''))) {
    var os = finOpenSheet_(true), lastO = os.getLastRow(), d0 = dateOf_(op.open.k);
    var ov = FIN_FUNDS.map(function (f) { return [f[1], Math.round((Number(op.open[f[0]]) || 0) * 100) / 100, d0]; });
    if (lastO >= 2) os.getRange(2, 1, lastO - 1, 3).clearContent();
    os.getRange(2, 1, ov.length, 3).setValues(ov);
    log.push('Finance: opening balance set for ' + Utilities.formatDate(d0, tz_(), 'MMM d, yyyy') + ' (' + ov.map(function (r) { return r[0] + ' ' + money(r[1]); }).join(', ') + ')');
  }
  if (op.cats) {
    var cs = finCatSheet_(), inc = (op.cats.income || []).map(String).filter(String), exp = (op.cats.expense || []).map(String).filter(String);
    var n = Math.max(inc.length, exp.length, 1), lastC = cs.getLastRow(), vals = [];
    for (var i = 0; i < n; i++) vals.push([inc[i] || '', exp[i] || '']);
    if (lastC >= 2) cs.getRange(2, 1, lastC - 1, 2).clearContent();
    cs.getRange(2, 1, n, 2).setValues(vals);
    log.push('Finance: categories updated');
  }
  return log.length > 8 ? log.slice(0, 1).concat(['Finance: ' + (log.length - 1) + ' more changes']) : log;
}

/* ===================== Surveys ===================== */

// "Survey Setup": one row per survey (its questions and settings are stored as text the app reads).
// "Surveys": the answers, one row per answer. People with Survey in Extra tabs (and the Super User) make surveys.
// Files people upload go to the survey uploads folder (SURVEY_FOLDER_ID), one folder per survey.
var SURV_DEF_HEAD = ['Survey', 'Description', 'Status', 'Anonymous', 'Closes on', 'Made by', 'Made on', 'Questions (for the app)', 'ID'];
var SURV_HEAD = ['Survey', 'Answered on', 'Name', 'Question', 'Answer', 'Survey ID', 'Response ID', 'Key'];
// question types, like Google Forms (rating = the old 1 to 5 question)
var Q_TYPES = ['text', 'long', 'one', 'many', 'drop', 'file', 'scale', 'stars', 'grid1', 'gridm', 'date', 'time', 'yesno', 'rating'];
// items that are not questions
var B_TYPES = ['title', 'image', 'video', 'section'];
var CHOICE_T = ['one', 'many', 'drop', 'scale', 'stars', 'grid1', 'gridm', 'yesno', 'rating'];
var FILE_KINDS = { image: /^image\//, pdf: /^application\/pdf$/, doc: /(msword|wordprocessing|opendocument\.text|text\/plain|rtf|google-apps\.document)/,
  sheet: /(excel|spreadsheet|csv)/, slide: /(powerpoint|presentation)/, audio: /^audio\//, video: /^video\// };
var FILE_MAX = 10 * 1024 * 1024;
function canSurvey_(me) { return me.access === 'super' || (me.tabs || []).indexOf('survey') >= 0; }
function survSheet_(name, head, hide) {
  var ss = ss_(), sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (blank_(sh)) {
    sh.getRange(1, 1, 1, head.length).setValues([head]); header_(sh, head.length);
    sh.setColumnWidth(1, 240); hide.forEach(function (c) { sh.hideColumns(c); });
  }
  return sh;
}
var defSheet_ = function () { return survSheet_(T_SURVDEF, SURV_DEF_HEAD, [8, 9]); };
var ansSheet_ = function () { var sh = survSheet_(T_SURV, SURV_HEAD, [6, 7, 8]); return sh; };
function survKey_(id, user) {
  var salt = MEMO_.salt;
  if (!salt) {
    var pr = props_(); salt = pr.getProperty('surveySalt');
    if (!salt) { salt = Utilities.getUuid(); pr.setProperty('surveySalt', salt); }
    MEMO_.salt = salt;
  }
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + id + '|' + user, Utilities.Charset.UTF_8)).slice(0, 24);
}
function survDefs_() {
  var sh = defSheet_(), m = heads_(sh), last = lastRow_(sh), out = [];
  var c = { title: col_(m, ['survey']), desc: col_(m, ['description']), status: col_(m, ['status']), anon: col_(m, ['anonymous']), closes: col_(m, ['closes on']),
    by: col_(m, ['made by']), on: col_(m, ['made on']), qs: col_(m, ['questions*']), id: col_(m, ['id']) };
  if (last >= 2) vals_(sh, 2, 1, last - 1, m._w).forEach(function (r, i) {
    var g = function (x) { return x ? r[x - 1] : ''; }, id = String(g(c.id)).trim(); if (!id) return;
    var raw = []; try { raw = JSON.parse(String(g(c.qs)) || '[]'); } catch (e) { raw = []; }
    var cl = g(c.closes);
    out.push({ row: i + 2, id: id, title: String(g(c.title)).trim(), desc: String(g(c.desc)).trim(), open: !/^clos/i.test(String(g(c.status)).trim()),
      anon: g(c.anon) === true || /^(yes|true)$/i.test(String(g(c.anon))), closes: cl instanceof Date ? key_(cl) : '', by: String(g(c.by)),
      qs: Array.isArray(raw) ? raw : (raw.qs || []), set: Array.isArray(raw) ? {} : (raw.set || {}) });
  });
  return { list: out, cols: c, sh: sh };
}
// the sheet turns typed dates and times into real ones; give them back as 2026-12-26 and 08:30
function survVal_(v) {
  if (!(v instanceof Date)) return String(v);
  return v.getFullYear() < 1901 ? Utilities.formatDate(v, tz_(), 'HH:mm') : Utilities.formatDate(v, tz_(), 'yyyy-MM-dd');
}
function survAnswers_() {
  var sh = ansSheet_(), last = lastRow_(sh), rows = [];
  if (last >= 2) vals_(sh, 2, 1, last - 1, SURV_HEAD.length).forEach(function (r, i) {
    rows.push({ row: i + 2, on: r[1] instanceof Date ? r[1].toISOString() : String(r[1]), name: String(r[2]), q: String(r[3]), a: survVal_(r[4]), sid: String(r[5]), rid: String(r[6]), key: String(r[7]) });
  });
  return rows;
}
// open = not closed, and the close date (if any) not passed
function survOpen_(s) { if (!s.open) return false; if (!s.closes) return true; var t = new Date(); t.setHours(0, 0, 0, 0); return dateOf_(s.closes) >= t; }
// answers grouped into responses: { rid: { name, on, key, a: { question: answer } } }, in the order they came
function survResp_(s, ans) {
  var resp = {}, order = [];
  ans.forEach(function (a) {
    if (a.sid !== s.id) return;
    var r = resp[a.rid];
    if (!r) { r = resp[a.rid] = { name: s.anon ? '' : a.name, on: a.on, key: a.key, a: {} }; order.push(a.rid); }
    r.a[a.q] = a.a;
  });
  return order.map(function (k) { return resp[k]; });
}
function surveysFor_(me, b) {
  var defs = b ? b.survDefs : survDefs_().list, ans = b ? b.survAns : survAnswers_(), done = {};
  ans.forEach(function (a) { done[a.sid + '|' + a.key] = 1; });
  var keyOf = function (s) { return survKey_(s.id, me.user); };
  var mine = function (s) { return !!done[s.id + '|' + keyOf(s)]; };
  var pub = function (s) { return { id: s.id, title: s.title, desc: s.desc, anon: s.anon, closes: s.closes, qs: s.qs, set: s.set || {} }; };
  var seen = annSeen_(me.user), out = { todo: defs.filter(function (s) { return survOpen_(s) && !mine(s); }).map(function (s) { var o = pub(s); if (seen.indexOf('s.' + s.id) >= 0) o.seen = true; return o; }) };
  // surveys you answered that let you change your answer, see the results or answer again
  out.done = defs.filter(function (s) { var t = s.set || {}; return survOpen_(s) && mine(s) && (t.edit || t.summary || t.multi); }).map(function (s) {
    var o = pub(s), rs = survResp_(s, ans), k = keyOf(s);
    if (s.set.edit) { var m = rs.filter(function (r) { return r.key === k; }).pop(); o.mine = m ? m.a : {}; }
    if (s.set.summary) {
      // everyone's picks for the choice questions; written answers stay with the survey makers
      var keep = {};
      s.qs.forEach(function (q) { if (CHOICE_T.indexOf(q.type) >= 0) { keep[q.q] = 1; (q.rows || []).forEach(function (rw) { keep[q.q + ' [' + rw + ']'] = 1; }); } });
      o.sum = rs.map(function (r) { var a = {}; Object.keys(r.a).forEach(function (x) { if (keep[x]) a[x] = r.a[x]; }); return { a: a }; });
    }
    return o;
  });
  if (canSurvey_(me)) {
    out.edit = true;
    out.all = defs.map(function (s) {
      return { id: s.id, title: s.title, desc: s.desc, open: s.open, isOpen: survOpen_(s), anon: s.anon, closes: s.closes, by: s.by, qs: s.qs, set: s.set || {},
        resp: survResp_(s, ans).map(function (r) { return { name: r.name, on: r.on, a: r.a }; }) };
    });
  }
  return out;
}
function str_(v, n) { return String(v == null ? '' : v).trim().slice(0, n); }
function strs_(a, n, len) { return (Array.isArray(a) ? a : []).map(function (o) { return str_(o, len || 150); }).filter(String).slice(0, n); }
function cleanQs_(qs) {
  var out = [], ids = {};
  (Array.isArray(qs) ? qs : []).slice(0, 120).forEach(function (q, i) {
    if (!q || typeof q !== 'object') return;
    var t = (Q_TYPES.indexOf(q.type) >= 0 || B_TYPES.indexOf(q.type) >= 0) ? q.type : 'text';
    var id = str_(q.id, 30) || ('q' + (i + 1)); while (ids[id]) id += 'x'; ids[id] = 1;
    var o = { id: id, type: t, q: str_(q.q, 300) };
    if (str_(q.desc, 1)) o.desc = str_(q.desc, 1000);
    if (t === 'image') { o.url = /^https:\/\/[^\s"'<>]+$/.test(String(q.url || '')) ? str_(q.url, 600) : ''; if (o.url) out.push(o); return; }
    if (t === 'video') { o.yt = /^[\w-]{11}$/.test(String(q.yt || '')) ? String(q.yt) : ''; if (o.yt) out.push(o); return; }
    if (t === 'section') { o.after = str_(q.after, 30); out.push(o); return; }
    if (t === 'title') { if (o.q || o.desc) out.push(o); return; }
    if (!o.q) return;
    o.req = !!q.req;
    if (t === 'one' || t === 'many' || t === 'drop') {
      o.opts = strs_(q.opts, 60);
      if (t !== 'drop' && q.other) o.other = true;
      if (q.shuffle) o.shuffle = true;
      if (t !== 'many' && q.go && typeof q.go === 'object') {
        var g = {}; o.opts.concat(o.other ? ['__other'] : []).forEach(function (k) { if (q.go[k]) g[k] = str_(q.go[k], 30); });
        if (Object.keys(g).length) o.go = g;
      }
    }
    if (t === 'grid1' || t === 'gridm') { o.rows = strs_(q.rows, 30); o.cols = strs_(q.cols, 15); }
    if (t === 'scale') { o.min = +q.min === 0 ? 0 : 1; o.max = Math.max(2, Math.min(10, Math.round(+q.max || 5))); o.lo = str_(q.lo, 50); o.hi = str_(q.hi, 50); }
    if (t === 'stars') o.max = Math.max(3, Math.min(10, Math.round(+q.max || 5)));
    if (t === 'file') { o.kinds = strs_(q.kinds, 8, 10).filter(function (k) { return FILE_KINDS[k]; }); o.maxn = [1, 5, 10].indexOf(+q.maxn) >= 0 ? +q.maxn : 1; }
    if (q.valid && typeof q.valid === 'object' && (t === 'text' || t === 'long' || t === 'many')) {
      var v = q.valid; o.valid = { k: str_(v.k, 12), op: str_(v.op, 12), a: str_(v.a, 150), b: str_(v.b, 150), msg: str_(v.msg, 150) };
    }
    out.push(o);
  });
  // "go to" must name a section in this survey, or the end
  var secs = { submit: 1 }; out.forEach(function (q) { if (q.type === 'section') secs[q.id] = 1; });
  out.forEach(function (q) {
    if (q.go) { Object.keys(q.go).forEach(function (k) { if (!secs[q.go[k]]) delete q.go[k]; }); if (!Object.keys(q.go).length) delete q.go; }
    if (q.type === 'section' && q.after && !secs[q.after]) q.after = '';
  });
  return out;
}
function cleanSet_(s) {
  s = s || {};
  return { multi: !!s.multi, edit: !!s.edit, progress: s.progress !== false, shuffle: !!s.shuffle, summary: !!s.summary, thanks: str_(s.thanks, 300) };
}
// op: { t:'survey', put: { id, title, desc, anon, closes, qs, set, open } } or { t:'survey', del: id } or { t:'survey', id, open: true|false }
function writeSurvey_(me, op) {
  var D = survDefs_(), sh = D.sh, c = D.cols, find = function (id) { return D.list.filter(function (s) { return s.id === id; })[0]; };
  if (op.del) {
    var s = find(op.del); if (!s) return [];
    sh.deleteRow(s.row); return ['Survey deleted: ' + s.title + ' (its answers stay on the Surveys tab)'];
  }
  if (op.put) {
    var p = op.put, id = String(p.id || '').slice(0, 60); if (!id) return [];
    var qs = cleanQs_(p.qs), title = String(p.title || '').trim().slice(0, 150) || 'Survey', was = find(id);
    var json = JSON.stringify({ qs: qs, set: cleanSet_(p.set) });
    if (json.length > 49000) throw new Error('This survey is too long to save. Remove some questions or choices.');
    var row = was ? sh.getRange(was.row, 1, 1, sh.getLastColumn()).getValues()[0] : Array(Math.max(sh.getLastColumn(), SURV_DEF_HEAD.length)).fill('');
    var set = function (col, v) { if (col) row[col - 1] = v; };
    set(c.title, title); set(c.desc, String(p.desc || '').trim().slice(0, 1000)); set(c.status, p.open === false ? 'Closed' : 'Open');
    set(c.anon, p.anon ? 'Yes' : 'No'); set(c.closes, /^\d{4}-\d{1,2}-\d{1,2}$/.test(String(p.closes || '')) ? dateOf_(p.closes) : '');
    set(c.qs, json); set(c.id, id);
    if (!was) { set(c.by, me.name); set(c.on, new Date()); }
    var r = was ? was.row : sh.getLastRow() + 1;
    sh.getRange(r, 1, 1, row.length).setValues([row]);
    if (c.closes) sh.getRange(r, c.closes).setNumberFormat('mmm d, yyyy'); if (c.on) sh.getRange(r, c.on).setNumberFormat('mmm d, yyyy');
    return [(was ? 'Survey changed: ' : 'New survey: ') + title];
  }
  if (op.id && typeof op.open === 'boolean') {
    var t = find(op.id); if (!t || !c.status) return [];
    sh.getRange(t.row, c.status).setValue(op.open ? 'Open' : 'Closed');
    return ['Survey ' + (op.open ? 'reopened' : 'closed') + ': ' + t.title];
  }
  return [];
}
// a survey's own folder inside the survey uploads folder
function survFolder_(s) {
  var up = DriveApp.getFolderById(SURVEY_FOLDER_ID), name = (s.title.replace(/[\\/:*?"<>|]+/g, '-') || 'Survey') + ' (' + s.id.slice(0, 6) + ')';
  var it = up.getFoldersByName(name);
  return it.hasNext() ? it.next() : up.createFolder(name);
}
// req: { id: survey, qid: question, name, mime, data (base64) }. Saves one file someone is sending with their answers.
function survFile_(me, req) {
  var s = survDefs_().list.filter(function (x) { return x.id === req.id; })[0];
  if (!s || !survOpen_(s)) return { ok: false, error: 'This survey is closed.' };
  var q = s.qs.filter(function (x) { return x.id === req.qid && x.type === 'file'; })[0];
  if (!q) return { ok: false, error: 'This question doesn’t take files.' };
  var bytes = Utilities.base64Decode(req.data || '');
  if (!bytes.length) return { ok: false, error: 'That file is empty.' };
  if (bytes.length > FILE_MAX) return { ok: false, error: 'Files can be up to 10 MB.' };
  var mime = str_(req.mime, 120) || 'application/octet-stream';
  if (q.kinds && q.kinds.length && !q.kinds.some(function (k) { return FILE_KINDS[k].test(mime); })) return { ok: false, error: 'This question doesn’t take that kind of file.' };
  var name = str_(req.name, 100).replace(/[\\/:*?"<>|]+/g, '-') || 'file';
  if (!s.anon) name = me.name + ' - ' + name;
  var f = survFolder_(s).createFile(Utilities.newBlob(bytes, mime, name));
  return { ok: true, fid: f.getId(), name: f.getName() };
}
// req: { name, mime, data }. A picture a survey maker puts in a survey: anyone with the link can see it.
function survImg_(me, req) {
  if (!canSurvey_(me)) return { ok: false, error: 'Only people who make surveys can add pictures.' };
  var bytes = Utilities.base64Decode(req.data || ''), mime = str_(req.mime, 60);
  if (!/^image\//.test(mime) || !bytes.length) return { ok: false, error: 'Choose a picture.' };
  if (bytes.length > 5 * 1024 * 1024) return { ok: false, error: 'Pictures can be up to 5 MB.' };
  var up = DriveApp.getFolderById(SURVEY_FOLDER_ID), it = up.getFoldersByName('Pictures'), dir = it.hasNext() ? it.next() : up.createFolder('Pictures');
  var f = dir.createFile(Utilities.newBlob(bytes, mime, str_(req.name, 100).replace(/[\\/:*?"<>|]+/g, '-') || 'picture'));
  try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); }
  catch (e) { return { ok: false, error: 'Drive would not share the picture. Paste a link to the picture instead.' }; }
  return { ok: true, url: 'https://drive.google.com/thumbnail?id=' + f.getId() + '&sz=w1200' };
}
// one answer, cleaned for its question type
function survClean_(s, q, v) {
  var t = q.type, has = function (x) { return (q.opts || []).indexOf(x) >= 0; };
  if (t === 'many') {
    var arr = (Array.isArray(v) ? v : []).map(function (x) { return str_(x, 300); }).filter(String), other = '';
    if (q.other) other = arr.filter(function (x) { return !has(x); })[0] || '';
    return arr.filter(has).concat(other ? [other] : []).join(', ');
  }
  v = str_(Array.isArray(v) ? '' : v, 2000);
  if (t === 'one') return has(v) || (q.other && v) ? v.slice(0, 300) : '';
  if (t === 'drop') return has(v) ? v : '';
  if (t === 'yesno') return /^(yes|no)$/i.test(v) ? (v.charAt(0).toUpperCase() + v.slice(1).toLowerCase()) : '';
  if (t === 'rating') return /^[1-5]$/.test(v) ? +v : '';
  if (t === 'scale') return /^\d+$/.test(v) && +v >= q.min && +v <= q.max ? +v : '';
  if (t === 'stars') return /^\d+$/.test(v) && +v >= 1 && +v <= q.max ? +v : '';
  if (t === 'date') return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
  if (t === 'time') return /^\d{2}:\d{2}$/.test(v) ? v : '';
  return v;
}
// op: { t:'answer', id, a: { questionId: answer }, change: true when changing an answer already sent }.
// Returns a log line, or '' when not allowed (closed, already answered, or changing is off).
function answer_(me, op) {
  var s = survDefs_().list.filter(function (x) { return x.id === op.id; })[0];
  if (!s || !survOpen_(s)) return '';
  var set = s.set || {}, key = survKey_(s.id, me.user), all = survAnswers_();
  var prev = all.filter(function (a) { return a.sid === s.id && a.key === key; });
  if (op.change) { if (!set.edit || !prev.length) return ''; }
  else if (prev.length && !set.multi) return '';
  var a = op.a || {}, now = new Date(), rid = Utilities.getUuid().slice(0, 13), rows = [];
  var put = function (q, v) { rows.push([s.title, s.anon ? dateOf_(key_(now)) : now, s.anon ? '' : me.name, q, v, s.id, rid, key]); };
  var folder = null, lastRid = prev.length ? prev[prev.length - 1].rid : '';
  s.qs.forEach(function (q) {
    if (B_TYPES.indexOf(q.type) >= 0) return;
    var v = a[q.id];
    if (q.type === 'grid1' || q.type === 'gridm') {
      v = v && typeof v === 'object' && !Array.isArray(v) ? v : {};
      (q.rows || []).forEach(function (rw) {
        var x = v[rw], ok = function (c) { return (q.cols || []).indexOf(String(c)) >= 0; };
        put(q.q + ' [' + rw + ']', q.type === 'gridm' ? (Array.isArray(x) ? x.map(String).filter(ok).join(', ') : '') : (ok(x) ? String(x) : ''));
      });
      return;
    }
    if (q.type === 'file') {
      if (op.change && v === 'keep') { var old = prev.filter(function (p) { return p.rid === lastRid && p.q === q.q; })[0]; put(q.q, old ? old.a : ''); return; }
      var links = [];
      (Array.isArray(v) ? v : []).slice(0, q.maxn || 1).forEach(function (fid) {
        try {
          var f = DriveApp.getFileById(String(fid)), ps = f.getParents();
          folder = folder || survFolder_(s);
          if (ps.hasNext() && ps.next().getId() === folder.getId()) links.push(f.getUrl());
        } catch (e) { /* not one of this survey's files */ }
      });
      put(q.q, links.join('\n'));
      return;
    }
    put(q.q, survClean_(s, q, v));
  });
  if (!rows.length) return '';
  var sh = ansSheet_();
  if (op.change) {
    // replace the last answer sent; rows go from the bottom so the row numbers stay right
    prev.filter(function (p) { return p.rid === lastRid; }).map(function (p) { return p.row; }).sort(function (x, y) { return y - x; })
      .forEach(function (r) { sh.deleteRow(r); });
  }
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, SURV_HEAD.length).setValues(rows);
  if (s.anon) { bump_(); return 'anon'; }
  return (op.change ? 'Changed their answers to the survey: ' : 'Answered the survey: ') + s.title;
}

/* ===================== Minutes of meetings ===================== */
// Who can read minutes: Full Access, Super User, and anyone with an Officers section (Finance, Survey or Meetings).
function canMinView_(me) {
  var t = me.tabs || [];
  return isFull_(me.access) || t.indexOf('finance') >= 0 || t.indexOf('survey') >= 0 || t.indexOf('meetings') >= 0;
}
// Who can upload, change and delete minutes: the Super User and anyone given the Meetings section.
function canMinEdit_(me) { return me.access === 'super' || (me.tabs || []).indexOf('meetings') >= 0; }
var MIN_HEAD = ['Meeting date', 'Title', 'Note', 'Files', 'Uploaded by', 'Uploaded on', 'ID', 'Files (for the app)'];
var minSheet_ = function () { return survSheet_(T_MIN, MIN_HEAD, [7, 8]); };
var MIN_MIME = /^(application\/pdf|image\/|application\/msword|application\/vnd\.openxmlformats-officedocument\.wordprocessingml)/;
function minRead_() {
  var sh = ss_().getSheetByName(T_MIN), out = [];
  if (!sh || lastRow_(sh) < 2) return out;
  vals_(sh, 2, 1, lastRow_(sh) - 1, 8).forEach(function (r) {
    var d = r[0]; if (!(d instanceof Date) && String(d).trim()) d = new Date(d);
    if (!(d instanceof Date) || isNaN(d) || !String(r[6]).trim()) return;
    var files = []; try { files = JSON.parse(r[7] || '[]'); } catch (e) {}
    var on = r[5] instanceof Date ? key_(r[5]) : '';
    out.push({ id: String(r[6]), k: key_(d), title: String(r[1]).trim(), note: String(r[2]).trim(), files: files, by: String(r[4]).trim(), on: on });
  });
  return out.sort(function (a, b) { return dateOf_(b.k) - dateOf_(a.k); });
}
// req: { name, mime, data (base64) }. One file of minutes, saved in the minutes folder.
function minFile_(me, req) {
  if (!canMinEdit_(me)) return { ok: false, error: 'Only the person who keeps the minutes can upload them.' };
  var bytes = Utilities.base64Decode(req.data || ''), mime = str_(req.mime, 120);
  if (!bytes.length) return { ok: false, error: 'That file is empty.' };
  if (bytes.length > FILE_MAX) return { ok: false, error: 'Files can be up to 10 MB.' };
  if (!MIN_MIME.test(mime)) return { ok: false, error: 'Upload a PDF, a Word file or a picture.' };
  var name = str_(req.name, 100).replace(/[\\/:*?"<>|]+/g, '-') || 'Minutes';
  var f = DriveApp.getFolderById(MINUTES_FOLDER_ID).createFile(Utilities.newBlob(bytes, mime, name));
  try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
  return { ok: true, fid: f.getId(), name: f.getName() };
}
function minFileOk_(fid) {
  try {
    var ps = DriveApp.getFileById(fid).getParents();
    while (ps.hasNext()) if (ps.next().getId() === MINUTES_FOLDER_ID) return true;
  } catch (e) {}
  return false;
}
function minTrash_(fid) { try { DriveApp.getFileById(fid).setTrashed(true); } catch (e) {} }
// op: { t:'min', put: { id, k, title, note, files: [{ fid, name, mime }] } } or { t:'min', del: id }
function writeMin_(me, op) {
  var sh = minSheet_(), last = sh.getLastRow(), rows = last >= 2 ? sh.getRange(2, 1, last - 1, 8).getValues() : [];
  var at = function (id) { for (var i = 0; i < rows.length; i++) if (String(rows[i][6]) === String(id)) return i; return -1; };
  var filesOf = function (r) { try { return JSON.parse(r[7] || '[]'); } catch (e) { return []; } };
  var fmtD = function (k) { return Utilities.formatDate(dateOf_(k), tz_(), 'd MMM yyyy'); };
  if (op.del) {
    var i = at(op.del); if (i < 0) return [];
    filesOf(rows[i]).forEach(function (f) { minTrash_(f.fid); });
    var gone = rows[i][1];
    sh.deleteRow(i + 2);
    return ['Minutes: removed ' + gone];
  }
  var x = op.put || {};
  if (!/^\d{4}-\d{1,2}-\d{1,2}$/.test(String(x.k || ''))) throw new Error('Choose the meeting date.');
  var title = str_(x.title, 120); if (!title) throw new Error('Give the meeting a title.');
  var files = (Array.isArray(x.files) ? x.files : []).slice(0, 5).map(function (f) {
    return { fid: str_(f.fid, 80), name: str_(f.name, 100), mime: str_(f.mime, 120) };
  }).filter(function (f) { return f.fid; });
  if (!files.length) throw new Error('Add the minutes file.');
  var j = x.id ? at(x.id) : -1, old = j >= 0 ? filesOf(rows[j]) : [], had = {};
  old.forEach(function (f) { had[f.fid] = 1; });
  files.forEach(function (f) { if (!had[f.fid] && !minFileOk_(f.fid)) throw new Error('A file was not found in the minutes folder. Upload it again.'); });
  var keep = {}; files.forEach(function (f) { keep[f.fid] = 1; });
  old.forEach(function (f) { if (!keep[f.fid]) minTrash_(f.fid); });
  var links = files.map(function (f) { return 'https://drive.google.com/file/d/' + f.fid + '/view'; }).join('\n');
  var id = j >= 0 ? String(rows[j][6]) : (str_(x.id, 40) || Utilities.getUuid().slice(0, 12));
  var row = [dateOf_(x.k), title, str_(x.note, 300), links, me.name, new Date(), id, JSON.stringify(files)];
  if (j >= 0) sh.getRange(j + 2, 1, 1, 8).setValues([row]);
  else sh.getRange(Math.max(last, 1) + 1, 1, 1, 8).setValues([row]);
  return ['Minutes: ' + (j >= 0 ? 'changed ' : 'added ') + title + ' (' + fmtD(x.k) + ')'];
}

/* ===================== Ministries: announcements and groups ===================== */
// "Announcements": one row per announcement, sent to one or more groups. "Groups": groups a Super User made on the
// Admin tab. Everyone, Worship Team, Teachers and Ushers are ready-made and follow the Access and Team tabs.
// The script sends each person only the announcements for their own groups.
var ANN_HEAD = ['Goes out on', 'Title', 'Message', 'For', 'By', 'Status', 'Files', 'ID', 'For the app'];
var GRP_HEAD = ['Group', 'People', 'Changed by', 'Changed on', 'ID', 'For the app'];
var annSheet_ = function () { return survSheet_(T_ANN, ANN_HEAD, [8, 9]); };
var grpSheet_ = function () { return survSheet_(T_GRP, GRP_HEAD, [5, 6]); };
var ANN_MIME = /^(application\/pdf|image\/|application\/msword|application\/vnd\.ms-(excel|powerpoint)|application\/vnd\.openxmlformats-officedocument\.)/;
var READY = [['all', 'Everyone', null], ['wt', 'Worship Team', WT], ['ss', 'Teachers', TEACH], ['us', 'Ushers', ['ushers']]];
var ANN_PICS = 30, ANN_DOCS = 5; // the most photos and files in one announcement
// Super Users, and the people a Super User ticks on the Admin tab
function canAnn_(me) { return me.access === 'super' || (me.tabs || []).indexOf('announce') >= 0; }
function isAdmin_(me) { return me.access !== 'user' && me.access !== 'student'; } // every kind of admin
function json_(v, d) { try { return JSON.parse(v) || d; } catch (e) { return d; } }

function annRead_() {
  var sh = ss_().getSheetByName(T_ANN), out = [];
  if (!sh || lastRow_(sh) < 2) return out;
  vals_(sh, 2, 1, lastRow_(sh) - 1, 9).forEach(function (r) {
    var id = String(r[7]).trim(); if (!id) return;
    var x = json_(r[8], {}), at = r[0] instanceof Date ? r[0].getTime() : 0, draft = /^draft/i.test(String(r[5])) || !at;
    out.push({ id: id, at: at, draft: draft, title: String(r[1]).trim(), msg: String(r[2]), by: String(r[4]).trim(), byU: x.byU || '', to: x.to || [], names: x.names || {}, files: x.files || [] });
  });
  return out.sort(function (a, b) { return b.at - a.at; });
}
function grpRead_() {
  var sh = ss_().getSheetByName(T_GRP), out = [];
  if (!sh || lastRow_(sh) < 2) return out;
  vals_(sh, 2, 1, lastRow_(sh) - 1, 6).forEach(function (r) {
    if (String(r[4]).trim() && String(r[0]).trim()) out.push({ id: String(r[4]).trim(), name: String(r[0]).trim(), users: json_(r[5], []) });
  });
  return out.sort(function (a, b) { return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1; });
}
// every group with the user names in it; only people who can log in count
function groups_(b) {
  if (MEMO_.groups && MEMO_.groups.ver === b.ver) return MEMO_.groups.list;
  var rows = accessRows_().filter(function (a) { return a.access !== 'student'; }), team = b.all.team || {}; // announcements are for members
  var list = READY.map(function (g) {
    var names = {}; (g[2] || []).forEach(function (r) { (team[r] || []).forEach(function (n) { names[n] = 1; }); });
    return { id: g[0], name: g[1], ready: true, users: rows.filter(function (a) { return !g[2] || names[a.name]; }).map(function (a) { return a.user; }) };
  }).concat((b.grps || []).map(function (g) {
    return { id: g.id, name: g.name, users: rows.filter(function (a) { return g.users.indexOf(a.user) >= 0; }).map(function (a) { return a.user; }) };
  }));
  MEMO_.groups = { ver: b.ver, list: list };
  return list;
}
function myGroups_(user, b) { return groups_(b).filter(function (g) { return g.users.indexOf(user) >= 0; }).map(function (g) { return g.id; }); }
function annSees_(me, a, b) { return annLive_(a) && (me.access === 'super' || a.byU === me.user || annHits_(a, myGroups_(me.user, b))); }
function annLive_(a) { return !a.draft && a.at <= Date.now(); }
function annHits_(a, mine) { return a.to.some(function (id) { return mine.indexOf(id) >= 0; }); }

// what this person gets: announcements for their groups, their own, and (Super User) all that are sent or scheduled
function annFor_(me, b) {
  var mine = myGroups_(me.user, b), gs = groups_(b), nameOf = {}, post = canAnn_(me), sup = me.access === 'super', seen = annSeen_(me.user), lk = likes_();
  gs.forEach(function (g) { nameOf[g.id] = g.name; });
  var list = [];
  (b.ann || []).forEach(function (a) {
    var own = post && a.byU === me.user, live = annLive_(a), forMe = live && annHits_(a, mine), all = sup && !a.draft;
    if (!own && !forMe && !all) return;
    var edit = own || all;
    // a member only sees the names of groups they are in
    var o = { id: a.id, at: a.at, st: a.draft ? 'draft' : live ? 'live' : 'later', title: a.title, msg: a.msg, by: a.by, files: a.files, forMe: forMe, own: own || a.byU === me.user,
      tags: a.to.filter(function (id) { return edit || mine.indexOf(id) >= 0; }).map(function (id) { return nameOf[id] || a.names[id] || 'Removed group'; }), seen: seen.indexOf(a.id) >= 0 };
    if (live) { likeOn_(o, lk, me); pccOn_(o, me); }
    if (edit) { o.edit = true; o.to = a.to; }
    list.push(o);
  });
  var out = { list: list, post: post };
  if (post) {
    out.maxP = ANN_PICS;
    // people as numbers, so the app can count who is in several groups at once without getting their user names
    var at = {}; accessRows_().forEach(function (a, i) { at[a.user] = i; });
    out.groups = gs.map(function (g) { return { id: g.id, name: g.name, ready: !!g.ready, p: g.users.map(function (u) { return at[u]; }) }; });
  }
  if (sup) out.tab = true; // the Admin tab may show the tick box
  if (sup) out.people = accessRows_().filter(function (a) { return a.access !== 'student'; }).map(function (a) { return { u: a.user, n: a.name }; });
  return out;
}

// announcements a person has opened: script property as_<user> = [id, ...]
function annSeen_(user) { return json_(props_().getProperty('as_' + user), []); }
function annRecent_(a) { return annLive_(a) && a.at > Date.now() - MIN_NEW_DAYS * 864e5; }
function markAnnSeen_(me, ids, b) {
  var have = {}; (b.ann || []).forEach(function (a) { if (annRecent_(a)) have[a.id] = 1; });
  (b.pc || []).forEach(function (p) { if (pcRecent_(p)) have[p.id] = 1; });
  ssNews_(b).forEach(function (x) { have[x.id] = 1; });
  ssAll_().work.forEach(function (w) { if (w.cat > Date.now() - 14 * 864e5) have['w' + w.cat] = 1; });
  ssAll_().les.forEach(function (l) { var id = l.hand ? ssRemId_(l) : ''; if (id) have[id] = 1; id = ssChkId_(l); if (id) have[id] = 1; });
  have[occId_()] = 1;
  if (me.access !== 'student') { (surveysFor_(me, b).todo || []).forEach(function (s) { have['s.' + s.id] = 1; }); actFor_(me, b).forEach(function (x) { have[x.id] = 1; }); prnNotes_(me, b).forEach(function (x) { have[x.id] = 1; }); }
  var old = annSeen_(me.user), mineP = {}; myPosts_(me, b).forEach(function (p) { mineP[p.id] = 1; });
  // likes of a post are read up to a moment; that stays when the newest like is taken back
  var top = {}, kOf = function (id) { return /^k(.+)\.(\d+)$/.exec(id); }; old.concat((ids || []).map(String)).forEach(function (id) { var m = kOf(id); if (m && mineP[m[1]]) top[m[1]] = Math.max(top[m[1]] || 0, Math.min(+m[2], Date.now())); });
  var seen = old.concat((ids || []).map(String)).filter(function (id, i, l) { return have[id] && !kOf(id) && l.indexOf(id) === i; }).concat(Object.keys(top).map(function (p) { return 'k' + p + '.' + top[p]; }));
  props_().setProperty('as_' + me.user, JSON.stringify(seen));
}
function annNew_(u, b) {
  var mine = null, seen = null;
  return (b.ann || []).filter(function (a) {
    if (!annRecent_(a) || a.byU === u.user) return false;
    mine = mine || myGroups_(u.user, b); seen = seen || annSeen_(u.user);
    return annHits_(a, mine) && seen.indexOf(a.id) < 0;
  });
}

// Scheduled announcements. annNext = when the next one goes out. The first request after that raises the version,
// so every phone loads it; the 30-minute timer then sends the phone notices.
function annNext_(list) {
  var pr = props_(), now = Date.now(), next = 0;
  (list || []).forEach(function (a) { if (!a.draft && a.at > now && (!next || a.at < next)) next = a.at; });
  if (String(next || '') !== (pr.getProperty('annNext') || '')) { if (next) pr.setProperty('annNext', String(next)); else pr.deleteProperty('annNext'); }
}
function annTick_(push) {
  var pr = props_(), next = +(pr.getProperty('annNext') || 0);
  if (next && Date.now() >= next) { pr.deleteProperty('annNext'); pr.setProperty('annPush', '1'); bump_(); } // the new copy of the data finds the next one
  if (push) try { pushTo_(); } catch (e) { console.error('push: ' + e); }
  if (push && pr.getProperty('annPush')) { pr.deleteProperty('annPush'); pushNew_({ user: '' }); }
}

// req: { name, mime, data (base64) }. A photo or file for an announcement.
function annFile_(me, req) {
  if (!canAnn_(me)) return { ok: false, error: 'You can’t post announcements.' };
  return putFile_(req, ANN_FOLDER_ID, ANN_MIME, 'Add a photo, a PDF, or a Word, Excel or PowerPoint file.');
}
// the same for a photo in Pastor's Corner
function pcFile_(me, req) {
  if (!canPC_(me)) return { ok: false, error: 'You can’t post in Preachers’ Corner.' };
  return putFile_(req, PASTOR_FOLDER_ID, /^image\//, 'Add a photo.');
}
function putFile_(req, folder, kinds, hint) {
  var bytes = Utilities.base64Decode(req.data || ''), mime = str_(req.mime, 120);
  if (!bytes.length) return { ok: false, error: 'That file is empty.' };
  if (bytes.length > FILE_MAX) return { ok: false, error: 'Files can be up to 10 MB.' };
  if (!kinds.test(mime)) return { ok: false, error: hint };
  var name = str_(req.name, 100).replace(/[\\/:*?"<>|]+/g, '-') || 'File';
  var f = DriveApp.getFolderById(folder).createFile(Utilities.newBlob(bytes, mime, name));
  try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
  CacheService.getScriptCache().put('annup_' + f.getId(), folder, 21600); // just put in the folder: no need to look it up when it is posted
  return { ok: true, fid: f.getId(), name: f.getName() };
}
function annFileOk_(fid) { return fileIn_(fid, ANN_FOLDER_ID); }
function fileIn_(fid, folder) {
  if (CacheService.getScriptCache().get('annup_' + fid) === folder) return true;
  try { var ps = DriveApp.getFileById(fid).getParents(); while (ps.hasNext()) if (ps.next().getId() === folder) return true; } catch (e) {}
  return false;
}

/* ===================== Hopefuls: Pastor's Corner ===================== */
// "Pastor's Corner": one row per blog or vlog. "Comments": one row per comment. Only people with the Pastor tab on the
// Access tab (a Super User ticks it on the Admin tab) and Super Users can post. Everyone reads and comments; admins can
// delete comments. A load carries the list only; the text and the comments come when a post is opened (action 'pcget').
var PC_HEAD = ['Posted on', 'Title', 'Kind', 'Text', 'YouTube', 'By', 'Status', 'Photos', 'ID', 'For the app'];
var PCC_HEAD = ['Written on', 'Post', 'Name', 'Comment', 'ID', 'For the app'];
var pcSheet_ = function () { return survSheet_(T_PC, PC_HEAD, [9, 10]); };
var pccSheet_ = function () { return survSheet_(T_PCC, PCC_HEAD, [5, 6]); };
var PC_PICS = 10, PC_TEXT = 20000, PCC_TEXT = 1000;
function canPC_(me) { return me.access === 'super' || (me.tabs || []).indexOf('pastor') >= 0; }

function pcRow_(r) {
  var x = json_(r[9], {}), at = r[0] instanceof Date ? r[0].getTime() : 0, text = String(r[3]);
  return { id: String(r[8]).trim(), at: at, draft: !at || /^draft/i.test(String(r[6])), title: String(r[1]).trim(), kind: /^vlog/i.test(String(r[2])) ? 'vlog' : 'blog', text: text, yt: x.yt || '', tall: !!x.tall, by: String(r[5]).trim(), byU: x.byU || '', pics: x.pics || [], ed: x.ed || 0 };
}
function pcRows_() { var sh = ss_().getSheetByName(T_PC); return sh && lastRow_(sh) >= 2 ? vals_(sh, 2, 1, lastRow_(sh) - 1, 10).map(pcRow_).filter(function (p) { return p.id; }) : []; }
function pccRows_() {
  var sh = ss_().getSheetByName(T_PCC); if (!sh || lastRow_(sh) < 2) return [];
  return pccList_(vals_(sh, 2, 1, lastRow_(sh) - 1, 6));
}
function pccList_(rows) {
  return rows.map(function (r) {
    var x = json_(r[5], {}); return { id: String(r[4]).trim(), at: r[0] instanceof Date ? r[0].getTime() : 0, by: String(r[2]).trim(), text: String(r[3]), post: x.post || '', byU: x.byU || '' };
  }).filter(function (c) { return c.id && c.text; });
}
// All comments, { post id: [oldest first] }, kept in the script cache like the likes. A comment does not raise the data version (that
// makes the script read the whole spreadsheet again, 4 to 5 seconds); 'cmVer' is part of the stamp instead. An edit in the sheet raises
// the version, and with it the comments are read again.
function cmVer_() { return MEMO_.cmv || (MEMO_.cmv = props_().getProperty('cmVer') || '0'); }
function cm_() { return cmVer_() + '.' + ssVer_() + '.' + prnVer_(); } // what an open app compares, to see new comments and class changes
function pccKey_() { return 'cms_' + ver_() + '_' + cmVer_(); }
function pccMap_(rows) {
  var m = {}; rows.forEach(function (c) { (m[c.post] = m[c.post] || []).push(c); });
  Object.keys(m).forEach(function (k) { m[k].sort(function (a, b) { return a.at - b.at; }); }); return m;
}
function pccAll_() {
  if (MEMO_.cms) return MEMO_.cms;
  var o = MEMO_.grid ? null : cacheGet_(pccKey_());
  if (!o) { o = pccMap_(pccRows_()); cachePut_(pccKey_(), o, 21600); }
  return (MEMO_.cms = o);
}
// after a comment was added or deleted (inside the lock): the sheet first, then the ready copy, then the number that points to it
function pccNew_(m) {
  SpreadsheetApp.flush(); MEMO_.cms = m; MEMO_.cmv = Utilities.getUuid().slice(0, 8);
  cachePut_(pccKey_(), m, 21600); props_().setProperty('cmVer', MEMO_.cmv);
}
// the number, and the newest comments so the app shows them without asking first
var CM_LOAD = 20;
function pccOn_(o, me) { var l = pccOf_(me, o.id); o.nc = l.length; if (l.length) o.cms = l.slice(-CM_LOAD); return o; }
// the texts and photos of the posts, { id: { text, pics } }, ready for 'pcget'
function pcFull_(fresh) {
  var key = 'pcx_' + ver_(), o = fresh ? null : cacheGet_(key); if (o) return o;
  o = {}; pcRows_().forEach(function (p) { o[p.id] = { text: p.text, pics: p.pics }; }); cachePut_(key, o, BASE_SECS); return o;
}
function pccDrop_(id) {
  var cs = ss_().getSheetByName(T_PCC), cl = cs ? cs.getLastRow() : 0; if (cl < 2) return;
  cs.getRange(2, 6, cl - 1, 1).getValues().map(function (r, n) { return json_(r[0], {}).post === id ? n + 2 : 0; }).filter(Number).reverse().forEach(function (n) { cs.deleteRow(n); });
}
function pccOf_(me, id) {
  return (pccAll_()[id] || []).map(function (c) {
    var own = !!c.byU && c.byU === me.user; return { id: c.id, at: c.at, by: c.by, text: c.text, del: own || isAdmin_(me) };
  });
}
// the announcement with this id, when it is out and this person gets it
function annOne_(me, id) { var b = base_(); return (b.ann || []).filter(function (a) { return a.id === id && annSees_(me, a, b); })[0]; }
// the list, without the full texts
function pcRead_() {
  return pcRows_().map(function (p) {
    var plain = p.text.replace(/^[#>]\s*/gm, '').replace(/\s+/g, ' ').trim();
    p.ex = plain.length > 180 ? plain.slice(0, 180).replace(/\s+\S*$/, '') + '…' : plain;
    p.mins = Math.max(1, Math.round(plain.split(' ').length / 200)); p.pic = p.pics[0] ? p.pics[0].fid : '';
    delete p.text; delete p.pics; return p;
  }).sort(function (a, b) { return b.at - a.at; });
}
function pcSees_(me, p) { return !p.draft || (p.byU === me.user && canPC_(me)); } // a draft is only for the one who writes it
function pcFor_(me, b) {
  var seen = annSeen_(me.user), can = canPC_(me), lk = likes_();
  return { post: can, list: (b.pc || []).filter(function (p) { return pcSees_(me, p); }).map(function (p) {
    var own = !!p.byU && p.byU === me.user;
    var o = { id: p.id, at: p.at, draft: p.draft, kind: p.kind, title: p.title, by: p.by, ex: p.ex, mins: p.mins, pic: p.pic, yt: p.yt, tall: p.tall, nc: 0, ed: p.ed, own: own, edit: can && (own || me.access === 'super'),
      fresh: pcRecent_(p) && !own, seen: seen.indexOf(p.id) >= 0 };
    return p.draft ? o : pccOn_(likeOn_(o, lk, me), me);
  }) };
}
function pcRecent_(p) { return !p.draft && p.at > Date.now() - MIN_NEW_DAYS * 864e5; }
function pcNew_(u, b) {
  var seen = null;
  return (b.pc || []).filter(function (p) { if (!pcRecent_(p) || p.byU === u.user) return false; seen = seen || annSeen_(u.user); return seen.indexOf(p.id) < 0; });
}
// req: { id }. One post with its text, photos and comments; for an announcement only the comments.
function pcGet_(me, req) {
  var an = annOne_(me, String(req.id)); if (an) return { ok: true, id: an.id, comments: pccOf_(me, an.id) };
  var p = (base_().pc || []).filter(function (x) { return x.id === String(req.id); })[0], f = p && pcFull_()[p.id];
  if (!f || !pcSees_(me, p)) return { ok: false, gone: true, error: 'This post is no longer here.' };
  return { ok: true, id: p.id, text: f.text, pics: f.pics, ed: p.ed, comments: pccOf_(me, p.id) };
}
// op: { t:'pc', put: { id, kind, title, text, yt, pics, draft } } or { t:'pc', del: id }
// Returns { log, push }, or null when this person may not change that post.
function writePC_(me, op) {
  if (!canPC_(me)) return null;
  var sh = pcSheet_(), last = sh.getLastRow(), rows = last >= 2 ? sh.getRange(2, 1, last - 1, 10).getValues() : [];
  var x = op.put || {}, key = String(op.del || x.id || ''), i = -1; rows.forEach(function (r, n) { if (key && String(r[8]) === key) i = n; });
  var was = i >= 0 ? pcRow_(rows[i]) : null;
  if (was && was.byU !== me.user && (me.access !== 'super' || was.draft)) return null;
  if (op.del) {
    if (!was) return { log: [] };
    was.pics.forEach(function (f) { minTrash_(f.fid); }); sh.deleteRow(i + 2); likeDrop_(key); pccDrop_(key);
    return { log: [was.draft ? 'Preachers’ Corner: deleted a draft' : 'Preachers’ Corner: deleted ' + was.title] };
  }
  var title = str_(x.title, 120), text = String(x.text == null ? '' : x.text).trim(), draft = !!x.draft && !(was && !was.draft), vlog = x.kind === 'vlog'; // once posted, it stays posted
  var yt = vlog && /^[\w-]{11}$/.test(String(x.yt || '')) ? String(x.yt) : '';
  if (!title) throw new Error('Give it a title.');
  if (text.length > PC_TEXT) throw new Error('The text is too long. Please make it shorter, or post it in two parts.');
  if (vlog && !yt && !draft) throw new Error('Add the YouTube link.');
  if (!vlog && !text && !draft) throw new Error('Write something first.');
  var pics = vlog ? [] : (Array.isArray(x.pics) ? x.pics : []).map(function (f) { return { fid: str_(f.fid, 80), name: str_(f.name, 100) }; }).filter(function (f) { return f.fid; }).slice(0, PC_PICS);
  var had = {}, keep = {}; (was ? was.pics : []).forEach(function (f) { had[f.fid] = 1; }); pics.forEach(function (f) { keep[f.fid] = 1; });
  pics.forEach(function (f) { if (!had[f.fid] && !fileIn_(f.fid, PASTOR_FOLDER_ID)) throw new Error('A photo was not found in the Pastor’s Corner folder. Add it again.'); });
  (was ? was.pics : []).forEach(function (f) { if (!keep[f.fid]) minTrash_(f.fid); });
  var live = was && !was.draft, id = was ? was.id : str_(x.id, 40) || Utilities.getUuid().slice(0, 12), row = i >= 0 ? i + 2 : Math.max(last, 1) + 1;
  sh.getRange(row, 2, 1, 9).setNumberFormat('@'); sh.getRange(row, 1).setNumberFormat('d mmm yyyy, h:mm am/pm');
  sh.getRange(row, 1, 1, 10).setValues([[live ? rows[i][0] : new Date(), title, vlog ? 'Vlog' : 'Blog', text, yt ? 'https://youtu.be/' + yt : '', was ? was.by : me.name, draft ? 'Draft' : 'Published',
    pics.map(function (f) { return 'https://drive.google.com/file/d/' + f.fid + '/view'; }).join('\n'), id, JSON.stringify({ byU: was ? was.byU : me.user, yt: yt, tall: !!(yt && x.tall), pics: pics, ed: Date.now() })]]);
  return draft ? { log: ['Preachers’ Corner: saved a draft'] } : { log: ['Preachers’ Corner: ' + (live ? 'changed ' : 'posted ') + title], push: !live };
}
// op: { t:'pcc', put: { id, post, text } } or { t:'pcc', del: id }. Returns the log, or null when not allowed.
function writePCC_(me, op) {
  var x = op.put || {}, sh = pccSheet_(), last = sh.getLastRow(), rows = last >= 2 ? sh.getRange(2, 1, last - 1, 6).getValues() : [];
  var key = String(op.del || x.id || ''), i = -1; rows.forEach(function (r, n) { if (key && String(r[4]) === key) i = n; });
  if (op.del) {
    if (i < 0) return [];
    var gone = rows[i], own = json_(gone[5], {}).byU === me.user;
    if (!own && !isAdmin_(me)) return null;
    sh.deleteRow(i + 2); rows.splice(i, 1); pccNew_(pccMap_(pccList_(rows))); return ['Hopefuls: deleted ' + (own ? 'their' : gone[2] + '’s') + ' comment on ' + gone[1]];
  }
  if (i >= 0) return []; // sent twice: already here
  var text = String(x.text == null ? '' : x.text).trim().slice(0, PCC_TEXT); if (!text) throw new Error('Write a comment first.');
  var an = annOne_(me, String(x.post)), live = function (q) { return q.id === String(x.post) && !q.draft; },
    p = an || (base_().pc || []).filter(live)[0] || pcRows_().filter(live)[0]; if (!p) throw new Error('This post is no longer here.');
  var row = Math.max(last, 1) + 1;
  sh.getRange(row, 2, 1, 5).setNumberFormat('@'); sh.getRange(row, 1).setNumberFormat('d mmm yyyy, h:mm am/pm');
  var line = [new Date(), p.title, me.name, text, str_(x.id, 40) || Utilities.getUuid().slice(0, 12), JSON.stringify({ byU: me.user, post: p.id })];
  sh.getRange(row, 1, 1, 6).setValues([line]); pccNew_(pccMap_(pccList_(rows.concat([line]))));
  if (p.byU && p.byU !== me.user) MEMO_.pushTo = (MEMO_.pushTo || []).concat([p.byU]);
  return [(an ? 'Announcement' : 'Preachers’ Corner') + ': commented on ' + p.title];
}

/* ===================== likes and comments on one's own posts ===================== */
// For the person who posted an announcement, a blog or a vlog: each comment, and the likes of a post together in one line.
// Read ones are kept with the other read things (as_<user>). A like never sends a phone notice, a comment does.
var ACT_DAYS = 30, ACT_MAX = 40;
function myPosts_(u, b) {
  return (b.ann || []).filter(function (a) { return a.byU === u.user && annLive_(a); }).map(function (a) { return { id: a.id, w: 'ann', title: a.title }; })
    .concat((b.pc || []).filter(function (p) { return p.byU === u.user && !p.draft; }).map(function (p) { return { id: p.id, w: 'pc', title: p.title }; }))
    .concat(verses_()[u.user] ? [{ id: 'v:' + u.user, w: 'lv', title: verses_()[u.user].r }] : []);
}
function actFor_(u, b) {
  var posts = u.user ? myPosts_(u, b) : [], vs = verses_(), turned = u.user ? Object.keys(vs).filter(function (o) { return o !== u.user && vs[o].n && vs[o].n[u.user]; }) : []; if (!posts.length && !turned.length) return [];
  var pr = props_(), start = +(pr.getProperty('actFrom') || 0), out = [], cut = Date.now() - ACT_DAYS * 864e5;
  if (!start) { start = Date.now(); pr.setProperty('actFrom', String(start)); } // what was there before this started is not new
  var lk = likesT_(), cms = pccAll_(), seen = annSeen_(u.user), nameOf = {};
  accessRows_().forEach(function (a) { nameOf[a.user] = a.name; });
  posts.forEach(function (p) {
    (cms[p.id] || []).forEach(function (c) {
      if (c.at > cut && c.byU !== u.user) out.push({ id: 'c' + c.id, k: 'cm', p: p.id, w: p.w, title: p.title, by: nameOf[c.byU] || c.by, text: c.text.length > 140 ? c.text.slice(0, 140) + '…' : c.text, at: c.at, seen: c.at <= start || seen.indexOf('c' + c.id) >= 0 });
    });
    var t = lk.t[p.id] || {}, who = (lk.l[p.id] || []).filter(function (x) { return x !== u.user && nameOf[x] && t[x] > cut; }).sort(function (x, y) { return t[y] - t[x]; }); if (!who.length) return;
    var at = t[who[0]], pre = 'k' + p.id + '.';
    out.push({ id: pre + at, k: 'like', p: p.id, w: p.w, title: p.title, by: nameOf[who[0]], n: who.length, at: at, seen: seen.some(function (x) { return x.indexOf(pre) === 0 && +x.slice(pre.length) >= at; }) });
  });
  // a life verse this person liked was changed
  turned.forEach(function (o) {
    var at = vs[o].n[u.user], id = 'lv' + at; if (!nameOf[o] || at <= cut) return;
    out.push({ id: id, k: 'lvnew', w: 'lv', title: vs[o].r, text: vs[o].x.length > 140 ? vs[o].x.slice(0, 140) + '…' : vs[o].x, by: nameOf[o], at: at, seen: seen.indexOf(id) >= 0 });
  });
  return out.sort(function (x, y) { return y.at - x.at; }).slice(0, ACT_MAX);
}
// remembers whose phones to notify; true when one of them has notices on
function pushLater_(users) {
  var pt = users.filter(function (u) { return subsOf_(u).length; }); if (!pt.length) return false;
  props_().setProperty('pushTo', JSON.stringify(json_(props_().getProperty('pushTo'), []).concat(pt).filter(function (u, i, l) { return l.indexOf(u) === i; }))); return true;
}
// phones of these people only: someone commented on their post or liked their life verse, or a verse they liked was changed. Asked by the app right after the comment; else the timer sends it.
function pushTo_() {
  var pr = props_(), who = json_(pr.getProperty('pushTo'), []); if (!who.length) return 0;
  pr.deleteProperty('pushTo'); var b = base_();
  return pushSend_(accessRows_().filter(function (u) { return who.indexOf(u.user) >= 0; }).map(function (u) { pr.setProperty('pn_' + u.user, String(notes_(u, b).n)); return u.user; }));
}

/* ===================== Hopefuls: likes ===================== */
// "Likes": one row per announcement, post or life verse that has likes. Phones get the number, and whether this person liked it; not who did.
// A like does not raise the data version: many people like at the same time, and the rest of the data stays the same.
// 'likeVer' is part of the stamp instead, so the next load brings the new numbers.
var LIKE_HEAD = ['Post', 'Likes', 'ID', 'For the app', 'When (for the app)'];
var likeSheet_ = function () { return survSheet_(T_LIKE, LIKE_HEAD, [3, 4, 5]); };
function likeVer_() { return props_().getProperty('likeVer') || ''; }
function likeNew_() { MEMO_.likes = null; props_().setProperty('likeVer', Utilities.getUuid().slice(0, 8)); }
// { l: { post id: [user names] }, t: { post id: { user name: when } } }. Likes from before the times were kept have none.
function likesT_() {
  if (MEMO_.likes) return MEMO_.likes;
  var key = 'likes2_' + likeVer_(), o = cacheGet_(key); if (o) return (MEMO_.likes = o);
  o = { l: {}, t: {} }; var sh = ss_().getSheetByName(T_LIKE);
  if (sh && lastRow_(sh) >= 2) vals_(sh, 2, 1, lastRow_(sh) - 1, 5).forEach(function (r) { var l = json_(r[3], []), id = String(r[2]); if (id && l.length) { o.l[id] = l; o.t[id] = json_(r[4], {}); } });
  cachePut_(key, o, 21600);
  return (MEMO_.likes = o);
}
function likes_() { return likesT_().l; }
function likeOn_(o, lk, me) { var l = lk[o.id] || []; o.nl = l.length; o.liked = l.indexOf(me.user) >= 0; return o; }
// op: { t:'like', id, on }. False when this person can't see that post. A life verse has the id 'v:' and the person's name on the phone, and their user name here.
function writeLike_(me, op) {
  var id = String(op.id || ''), b = base_(), title = '';
  (b.ann || []).forEach(function (a) { if (a.id === id && annSees_(me, a, b)) title = a.title; });
  (b.pc || []).forEach(function (p) { if (p.id === id && !p.draft) title = p.title; });
  var vu = id.indexOf('v:') === 0 && me.access !== 'student' ? accessRows_().filter(function (a) { return a.name === id.slice(2) && a.access !== 'student' && a.user !== me.user; })[0] : null;
  if (vu && verses_()[vu.user]) { id = 'v:' + vu.user; title = 'Life verse of ' + vu.name; }
  if (!id || !title) return false;
  var sh = likeSheet_(), last = sh.getLastRow(), i = -1, rows = last >= 2 ? sh.getRange(2, 1, last - 1, 5).getValues() : [];
  rows.forEach(function (r, n) { if (String(r[2]) === id) i = n; });
  var t = i >= 0 ? json_(rows[i][4], {}) : {}, l = i >= 0 ? json_(rows[i][3], []) : [], has = l.indexOf(me.user) >= 0;
  if (has === !!op.on) return true;
  // the owner's phone hears of the first like; the ones that come before it is read are added quietly
  if (vu && op.on && !t[me.user]) {
    var top = l.reduce(function (m, u) { return Math.max(m, t[u] || 0); }, 0), pre = 'k' + id + '.';
    if (!top || annSeen_(vu.user).some(function (x) { return x.indexOf(pre) === 0 && +x.slice(pre.length) >= top; })) MEMO_.pushTo = (MEMO_.pushTo || []).concat([vu.user]);
  }
  if (op.on && !t[me.user]) t[me.user] = Date.now(); // the first time counts: taking a like back and liking again is not news
  l = op.on ? l.concat([me.user]) : l.filter(function (u) { return u !== me.user; });
  var row = i >= 0 ? i + 2 : Math.max(last, 1) + 1;
  sh.getRange(row, 1).setNumberFormat('@'); sh.getRange(row, 3, 1, 3).setNumberFormat('@');
  sh.getRange(row, 1, 1, 5).setValues([[title, l.length, id, JSON.stringify(l), JSON.stringify(t)]]);
  if (!props_().getProperty('likeT')) { sh.getRange(1, 5).setValue(LIKE_HEAD[4]); sh.hideColumns(5); props_().setProperty('likeT', '1'); } // a tab from before the times
  likeNew_(); return true;
}
function likeDrop_(id) {
  var sh = ss_().getSheetByName(T_LIKE), last = sh ? sh.getLastRow() : 0; if (last < 2) return;
  sh.getRange(2, 3, last - 1, 1).getValues().map(function (r, n) { return String(r[0]) === id ? n + 2 : 0; }).filter(Number).reverse().forEach(function (n) { sh.deleteRow(n); });
  likeNew_();
}

/* ===================== profile photos ===================== */
// "Profile Photos": one row per person with a photo. Everyone adds, changes and removes only their own, on the Me tab. The photo itself is in the
// folder below, and is not shared with a link. A tiny copy is in the sheet: phones get that one through the script, once, and keep it, so names show
// their photo at once. Like the likes, a new photo changes 'picVer' and not the data version.
var PIC_HEAD = ['Name', 'Changed on', 'User name', 'Photo (for the app)', 'Small photo (for the app)'], PIC_MAX = 1024 * 1024, PIC_SMALL = 45000;
var picJpg_ = function (s, max) { return typeof s === 'string' && s.indexOf('/9j/') === 0 && s.length <= max && /^[A-Za-z0-9+\/]+={0,2}$/.test(s); };
function picVer_() { return props_().getProperty('picVer') || ''; }
function picNew_() { MEMO_.pics = null; props_().setProperty('picVer', Utilities.getUuid().slice(0, 8)); }
// { user name: file id }
function pics_() {
  if (MEMO_.pics) return MEMO_.pics;
  var key = 'pics_' + picVer_(), o = cacheGet_(key); if (o) return (MEMO_.pics = o);
  o = {}; var sh = ss_().getSheetByName(T_PIC), last = sh ? sh.getLastRow() : 0;
  if (last >= 2) sh.getRange(2, 3, last - 1, 2).getValues().forEach(function (r) { if (r[0] && r[1]) o[String(r[0])] = String(r[1]); });
  cachePut_(key, o, 21600);
  return (MEMO_.pics = o);
}
// { display name: file id }, for people who are still on the Access tab
function picsByName_() { var p = pics_(), o = {}; accessRows_().forEach(function (a) { if (p[a.user]) o[a.name] = p[a.user]; }); return o; }
// The photos this phone does not have yet: { ids: [file ids] } gives { pics: { file id: small JPEG } }; big: also the person's own photo in full
function picGet_(me, req) {
  var want = {}, out = {}, sh = ss_().getSheetByName(T_PIC), last = sh ? sh.getLastRow() : 0, own = pics_()[me.user], r = { ok: true, pics: out };
  (Array.isArray(req.ids) ? req.ids : []).slice(0, 300).forEach(function (f) { want[String(f)] = 1; });
  if (last >= 2) sh.getRange(2, 4, last - 1, 2).getValues().forEach(function (x) { if (want[String(x[0])] && x[1]) out[String(x[0])] = String(x[1]); });
  if (req.big && own) try { r.big = Utilities.base64Encode(DriveApp.getFileById(own).getBlob().getBytes()); r.bigId = own; } catch (e) { /* the small one stays */ }
  return r;
}
// req: { data, small (base64 JPEGs) } for a new photo, or { del: true }. The old photo goes to the bin.
function mePic_(me, req) {
  var fid = '';
  if (!req.del) {
    if (!picJpg_(req.data, PIC_MAX) || !picJpg_(req.small, PIC_SMALL)) return { ok: false, error: 'That photo can’t be used. Choose another one.' };
    fid = DriveApp.getFolderById(PIC_FOLDER_ID).createFile(Utilities.newBlob(Utilities.base64Decode(req.data), 'image/jpeg', me.name.replace(/[\\/:*?"<>|]+/g, '-') + '.jpg')).getId();
  }
  var lock = lock_(); lock.waitLock(25000);
  try { picSet_(me.user, me.name, fid, req.small); } finally { lock.releaseLock(); }
  return { ok: true, fid: fid };
}
function picSet_(user, name, fid, small) {
  var sh = ss_().getSheetByName(T_PIC); if (!sh && !fid) return;
  sh = sh || survSheet_(T_PIC, PIC_HEAD, [3, 4, 5]);
  var last = sh.getLastRow(), rows = last >= 2 ? sh.getRange(2, 1, last - 1, 4).getValues() : [], i = -1;
  rows.forEach(function (r, n) { if (String(r[2]) === user) i = n; });
  var old = i >= 0 ? String(rows[i][3]) : '';
  if (fid) {
    var row = i >= 0 ? i + 2 : Math.max(last, 1) + 1;
    sh.getRange(row, 1, 1, 5).setNumberFormat('@'); sh.getRange(row, 2).setNumberFormat('d mmm yyyy');
    sh.getRange(row, 1, 1, 5).setValues([[name, new Date(), user, fid, small]]);
  } else if (i >= 0) sh.deleteRow(i + 2);
  if (old && old !== fid) {
    try { DriveApp.getFileById(old).setTrashed(true); } catch (e) { /* already gone */ }
  }
  picNew_();
}
// a user name changed or was removed on the Admin tab
function picUser_(from, to) {
  var fid = pics_()[from]; if (!fid) return;
  if (!to) { picSet_(from, '', ''); return; }
  var sh = ss_().getSheetByName(T_PIC);
  sh.getRange(2, 3, sh.getLastRow() - 1, 1).getValues().forEach(function (r, i) { if (String(r[0]) === from) sh.getRange(i + 2, 3).setValue(to); });
  picNew_();
}

/* ===================== life verses and the search ===================== */
// "Life Verses": one row per person who added one on the Me tab. Like the photos, a change raises 'verseVer' and not the data version.
var VERSE_HEAD = ['Name', 'Verse', 'Where', 'Font style', 'User name', 'For the app'], VERSE_FONT = ['classic', 'simple', 'elegant', 'hand', 'script'];
function verseVer_() { return props_().getProperty('verseVer') || ''; }
function verseNew_() { MEMO_.verses = null; props_().setProperty('verseVer', Utilities.getUuid().slice(0, 8)); }
// { user name: { x: verse, r: where, f: font, n: { user name: when } } }. n: who liked an earlier verse, and when it was changed; they get a notification
function verses_() {
  if (MEMO_.verses) return MEMO_.verses;
  var key = 'verses2_' + verseVer_(), o = cacheGet_(key); if (o) return (MEMO_.verses = o);
  o = {}; var sh = ss_().getSheetByName(T_VERSE), last = sh ? sh.getLastRow() : 0;
  if (last >= 2) sh.getRange(2, 2, last - 1, 5).getValues().forEach(function (r) { if (r[3] && String(r[0]).trim()) o[String(r[3])] = { x: String(r[0]), r: String(r[1]), f: String(r[2]), n: json_(r[4], {}) }; });
  cachePut_(key, o, 21600);
  return (MEMO_.verses = o);
}
// what a phone gets of someone's verse: with the number of likes, and whether this person liked it. Never who did.
function verseOut_(me, user) {
  var v = verses_()[user]; if (!v) return null; var l = likes_()['v:' + user] || [];
  return { x: v.x, r: v.r, f: v.f, nl: l.length, liked: l.indexOf(me.user) >= 0 };
}
var verseSame_ = function (a, b) { var k = function (s) { return String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''); }; return k(a) === k(b); };
// one's own only. req: { x, r, f } or { del: true }. Other words are another verse: the likes start again, and those who liked the one before hear of it.
function meVerse_(me, req) {
  var x = String(req.x == null ? '' : req.x).trim().slice(0, 400), v = { x: x, r: String(req.r == null ? '' : req.r).trim().slice(0, 60), f: VERSE_FONT.indexOf(req.f) >= 0 ? req.f : 'classic' };
  if (!req.del && !x) return { ok: false, error: 'Type the verse first.' };
  var lock = lock_(), later = false; lock.waitLock(25000);
  try {
    var sh = ss_().getSheetByName(T_VERSE); if (!sh && req.del) return { ok: true, verse: null };
    sh = sh || survSheet_(T_VERSE, VERSE_HEAD, [5, 6]);
    var last = sh.getLastRow(), i = -1; if (last >= 2) sh.getRange(2, 5, last - 1, 1).getValues().forEach(function (r, n) { if (String(r[0]) === me.user) i = n; });
    MEMO_.verses = null; var was = i >= 0 ? verses_()[me.user] : null, tell = {}, now = Date.now(), old = !req.del && was && was.n || {};
    Object.keys(old).forEach(function (u) { if (old[u] > now - ACT_DAYS * 864e5) tell[u] = old[u]; });
    if (!was || req.del || !verseSame_(was.x, v.x)) {
      var id = 'v:' + me.user, liked = (likes_()[id] || []).filter(function (u) { return u !== me.user; });
      if (was && !req.del) { liked.forEach(function (u) { tell[u] = now; }); later = liked.length > 0 && pushLater_(liked); }
      if (likes_()[id]) likeDrop_(id);
    }
    if (req.del) { if (i >= 0) sh.deleteRow(i + 2); }
    else {
      if (String(sh.getRange(1, 6).getValue()) !== VERSE_HEAD[5]) { sh.getRange(1, 6).setValue(VERSE_HEAD[5]); sh.hideColumns(6); } // a tab from before the likes
      var rg = sh.getRange(i >= 0 ? i + 2 : Math.max(last, 1) + 1, 1, 1, 6); rg.setNumberFormat('@'); rg.setValues([[me.name, v.x, v.r, v.f, me.user, Object.keys(tell).length ? JSON.stringify(tell) : '']]);
    }
    SpreadsheetApp.flush(); verseNew_();
  } finally { lock.releaseLock(); }
  return { ok: true, verse: req.del ? null : verseOut_(me, me.user), later: later };
}
function verseUser_(from, to) {
  var all = verses_(), sh = ss_().getSheetByName(T_VERSE), kl = ss_().getSheetByName(T_LIKE);
  if (sh && Object.keys(all).some(function (u) { return all[u].n && all[u].n[from]; })) {
    sh.getRange(2, 6, sh.getLastRow() - 1, 1).getValues().forEach(function (r, i) { var n = json_(r[0], {}); if (!n[from]) return; if (to) n[to] = n[from]; delete n[from]; sh.getRange(i + 2, 6).setValue(Object.keys(n).length ? JSON.stringify(n) : ''); }); verseNew_();
  }
  if (likes_()['v:' + from]) { if (!to) likeDrop_('v:' + from); else { kl.getRange(2, 3, kl.getLastRow() - 1, 1).getValues().forEach(function (r, i) { if (String(r[0]) === 'v:' + from) kl.getRange(i + 2, 3).setValue('v:' + to); }); likeNew_(); } }
  if (!all[from]) return; var l = sh.getRange(2, 5, sh.getLastRow() - 1, 1).getValues();
  for (var i = l.length - 1; i >= 0; i--) if (String(l[i][0]) === from) { if (to) sh.getRange(i + 2, 5).setValue(to); else sh.deleteRow(i + 2); }
  verseNew_();
}
// everyone with a log-in, except the children: [[name, 'lead,guitar,pm.song', life verse or 0]]. The verse goes along so that a person's page shows it at once
function people_(b, me) {
  var team = b.all.team || {}, pl = b.pmLists || {}, ids = Object.keys(team);
  return accessRows_().filter(function (a) { return a.name && a.access !== 'student'; }).map(function (a) {
    return [a.name, ids.filter(function (r) { return (team[r] || []).indexOf(a.name) >= 0; }).concat(['speaker', 'song', 'leaders'].filter(function (l) { return (pl[l] || []).indexOf(a.name) >= 0; }).map(function (l) { return 'pm.' + l; })).join(','), verseOut_(me, a.user) || 0];
  });
}
// req: { n: name }. What anyone with a log-in may see of someone: the life verse and the turns still to come. Never: notifications, surveys,
// minutes, and the days they can't make it (those turns are left out, without a word). Users get other people's names only for the month
// they see on the schedule too, and prayer focus goes only to people who plan the meetings.
function person_(me, req) {
  var b = base_(), n = String(req.n || ''), who = accessRows_().filter(function (a) { return a.name === n && a.access !== 'student'; })[0]; if (!who) return { ok: false, gone: true };
  var sc = b.all.sched, outs = b.all.outs || {}, now = new Date(), days = {}, pm = []; now.setHours(0, 0, 0, 0);
  var off = function (k) { return (outs[k] || []).indexOf(n) >= 0; }, keys = Object.keys(sc).filter(function (k) { return dateOf_(k) >= now; });
  var next = keys.map(dateOf_).sort(function (x, y) { return x - y; })[0] || now;
  keys.forEach(function (k) {
    var day = sc[k], dt = dateOf_(k); if (off(k) || !Object.keys(day).some(function (r) { return (day[r] || []).indexOf(n) >= 0; })) return;
    if (me.access !== 'user' || (dt.getFullYear() === next.getFullYear() && dt.getMonth() === next.getMonth())) { days[k] = day; return; }
    days[k] = {}; Object.keys(day).forEach(function (r) { var l = r === 'speaker' ? day[r] : (day[r] || []).filter(function (p) { return p === n; }); if (l.length) days[k][r] = l; });
  });
  var pd = (b.pm || {}).days || {}, plan = canPM_(me);
  Object.keys(pd).forEach(function (k) {
    var d = pd[k], parts = []; if (dateOf_(k) < now || off(k)) return;
    if (d.speaker === n) parts.push('Speaker'); if (d.song === n) parts.push('Song leader'); if ((d.leaders || []).indexOf(n) >= 0) parts.push('Prayer leader');
    if (parts.length) pm.push({ k: k, parts: parts, note: d.note || '', focus: plan ? d.focus || '' : '' });
  });
  return { ok: true, n: n, verse: verseOut_(me, who.user), days: days, pm: pm };
}

/* ===================== Hopefuls: Printing Request ===================== */
// "Printing Requests": one row per request. Everyone sees their own; the group named Technical Team (Admin, Groups) and Super Users see all.
// Files stay in a private Drive folder (PRINT_FOLDER_ID) and go out through 'prnget'. Its own version ('prnVer'), like the photos.
var PRN_HEAD = ['Sent on', 'File', 'Copies', 'Color', 'Paper', 'Needed by', 'Note', 'From', 'Status', 'Message', 'ID', 'For the app'];
var PRN_ST = { sent: 'Sent', printing: 'Printing', ready: 'Ready', done: 'Picked up' }, PRN_PAPER = ['A4', 'A5', 'A3', 'Letter'], PRN_FILES = 6, PRN_DAYS = 60;
function prnVer_() { return props_().getProperty('prnVer') || ''; }
function prnNew_() { MEMO_.prn = null; props_().setProperty('prnVer', Utilities.getUuid().slice(0, 8)); }
function prnAll_() {
  if (MEMO_.prn) return MEMO_.prn;
  var key = 'prn_' + prnVer_(), l = cacheGet_(key); if (l) return (MEMO_.prn = l);
  l = []; var sh = ss_().getSheetByName(T_PRN), last = sh ? sh.getLastRow() : 0;
  if (last >= 2) sh.getRange(2, 1, last - 1, 12).getValues().forEach(function (r) { var x = prnRow_(r); if (x) l.push(x); });
  cachePut_(key, l, 21600);
  return (MEMO_.prn = l);
}
function prnTeam_(b) { var g = groups_(b).filter(function (x) { return !x.ready && /^technical\s+team$/i.test(x.name); })[0]; return g ? g.users : []; }
function prnAny_(me, b) { return me.access === 'super' || prnTeam_(b).indexOf(me.user) >= 0; } // may see and print everyone's
// the same for opening a file: the team is kept by itself, so the whole copy of the data isn't needed
function prnOpen_(me) {
  if (me.access === 'super') return true;
  var key = 'prnt_' + ver_(), t = cacheGet_(key); if (!t) { t = prnTeam_(base_()); cachePut_(key, t, 21600); }
  return t.indexOf(me.user) >= 0;
}
function prnRow_(r) {
  var x = json_(r[11], null); if (!x || !String(r[10])) return null; if (x.st === 'done' && x.dat < Date.now() - PRN_DAYS * 864e5) return null; // long done: only in the sheet
  x.id = String(r[10]); x.t = String(r[1]); x.note = String(r[6]); x.by = String(r[7]); x.msg = String(r[9]); return x;
}
// a change was written: the new list is known already, so nobody has to read the tab again
function prnKeep_(l) { prnNew_(); cachePut_('prn_' + prnVer_(), l, 21600); MEMO_.prn = l; }
// gets: this person is told about new requests (the team; the Super Users while there is no team)
function prnGets_(u, b) { var t = prnTeam_(b); return t.length ? t.indexOf(u.user) >= 0 : u.access === 'super'; }
function prnFor_(me, b) {
  var any = prnAny_(me, b), seen = annSeen_(me.user);
  return { qr: prnQrIs_().v || '', team: any, get: prnGets_(me, b), none: any && !prnTeam_(b).length, list: prnAll_().filter(function (r) { return any || r.byU === me.user; }).map(function (r) {
    var own = r.byU === me.user, id = own && r.rat ? 'pr.' + r.id + '.' + r.rat : 'pn.' + r.id;
    return { id: r.id, t: r.t, c: r.c, p: r.p, z: r.z, need: r.need, note: r.note, by: r.by, own: own, st: r.st, at: r.at, rat: r.rat || 0, dat: r.dat || 0, msg: r.msg, seen: seen.indexOf(id) >= 0, files: r.files.map(function (f) { return { name: f.name, mime: f.mime, n: f.n || 0 }; }) };
  }) };
}
function prnNotes_(u, b) {
  var gets = prnGets_(u, b), cut = Date.now() - 30 * 864e5, out = [];
  prnAll_().forEach(function (r) {
    if (r.byU === u.user) { if (r.rat > cut) out.push({ id: 'pr.' + r.id + '.' + r.rat, at: r.rat, live: r.st === 'ready', text: 'Your printing is ready: ' + r.t + (r.msg ? '. ' + r.msg : '') }); }
    else if (gets && r.at > cut) out.push({ id: 'pn.' + r.id, at: r.at, live: r.st === 'sent', text: 'Printing request from ' + r.by + ': ' + r.t });
  });
  return out;
}
// req: { name, mime, data (base64) }. Not shared with anyone; only the person who sent it can put it in a request.
function prnFile_(me, req) {
  var bytes = Utilities.base64Decode(req.data || ''), mime = str_(req.mime, 120);
  if (!bytes.length) return { ok: false, error: 'That file is empty.' };
  if (bytes.length > FILE_MAX) return { ok: false, error: 'Files can be up to 10 MB.' };
  if (!ANN_MIME.test(mime)) return { ok: false, error: 'Add a PDF, Word, Excel or PowerPoint file, or a photo.' };
  var f = DriveApp.getFolderById(PRINT_FOLDER_ID).createFile(Utilities.newBlob(bytes, mime, str_(req.name, 100).replace(/[\\/:*?"<>|]+/g, '-') || 'File'));
  CacheService.getScriptCache().put('prnup_' + f.getId(), me.user, 21600);
  return { ok: true, fid: f.getId(), name: f.getName() };
}
// files that were sent but not used after all: only one's own
function prnDrop_(me, req) {
  var c = CacheService.getScriptCache();
  (req.fids || []).slice(0, 20).map(String).forEach(function (f) { if (c.get('prnup_' + f) === me.user) { c.remove('prnup_' + f); ssTrash_(f); } });
  return { ok: true };
}
// The payment QR code for personal printing: a picture in the same private folder, never in the app's own files. Property prnQr: { fid, v, mime }.
function prnQrIs_() { return json_(props_().getProperty('prnQr'), {}); }
function prnQr_() {
  var q = prnQrIs_(); if (!q.fid) return { ok: false, error: 'There is no payment QR code yet.' };
  try { return { ok: true, v: q.v, mime: q.mime, data: Utilities.base64Encode(DriveApp.getFileById(q.fid).getBlob().getBytes()) }; } catch (e) { return { ok: false, error: 'The QR code could not be opened.' }; }
}
// req: { mime, data (base64) }. Only a Super User: this is where people send money.
function prnQrSet_(me, req) {
  if (me.access !== 'super') return { ok: false, error: 'Only a Super User can change the payment QR code.' };
  var bytes = Utilities.base64Decode(req.data || ''), mime = String(req.mime);
  if (!bytes.length || bytes.length > 2 * 1024 * 1024 || !/^image\/(png|jpeg)$/.test(mime)) return { ok: false, error: 'Choose a picture of the QR code.' };
  var lock = lock_(); lock.waitLock(25000);
  try {
    var was = prnQrIs_(), f = DriveApp.getFolderById(PRINT_FOLDER_ID).createFile(Utilities.newBlob(bytes, mime, 'Payment QR code.' + (mime === 'image/png' ? 'png' : 'jpg')));
    props_().setProperty('prnQr', JSON.stringify({ fid: f.getId(), v: Utilities.getUuid().slice(0, 8), mime: mime })); if (was.fid) ssTrash_(was.fid);
    var ls = sheet_(T_LOG); ls.insertRowsAfter(1, 1); ls.getRange(2, 1, 1, 3).setValues([[new Date(), me.name, 'Printing Request: ' + (was.fid ? 'changed' : 'added') + ' the payment QR code']]);
    prnNew_();
  } finally { lock.releaseLock(); }
  return { ok: true, prn: prnFor_(me, base_()) };
}
// req: { id, i }. The file itself, for the person who asked and for those who print.
function prnGet_(me, req) {
  var r = prnAll_().filter(function (x) { return x.id === String(req.id); })[0], f = r && (r.byU === me.user || prnOpen_(me)) && r.files[+req.i];
  if (!f) return { ok: false, gone: true, error: 'This file is no longer here.' };
  try { return { ok: true, data: Utilities.base64Encode(DriveApp.getFileById(f.fid).getBlob().getBytes()), mime: f.mime, name: f.name }; } catch (e) { return { ok: false, error: 'The file could not be opened.' }; }
}
// req: { op: 'new', c, p, z, need, note, files } or { op: 'set', id, st, msg }
function prn_(me, req) {
  var b = base_(), any = prnAny_(me, b), lock = lock_(), err = '', tell = false, now2 = null; lock.waitLock(25000); MEMO_.prn = null;
  try {
    var now = Date.now(), sh = ss_().getSheetByName(T_PRN) || (req.op === 'new' ? survSheet_(T_PRN, PRN_HEAD, [11, 12]) : null), last = sh ? sh.getLastRow() : 0;
    if (req.op === 'new') {
      var c = Math.round(+req.c), cc = CacheService.getScriptCache(), fs = (req.files || []).slice(0, PRN_FILES).map(function (f) { return { fid: String(f.fid), name: str_(f.name, 100), mime: str_(f.mime, 120), n: Math.min(Math.max(+f.n || 0, 0), FILE_MAX) }; });
      var rid = /^[\w-]{8,40}$/.test(req.id || '') ? req.id : Utilities.getUuid().slice(0, 12), had = prnAll_().filter(function (r) { return r.id === rid; })[0];
      if (had) return had.byU === me.user ? { ok: true, prn: prnFor_(me, b) } : { ok: false, error: 'Please send it again.' }; // it had arrived; only the answer was lost
      if (!fs.length) err = 'Add a file first.';
      else if (!(c >= 1 && c <= 999)) err = 'Copies: type a number from 1 to 999.';
      else if (fs.some(function (f) { return cc.get('prnup_' + f.fid) !== me.user; })) err = 'A file was not found. Remove it, add it again, then send.';
      if (!err) {
        var nd = /^\d{4}-\d{2}-\d{2}$/.test(req.need || '') ? req.need : '', x = { st: 'sent', at: now, byU: me.user, c: c, p: req.p === 'color' ? 'color' : 'bw', z: PRN_PAPER.indexOf(req.z) >= 0 ? req.z : 'A4', need: nd, files: fs };
        var t = fs[0].name.replace(/\.\w{2,5}$/, '') + (fs.length > 1 ? ' and ' + (fs.length - 1) + ' more' : ''), rg = sh.getRange(Math.max(last, 1) + 1, 1, 1, 12), row; rg.setNumberFormat('@');
        row = [Utilities.formatDate(new Date(now), tz_(), 'd MMM yyyy, h:mm a'), t, String(c), x.p === 'color' ? 'Color' : 'Black and white', x.z, nd ? Utilities.formatDate(dateOf_(nd), tz_(), 'd MMM yyyy') : '', str_(req.note, 200), me.name, PRN_ST.sent, '', rid, JSON.stringify(x)];
        now2 = prnAll_().slice(); rg.setValues([row]); now2.push(prnRow_(row));
        cc.removeAll(fs.map(function (f) { return 'prnup_' + f.fid; })); tell = true;
      }
    } else {
      var i = -1, rows = last >= 2 ? sh.getRange(2, 1, last - 1, 12).getValues() : []; rows.forEach(function (r, n) { if (String(r[10]) === String(req.id)) i = n; });
      var o = i >= 0 ? json_(rows[i][11], null) : null, own = o && o.byU === me.user, st = String(req.st);
      // the person who asked may cancel before the printing starts, and say it was picked up; the rest is for those who print
      var ok = o && (st === 'cancel' ? own && o.st === 'sent' : st === 'done' ? (own || any) && o.st === 'ready' : any && ((st === 'printing' && o.st === 'sent') || (st === 'sent' && o.st === 'printing') || (st === 'ready' && o.st === 'printing')));
      if (!o || (!own && !any)) err = 'This request is no longer here.';
      else if (!ok) err = 'This request has changed. Please look again.';
      else if (st === 'cancel') { sh.deleteRow(i + 2); rows.splice(i, 1); o.files.forEach(function (f) { ssTrash_(f.fid); }); }
      else {
        o.st = st; if (st === 'ready') { o.rat = now; tell = true; } if (st === 'done') o.dat = now;
        var part = [PRN_ST[st], st === 'ready' ? str_(req.msg, 200) : String(rows[i][9]), String(rows[i][10]), JSON.stringify(o)];
        sh.getRange(i + 2, 9, 1, 4).setValues([part]); rows[i] = rows[i].slice(0, 8).concat(part);
      }
      if (!err) now2 = rows.map(prnRow_).filter(Boolean);
    }
    if (!err) { SpreadsheetApp.flush(); prnKeep_(now2); if (tell) props_().setProperty('annPush', '1'); } // the app asks for the notices right after ('ssnotify')
  } finally { lock.releaseLock(); }
  if (err) { MEMO_.prn = null; return { ok: false, error: err, prn: prnFor_(me, b) }; }
  return { ok: true, prn: prnFor_(me, b), later: tell };
}
// a user name changed (to) or was removed
function prnUser_(from, to) {
  var sh = ss_().getSheetByName(T_PRN), last = sh ? sh.getLastRow() : 0, hit = false; if (last < 2) return;
  sh.getRange(2, 12, last - 1, 1).getValues().forEach(function (r, i) { var x = json_(r[0], null); if (!x || x.byU !== from) return; x.byU = to || ''; sh.getRange(i + 2, 12).setValue(JSON.stringify(x)); hit = true; });
  if (hit) prnNew_();
}

/* ===================== Hopefuls: Children's Sunday School ===================== */
// Two classes: Kids (4 to 7) and Juniors (8 to 12). The teachers are the people on the Kids and Juniors lists of the Team tab.
// "Sunday School Children": one row per child, first name only, with the parents who open the class with their own log-in.
// "Sunday School Lessons" and "Sunday School News": one row each. Parents get only their children's class and never the list of
// children. A child of the Juniors can have an own log-in, linked in the class list: a Member gets the Juniors class next to the
// rest of the app, a "Junior student" (Access level) gets only the Juniors class.
// Files stay in a private Drive folder (SS_FOLDER_ID); there are no links, they go out through 'ssget' to people of that class.
var SS_OPEN = true; // true: teachers, parents and Junior students see it; teachers (and Super Users) edit. false: only Super Users see and use it
var SS_NAME = { kids: 'Kids', juniors: 'Juniors' }, SS_DAYS = 183, SS_FILES = 10;
var SSC_HEAD = ['First name', 'Class', 'Parents', 'Own log-in', 'ID', 'For the app'];
var SSL_HEAD = ['Sunday', 'Class', 'Title', 'Bible passage', 'Memory verse', 'Lesson', 'YouTube', 'Activity at home', 'Due', 'By', 'Status', 'Posted on', 'ID', 'For the app'];
// one row per child and activity; seen only by the teachers of the class, that child's parents and the child
var SSW_HEAD = ['Handed in', 'Class', 'Lesson', 'Child', 'Answer', 'Photos', 'Stars', 'Teacher’s note', 'Checked by', 'ID', 'For the app'], SSW_PICS = 5;
// A video clip is too big for one request: the app sends it in pieces, and each piece is a file in the same private folder.
// In the work's list of files: { fid: first piece, more: [the other pieces], size, name, mime }.
var SS_PARTS = 10, SS_CLIP_MAX = 60 * 1024 * 1024;
function ssFids_(f) { return [f.fid].concat(Array.isArray(f.more) ? f.more : []); }
var SSN_HEAD = ['Posted on', 'Class', 'News', 'By', 'ID', 'For the app'];
function ssRows_(name, w) { var sh = ss_().getSheetByName(name); return sh && lastRow_(sh) >= 2 ? vals_(sh, 2, 1, lastRow_(sh) - 1, w) : []; }
function ssCls_(v) { return /^jun/i.test(String(v)) ? 'juniors' : /^kid/i.test(String(v)) ? 'kids' : ''; }
function ssDay_(v) { return v instanceof Date ? key_(v) : ''; }
function sscRow_(r) { var x = json_(r[5], {}); return { id: String(r[4]).trim(), n: String(r[0]).trim(), c: ssCls_(r[1]), par: x.par || [], u: x.u || '' }; }
function sslRow_(r) {
  var x = json_(r[13], {});
  return { id: String(r[12]).trim(), k: ssDay_(r[0]), c: ssCls_(r[1]), title: String(r[2]).trim(), pas: String(r[3]).trim(), verse: String(r[4]).trim(), text: String(r[5]), yt: x.yt || '', act: String(r[7]), due: ssDay_(r[8]),
    by: String(r[9]).trim(), byU: x.byU || '', hand: x.hand || '', rem: x.rem || 0, draft: /^draft/i.test(String(r[10])) || !(r[11] instanceof Date), at: r[11] instanceof Date ? r[11].getTime() : 0, files: x.files || [] };
}
function ssnRow_(r) { var x = json_(r[5], {}); return { id: String(r[4]).trim(), at: r[0] instanceof Date ? r[0].getTime() : 0, c: ssCls_(r[1]), text: String(r[2]), by: String(r[3]).trim(), byU: x.byU || '' }; }
// l: lesson, k: child, at: handed in, cat: checked (0: not yet), paper: the teacher got it in class
function sswRow_(r) {
  var x = json_(r[10], {});
  return { id: String(r[9]).trim(), l: x.l || '', k: x.k || '', c: ssCls_(r[1]), n: String(r[3]).trim(), at: r[0] instanceof Date ? r[0].getTime() : 0, text: String(r[4]), files: x.files || [], stars: +r[6] || 0, note: String(r[7]), by: String(r[8]).trim(), cat: x.cat || 0, paper: !!x.paper };
}
// The classes have a version and a stored copy of their own (like the comments), so a new child, lesson or news item
// doesn't make the script read all the other tabs again.
function ssVer_() { return MEMO_.ssv || (MEMO_.ssv = props_().getProperty('ssVer') || '0'); }
function ssKey_() { return 'ssd_' + STAMP_V + '_' + ver_() + '_' + ssVer_(); }
function ssAll_() {
  if (MEMO_.ss) return MEMO_.ss;
  var key = ssKey_(), o = MEMO_.grid ? null : cacheGet_(key); // the key is taken before the tabs are read
  if (!o) { o = ssMake_(ssRows_(T_SSC, 6), ssRows_(T_SSL, 14), ssRows_(T_SSN, 6), ssRows_(T_SSW, 11)); cachePut_(key, o, 21600); }
  return (MEMO_.ss = o);
}
// one tab changed: rows is what it holds now
function ssFresh_(t, rows) {
  var o = ssAll_(), n = ssMake_(t === 'ssc' ? rows : [], t === 'ssl' ? rows : [], t === 'ssn' ? rows : [], t === 'ssw' ? rows : []), k = { ssc: 'kids', ssl: 'les', ssn: 'news', ssw: 'work' }[t];
  o[k] = n[k]; SpreadsheetApp.flush(); MEMO_.ssv = Utilities.getUuid().slice(0, 8);
  cachePut_(ssKey_(), o, 21600); props_().setProperty('ssVer', MEMO_.ssv);
}
// the last six months go to the phones; older lessons and news stay in the spreadsheet
function ssMake_(kids, les, news, work) {
  var from = Date.now() - SS_DAYS * 864e5;
  return { kids: kids.map(sscRow_).filter(function (c) { return c.id && c.n && c.c; }),
    les: les.map(sslRow_).filter(function (l) { return l.id && l.c && l.k && dateOf_(l.k).getTime() > from; }).sort(function (a, b) { return dateOf_(a.k) - dateOf_(b.k); }),
    work: work.map(sswRow_).filter(function (w) { return w.id && w.l && w.k && w.at > from; }),
    news: news.map(ssnRow_).filter(function (n) { return n.id && n.c && n.at > from; }).sort(function (a, b) { return b.at - a.at; }) };
}
// teach: classes this person teaches; look: classes of their own children (or, for a student, their own class)
function ssRole_(u, b) {
  if (!SS_OPEN && u.access !== 'super') return { teach: [], look: [], mine: [] };
  if (u.access === 'student') return { teach: [], look: ['juniors'], mine: (ssAll_().kids).filter(function (c) { return c.u === u.user && c.c === 'juniors'; }) };
  var team = b.all.team || {}, mine = (ssAll_().kids).filter(function (c) { return c.par.indexOf(u.user) >= 0 || (c.u === u.user && c.c === 'juniors'); }); // own children, or the child itself
  return { teach: TEACH.filter(function (c) { return u.access === 'super' || (team[c] || []).indexOf(u.name) >= 0; }), look: TEACH.filter(function (c) { return mine.some(function (k) { return k.c === c; }); }), mine: mine };
}
function ssNews_(b) {
  var now = Date.now(); // what can still be new: this week's lesson and later ones, and news of two weeks
  return ssAll_().les.filter(function (l) { return !l.draft && l.at > now - MIN_NEW_DAYS * 864e5 && dateOf_(l.k).getTime() > now - 7 * 864e5; }).concat(ssAll_().news.filter(function (n) { return n.at > now - 14 * 864e5; }));
}
function ssNew_(u, b) {
  var look = ssRole_(u, b).look, seen = null; if (!look.length) return [];
  return ssNews_(b).filter(function (x) { if (look.indexOf(x.c) < 0 || x.byU === u.user) return false; seen = seen || annSeen_(u.user); return seen.indexOf(x.id) < 0; });
}
// a reminder of an activity: from 5 PM on the day before it is due, or when a teacher asked for one. The id changes with each reminder.
function ssRemId_(l) {
  var now = Date.now(), due = l.due ? dateOf_(l.due).getTime() : 0, auto = due - 7 * 36e5, on = due && now >= auto && now < due + 864e5;
  if (l.rem > now - 7 * 864e5 && (!on || l.rem > auto)) return 'r' + l.id + '.' + l.rem;
  return on ? 'r' + l.id + '.' + l.due : '';
}
// work waiting for the teachers. The id changes when more is handed in.
function ssChkId_(l) { var at = 0; ssAll_().work.forEach(function (w) { if (w.l === l.id && !w.cat) at = Math.max(at, w.at); }); return at ? 'q' + l.id + '.' + at : ''; }
// for the notices and the Notifications page, next to new lessons and news: stars and notes for one's own child, reminders, and work to check
function ssMore_(u, b) {
  var r = ssRole_(u, b), o = ssAll_(), out = [], own = {}, seen = null, team = b.all.team || {};
  var fresh = function (id) { seen = seen || annSeen_(u.user); return seen.indexOf(id) < 0; };
  r.mine.forEach(function (c) { own[c.id] = c; });
  if (r.mine.length) {
    o.work.forEach(function (w) { if (own[w.k] && w.cat > Date.now() - 14 * 864e5 && fresh('w' + w.cat)) out.push({ kind: 'star', id: 'w' + w.cat, w: w }); });
    o.les.forEach(function (l) {
      var id = !l.draft && l.hand ? ssRemId_(l) : ''; if (!id || !fresh(id)) return;
      var ks = r.mine.filter(function (c) { return c.c === l.c && !ssWork_(l.id, c.id); }); if (ks.length) out.push({ kind: 'rem', id: id, l: l, kids: ks.map(function (c) { return c.n; }) });
    });
  }
  TEACH.forEach(function (c) { // Super Users see everything on the page, but only the teachers get a notice
    if (r.teach.indexOf(c) < 0 || (team[c] || []).indexOf(u.name) < 0) return;
    o.les.forEach(function (l) { var id = l.c === c ? ssChkId_(l) : ''; if (id && fresh(id)) out.push({ kind: 'check', id: id, l: l }); });
  });
  return out;
}
function ssWork_(l, k) { return ssAll_().work.filter(function (w) { return w.l === l && w.k === k; })[0]; }
function ssMoreText_(x) {
  if (x.kind === 'check') return SS_NAME[x.l.c] + ': work to check for ' + x.l.title;
  if (x.kind === 'rem') return 'Reminder: activity for ' + x.l.title + ' (' + x.kids.join(', ') + ')' + (x.l.due ? ', due ' + Utilities.formatDate(dateOf_(x.l.due), tz_(), 'EEE, MMM d') : '');
  var l = ssAll_().les.filter(function (y) { return y.id === x.w.l; })[0], t = l ? ' for ' + l.title : '';
  return x.w.stars ? x.w.n + ' got ' + x.w.stars + (x.w.stars === 1 ? ' star' : ' stars') + t : 'A note from the teacher for ' + x.w.n + t;
}
// asked by the 30-minute timer: once a day, from 5 PM, for activities due tomorrow
function ssRemind_() {
  var pr = props_(), now = new Date(), day = Utilities.formatDate(now, tz_(), 'yyyy-MM-dd'); 
  if (+Utilities.formatDate(now, tz_(), 'H') < 17 || pr.getProperty('ssRemDay') === day) return;
  pr.setProperty('ssRemDay', day);
  var due = ssAll_().les.some(function (l) { var d = l.due && l.hand && !l.draft ? dateOf_(l.due).getTime() - now.getTime() : 0; return d > 0 && d < 864e5; }); if (!due) return;
  pr.setProperty('ssVer', Utilities.getUuid().slice(0, 8)); MEMO_ = {}; // phones load again and show it
  pushNew_({ user: '' });
}
// what this person gets, or false when they have nothing to do with the classes
function ssFor_(me, b) {
  var r = ssRole_(me, b), cls = TEACH.filter(function (c) { return r.teach.indexOf(c) >= 0 || r.look.indexOf(c) >= 0; }); if (!cls.length) return false;
  var isNew = {}, t = {}, team = b.all.team || {}, inCls = function (x) { return cls.indexOf(x.c) >= 0 && (!x.draft || r.teach.indexOf(x.c) >= 0); };
  ssNew_(me, b).forEach(function (x) { isNew[x.id] = 1; });
  var out1 = function (x) { var o = {}; Object.keys(x).forEach(function (k) { if (k !== 'byU') o[k] = x[k]; }); if (isNew[x.id]) o.fresh = true; return o; };
  cls.forEach(function (c) { t[c] = (team[c] || []).filter(String); });
  var out = { cls: cls, teach: r.teach, t: t, mine: r.mine.map(function (c) { return c.u === me.user ? { id: c.id, n: c.n, c: c.c, own: true } : { id: c.id, n: c.n, c: c.c }; }), les: ssAll_().les.filter(inCls).map(out1), news: ssAll_().news.filter(inCls).map(out1) };
  if (!SS_OPEN) out.only = true; // the page says so
  // handed-in work: a teacher gets the class's, a parent or student only their own
  var own = {}, star = {}, more = ssMore_(me, b); r.mine.forEach(function (c) { own[c.id] = 1; }); more.forEach(function (x) { if (x.kind === 'star') star[x.w.id] = 1; });
  out.work = ssAll_().work.filter(function (w) { return own[w.k] || r.teach.indexOf(w.c) >= 0; }).map(function (w) { var o = JSON.parse(JSON.stringify(w)); if (star[w.id]) o.fresh = true; return o; });
  out.rem = more.filter(function (x) { return x.kind === 'rem'; }).map(function (x) { return { id: x.id, l: x.l.id, kids: x.kids }; }); out.chk = more.filter(function (x) { return x.kind === 'check'; }).map(function (x) { return x.id; }); out.hand = true; out.clip = true; // this script can take work, also video clips
  // who teaches on which Sunday, from the Teaching part of the Schedule tab. Parents and students get it for their lessons only.
  var from = Date.now() - SS_DAYS * 864e5, till = Date.now() + 70 * 864e5, sc = b.all.sched || {}, shown = {}; out.les.forEach(function (l) { shown[l.c + l.k] = 1; }); out.sc = {};
  Object.keys(sc).forEach(function (k) { var t0 = dateOf_(k).getTime(); if (t0 < from || t0 > till) return;
    cls.forEach(function (c) { var n = (sc[k][c] || []).filter(String); if (n.length && (shown[c + k] || r.teach.indexOf(c) >= 0)) (out.sc[c] = out.sc[c] || {})[k] = n; }); });
  if (r.teach.length) { // the children, and the people a teacher can choose as parents: names only
    var name = {}, rows = accessRows_(); rows.forEach(function (a) { name[a.user] = a.name; });
    out.kids = ssAll_().kids.filter(function (c) { return r.teach.indexOf(c.c) >= 0; }).map(function (c) { return { id: c.id, n: c.n, c: c.c, p: c.par.map(function (u) { return name[u]; }).filter(Boolean), u: name[c.u] || '' }; });
    var used = {}; ssAll_().kids.forEach(function (c) { if (c.u) used[c.u] = 1; });
    out.people = rows.filter(function (a) { return a.access !== 'student'; }).map(function (a) { return a.name; });
    out.studs = rows.filter(function (a) { return a.access === 'student' && !used[a.user]; }).map(function (a) { return a.name; });
    // Members who can be a child of the Juniors: not a teacher, not a parent of a child in a class
    ssAll_().kids.forEach(function (c) { c.par.forEach(function (u) { used[u] = 1; }); });
    out.mems = rows.filter(function (a) { return a.access === 'user' && !used[a.user] && !TEACH.some(function (c) { return (team[c] || []).indexOf(a.name) >= 0; }); }).map(function (a) { return a.name; });
  }
  return out;
}
function studentMay_(req) {
  if (req.action === 'save') return (req.ops || []).every(function (op) { return op && (op.t === 'annseen' || op.t === 'ssw'); });
  return /^(load|seen|password|notes|pushsub|pushunsub|ssget|ssfile|ssdrop|ssnotify)$/.test(req.action);
}
// a child's log-in: the class and nothing else. No schedules, names, birthdays, photos, announcements or prayer meeting link.
function studentLoad_(me, b) {
  var ch = b.all.church || {}, d = { ok: true, ver: b.ver, me: { name: me.name, access: me.access, tabs: [] }, church: { name: ch.name || '', time: ch.time || '' }, team: {}, sched: {}, pins: {}, outs: {}, outWhy: {}, limits: {}, away: {}, rules: {}, ss: ssFor_(me, b) };
  try { d.vapid = vapid_().pub; } catch (e) { /* no notices without the key */ }
  return d;
}

function ssFolder_() {
  return DriveApp.getFolderById(SS_FOLDER_ID);
}
// req: { name, mime, data (base64) }. A photo or file for a lesson, or a photo of a child's work; not shared with anyone.
function ssFile_(me, req) {
  var role = ssRole_(me, base_()), mime = str_(req.mime, 120);
  if (!role.teach.length && !role.mine.length) return { ok: false, error: 'Only teachers and parents of the class can add files.' };
  var clip = /^video\//.test(mime) && role.mine.length > 0; // (a piece of) a video clip of a child's work
  if (!role.teach.length && !clip && !/^image\//.test(mime)) return { ok: false, error: 'Add a photo.' };
  var bytes = Utilities.base64Decode(req.data || '');
  if (!bytes.length) return { ok: false, error: 'That file is empty.' };
  if (bytes.length > FILE_MAX) return { ok: false, error: 'Files can be up to 10 MB.' };
  if (!clip && !ANN_MIME.test(mime)) return { ok: false, error: 'Add a photo, a PDF, or a Word, Excel or PowerPoint file.' };
  var fo = ssFolder_(), f = fo.createFile(Utilities.newBlob(bytes, req.part ? 'application/octet-stream' : mime, str_(req.name, 100).replace(/[\\/:*?"<>|]+/g, '-') || 'File'));
  var up = {}; up['annup_' + f.getId()] = fo.getId(); up['ssup_' + f.getId()] = me.user; CacheService.getScriptCache().putAll(up, 21600);
  return { ok: true, fid: f.getId(), name: f.getName() };
}
// req: { fids }. Files are sent as soon as they are picked; these were not used after all. Only one's own, and never one a lesson has.
function ssDrop_(me, req) {
  var c = CacheService.getScriptCache(), used = {}; ssAll_().les.concat(ssAll_().work).forEach(function (l) { l.files.forEach(function (f) { ssFids_(f).forEach(function (y) { used[y] = 1; }); }); });
  (req.fids || []).slice(0, 20).map(String).forEach(function (f) { if (!used[f] && c.get('ssup_' + f) === me.user) { c.removeAll(['ssup_' + f, 'annup_' + f]); ssTrash_(f); } });
  return { ok: true };
}
// the notices for a new lesson or news, asked for right after the save so that the save itself is quick
function ssNotify_(me) {
  try { pushTo_(); } catch (e) { console.error('push: ' + e); }
  var pr = props_(); if (!pr.getProperty('annPush')) return { ok: true };
  pr.deleteProperty('annPush'); return { ok: true, pushed: pushNew_(me) };
}
// req: { id: lesson, fid } or { w: handed-in work, fid }. The file itself, for people who can see that lesson or work.
function ssGet_(me, req) {
  var b = base_(), r = ssRole_(me, b), l = ssAll_().les.filter(function (x) { return x.id === String(req.id); })[0];
  var f = l && (r.teach.indexOf(l.c) >= 0 || (!l.draft && r.look.indexOf(l.c) >= 0)) && l.files.filter(function (x) { return x.fid === String(req.fid); })[0];
  if (req.w) { var wk = ssAll_().work.filter(function (x) { return x.id === String(req.w); })[0];
    f = wk && (r.teach.indexOf(wk.c) >= 0 || r.mine.some(function (c) { return c.id === wk.k; })) && wk.files.filter(function (x) { return ssFids_(x).indexOf(String(req.fid)) >= 0; })[0]; if (f) f = { fid: String(req.fid), mime: f.mime, name: f.name }; }
  if (!f) return { ok: false, gone: true, error: 'This file is no longer here.' };
  try { return { ok: true, data: Utilities.base64Encode(DriveApp.getFileById(f.fid).getBlob().getBytes()), mime: f.mime, name: f.name }; } catch (e) { return { ok: false, error: 'The file could not be opened.' }; }
}
function ssTrash_(fid) { try { DriveApp.getFileById(fid).setTrashed(true); } catch (e) { /* already gone */ } }
// one of the class tabs, read once: { sh, rows, last }
function ssTab_(name, head) {
  var w = head.length, sh = ss_().getSheetByName(name), all = sh ? sh.getDataRange().getValues() : [];
  if (!sh || !String((all[0] || [''])[0]).trim()) { sh = survSheet_(name, head, [w - 1, w]); all = [head]; }
  return { sh: sh, last: all.length, rows: all.slice(1).map(function (r) { r = r.slice(0, w); while (r.length < w) r.push(''); return r; }) };
}
// Work. { t:'ssw', put: { l, k, text, files } }: a parent (or the Junior) hands in or changes it, until the teacher has checked it.
// { t:'ssg', put: { l, k, stars, note } }: a teacher checks it; also for work given in class. { t:'ssr', put: { l } }: remind who has not handed in.
function writeWork_(me, op) {
  var x = op.put || {}, role = ssRole_(me, base_()), o = ssAll_(), l = o.les.filter(function (y) { return y.id === String(x.l); })[0], L = 'Children’s Sunday School, ', now = new Date();
  if (!l || l.draft) return null;
  L += SS_NAME[l.c] + ': ';
  if (op.t === 'ssr') {
    if (role.teach.indexOf(l.c) < 0 || !l.hand) return null;
    if (l.rem > now.getTime() - 12 * 36e5) return { log: [] };
    var lt = ssTab_(T_SSL, SSL_HEAD), li = -1; lt.rows.forEach(function (r, n) { if (String(r[12]) === l.id) li = n; }); if (li < 0) return null;
    var lx = json_(lt.rows[li][13], {}); lx.rem = now.getTime(); lt.rows[li][13] = JSON.stringify(lx);
    lt.sh.getRange(li + 2, 14).setValue(lt.rows[li][13]); ssFresh_('ssl', lt.rows);
    return { log: [L + 'sent a reminder for “' + l.title + '”'], push: true };
  }
  var give = op.t === 'ssg', kid = o.kids.filter(function (c) { return c.id === String(x.k); })[0];
  if (give ? role.teach.indexOf(l.c) < 0 : !role.mine.some(function (c) { return c.id === String(x.k) && c.c === l.c; })) return null;
  var tb = ssTab_(T_SSW, SSW_HEAD), id = l.id + '|' + String(x.k), i = -1; tb.rows.forEach(function (r, n) { if (String(r[9]) === id) i = n; });
  var was = i >= 0 ? sswRow_(tb.rows[i]) : null, j = i >= 0 ? json_(tb.rows[i][10], {}) : { l: l.id, k: String(x.k), byU: me.user, files: [] }, out, res;
  if (!kid && !was) return null;
  if (give) {
    var stars = Math.max(0, Math.min(3, Math.round(+x.stars || 0))), note = str_(x.note, 500); if (!stars && !note) return null;
    if (!was) j.paper = true;
    var first = !j.cat; if (first) j.cat = now.getTime();
    out = (was ? tb.rows[i] : [now, SS_NAME[l.c], l.title, kid.n, '', 0, '', '', '', id, '']).slice(); out[6] = stars; out[7] = note; out[8] = me.name; out[10] = JSON.stringify(j);
    res = { log: [L + (first ? 'checked' : 'changed the stars for') + ' work for “' + l.title + '”'], push: first };
  } else {
    if (!l.hand && !was) return null;
    if (was && was.cat) return null; // checked already
    var text = str_(x.text, 2000), fo = null, ok = {}; j.files.forEach(function (f) { ssFids_(f).forEach(function (y) { ok[y] = 1; }); });
    var files = (Array.isArray(x.files) ? x.files : []).slice(0, SSW_PICS).map(function (f) {
      var o = { fid: str_(f.fid, 80), name: str_(f.name, 100), mime: str_(f.mime, 120) };
      if (/^video\//.test(o.mime)) { o.more = (Array.isArray(f.more) ? f.more : []).map(function (y) { return str_(y, 80); }); o.size = Math.max(0, Math.round(+f.size || 0)); }
      return o;
    }).filter(function (f) {
      var mine = function (y) { return ok[y] || (CacheService.getScriptCache().get('ssup_' + y) === me.user && fileIn_(y, (fo = fo || ssFolder_()).getId())); };
      if (/^video\//.test(f.mime)) return f.fid && (l.hand === 'v' || ok[f.fid]) && f.more.length < SS_PARTS && f.size <= SS_CLIP_MAX && ssFids_(f).every(mine);
      return f.fid && /^image\//.test(f.mime) && mine(f.fid); });
    var film = files.filter(function (f) { return /^video\//.test(f.mime); })[0]; if (film) files = [film]; // one clip, nothing next to it
    if (!text && !files.length) return null;
    j.files.forEach(function (f) { if (!files.some(function (y) { return y.fid === f.fid; })) ssFids_(f).forEach(ssTrash_); });
    j.files = files; j.byU = me.user;
    out = [now, SS_NAME[l.c], l.title, kid.n, text, files.length, '', '', '', id, JSON.stringify(j)];
    res = { log: [L + (was ? 'changed' : 'handed in') + ' work for “' + l.title + '”'], push: !was };
  }
  var row = i >= 0 ? i + 2 : tb.last + 1;
  tb.sh.getRange(row, 1, 1, 11).setNumberFormat('@'); tb.sh.getRange(row, 1).setNumberFormat('d mmm yyyy, h:mm am/pm'); tb.sh.getRange(row, 1, 1, 11).setValues([out]);
  tb.rows[row - 2] = out; ssFresh_('ssw', tb.rows); return res;
}
// a lesson or child was deleted: the work and its photos go too
function ssWipe_(key, id) {
  if (!ss_().getSheetByName(T_SSW)) return;
  var tb = ssTab_(T_SSW, SSW_HEAD), hit = false;
  for (var i = tb.rows.length - 1; i >= 0; i--) {
    var j = json_(tb.rows[i][10], {}); if (j[key] !== id) continue;
    (j.files || []).forEach(function (f) { ssFids_(f).forEach(ssTrash_); }); tb.sh.deleteRow(i + 2); tb.rows.splice(i, 1); hit = true;
  }
  if (hit) ssFresh_('ssw', tb.rows);
}
// op: { t:'ssl'|'ssn'|'ssc', put: {...} } or { t, del: id }: a lesson, class news, a child. Only a teacher of that class (or a Super User).
// Returns { log, push }, or null when it is refused.
function writeSS_(me, op) {
  if (/^ss[wgr]$/.test(op.t)) return writeWork_(me, op);
  var team = base_().all.team || {}, can = function (c) { return !!SS_NAME[c] && (me.access === 'super' || (SS_OPEN && me.access !== 'student' && (team[c] || []).indexOf(me.name) >= 0)); };
  if (!can('kids') && !can('juniors')) return null;
  var T = { ssl: [T_SSL, SSL_HEAD, sslRow_, 12], ssn: [T_SSN, SSN_HEAD, ssnRow_, 4], ssc: [T_SSC, SSC_HEAD, sscRow_, 4] }[op.t], w = T[1].length;
  var tb = ssTab_(T[0], T[1]), sh = tb.sh, last = tb.last, rows = tb.rows;
  var x = op.put || {}, key = String(op.del || x.id || ''), i = -1; rows.forEach(function (r, n) { if (key && String(r[T[3]]) === key) i = n; });
  var was = i >= 0 ? T[2](rows[i]) : null, L = 'Children’s Sunday School, ';
  if (was && !can(was.c)) return null;
  if (op.del) {
    if (!was) return { log: [] };
    sh.deleteRow(i + 2); rows.splice(i, 1); ssFresh_(op.t, rows); if (was.files) was.files.forEach(function (f) { ssTrash_(f.fid); });
    if (op.t !== 'ssn') ssWipe_(op.t === 'ssl' ? 'l' : 'k', was.id);
    return { log: [L + SS_NAME[was.c] + ': deleted ' + (op.t === 'ssl' ? 'the lesson “' + was.title + '”' : op.t === 'ssn' ? 'class news' : 'a child from the class list')] };
  }
  var c = String(x.c), now = new Date(), id = key.slice(0, 40), out, res; if (!id || !SS_NAME[c]) return null;
  if (!can(c) && !(op.t === 'ssc' && was)) return null; // a teacher may move a child up to the next class
  if (op.t === 'ssl') {
    var title = str_(x.title, 120), day = /^\d{4}-\d{1,2}-\d{1,2}$/, fo = null, ok = {}; if (!title || !day.test(String(x.k))) return null;
    (was ? was.files : []).forEach(function (f) { ok[f.fid] = 1; });
    var files = (Array.isArray(x.files) ? x.files : []).slice(0, SS_FILES).map(function (f) { return { fid: str_(f.fid, 80), name: str_(f.name, 100), mime: str_(f.mime, 120) }; }).filter(function (f) {
      return f.fid && ANN_MIME.test(f.mime) && (ok[f.fid] || fileIn_(f.fid, (fo = fo || ssFolder_()).getId())); });
    var live = was && !was.draft, draft = !!x.draft && !live, yt = /^[\w-]{11}$/.test(String(x.yt || '')) ? String(x.yt) : '', act = str_(x.act, 1000);
    out = [dateOf_(x.k), SS_NAME[c], title, str_(x.pas, 120), str_(x.verse, 400), str_(x.text, 3000), yt ? 'https://youtu.be/' + yt : '', act, act && day.test(String(x.due)) ? dateOf_(x.due) : '',
      was ? was.by : me.name, draft ? 'Draft' : 'Posted', draft ? '' : live ? new Date(was.at) : now, id, JSON.stringify({ byU: was ? was.byU : me.user, yt: yt, files: files, hand: act && /^[pvw]$/.test(String(x.hand)) ? String(x.hand) : '', rem: was ? was.rem : 0 })];
    res = { log: draft ? [] : [L + SS_NAME[c] + ': ' + (live ? 'changed' : 'posted') + ' the lesson “' + title + '”'], push: !draft && !live };
    if (draft) res.log = [L + SS_NAME[c] + ': saved a draft'];
    if (was) was.files.forEach(function (f) { if (!files.some(function (y) { return y.fid === f.fid; })) ssTrash_(f.fid); });
  } else if (op.t === 'ssn') {
    var text = str_(x.text, 2000); if (!text) return null;
    out = [was ? new Date(was.at) : now, SS_NAME[c], text, was ? was.by : me.name, id, JSON.stringify({ byU: was ? was.byU : me.user })];
    res = { log: [L + SS_NAME[c] + ': ' + (was ? 'changed' : 'posted') + ' class news'], push: !was };
  } else {
    var n = str_(x.n, 40).replace(/\s+/g, ' '), acc = accessRows_(), user = function (nm, st) { var a = acc.filter(function (y) { return y.name === String(nm) && (y.access === 'student') === st; })[0]; return a ? a.user : ''; }; if (!n) return null;
    var ownOf = function (nm) { var a = acc.filter(function (y) { return y.name === String(nm) && (y.access === 'student' || y.access === 'user'); })[0]; return a ? a.user : ''; }; // the child's own log-in: a Junior student or a Member
    var par = (Array.isArray(x.p) ? x.p : []).slice(0, 6).map(function (nm) { return user(nm, false); }).filter(String), own = c === 'juniors' && x.u ? ownOf(x.u) : '';
    par = par.filter(function (u) { return u !== own; });
    if (own && rows.some(function (r, m) { return m !== i && json_(r[5], {}).u === own; })) return null; // one log-in, one child
    out = [n, SS_NAME[c], par.map(function (u) { return acc.filter(function (y) { return y.user === u; })[0].name; }).join(', '), own ? String(x.u) : '', id, JSON.stringify({ par: par, u: own })];
    res = { log: [L + SS_NAME[c] + ': ' + (was ? 'changed the class list' : 'added a child')] };
  }
  var row = i >= 0 ? i + 2 : Math.max(last, 1) + 1;
  sh.getRange(row, 1, 1, w).setNumberFormat('@');
  (op.t === 'ssl' ? [1, 9, 12] : op.t === 'ssn' ? [1] : []).forEach(function (k) { sh.getRange(row, k).setNumberFormat('d mmm yyyy'); });
  sh.getRange(row, 1, 1, w).setValues([out]);
  rows[row - 2] = out; ssFresh_(op.t, rows);
  return res;
}
// a user name changed (to) or was removed (to is empty)
function ssUser_(from, to) {
  [[T_SSC, 6], [T_SSL, 14], [T_SSN, 6], [T_SSW, 11]].forEach(function (t) {
    var sh = ss_().getSheetByName(t[0]); if (!sh || sh.getLastRow() < 2) return;
    sh.getRange(2, t[1], sh.getLastRow() - 1, 1).getValues().forEach(function (r, i) {
      var x = json_(r[0], {}), was = JSON.stringify(x);
      if (x.par) x.par = x.par.map(function (u) { return u === from ? to : u; }).filter(String);
      if (x.u === from) x.u = to; if (x.byU === from) x.byU = to;
      if (JSON.stringify(x) !== was) sh.getRange(i + 2, t[1]).setValue(JSON.stringify(x));
    });
  });
}

/* ===================== Ministries: Tools (songs) ===================== */
// The songs are the Word files in two folders: with chords (type c) and lyrics only (type l, no keys). A song's key is kept in the file's description in Drive
// ("Key: D"); songs that were there from the start get theirs from the list below. The app puts the picked files together.
var SONG_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
var SONG_KEY = /^[A-G](#|b)?m?$/;
var SONG_SEED = {
  'A': "Dakilang Katapatan|Goodness of God (Key of A) (June 29 version)|Goodness of God (Key of A)|How Great Thou Art|I’d Rather Have Jesus|We Will Glorify - Crown Him|Wonderful, Merciful Savior",
  'C': "All the Heavens|Behold Our God (Key of C) (November 17 version)|Behold Our God (Key of C)|Christ Our Hope in Life and Death|Crown Him with Many Crowns|God and God Alone (Key of C) (January 26 version)|God and God Alone (Key of C)|Holy Forever|Holy, Holy, Holy|My Worth is Not in What I Own|Now Unto Him|Oh, How Good it is|Whate’er My God Ordains is Right|When I Look Into Your Holiness|Who is on the Lord’s Side|Yet Not I but Through Christ in Me",
  'D': "A Thousand Hallelujahs|Ang Tanging Alay Ko|At the Cross|Come Behold the Wondrous Mystery|Come Thou Fount of Every Blessing|Count Your Blessings|Fairest Lord Jesus (Key of D) (June 29 version)|Fairest Lord Jesus (Key of D)|Faith is the Victory|Give of Your Best to the Master|Have I Done My Best for Jesus|Have Thine Own Way, Lord|Heart of Worship|Help Us See Christ|Here I Am to Worship (Key of D) (March 30 version)|Here I Am to Worship (Key of D)|I Offer My Life|In Christ Alone|Jesus Name Above All Names - No Other Name|Katapatan Mo, Oh Diyos|Kay Buti-BUTI Mo Panginoon|King of Kings|Living Hope|My Faith Looks Up to Thee|O Church Arise (Key of D)|O Lord My Rock and My Redeemer|Only One Life to Offer|Refiner’s Fire - Lord I Give You My Heart (Medley)|Take My Life and Let it Be|The Love of God|Tunay Kang Matapat|Worthy of Worship",
  'E': "All Hail the Power of Jesus Name|Hark the Herald Angels Sing|I Adore You|Lily of the Valley|Praise to the Lord the Almighty (Key of E) (October 6 version)|Praise to the Lord the Almighty (Key of E)|Take Time to Be Holy|The Wonder of Your Love|Tis So Sweet to Trust|We Give You Glory (Key of E)",
  'F': "All Glory Be to Christ|Jesus is All the World to Me|Search Me, O God|We Give You Glory (Key of F)",
  'G': "Goodness of God (Key of G)|I Am Resolved|I Stand Amazed in the Presence|Leaning on the Everlasting Arms|Magnificent|May the Lord Find Us Faithful|O Come All Ye Faithful|O Worship the King|Potter’s Hand|Redeemed How I Love to Proclaim it|Til We Meet (Benediction)|To God Be the Glory|Two Hands, One Heart|We Preach Christ (Key of G) (November 17 version)|We Preach Christ (Key of G)|Will Jesus Find Us Watching"
};
// the songs: Worship Team admins, Full Access and Super Users
function canSong_(me) { return isFull_(me.access) || me.access === 'wt'; }
// the song files of a Sunday: the whole Worship Team, and every kind of admin
function canTeamSong_(me) {
  if (me.access !== 'user') return true;
  var team = base_().all.team || {};
  return WT.some(function (r) { return (team[r] || []).indexOf(me.name) >= 0; });
}
function songNo_() { return { ok: false, error: 'Only Worship Team admins can use the songs.' }; }
function songType_(req) { return req.type === 'l' ? 'l' : 'c'; }
function songFolder_(type) { return DriveApp.getFolderById(type === 'l' ? LYRICS_FOLDER_ID : SONG_FOLDER_ID); }
function songCache_(type) { return type === 'l' ? 'songsl1' : 'songs1'; }
// what the app keeps in a file's description: the key, the title in the file when it was renamed, and the files that were there before its words were changed
function songNote_(type, k, o, p) { return [type === 'l' ? '' : 'Key: ' + k, o ? 'Title in the file: ' + o : '', p && p.length ? 'Earlier files: ' + p.join(' ') : ''].filter(Boolean).join('\n'); }
// [{ id, n: title, k: key, m: changed (ms), o: title in the file }], kept for six hours; fresh = look in Drive again
function songs_(type, fresh) {
  var list = fresh ? null : cacheGet_(songCache_(type));
  if (list) return list;
  var seed = {}; Object.keys(SONG_SEED).forEach(function (k) { SONG_SEED[k].split('|').forEach(function (n) { seed[n] = k; }); });
  list = [];
  var it = songFolder_(type).getFiles();
  while (it.hasNext()) {
    var f = it.next(), name = f.getName();
    if (!/\.docx$/i.test(name) || f.isTrashed()) continue;
    name = name.replace(/\.docx$/i, '');
    var note = f.getDescription() || '', was = /^Title in the file: (.+)$/m.exec(note), said = type === 'l' ? null : /^Key:[ \t]*(\S*)/m.exec(note), k = type === 'l' ? '' : said ? said[1] : seed[name] || '';
    var s = { id: f.getId(), n: name, k: SONG_KEY.test(k) ? k : '', m: f.getLastUpdated().getTime() };
    if (was && was[1].trim() !== name) s.o = was[1].trim(); // renamed in the app: the title that is written in the Word file
    var old = /^Earlier files: (.+)$/m.exec(note); if (old) s.p = old[1].trim().split(/\s+/);
    list.push(s);
  }
  list.sort(function (a, b) { return a.n.toLowerCase() < b.n.toLowerCase() ? -1 : 1; });
  cachePut_(songCache_(type), list, 21600);
  return list;
}
function songList_(me, req) {
  if (!canSong_(me)) return songNo_();
  var type = songType_(req);
  return { ok: true, type: type, songs: songs_(type, !!req.fresh) };
}
// req: { type, ids }. The Word files, as many as fit in one answer; the app asks again for the rest.
function songFiles_(me, req) {
  if (!canSong_(me)) return songNo_();
  var out = {}, size = 0, known = {};
  songs_(songType_(req)).forEach(function (s) { known[s.id] = s; });
  (req.ids || []).slice(0, 30).some(function (id) {
    id = String(id);
    if (!known[id]) { out[id] = null; return false; } // only files from the songs folders
    try { var b = DriveApp.getFileById(id).getBlob().getBytes(); size += b.length; out[id] = Utilities.base64Encode(b); } catch (e) { out[id] = null; }
    return size > 6 * 1048576;
  });
  return { ok: true, files: out };
}
// req: { type, name, key, data (base64) } adds a song; { id, key } changes the key of one with chords
function songSave_(me, req) {
  if (!canSong_(me)) return songNo_();
  var type = songType_(req), key = type === 'l' ? '' : str_(req.key, 4); if (key && !SONG_KEY.test(key)) return { ok: false, error: 'Choose a key.' };
  var lock = lock_(); lock.waitLock(25000);
  try {
    var list = songs_(type), s;
    if (req.id) {
      if (type === 'l') return { ok: false, error: 'Lyrics have no key.' };
      s = list.filter(function (x) { return x.id === String(req.id); })[0];
      if (!s) return { ok: false, error: 'That song is no longer in the Worship Songs folder.' };
      DriveApp.getFileById(s.id).setDescription(songNote_(type, key, s.o, s.p)); s.k = key; s.m = DriveApp.getFileById(s.id).getLastUpdated().getTime();
    } else {
      var name = str_(req.name, 100).replace(/[\\/:*?"<>|]+/g, '-').replace(/\.docx$/i, ''), bytes = Utilities.base64Decode(req.data || '');
      if (!name) return { ok: false, error: 'Give the song a title.' };
      if (bytes.length > FILE_MAX) return { ok: false, error: 'Files can be up to 10 MB.' };
      if (bytes.length < 100 || bytes[0] !== 80 || bytes[1] !== 75) return { ok: false, error: 'Use a Word file (.docx).' };
      list = songs_(type, true);
      if (list.some(function (x) { return x.n.toLowerCase() === name.toLowerCase(); })) return { ok: false, error: 'There is already a song named ' + name + '. For another version, add ' + (type === 'l' ? 'the date' : 'the key or the date') + ' to the title.' };
      var f = songFolder_(type).createFile(Utilities.newBlob(bytes, SONG_MIME, name + '.docx'));
      if (type === 'c') f.setDescription('Key: ' + key);
      s = { id: f.getId(), n: name, k: key, m: Date.now() }; list.push(s);
      list.sort(function (a, b) { return a.n.toLowerCase() < b.n.toLowerCase() ? -1 : 1; });
      sheet_(T_LOG).insertRowsAfter(1, 1); sheet_(T_LOG).getRange(2, 1, 1, 3).setValues([[new Date(), me.name, 'Added the ' + (type === 'l' ? 'lyrics ' : 'song ') + name]]);
    }
    cachePut_(songCache_(type), list, 21600);
    return { ok: true, song: s };
  } finally { lock.releaseLock(); }
}
// req: { type, id, m (when the song was changed last, as the app knows it), data (base64) }: other words or chords. The new text is a new file with the same
// title and key; the file from before goes to the trash in Drive, where it can be put back for 30 days
function songEdit_(me, req) {
  if (!canSong_(me)) return songNo_();
  var type = songType_(req), bytes = Utilities.base64Decode(req.data || '');
  if (bytes.length > FILE_MAX) return { ok: false, error: 'Files can be up to 10 MB.' };
  if (bytes.length < 100 || bytes[0] !== 80 || bytes[1] !== 75) return { ok: false, error: 'Not saved. Please try again.' };
  var lock = lock_(); lock.waitLock(25000);
  try {
    var list = songs_(type, true), s = list.filter(function (x) { return x.id === String(req.id); })[0]; // only files from the songs folders
    if (!s) return { ok: false, error: 'This song was changed or deleted by someone else. Copy your text, then open the song again.' };
    if (Number(req.m) !== s.m) return { ok: false, now: s, error: 'This song was changed by someone else. Copy your text, then open the song again.' };
    var p = (s.p || []).concat(s.id).slice(-8), old = DriveApp.getFileById(s.id), f;
    try { old.setTrashed(true); } catch (e) { return { ok: false, error: 'Google Drive did not allow this song to be changed. The owner of the file can change it in Drive.' }; }
    try { f = songFolder_(type).createFile(Utilities.newBlob(bytes, SONG_MIME, s.n + '.docx')); f.setDescription(songNote_(type, s.k, '', p)); }
    catch (e) { old.setTrashed(false); if (f) f.setTrashed(true); return { ok: false, error: 'Google Drive could not save the song. Please try again.' }; }
    var now = { id: f.getId(), n: s.n, k: s.k, m: DriveApp.getFileById(f.getId()).getLastUpdated().getTime(), p: p };
    cachePut_(songCache_(type), list.map(function (x) { return x.id === s.id ? now : x; }), 21600);
    sheet_(T_LOG).insertRowsAfter(1, 1); sheet_(T_LOG).getRange(2, 1, 1, 3).setValues([[new Date(), me.name, 'Changed the words of the ' + (type === 'l' ? 'lyrics ' : 'song ') + s.n]]);
    return { ok: true, song: now };
  } finally { lock.releaseLock(); }
}
// req: { type, id, name }: another title. The key is written down too, as the keys of the first songs are found by their title
function songName_(me, req) {
  if (!canSong_(me)) return songNo_();
  var type = songType_(req), name = str_(req.name, 100).replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').replace(/\.docx$/i, '').trim();
  if (!name) return { ok: false, error: 'Give the song a title.' };
  var lock = lock_(); lock.waitLock(25000);
  try {
    var list = songs_(type, true), s = list.filter(function (x) { return x.id === String(req.id); })[0], old; // only files from the songs folders
    if (!s) return { ok: false, error: 'That song is no longer in the folder.' };
    if (list.some(function (x) { return x.id !== s.id && x.n.toLowerCase() === name.toLowerCase(); })) return { ok: false, error: 'There is already a song named ' + name + '. Use another title.' };
    if (s.n === name) return { ok: true, song: s };
    old = s.n; var o = s.o || old; if (o === name) o = '';
    try { var f = DriveApp.getFileById(s.id); f.setDescription(songNote_(type, s.k, o, s.p)); f.setName(name + '.docx'); } catch (e) { return { ok: false, error: 'Google Drive did not allow this song to be renamed. The owner of the file can rename it in Drive.' }; }
    s.n = name; s.m = DriveApp.getFileById(s.id).getLastUpdated().getTime(); if (o) s.o = o; else delete s.o;
    list.sort(function (a, b) { return a.n.toLowerCase() < b.n.toLowerCase() ? -1 : 1; }); cachePut_(songCache_(type), list, 21600);
    sheet_(T_LOG).insertRowsAfter(1, 1); sheet_(T_LOG).getRange(2, 1, 1, 3).setValues([[new Date(), me.name, 'Renamed the ' + (type === 'l' ? 'lyrics ' : 'song ') + old + ' to ' + name]]);
    return { ok: true, song: s };
  } finally { lock.releaseLock(); }
}
// req: { type, id }: a song that is no longer needed goes to the trash in Drive, where it can be put back for 30 days
function songDel_(me, req) {
  if (!canSong_(me)) return songNo_();
  var type = songType_(req), lock = lock_(); lock.waitLock(25000);
  try {
    var id = String(req.id || ''), list = songs_(type), s = list.filter(function (x) { return x.id === id; })[0]; // only files from the songs folders
    if (!s) return { ok: true, gone: true };
    try { DriveApp.getFileById(id).setTrashed(true); } catch (e) { return { ok: false, error: 'Google Drive did not allow this song to be deleted. The owner of the file can delete it in Drive.' }; }
    cachePut_(songCache_(type), list.filter(function (x) { return x.id !== id; }), 21600);
    sheet_(T_LOG).insertRowsAfter(1, 1); sheet_(T_LOG).getRange(2, 1, 1, 3).setValues([[new Date(), me.name, 'Deleted the ' + (type === 'l' ? 'lyrics ' : 'song ') + s.n]]);
    return { ok: true };
  } finally { lock.releaseLock(); }
}

/* ===================== Ministries: Tools, song files of a Sunday ===================== */
// "Team Songs": one row per PDF that was added to a Sunday from Tools. It shows on the Worship Team page of that Sunday, to the Worship Team and
// admins. The files are in the folder Team Songs (inside the app's Drive folder), never shared by link: they go out through 'tsget'.
var TS_HEAD = ['Sunday', 'File', 'Added by', 'Added on', 'Link', 'ID', 'For the app'], TS_MAX = 6;
function songNoOr_(me, fn) { return canTeamSong_(me) ? fn() : tsNo_(); }
function tsNo_() { return { ok: false, error: 'Only the Worship Team and admins can open these files.' }; }
function tsRead_() { var sh = ss_().getSheetByName(T_TSO), last = sh ? sh.getLastRow() : 0; return last < 2 ? [] : sh.getRange(2, 1, last - 1, 7).getValues(); }
function tsRow_(r) {
  var x = json_(r[6], null); if (!x || !x.d || !String(r[5])) return null;
  x.id = String(r[5]); x.t = String(r[1]); x.by = String(r[2]); return x;
}
function tsKeep_(l) { var c = CacheService.getScriptCache(); if (l) cachePut_('tsongs1', l, 21600); else c.remove('tsongs1'); return l; }
function tsAll_() { return cacheGet_('tsongs1') || tsKeep_(tsRead_().map(tsRow_).filter(Boolean)); }
function tsMay_(me, x) { return x.byU === me.user || isFull_(me.access) || me.access === 'wt'; } // take a file away: whoever added it, Worship Team admins, Full Access and Super
function tsFor_(me) {
  var from = Utilities.formatDate(new Date(Date.now() - 370 * 864e5), tz_(), 'yyyy-MM-dd');
  return tsAll_().filter(function (x) { return x.d >= from; }).map(function (x) { return { id: x.id, d: x.d, t: x.t, by: x.by, at: x.at, n: x.n, pg: x.pg, del: tsMay_(me, x) }; });
}
// req: { id (made by the app, so a repeated send adds nothing twice), d: 'yyyy-MM-dd' (a Sunday), name, pg (pages), data (base64) }
function tsAdd_(me, req) {
  if (!canSong_(me)) return songNo_();
  var d = String(req.d), id = String(req.id), bytes = Utilities.base64Decode(req.data || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || dateOf_(d).getDay() !== 0) return { ok: false, error: 'Choose a Sunday.' };
  if (!/^[\w-]{8,40}$/.test(id)) return { ok: false, error: 'Please try again.' };
  if (bytes.length > FILE_MAX) return { ok: false, error: 'Files can be up to 10 MB.' };
  if (bytes.length < 100 || bytes[0] !== 37 || bytes[1] !== 80 || bytes[2] !== 68 || bytes[3] !== 70) return { ok: false, error: 'Only a PDF file can be added.' };
  var lock = lock_(); lock.waitLock(25000);
  try {
    var l = tsRead_().map(tsRow_).filter(Boolean), day = l.filter(function (x) { return x.d === d; });
    if (l.some(function (x) { return x.id === id; })) return { ok: true, files: tsFor_(me) };
    if (day.length >= TS_MAX) return { ok: false, error: 'This Sunday already has ' + TS_MAX + ' files. Delete one first.' };
    var base = str_(req.name, 90).replace(/[\\/:*?"<>|]+/g, '-').replace(/\.pdf$/i, '').trim() || 'Songs', t = base;
    for (var n = 2; day.some(function (x) { return x.t.toLowerCase() === t.toLowerCase(); }); n++) t = base + ' (' + n + ')';
    var sh = survSheet_(T_TSO, TS_HEAD, [6, 7]), f = subfolder_('teamsongs').createFile(Utilities.newBlob(bytes, 'application/pdf', d + ' ' + t + '.pdf')), now = Date.now();
    var x = { d: d, byU: me.user, at: now, fid: f.getId(), n: bytes.length, pg: Math.min(Math.max(Math.round(+req.pg) || 1, 1), 200) }, rg = sh.getRange(Math.max(sh.getLastRow(), 1) + 1, 1, 1, 7); rg.setNumberFormat('@');
    var row = [Utilities.formatDate(dateOf_(d), tz_(), 'd MMM yyyy'), t, me.name, Utilities.formatDate(new Date(now), tz_(), 'd MMM yyyy, h:mm a'), 'https://drive.google.com/file/d/' + x.fid + '/view', id, JSON.stringify(x)];
    rg.setValues([row]); SpreadsheetApp.flush(); l.push(tsRow_(row)); tsKeep_(l); tsLog_(me, 'Added the song file ' + t + ' to ' + row[0]);
    return { ok: true, files: tsFor_(me) };
  } finally { lock.releaseLock(); }
}
function tsLog_(me, what) { var ls = sheet_(T_LOG); ls.insertRowsAfter(1, 1); ls.getRange(2, 1, 1, 3).setValues([[new Date(), me.name, what]]); }
function tsGet_(me, req) {
  if (!canTeamSong_(me)) return tsNo_();
  var x = tsAll_().filter(function (y) { return y.id === String(req.id); })[0]; if (!x) return { ok: false, gone: true, error: 'This file is no longer here.' };
  try { return { ok: true, data: Utilities.base64Encode(DriveApp.getFileById(x.fid).getBlob().getBytes()) }; } catch (e) { return { ok: false, error: 'The file could not be opened. It may have been removed in Drive.' }; }
}
function tsDel_(me, req) {
  if (!canTeamSong_(me)) return tsNo_();
  var lock = lock_(); lock.waitLock(25000);
  try {
    var rows = tsRead_(), i = -1; rows.forEach(function (r, n) { if (String(r[5]) === String(req.id)) i = n; });
    var x = i >= 0 ? tsRow_(rows[i]) : null;
    if (x) {
      if (!tsMay_(me, x)) return { ok: false, error: 'Only ' + x.by + ' or a Worship Team admin can delete this file.' };
      ss_().getSheetByName(T_TSO).deleteRow(i + 2); SpreadsheetApp.flush(); rows.splice(i, 1); ssTrash_(x.fid); tsLog_(me, 'Deleted the song file ' + x.t + ' of ' + tsDay_(x.d));
    }
    tsKeep_(rows.map(tsRow_).filter(Boolean)); return { ok: true, files: tsFor_(me) };
  } finally { lock.releaseLock(); }
}
function tsDay_(d) { return Utilities.formatDate(dateOf_(d), tz_(), 'd MMM yyyy'); }
/* ===================== Discipleship Groups: Study Lessons and the Bible Reading Journal ===================== */
// The lessons are a text file in the private Study Lessons folder (its first line explains the marks). What a person writes or ticks
// is kept here under their own user name and only ever sent back to that person: not to admins, and not when someone views as them.
// Super Users and DGroup Leaders get how much each person has done (dgProg_), never what was written.
var STUDY_FOLDER_ID = '16PdspPsFNVxxc8OmrdK3kygyyZ4HgPjf', T_DGA = 'Study Answers', T_DGB = 'Bible Reading', DG_TICKS = 672, DG_LONG = 5000;
var DGA_HEAD = ['Name', 'Question', 'Answer', 'Updated', 'User'], DGB_HEAD = ['Name', 'Year', 'Readings done', 'Updated', 'User', 'Ticks'];
// -> { v: version, t: the lessons as one text, a: [{ id, b, l }] where the lessons added in the app stand (book and lesson, from 0) }
// Reading the file from Drive takes seconds, so it is kept ready; the 30-minute timer reads it again (dgWarm_).
function dgText_() { return cacheGet_('dgtext2') || dgMake_(); }
function dgFile_(fresh) {
  var c = fresh ? null : cacheGet_('dgfile1'); if (c) return c;
  var it = DriveApp.getFolderById(STUDY_FOLDER_ID).getFiles(), f = null;
  while (it.hasNext()) { var x = it.next(); if (/\.txt$/i.test(x.getName()) && (!f || x.getLastUpdated() > f.getLastUpdated())) f = x; }
  c = { v: f ? f.getId() + f.getLastUpdated().getTime() : '', t: f ? f.getBlob().getDataAsString('UTF-8') : '' };
  cachePut_('dgfile1', c, 21600); return c;
}
function dgWarm_() { dgFile_(true); var lock = lock_(); if (!lock.tryLock(10000)) return; try { dgMake_(); } finally { lock.releaseLock(); } }
function dgMake_() {
  var f = dgFile_(), c = { v: f.v, t: f.v ? f.t : 'BHBC Study Lessons', a: [] }, rows = dgRows_(), h = 7;
  if (!f.v && !rows.length) return { v: '', t: '', a: [] };
  if (rows.length) {
    // the file is never changed: each added lesson goes after the last lesson of its book, and a new book after the last book
    var top = [], books = [], b = null;
    c.t.split(/\r?\n/).forEach(function (x) { var m = x.match(/^# (.+)/); if (m) books.push(b = { n: m[1].trim(), x: [], l: 0 }); else if (b) { b.x.push(x); if (/^## /.test(x)) b.l++; } else top.push(x); });
    rows.forEach(function (r) {
      var k = -1; books.forEach(function (y, i) { if (y.n === r.book) k = i; }); if (k < 0) { k = books.length; books.push({ n: r.book, x: [], l: 0 }); }
      books[k].x.push('## ' + r.name, r.text); c.a.push({ id: r.id, b: k, l: books[k].l++ });
      (r.id + r.book + r.name + r.text).split('').forEach(function (q) { h = (h * 31 + q.charCodeAt(0)) % 2147483647; });
    });
    c.t = top.concat(books.map(function (y) { return '# ' + y.n + '\n' + y.x.join('\n'); })).join('\n'); c.v += '+' + rows.length + '.' + h;
  }
  cachePut_('dgtext2', c, 21600); return c;
}

/* Lessons added in the app by a Super User. Each is a row with the same marks as the file. */
var T_DGL = 'Added Lessons', DGL_HEAD = ['Lesson', 'Book', 'Text', 'Updated', 'Added by', 'ID'];
function dgRows_() {
  var sh = ss_().getSheetByName(T_DGL); if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 6).getValues().map(function (r, i) { return { row: i + 2, name: dgLine_(r[0], 120), book: dgLine_(r[1], 80), text: String(r[2]), id: String(r[5]) }; }).filter(function (r) { return r.id && r.name && r.book && r.text; });
}
function dgLine_(s, n) { return String(s == null ? '' : s).replace(/[\u0000-\u001f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n); }
function dgNo_(me) { return me.access === 'super' ? null : { ok: false, error: 'Only Super Users can add or change lessons.' }; }
// req: { id: '' for a new lesson, book, n: its name, items: [[mark, text, question number]] }. A question keeps its number, and with it people's answers.
function dgAdd_(me, req) {
  var no = dgNo_(me); if (no) return no;
  var n = dgLine_(req.n, 120), book = dgLine_(req.book, 80), items = Array.isArray(req.items) ? req.items : [], id = String(req.id || '');
  if (!n || !book) return { ok: false, error: 'Give the lesson a name and choose its book.' };
  if (items.length > 400) return { ok: false, error: 'This lesson is too long. Please split it into two lessons.' };
  var lock = lock_(); lock.waitLock(25000);
  try {
    var rows = dgRows_(), cur = id ? rows.filter(function (r) { return r.id === id; })[0] : null, kept = {}, used = {}, asked = 0;
    if (id && !cur) return { ok: false, error: 'This lesson is no longer here. Close this page and open it again.' };
    var all = dgMake_(), at = '', same = false, pos = {}, bi = -1, li = -1; all.a.forEach(function (a) { pos[a.b + '/' + a.l] = a.id; });
    all.t.split(/\r?\n/).forEach(function (x) { var m; if ((m = x.match(/^# (.+)/))) { at = m[1].trim(); bi++; li = -1; } else if ((m = x.match(/^## (.+)/))) { li++; if (at === book && m[1].trim().toLowerCase() === n.toLowerCase() && (!id || pos[bi + '/' + li] !== id)) same = true; } });
    if (same) return { ok: false, error: 'This book already has a lesson with that name. Choose another name.' };
    if (cur) cur.text.split('\n').forEach(function (x) { var m = x.match(/^\[(\d+)\] /); if (m) kept[m[1]] = 1; });
    var p = props_(), next = Math.max(+p.getProperty('dgNext') || 0, 100001), out = [];
    items.forEach(function (x) {
      var k = String((x && x[0]) || ''), t = dgLine_(x && x[1], 3000), q = String((x && x[2]) || '');
      if (k === '===') { out.push(k); return; } if (!t) return;
      if (k === 'q') { asked++; if (!kept[q] || used[q]) q = String(next++); used[q] = 1; out.push('[' + q + '] ' + t); }
      else if (/^(#{3,4}|[?>@-])$/.test(k)) out.push(k + ' ' + t);
      else out.push((/^([#?>@-]|\[\d|===)/.test(t) ? '\u200b' : '') + t); // a plain line that looks like a mark
    });
    if (!asked) return { ok: false, error: 'This lesson has no question to answer yet.' };
    var text = out.join('\n'); if (text.length > 45000) return { ok: false, error: 'This lesson is too long. Please split it into two lessons.' };
    p.setProperty('dgNext', String(next)); // a number is never used twice, so an old answer can't show under a new question
    var sh = survSheet_(T_DGL, DGL_HEAD, [6]); if (!id) id = 'L' + next;
    dgPut_(sh, cur ? cur.row : Math.max(sh.getLastRow(), 1) + 1, [[n, book, text, new Date(), me.name, id]], 4);
    tsLog_(me, (cur ? 'Changed' : 'Added') + ' the study lesson ' + n + ' in ' + book); SpreadsheetApp.flush(); var nw = dgMake_();
    return { ok: true, id: id, v: nw.v, text: nw.t, added: nw.a }; // the new lessons come along: the app doesn't have to ask again
  } finally { lock.releaseLock(); }
}
function dgDel_(me, req) {
  var no = dgNo_(me); if (no) return no; var lock = lock_(); lock.waitLock(25000);
  try {
    var nw, r = dgRows_().filter(function (x) { return x.id === String(req.id); })[0];
    if (r) { ss_().getSheetByName(T_DGL).deleteRow(r.row); tsLog_(me, 'Deleted the study lesson ' + r.name + ' in ' + r.book); SpreadsheetApp.flush(); nw = dgMake_(); }
    return nw && nw.t ? { ok: true, v: nw.v, text: nw.t, added: nw.a } : { ok: true };
  } finally { lock.releaseLock(); }
}
// req: { have: the version of the lessons this phone keeps }
function dgGet_(me, req) {
  var out = { ok: true, ro: !!me.ro, ans: {}, bible: {} }, x = { v: '', t: '' };
  try { x = dgText_(); } catch (e) { console.error('study: ' + e); out.noText = true; }
  out.v = x.v; if (x.v && req.have !== x.v) out.text = x.t; if (me.access === 'super') out.added = x.a || [];
  if (me.ro) return out;
  var a = ss_().getSheetByName(T_DGA), b = ss_().getSheetByName(T_DGB);
  dgAll_(a).forEach(function (r) { if (String(r[4]) === me.user && r[2] !== '') out.ans[String(r[1])] = String(r[2]); });
  dgAll_(b).forEach(function (r) { if (String(r[4]) === me.user) out.bible[String(r[1])] = String(r[5]).slice(1); });
  return out;
}
// every row of the tab under its heading, in one trip
function dgAll_(sh) { return sh ? sh.getDataRange().getValues().slice(1) : []; }
// Answers and ticks have their own queue, so they don't wait for the schedules to be saved, nor the other way round
function dgLock_() { try { return LockService.getDocumentLock(); } catch (e) { return null; } }
function canDg_(me) { return me.access === 'super' || (me.tabs || []).indexOf('dgroup') >= 0; }
// -> people: [{ name, q: [numbers of the questions answered], b: [readings done in each month of this year], at: last saved }]
function dgProg_(me) {
  if (!canDg_(me)) return { ok: false, error: 'Only Super Users and DGroup Leaders can see this.' };
  var y = Utilities.formatDate(new Date(), tz_(), 'yyyy'), by = {}, list = [], a = ss_().getSheetByName(T_DGA), b = ss_().getSheetByName(T_DGB);
  accessRows_().forEach(function (r) { if (r.access !== 'student' && !by[r.user]) list.push(by[r.user] = { name: r.name, q: [], b: [], at: 0 }); });
  var when = function (p, d) { if (d instanceof Date && d.getTime() > p.at) p.at = d.getTime(); };
  dgAll_(a).forEach(function (r) { var p = by[String(r[4])]; if (!p) return; when(p, r[3]); if (String(r[2]).trim()) p.q.push(+r[1]); });
  dgAll_(b).forEach(function (r) {
    var p = by[String(r[4])]; if (!p) return; when(p, r[3]); if (String(r[1]) !== y) return;
    for (var m = 0, t = String(r[5]).slice(1); m < 12; m++) p.b.push(t.substr(m * 56, 56).split('1').length - 1);
  });
  return { ok: true, year: y, people: list };
}
// req: { ans: { question: answer }, bible: { year: { place: 0|1 } } }. Only what changed is sent, so two phones of one person don't undo each other.
function dgSave_(me, req) {
  var ans = req.ans || {}, bib = req.bible || {}, ids = Object.keys(ans).filter(function (k) { return /^\d{1,6}$/.test(k); }).slice(0, 400), ys = Object.keys(bib).filter(function (y) { return /^20\d\d$/.test(y); }).slice(0, 5), now = new Date();
  var lock = dgLock_() || lock_(); lock.waitLock(25000);
  // the tab and all its rows, in one trip; a new or empty one gets its heading first
  var tab = function (name, head, hide) { var s = ss_().getSheetByName(name), v = s ? s.getDataRange().getValues() : []; if (!v.length || String(v[0][0]).trim() === '') { s = survSheet_(name, head, hide); v = s.getDataRange().getValues(); } return { sh: s, last: v.length, rows: v.slice(1) }; };
  try {
    if (ids.length) {
      var ta = tab(T_DGA, DGA_HEAD, [5]), sh = ta.sh, last = ta.last, at = {}, add = [];
      ta.rows.forEach(function (r, i) { if (String(r[4]) === me.user) at[String(r[1])] = i + 2; });
      ids.forEach(function (k) {
        var row = [me.name, k, String(ans[k] == null ? '' : ans[k]).slice(0, DG_LONG), now, me.user];
        if (at[k]) sh.getRange(at[k], 1, 1, 5).setValues([row]); else if (row[2]) add.push(row);
      });
      if (add.length) dgPut_(sh, Math.max(last, 1) + 1, add, 4);
    }
    ys.forEach(function (y) {
      var tb = tab(T_DGB, DGB_HEAD, [5, 6]), sb = tb.sh, lb = tb.last, row = 0, t = '';
      tb.rows.forEach(function (r, i) { if (String(r[4]) === me.user && String(r[1]) === y) { row = i + 2; t = String(r[5]).slice(1); } });
      var l = t.split(''); while (l.length < DG_TICKS) l.push('0');
      Object.keys(bib[y] || {}).forEach(function (k) { if (/^\d{1,3}$/.test(k) && +k < DG_TICKS) l[+k] = bib[y][k] ? '1' : '0'; });
      // the t in front keeps the sheet from reading the ticks as a number
      var nr = [[me.name, y, String(l.filter(function (c) { return c === '1'; }).length), now, me.user, 't' + l.join('')]];
      if (row) sb.getRange(row, 1, 1, 6).setValues(nr); else dgPut_(sb, Math.max(lb, 1) + 1, nr, 4); // a row that is there has its formats already
    });
    SpreadsheetApp.flush();
  } finally { lock.releaseLock(); }
  return { ok: true };
}
function dgPut_(sh, row, rows, dateCol) {
  var r = sh.getRange(row, 1, rows.length, rows[0].length); r.setNumberFormat('@'); sh.getRange(row, dateCol, rows.length, 1).setNumberFormat('d mmm yyyy'); r.setValues(rows);
}
// a user name changed (to): the answers and ticks go along. A person was removed: theirs are deleted, so nobody who gets that name later sees them.
function dgUser_(from, to) {
  var lock = dgLock_(); if (lock) lock.waitLock(25000); // rows move: no answer may be saved meanwhile
  try { dgUserDo_(from, to); SpreadsheetApp.flush(); } finally { if (lock) lock.releaseLock(); }
}
function dgUserDo_(from, to) {
  [T_DGA, T_DGB].forEach(function (n) {
    var sh = ss_().getSheetByName(n); if (!sh || sh.getLastRow() < 2) return;
    var l = sh.getRange(2, 5, sh.getLastRow() - 1, 1).getValues();
    for (var i = l.length - 1; i >= 0; i--) if (String(l[i][0]) === from) { if (to) sh.getRange(i + 2, 5).setValue(to); else sh.deleteRow(i + 2); }
  });
}

// a user name changed (to) or was removed
function tsUser_(from, to) {
  var sh = ss_().getSheetByName(T_TSO), hit = false; if (!sh) return;
  tsRead_().forEach(function (r, i) { var x = json_(r[6], null); if (!x || x.byU !== from) return; x.byU = to || ''; sh.getRange(i + 2, 7).setValue(JSON.stringify(x)); hit = true; });
  if (hit) tsKeep_(null);
}
// op: { t:'ann', put: { id, title, msg, to: [group ids], files, draft, at (ms, when scheduled) } } or { t:'ann', del: id }
// Returns { log, push }, or null when this person may not change that announcement.
function writeAnn_(me, op) {
  var sh = annSheet_(), last = sh.getLastRow(), rows = last >= 2 ? sh.getRange(2, 1, last - 1, 9).getValues() : [];
  var at = function (id) { for (var i = 0; i < rows.length; i++) if (String(rows[i][7]) === String(id)) return i; return -1; };
  var x = op.put || {}, i = at(op.del || x.id), was = i >= 0 ? json_(rows[i][8], {}) : null;
  var wasDraft = i >= 0 && /^draft/i.test(String(rows[i][5]));
  if (was && was.byU !== me.user && (me.access !== 'super' || wasDraft)) return null;
  var old = was ? was.files || [] : [];
  if (op.del) {
    if (!was) return { log: [] };
    old.forEach(function (f) { minTrash_(f.fid); }); sh.deleteRow(i + 2); likeDrop_(String(op.del)); pccDrop_(String(op.del));
    return { log: [wasDraft ? 'Announcement: deleted a draft' : 'Announcement: deleted ' + rows[i][1]] };
  }
  var title = str_(x.title, 120), msg = String(x.msg == null ? '' : x.msg).trim().slice(0, 5000), draft = !!x.draft;
  if (!title) throw new Error('Give the announcement a title.');
  var nameOf = {}, to = []; groups_(base_()).forEach(function (g) { nameOf[g.id] = g.name; });
  (Array.isArray(x.to) ? x.to : []).map(String).forEach(function (id) { if (nameOf[id] && to.indexOf(id) < 0) to.push(id); });
  if (!to.length && !draft) throw new Error('Choose who should see it.');
  var files = (Array.isArray(x.files) ? x.files : []).map(function (f) { return { fid: str_(f.fid, 80), name: str_(f.name, 100), mime: str_(f.mime, 120) }; }).filter(function (f) { return f.fid; });
  var np = 0, nd = 0; files = files.filter(function (f) { return /^image\//.test(f.mime) ? ++np <= ANN_PICS : ++nd <= ANN_DOCS; });
  var had = {}, keep = {}; old.forEach(function (f) { had[f.fid] = 1; }); files.forEach(function (f) { keep[f.fid] = 1; });
  files.forEach(function (f) { if (!had[f.fid] && !annFileOk_(f.fid)) throw new Error('A file was not found in the Announcement folder. Add it again.'); });
  old.forEach(function (f) { if (!keep[f.fid]) minTrash_(f.fid); });
  var now = Date.now(), wasAt = i >= 0 && rows[i][0] instanceof Date ? rows[i][0].getTime() : 0, wasLive = i >= 0 && !wasDraft && wasAt <= now;
  if (wasLive) draft = false; // once sent, it stays sent
  var when = wasLive ? wasAt : +x.at > now ? Math.min(+x.at, now + 366 * 864e5) : now, names = {};
  to.forEach(function (id) { names[id] = nameOf[id]; });
  var id = i >= 0 ? String(rows[i][7]) : str_(x.id, 40) || Utilities.getUuid().slice(0, 12), row = i >= 0 ? i + 2 : Math.max(last, 1) + 1;
  sh.getRange(row, 2, 1, 8).setNumberFormat('@'); // typed text stays text, whatever it starts with
  sh.getRange(row, 1).setNumberFormat('d mmm yyyy, h:mm am/pm');
  sh.getRange(row, 1, 1, 9).setValues([[new Date(when), title, msg, to.map(function (g) { return nameOf[g]; }).join(', '), i >= 0 ? rows[i][4] : me.name, draft ? 'Draft' : 'Published',
    files.map(function (f) { return 'https://drive.google.com/file/d/' + f.fid + '/view'; }).join('\n'), id, JSON.stringify({ byU: was ? was.byU : me.user, to: to, names: names, files: files })]]);
  if (draft) return { log: ['Announcement: saved a draft'] };
  var later = when > now;
  return { log: ['Announcement: ' + (wasLive ? 'changed ' : later ? 'scheduled ' : 'posted ') + title + ' (for ' + to.map(function (g) { return nameOf[g]; }).join(', ') + ')'], push: !wasLive && !later };
}
// op: { t:'grp', put: { id, name, users: [user names] } } or { t:'grp', del: id }
function writeGrp_(me, op) {
  var sh = grpSheet_(), last = sh.getLastRow(), rows = last >= 2 ? sh.getRange(2, 1, last - 1, 6).getValues() : [];
  var x = op.put || {}, key = String(op.del || x.id || ''), i = -1; rows.forEach(function (r, n) { if (key && String(r[4]) === key) i = n; });
  if (op.del) { if (i < 0) return []; sh.deleteRow(i + 2); return ['Admin: removed the group ' + rows[i][0]]; }
  var name = str_(x.name, 40).replace(/\s+/g, ' '), low = name.toLowerCase(); if (!name) throw new Error('Give the group a name.');
  if (READY.some(function (g) { return g[1].toLowerCase() === low; }) || rows.some(function (r, n) { return n !== i && String(r[0]).trim().toLowerCase() === low; })) throw new Error('There is already a group named ' + name + '.');
  var pick = (x.users || []).map(normUser_), who = accessRows_().filter(function (a) { return pick.indexOf(a.user) >= 0; });
  if (!who.length) throw new Error('Choose at least one person.');
  var row = i >= 0 ? i + 2 : Math.max(last, 1) + 1;
  sh.getRange(row, 1, 1, 6).setNumberFormat('@'); sh.getRange(row, 4).setNumberFormat('d mmm yyyy');
  sh.getRange(row, 1, 1, 6).setValues([[name, who.map(function (a) { return a.name; }).join(', '), me.name, new Date(), i >= 0 ? key : str_(x.id, 40) || Utilities.getUuid().slice(0, 12), JSON.stringify(who.map(function (a) { return a.user; }))]]);
  return ['Admin: ' + (i >= 0 ? 'changed' : 'added') + ' the group ' + name + ' (' + who.length + (who.length === 1 ? ' person)' : ' people)')];
}
// a user name changed or was removed on the Admin tab: groups and announcements follow
function annUser_(from, to) {
  picUser_(from, to); verseUser_(from, to); prnUser_(from, to); tsUser_(from, to); dgUser_(from, to);
  var ss = ss_(), g = ss.getSheetByName(T_GRP), a = ss.getSheetByName(T_ANN);
  if (g && g.getLastRow() > 1) g.getRange(2, 6, g.getLastRow() - 1, 1).getValues().forEach(function (r, i) {
    var l = json_(r[0], []); if (l.indexOf(from) < 0) return;
    g.getRange(i + 2, 6).setValue(JSON.stringify(l.map(function (u) { return u === from ? to : u; }).filter(String)));
  });
  if (a && a.getLastRow() > 1) a.getRange(2, 9, a.getLastRow() - 1, 1).getValues().forEach(function (r, i) {
    var x = json_(r[0], {}); if (x.byU !== from) return; x.byU = to; a.getRange(i + 2, 9).setValue(JSON.stringify(x));
  });
  [[T_PC, 10], [T_PCC, 6]].forEach(function (t) {
    var s = ss.getSheetByName(t[0]); if (!s || s.getLastRow() < 2) return;
    s.getRange(2, t[1], s.getLastRow() - 1, 1).getValues().forEach(function (r, i) { var x = json_(r[0], {}); if (x.byU !== from) return; x.byU = to; s.getRange(i + 2, t[1]).setValue(JSON.stringify(x)); });
  });
  ssUser_(from, to);
  var k = ss.getSheetByName(T_LIKE);
  if (k && k.getLastRow() > 1) {
    k.getRange(2, 4, k.getLastRow() - 1, 2).getValues().forEach(function (r, i) {
      var t = json_(r[1], {}); if (t[from]) { if (to) t[to] = t[from]; delete t[from]; k.getRange(i + 2, 5).setValue(JSON.stringify(t)); }
      var l = json_(r[0], []); if (l.indexOf(from) < 0) return;
      l = l.map(function (u) { return u === from ? to : u; }).filter(String); k.getRange(i + 2, 2).setValue(l.length); k.getRange(i + 2, 4).setValue(JSON.stringify(l));
    });
    likeNew_();
  }
  var pr = props_(), seen = pr.getProperty('as_' + from);
  if (seen) { if (to) pr.setProperty('as_' + to, seen); pr.deleteProperty('as_' + from); }
}

/* ===================== Phone notifications (Web Push) ===================== */
// The script sends an empty push to each phone that turned notices on. The phone then asks the script
// (action 'notes') what is new and shows it. Pushes are signed with the church's own key (VAPID, ES256),
// made once and kept in the script properties, so no outside account is needed.
var PUSH_SUB = 'https://macgonz.github.io/worship-team-planner/'; // who is sending, as push services ask
var MIN_NEW_DAYS = 30;

// P-256 curve arithmetic with BigInt
var EC_ = (function () {
  var B = function (h) { return BigInt('0x' + h); };
  var P = B('ffffffff00000001000000000000000000000000ffffffffffffffffffffffff');
  var N = B('ffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
  var G = [B('6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'), B('4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5')];
  var Z = BigInt(0), ONE = BigInt(1), TWO = BigInt(2), THREE = BigInt(3), FOUR = BigInt(4), EIGHT = BigInt(8);
  function mod(a, m) { var r = a % m; return r < Z ? r + m : r; }
  function inv(a, m) {
    var lm = ONE, hm = Z, low = mod(a, m), high = m;
    while (low > ONE) { var q = high / low, nm = hm - lm * q, nw = high - low * q; hm = lm; lm = nm; high = low; low = nw; }
    return mod(lm, m);
  }
  // Jacobian coordinates [X, Y, Z]; null is the point at infinity
  function dbl(p) {
    if (!p || p[1] === Z) return null;
    var X = p[0], Y = p[1], Zz = p[2], YY = mod(Y * Y, P), S = mod(FOUR * X * YY, P), ZZ = mod(Zz * Zz, P);
    var M = mod(THREE * (X - ZZ) * (X + ZZ), P), X3 = mod(M * M - TWO * S, P);
    return [X3, mod(M * (S - X3) - EIGHT * YY * YY, P), mod(TWO * Y * Zz, P)];
  }
  function add(p, q) {
    if (!p) return q; if (!q) return p;
    var Z1Z1 = mod(p[2] * p[2], P), Z2Z2 = mod(q[2] * q[2], P);
    var U1 = mod(p[0] * Z2Z2, P), U2 = mod(q[0] * Z1Z1, P), S1 = mod(p[1] * q[2] * Z2Z2, P), S2 = mod(q[1] * p[2] * Z1Z1, P);
    if (U1 === U2) return S1 === S2 ? dbl(p) : null;
    var H = mod(U2 - U1, P), R = mod(S2 - S1, P), HH = mod(H * H, P), HHH = mod(H * HH, P), V = mod(U1 * HH, P);
    var X3 = mod(R * R - HHH - TWO * V, P);
    return [X3, mod(R * (V - X3) - S1 * HHH, P), mod(H * p[2] * q[2], P)];
  }
  function mul(k, pt) {
    var r = null, q = [pt[0], pt[1], ONE];
    while (k > Z) { if (k & ONE) r = add(r, q); q = dbl(q); k >>= ONE; }
    if (!r) return null;
    var zi = inv(r[2], P), zi2 = mod(zi * zi, P);
    return [mod(r[0] * zi2, P), mod(r[1] * zi2 * zi, P)];
  }
  return { P: P, N: N, G: G, mod: mod, inv: inv, mul: mul };
})();
function bytesOf_(x) { return x.map(function (b) { return b & 255; }); }     // Apps Script bytes are -128..127
function sbytes_(a) { return a.map(function (b) { return b > 127 ? b - 256 : b; }); }
function big_(a) { var h = ''; bytesOf_(a).forEach(function (b) { h += (b < 16 ? '0' : '') + b.toString(16); }); return BigInt('0x' + (h || '0')); }
function b32_(n) { var h = n.toString(16); while (h.length < 64) h = '0' + h; var out = []; for (var i = 0; i < 64; i += 2) out.push(parseInt(h.substr(i, 2), 16)); return out; }
function b64u_(a) { return Utilities.base64EncodeWebSafe(sbytes_(a)).replace(/=+$/, ''); }
function hmac_(key, msg) { return bytesOf_(Utilities.computeHmacSha256Signature(sbytes_(msg), sbytes_(key))); }
function sha_(s) { return bytesOf_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)); }

// the church's push key: made once
function vapid_() {
  if (MEMO_.vapid) return MEMO_.vapid;
  var pr = props_(), d = pr.getProperty('vapidD'), pub = pr.getProperty('vapidPub');
  if (!d || !pub) {
    var seed = sha_(Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid() + Date.now());
    var dn = EC_.mod(big_(seed), EC_.N - BigInt(1)) + BigInt(1), Q = EC_.mul(dn, EC_.G);
    d = dn.toString(16); pub = b64u_([4].concat(b32_(Q[0]), b32_(Q[1])));
    pr.setProperty('vapidD', d); pr.setProperty('vapidPub', pub);
  }
  return (MEMO_.vapid = { d: BigInt('0x' + d), pub: pub });
}
// ES256 signature (deterministic k, RFC 6979), as the 64-byte r||s
function es256_(msg, d) {
  var N = EC_.N, h = sha_(msg), e = EC_.mod(big_(h), N), x = b32_(d), hb = b32_(e);
  var V = [], K = [], i; for (i = 0; i < 32; i++) { V.push(1); K.push(0); }
  K = hmac_(K, V.concat([0], x, hb)); V = hmac_(K, V);
  K = hmac_(K, V.concat([1], x, hb)); V = hmac_(K, V);
  for (;;) {
    V = hmac_(K, V); var k = big_(V);
    if (k > BigInt(0) && k < N) {
      var R = EC_.mul(k, EC_.G), r = EC_.mod(R[0], N);
      var s = EC_.mod(EC_.inv(k, N) * (e + r * d), N);
      if (r > BigInt(0) && s > BigInt(0)) return b32_(r).concat(b32_(s));
    }
    K = hmac_(K, V.concat([0])); V = hmac_(K, V);
  }
}
function vapidJwt_(aud) {
  var c = CacheService.getScriptCache(), key = 'vj_' + sha_(aud).slice(0, 8).join('.'), hit = c.get(key);
  if (hit) return hit;
  var enc = function (o) { return Utilities.base64EncodeWebSafe(JSON.stringify(o), Utilities.Charset.UTF_8).replace(/=+$/, ''); };
  var body = enc({ typ: 'JWT', alg: 'ES256' }) + '.' + enc({ aud: aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: PUSH_SUB });
  var jwt = body + '.' + b64u_(es256_(body, vapid_().d));
  c.put(key, jwt, 11 * 3600);
  return jwt;
}

// where each person's phones receive pushes: script property p_<user> = [endpoint, ...]
var PUSH_HOST = /^https:\/\/([a-z0-9-]+\.)*(googleapis\.com|push\.apple\.com|mozilla\.com|mozaws\.net|notify\.windows\.com)\//i;
function subsOf_(user) { try { return JSON.parse(props_().getProperty('p_' + user) || '[]'); } catch (e) { return []; } }
function setSubs_(user, list) { var pr = props_(); if (list.length) pr.setProperty('p_' + user, JSON.stringify(list.slice(-5))); else pr.deleteProperty('p_' + user); }
function pushSub_(me, req) {
  var ep = String(req.endpoint || '');
  if (!PUSH_HOST.test(ep) || ep.length > 1000) return { ok: false, error: 'This browser’s notice service isn’t supported.' };
  // one phone belongs to one person: take it off anyone else who used it before
  accessRows_().forEach(function (a) { if (a.user !== me.user) { var l = subsOf_(a.user); if (l.indexOf(ep) >= 0) setSubs_(a.user, l.filter(function (x) { return x !== ep; })); } });
  var mine = subsOf_(me.user).filter(function (x) { return x !== ep; }); mine.push(ep); setSubs_(me.user, mine);
  props_().setProperty('pn_' + me.user, String(notes_(me).n));
  return { ok: true };
}
function pushUnsub_(me, req) { setSubs_(me.user, subsOf_(me.user).filter(function (x) { return x !== req.endpoint; })); return { ok: true }; }

// minutes a person has seen: script property ms_<user> = [id, ...]
function minSeen_(user) { try { return JSON.parse(props_().getProperty('ms_' + user) || '[]'); } catch (e) { return []; } }
function markMinSeen_(me, ids, b) {
  var have = {}; (b.mins || []).forEach(function (m) { have[m.id] = 1; });
  var seen = minSeen_(me.user).concat((ids || []).map(String)).filter(function (id, i, a) { return have[id] && a.indexOf(id) === i; });
  props_().setProperty('ms_' + me.user, JSON.stringify(seen));
}
function minNew_(u, b, seen) {
  if (!canMinView_(u)) return [];
  var cut = new Date(); cut.setHours(0, 0, 0, 0); cut.setDate(cut.getDate() - MIN_NEW_DAYS);
  return (b.mins || []).filter(function (m) { return m.on && dateOf_(m.on) >= cut && m.by !== u.name && seen.indexOf(m.id) < 0; })
    .sort(function (x, y) { return dateOf_(y.on) - dateOf_(x.on); });
}
// Birthdays and wedding anniversaries of today, from the Calendar tab: everyone but the Junior students gets a notice at 7 AM.
var OCC_HOUR = 7;
function occId_() { return 'oc.' + Utilities.formatDate(new Date(), tz_(), 'yyyy-M-d'); }
function occText_(b) {
  var now = new Date(); if (+Utilities.formatDate(now, tz_(), 'H') < OCC_HOUR) return '';
  var t = Utilities.formatDate(now, tz_(), 'yyyy-M-d').split('-').map(Number), bd = [], wd = [];
  (b.cal || []).forEach(function (e) {
    var m = e.s ? null : /^(.*?)(?:[’']s)?\s*(birthday|wedding anniversary)$/i.exec(e.t), k = String(e.k).split('-').map(Number); if (!m || !m[1].trim() || k[1] !== t[1] || k[2] !== t[2]) return;
    if (e.rep === 'Yearly' ? k[0] > t[0] || (e.until && dateOf_(e.until) < dateOf_(t.join('-'))) : e.rep || k[0] !== t[0]) return;
    (/^b/i.test(m[2]) ? bd : wd).push(m[1].trim());
  });
  var join = function (l) { l.sort(); return l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1]; }, out = [];
  if (bd.length) out.push(bd.length > 1 ? 'Birthdays today: ' + join(bd) : 'Today is ' + bd[0] + '’s birthday');
  if (wd.length) out.push(wd.length > 1 ? 'Wedding anniversaries today: ' + wd.sort().join('; ') : 'Today is ' + wd[0] + '’s wedding anniversary');
  return out.join('. ');
}
// asked by the 30-minute timer: once a day, from 7 AM (not after noon, so an update in the evening wakes nobody)
function occTick_() {
  var pr = props_(), now = new Date(), day = Utilities.formatDate(now, tz_(), 'yyyy-MM-dd'), h = +Utilities.formatDate(now, tz_(), 'H');
  if (h < OCC_HOUR || pr.getProperty('occDay') === day) return;
  pr.setProperty('occDay', day);
  var b = base_(), on = h < 12 && !!occText_(b), id = occId_(), to = [];
  accessRows_().forEach(function (u) {
    if (!subsOf_(u.user).length) return;
    var n = notes_(u, b).n, was = +(pr.getProperty('pn_' + u.user) || 0), go = on && u.access !== 'student' && annSeen_(u.user).indexOf(id) < 0;
    if (go || n < was) pr.setProperty('pn_' + u.user, String(n)); // yesterday's notice no longer counts, so the next new thing is noticed
    if (go) to.push(u.user);
  });
  return pushSend_(to);
}
// what is new for a person. n: what a phone notice may be about; all: with the likes, the number on the app icon
function notes_(u, b) {
  b = b || base_();
  var cls = ssNew_(u, b).map(function (x) { return x.k ? 'New lesson in ' + SS_NAME[x.c] + ': ' + x.title : SS_NAME[x.c] + ' class news: ' + (x.text.length > 90 ? x.text.slice(0, 90).replace(/\s+\S*$/, '') + '…' : x.text); }).concat(ssMore_(u, b).map(ssMoreText_));
  if (u.access === 'student') return { n: cls.length, all: cls.length, text: cls.length ? cls[0] + (cls.length > 1 ? ' (and ' + (cls.length - 1) + ' more)' : '') : '' };
  var seen = annSeen_(u.user), act = actFor_(u, b).filter(function (x) { return !x.seen; }), likes = act.filter(function (x) { return x.k === 'like' && x.w !== 'lv'; }).length;
  var occ = occText_(b), mins = minNew_(u, b, minSeen_(u.user)), anns = annNew_(u, b), pcs = pcNew_(u, b), todo = (surveysFor_(u, b).todo || []).filter(function (s) { return seen.indexOf('s.' + s.id) < 0; });
  var items = anns.map(function (a) { return [a.at, 'New announcement: ' + a.title]; }).concat(pcs.map(function (p) { return [p.at, 'New in Preachers’ Corner: ' + p.title]; }))
    .concat(act.filter(function (x) { return x.k === 'cm'; }).map(function (x) { return [x.at, x.by + ' commented on ' + x.title + ': ' + (x.text.length > 90 ? x.text.slice(0, 90).replace(/\s+\S*$/, '') + '…' : x.text)]; }))
    .concat(act.filter(function (x) { return x.w === 'lv'; }).map(function (x) { return [x.at, x.k === 'lvnew' ? x.by + ' has a new life verse' + (x.title ? ': ' + x.title : '') : x.by + (x.n > 1 ? ' and ' + (x.n - 1) + (x.n === 2 ? ' other' : ' others') : '') + ' liked your life verse']; }))
    .concat(occ && seen.indexOf(occId_()) < 0 ? [[dateOf_(occId_().slice(3)).getTime() + OCC_HOUR * 36e5, occ]] : [])
    .concat(prnNotes_(u, b).filter(function (x) { return x.live && seen.indexOf(x.id) < 0; }).map(function (x) { return [x.at, x.text]; }))
    .sort(function (x, y) { return y[0] - x[0]; }).map(function (x) { return x[1]; })
    .concat(mins.map(function (m) { return 'New minutes: ' + m.title + ' (' + Utilities.formatDate(dateOf_(m.k), tz_(), 'MMM d') + ')'; }))
    .concat(cls).concat(todo.map(function (s) { return 'New survey: ' + s.title + '. Tap to answer.'; }));
  var n = items.length;
  return { n: n, all: n + likes, text: n ? items[0] + (n > 1 ? ' (and ' + (n - 1) + ' more)' : '') : '' };
}
// after a change: anyone whose count went up gets a push. The person who made the change only has their count noted.
function pushNew_(me) {
  var pr = props_(), b = base_(), to = [];
  accessRows_().forEach(function (u) {
    var subs = subsOf_(u.user); if (!subs.length) return;
    var n = notes_(u, b).n, was = +(pr.getProperty('pn_' + u.user) || 0);
    if (n !== was) pr.setProperty('pn_' + u.user, String(n));
    if (n <= was || u.user === me.user) return;
    to.push(u.user);
  });
  return pushSend_(to);
}
function pushSend_(users) {
  var reqs = [], who = [];
  users.forEach(function (user) {
    subsOf_(user).forEach(function (ep) {
      var aud = ep.match(/^https:\/\/[^\/]+/)[0];
      reqs.push({ url: ep, method: 'post', payload: '', muteHttpExceptions: true,
        headers: { Authorization: 'vapid t=' + vapidJwt_(aud) + ', k=' + vapid_().pub, TTL: '86400', Urgency: 'high', Topic: 'bhbc-new' } });
      who.push([user, ep]);
    });
  });
  if (!reqs.length) return 0;
  var res = UrlFetchApp.fetchAll(reqs);
  res.forEach(function (r, i) { var c = r.getResponseCode(); if (c === 404 || c === 410) setSubs_(who[i][0], subsOf_(who[i][0]).filter(function (x) { return x !== who[i][1]; })); });
  return reqs.length;
}
// only the acting person's count, after they answer a survey or see minutes (so a later new thing pushes again)
function noteMine_(me) {
  if (!subsOf_(me.user).length) return;
  props_().setProperty('pn_' + me.user, String(notes_(me).n));
}

/* ===================== calendar ===================== */
// "Calendar": church events typed in the app (or in the sheet). "Calendar Links": iCal links from
// Google Calendar, Apple Calendar, Outlook…, read by the script and shown to everyone.
// Everyone sees the calendar; Full Access and the Super User change it. People with the Calendar section add events (calOwn_).
var CAL_HEAD = ['Date', 'End date', 'Start time', 'End time', 'Event', 'Place', 'Notes', 'Repeats', 'Repeat until', 'Added by', 'ID'];
var LINK_HEAD = ['Name', 'Link', 'Added by', 'ID'];
var CAL_REP = ['Weekly', 'Every 2 weeks', 'Monthly', 'Monthly (same weekday)', 'Yearly'];
var calSheet_ = function () { return survSheet_(T_CAL, CAL_HEAD, [11]); };
var linkSheet_ = function () { return survSheet_(T_CALLINK, LINK_HEAD, [4]); };
function hm_(v) { // a time cell or text ("9:00 AM", "18:30", "9am") as "HH:mm"
  if (v instanceof Date) return Utilities.formatDate(v, tz_(), 'HH:mm');
  var m = String(v || '').trim().toLowerCase().match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?$/); if (!m) return '';
  var h = +m[1], mi = +(m[2] || 0); if (m[3]) { if (h === 12) h = 0; if (m[3].charAt(0) === 'p') h += 12; }
  return h > 23 || mi > 59 ? '' : (h < 10 ? '0' : '') + h + ':' + (mi < 10 ? '0' : '') + mi;
}
function calCols_(sh) {
  var m = heads_(sh);
  return { m: m, date: col_(m, ['date', 'start date']), end: col_(m, ['end date']), s: col_(m, ['start time', 'time']), e: col_(m, ['end time']),
    t: col_(m, ['event', 'title']), p: col_(m, ['place', 'where', 'location']), n: col_(m, ['notes']), rep: col_(m, ['repeats']),
    until: col_(m, ['repeat until']), by: col_(m, ['added by']), id: col_(m, ['id']) };
}
function calRead_() {
  var sh = calSheet_(), c = calCols_(sh), last = lastRow_(sh), out = [];
  if (last >= 2 && c.date) vals_(sh, 2, 1, last - 1, c.m._w).forEach(function (r, i) {
    var g = function (x) { return x ? r[x - 1] : ''; }, d = g(c.date);
    if (!(d instanceof Date) && /^\d{4}-\d{1,2}-\d{1,2}$/.test(String(d))) d = dateOf_(d);
    if (!(d instanceof Date) || !String(g(c.t)).trim()) return;
    var ed = g(c.end), un = g(c.until), rep = String(g(c.rep)).trim();
    out.push({ row: i + 2, id: String(g(c.id)).trim(), k: key_(d), ek: ed instanceof Date && ed > d ? key_(ed) : '', s: hm_(g(c.s)), e: hm_(g(c.e)),
      t: String(g(c.t)).trim(), p: String(g(c.p)).trim(), n: String(g(c.n)).trim(),
      rep: CAL_REP.filter(function (x) { return x.toLowerCase() === rep.toLowerCase(); })[0] || '', until: un instanceof Date ? key_(un) : '', by: String(g(c.by)) });
  });
  return out;
}
function linksRead_() {
  var sh = linkSheet_(), m = heads_(sh), last = lastRow_(sh), out = [];
  var cn = col_(m, ['name']), cl = col_(m, ['link', 'url']), cb = col_(m, ['added by']), ci = col_(m, ['id']);
  if (last >= 2 && cl) vals_(sh, 2, 1, last - 1, m._w).forEach(function (r, i) {
    var url = String(r[cl - 1] || '').trim(); if (!url) return;
    out.push({ row: i + 2, id: String(ci ? r[ci - 1] : '').trim() || 'L' + (i + 2), name: String(cn ? r[cn - 1] : '').trim() || 'Calendar', url: url, by: cb ? String(r[cb - 1]) : '' });
  });
  return out;
}
// webcal:// is the same as https://
function icsUrl_(u) { u = String(u || '').trim(); return /^webcals?:\/\//i.test(u) ? 'https://' + u.replace(/^webcals?:\/\//i, '') : u; }
function linkKey_(url) { return 'ics_' + Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, url, Utilities.Charset.UTF_8)).replace(/[^a-z0-9]/gi, '').slice(0, 30); }
// the events of one link, from ~2 months back to ~13 months ahead; kept for an hour so loading stays fast
function feed_(L, fresh) {
  var url = icsUrl_(L.url), ck = linkKey_(url), cache = CacheService.getScriptCache();
  if (!fresh) { var hit = cache.get(ck); if (hit) { try { return JSON.parse(hit); } catch (e) { /* fetch again */ } } }
  var out;
  try {
    if (!/^https:\/\//i.test(url)) throw new Error('The link must start with https:// or webcal://');
    var res = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true }), code = res.getResponseCode(), txt = res.getContentText();
    if (code !== 200) throw new Error(code === 404 ? 'Link not found (404). Is the calendar still shared?' : code === 401 || code === 403 ? 'This calendar is private. Use its public or secret iCal link.' : 'The calendar server answered ' + code + '.');
    if (txt.indexOf('BEGIN:VCALENDAR') < 0) throw new Error('This link is not an iCal (.ics) calendar.');
    var from = new Date(), to = new Date(); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() - 62); to.setHours(0, 0, 0, 0); to.setDate(to.getDate() + 400);
    var ev = icsParse_(txt, from, to).slice(0, 600);
    out = { ev: ev, at: new Date().toISOString() };
    var js = JSON.stringify(out); while (js.length > 95000 && out.ev.length) { out.ev = out.ev.slice(0, Math.floor(out.ev.length * 0.8)); js = JSON.stringify(out); }
    cache.put(ck, js, 3600);
  } catch (err) {
    out = { ev: [], err: String(err && err.message || err) };
    try { cache.put(ck, JSON.stringify(out), 600); } catch (e) { /* no cache */ }
  }
  return out;
}
function canCal_(me) { return isFull_(me.access) || (me.tabs || []).indexOf('calendar') >= 0; }
// the Calendar section: adds events, and changes or deletes only the ones this person added. Linked calendars and files stay with Full Access.
function calOwn_(me, op) {
  if (op.t !== 'cal' || !canCal_(me)) return false;
  var id = String(op.del || (op.put && op.put.id) || ''), was = id ? calRead_().filter(function (e) { return e.id === id; })[0] : null;
  return was ? nm_(was.by) === nm_(me.name) : !!op.put;
}
function calFor_(me, b) {
  var can = isFull_(me.access), pm = b ? b.pm.days : pmRead_().days, links = b ? b.links : linksRead_();
  // linked calendars come from their own cache, all in one call; the timer below keeps them fresh
  var keys = links.map(function (L) { return linkKey_(icsUrl_(L.url)); }), hits = {};
  if (keys.length) try { hits = CacheService.getScriptCache().getAll(keys); } catch (e) { hits = {}; }
  return {
    can: can, add: canCal_(me), oc: annSeen_(me.user).indexOf(occId_()) >= 0 ? occId_() : '', // today's birthdays and weddings, when this person has read the notice
    events: b ? b.cal : calRead_().map(function (e) { delete e.row; return e; }),
    pm: Object.keys(pm).map(function (k) { return { k: k, note: pm[k].note }; }),
    feeds: links.map(function (L, i) {
      var f = null; try { f = hits[keys[i]] ? JSON.parse(hits[keys[i]]) : null; } catch (e) { f = null; }
      if (!f) f = feed_(L, false);
      var o = { id: L.id, name: L.name, ev: f.ev, err: f.err || '' }; if (can) { o.url = L.url; o.by = L.by; } return o; })
  };
}
// every 30 minutes (a timer made by finishSetup): fetch each linked calendar again, so no one waits for it
function refreshFeeds() {
  var all = linksRead_().map(function (L) { var f = feed_(L, true); return [L.url, f.ev, f.err || '']; });
  // when a linked calendar has changed, phones load again instead of keeping their copy
  var h = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(all), Utilities.Charset.UTF_8));
  var pr = props_();
  if (pr.getProperty('feedHash') !== h) { pr.setProperty('feedHash', h); pr.setProperty('feedVer', String(Date.now())); }
  MEMO_ = {};
  try { annTick_(true); } catch (e) { console.error('announcements: ' + e); }
  try { occTick_(); } catch (e) { console.error('birthdays: ' + e); }
  try { dgWarm_(); } catch (e) { console.error('study: ' + e); }
  try { ssRemind_(); } catch (e) { console.error('reminders: ' + e); }
  try { base_(true); } catch (e) { console.error('warm: ' + e); } // a fresh copy of the data for the next half hour
}

/* ---------- reading iCal (.ics) ---------- */
function icsText_(s) { return String(s || '').replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1').trim(); }
// "20270103", "20270103T090000", "20270103T020000Z" (+ TZID) → { d: Date in the script's time zone, allDay }
function icsDate_(v, params) {
  var m = String(v || '').trim().match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/); if (!m) return null;
  if (!m[4]) return { d: new Date(+m[1], +m[2] - 1, +m[3]), allDay: true };
  var y = +m[1], mo = +m[2] - 1, da = +m[3], h = +m[4], mi = +m[5], tzid = (params.match(/TZID=([^;:]+)/i) || [])[1];
  tzid = tzid ? tzid.replace(/^"|"$/g, '') : '';
  if (m[7] || (tzid && tzid.indexOf('/') > 0 && tzid !== tz_())) {
    var guess = Date.UTC(y, mo, da, h, mi), off = 0;
    if (!m[7]) { try { var z = Utilities.formatDate(new Date(guess), tzid, 'Z'); off = (z.charAt(0) === '-' ? -1 : 1) * (+z.slice(1, 3) * 60 + +z.slice(3, 5)) * 60000; } catch (e) { off = null; } }
    if (off !== null) { var p = Utilities.formatDate(new Date(guess - off), tz_(), 'yyyy-M-d-H-m').split('-').map(Number); return { d: new Date(p[0], p[1] - 1, p[2], p[3], p[4]), allDay: false }; }
  }
  return { d: new Date(y, mo, da, h, mi), allDay: false }; // wall-clock time
}
function icsParse_(txt, from, to) {
  var lines = String(txt).replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n'), evs = [], cur = null, depth = 0;
  lines.forEach(function (ln) {
    if (/^BEGIN:VEVENT/i.test(ln)) { cur = { ex: [] }; depth = 0; return; }
    if (!cur) return;
    if (/^BEGIN:/i.test(ln)) { depth++; return; } // e.g. VALARM
    if (/^END:VEVENT/i.test(ln)) { evs.push(cur); cur = null; return; }
    if (/^END:/i.test(ln)) { depth--; return; }
    if (depth) return;
    var i = ln.indexOf(':'); if (i < 0) return;
    var head = ln.slice(0, i), val = ln.slice(i + 1), name = head.split(';')[0].toUpperCase(), params = head.slice(name.length);
    if (name === 'EXDATE') val.split(',').forEach(function (x) { var d = icsDate_(x, params); if (d) cur.ex.push(key_(d.d)); });
    else cur[name] = { v: val, p: params };
  });
  var over = {}, out = [];
  evs.forEach(function (e) { if (e['RECURRENCE-ID'] && e.UID) { var r = icsDate_(e['RECURRENCE-ID'].v, e['RECURRENCE-ID'].p); if (r) over[e.UID.v + '|' + key_(r.d)] = 1; } });
  var hhmm = function (d) { return Utilities.formatDate(d, tz_(), 'HH:mm'); };
  evs.forEach(function (e) {
    if (!e.DTSTART || (e.STATUS && /CANCEL/i.test(e.STATUS.v))) return;
    var st = icsDate_(e.DTSTART.v, e.DTSTART.p); if (!st) return;
    var en = e.DTEND ? icsDate_(e.DTEND.v, e.DTEND.p) : null, dur;
    if (en) dur = en.d - st.d;
    else if (e.DURATION) { var dm = e.DURATION.v.match(/P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/) || []; dur = ((+dm[1] || 0) * 7 * 1440 + (+dm[2] || 0) * 1440 + (+dm[3] || 0) * 60 + (+dm[4] || 0)) * 60000; }
    else dur = st.allDay ? 86400000 : 0;
    var starts = e.RRULE && !e['RECURRENCE-ID'] ? rrule_(e.RRULE.v, st.d, from, to) : [st.d];
    var uid = e.UID ? e.UID.v : '';
    starts.forEach(function (s) {
      var k = key_(s);
      if (s < from && new Date(s.getTime() + dur) < from) return; if (s > to) return;
      if (e.ex.indexOf(k) >= 0 || (e.RRULE && !e['RECURRENCE-ID'] && over[uid + '|' + k])) return;
      var end = new Date(s.getTime() + dur), ek = '';
      if (st.allDay) { var last = new Date(end); last.setDate(last.getDate() - 1); if (last > s) ek = key_(last); }
      else if (key_(end) !== k && end - s > 0) { var le = new Date(end.getTime() - 1); if (key_(le) !== k) ek = key_(le); }
      out.push({ t: icsText_(e.SUMMARY && e.SUMMARY.v) || '(No title)', k: k, ek: ek, s: st.allDay ? '' : hhmm(s), e: st.allDay || !dur ? '' : hhmm(end),
        p: icsText_(e.LOCATION && e.LOCATION.v).slice(0, 200), n: icsText_(e.DESCRIPTION && e.DESCRIPTION.v).slice(0, 400), uid: uid });
    });
  });
  return out.sort(function (a, b) { return dateOf_(a.k) - dateOf_(b.k) || (a.s < b.s ? -1 : a.s > b.s ? 1 : 0); });
}
// the start dates of a repeating event (RRULE), between from and to
var WD = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
function rrule_(rule, start, from, to) {
  var R = {}; String(rule).split(';').forEach(function (p) { var kv = p.split('='); R[String(kv[0]).toUpperCase()] = kv[1] || ''; });
  var freq = R.FREQ, iv = Math.max(1, +R.INTERVAL || 1), count = +R.COUNT || 0, until = R.UNTIL ? icsDate_(R.UNTIL, '') : null;
  var stop = until ? until.d : null; if (until && until.allDay) { stop = new Date(until.d); stop.setHours(23, 59, 59); }
  var byday = R.BYDAY ? R.BYDAY.split(',').map(function (x) { var m = x.match(/^([+-]?\d+)?([A-Z]{2})$/); return m ? { n: +(m[1] || 0), w: WD[m[2]] } : null; }).filter(Boolean) : [];
  var bymd = R.BYMONTHDAY ? R.BYMONTHDAY.split(',').map(Number) : [], bymo = R.BYMONTH ? R.BYMONTH.split(',').map(function (x) { return +x - 1; }) : [];
  var h = start.getHours(), mi = start.getMinutes(), out = [], n = 0, guard = 0;
  var at = function (y, m, d) { var x = new Date(y, m, d, h, mi); return x.getMonth() === ((m % 12) + 12) % 12 ? x : null; };
  var inMonth = function (y, m) { // the days a monthly/yearly rule picks in one month
    var days = [], dim = new Date(y, m + 1, 0).getDate();
    if (bymd.length) bymd.forEach(function (d) { var dd = d > 0 ? d : dim + d + 1; if (dd >= 1 && dd <= dim) days.push(dd); });
    else if (byday.length) byday.forEach(function (b) {
      var all = []; for (var d = 1; d <= dim; d++) if (new Date(y, m, d).getDay() === b.w) all.push(d);
      if (!b.n) days = days.concat(all); else { var pick = b.n > 0 ? all[b.n - 1] : all[all.length + b.n]; if (pick) days.push(pick); }
    });
    else days.push(start.getDate());
    return days.sort(function (a, b) { return a - b; }).map(function (d) { return at(y, m, d); }).filter(Boolean);
  };
  var emit = function (cands) {
    for (var i = 0; i < cands.length; i++) {
      var c = cands[i]; if (c < start) continue;
      if ((stop && c > stop) || (count && n >= count) || c > to) return false;
      n++; if (c >= from || c.getTime() + 86400000 * 40 >= from.getTime()) out.push(c);
    }
    return true;
  };
  if (freq === 'DAILY') { for (var d = new Date(start); guard++ < 20000; d.setDate(d.getDate() + iv)) if (!emit([new Date(d)])) break; }
  else if (freq === 'WEEKLY') {
    var ws = new Date(start.getFullYear(), start.getMonth(), start.getDate() - ((start.getDay() + 6) % 7), h, mi); // Monday of the first week
    var wds = byday.length ? byday.map(function (b) { return (b.w + 6) % 7; }).sort() : [(start.getDay() + 6) % 7];
    for (; guard++ < 5000; ws.setDate(ws.getDate() + 7 * iv)) if (!emit(wds.map(function (o) { return new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() + o, h, mi); }))) break;
  } else if (freq === 'MONTHLY') {
    for (var k = 0; guard++ < 2000; k += iv) { var y = start.getFullYear(), m = start.getMonth() + k; if (!emit(inMonth(new Date(y, m, 1).getFullYear(), new Date(y, m, 1).getMonth()))) break; }
  } else if (freq === 'YEARLY') {
    for (var yy = start.getFullYear(); guard++ < 200; yy += iv) {
      var ms = bymo.length ? bymo : [start.getMonth()], c = [];
      ms.forEach(function (mm) { c = c.concat(bymd.length || byday.length ? inMonth(yy, mm) : [at(yy, mm, start.getDate())].filter(Boolean)); });
      if (!emit(c.sort(function (a, b) { return a - b; }))) break;
    }
  } else return [start];
  return out;
}

/* ---------- changing the calendar ---------- */
// op: { t:'cal', put: {id,k,ek,s,e,t,p,n,rep,until} } | { t:'cal', del: id }
//     { t:'callink', put: {id,name,url} } | { t:'callink', del: id } | { t:'callink', refresh: true }
//     { t:'calimport', ics: text }  → adds the file's events for the next 12 months, or through the end of next year if that is later (not ones already there)
function writeCal_(me, op, info) {
  var sh = calSheet_(), c = calCols_(sh), list = calRead_(), find = function (id) { return list.filter(function (e) { return e.id === id; })[0]; };
  var rowOf = function (e, was) {
    var row = was ? sh.getRange(was.row, 1, 1, sh.getLastColumn()).getValues()[0] : Array(Math.max(sh.getLastColumn(), CAL_HEAD.length)).fill('');
    var set = function (col, v) { if (col) row[col - 1] = v; }, isK = function (k) { return /^\d{4}-\d{1,2}-\d{1,2}$/.test(String(k || '')); };
    set(c.date, dateOf_(e.k)); set(c.end, isK(e.ek) && e.ek !== e.k ? dateOf_(e.ek) : ''); set(c.s, hm_(e.s) ? fmtHm_(hm_(e.s)) : ''); set(c.e, hm_(e.e) ? fmtHm_(hm_(e.e)) : '');
    set(c.t, String(e.t || '').trim().slice(0, 150)); set(c.p, String(e.p || '').trim().slice(0, 200)); set(c.n, String(e.n || '').trim().slice(0, 1000));
    set(c.rep, CAL_REP.indexOf(e.rep) >= 0 ? e.rep : ''); set(c.until, CAL_REP.indexOf(e.rep) >= 0 && isK(e.until) ? dateOf_(e.until) : '');
    if (!was) set(c.by, me.name); set(c.id, String(e.id || Utilities.getUuid()).slice(0, 60));
    return row;
  };
  var fmtCells = function (r, n) { [c.date, c.end, c.until].forEach(function (x) { if (x) sh.getRange(r, x, n, 1).setNumberFormat('ddd mmm d, yyyy'); }); };
  if (op.t === 'cal' && op.del) { var d = find(op.del); if (!d) return []; sh.deleteRow(d.row); return ['Calendar: removed ' + d.t + ' (' + Utilities.formatDate(dateOf_(d.k), tz_(), 'MMM d') + ')']; }
  if (op.t === 'cal' && op.put) {
    var e = op.put; if (!/^\d{4}-\d{1,2}-\d{1,2}$/.test(String(e.k || '')) || !String(e.t || '').trim()) return [];
    var was = e.id ? find(e.id) : null, r = was ? was.row : sh.getLastRow() + 1, row = rowOf(e, was);
    sh.getRange(r, 1, 1, row.length).setValues([row]); fmtCells(r, 1);
    return ['Calendar: ' + (was ? 'changed ' : 'added ') + String(e.t).trim() + ' (' + Utilities.formatDate(dateOf_(e.k), tz_(), 'MMM d') + ')'];
  }
  if (op.t === 'calimport') {
    var from = new Date(); from.setHours(0, 0, 0, 0); var to = new Date(from); to.setFullYear(to.getFullYear() + 1);
    var yearEnd = new Date(from.getFullYear() + 1, 11, 31); if (yearEnd > to) to = yearEnd; // a whole next-year plan fits
    var have = {}; list.forEach(function (x) { have[x.t.toLowerCase() + '|' + x.k + '|' + x.s] = 1; });
    var add = [], skip = 0;
    icsParse_(String(op.ics || ''), from, to).forEach(function (x) {
      var kk = x.t.toLowerCase() + '|' + x.k + '|' + x.s; if (have[kk]) { skip++; return; } have[kk] = 1;
      if (add.length < 400) add.push(rowOf({ k: x.k, ek: x.ek, s: x.s, e: x.e, t: x.t, p: x.p, n: x.n }, null)); else skip++;
    });
    info.added = add.length; info.skipped = skip;
    if (!add.length) return [];
    var at = sh.getLastRow() + 1; sh.getRange(at, 1, add.length, add[0].length).setValues(add); fmtCells(at, add.length);
    return ['Calendar: imported ' + add.length + ' event' + (add.length === 1 ? '' : 's') + ' from a file'];
  }
  if (op.t === 'callink') {
    var ls = linkSheet_(), lm = heads_(ls), L = linksRead_(), lf = function (id) { return L.filter(function (x) { return x.id === id; })[0]; };
    if (op.refresh) { var cache = CacheService.getScriptCache(); L.forEach(function (x) { cache.remove(linkKey_(icsUrl_(x.url))); }); return ['Calendar: refreshed the linked calendars']; }
    if (op.del) { var x = lf(op.del); if (!x) return []; ls.deleteRow(x.row); return ['Calendar: removed the link ' + x.name]; }
    if (op.put) {
      var p = op.put, url = String(p.url || '').trim(); if (!/^(https|webcals?):\/\//i.test(url)) return [];
      var w = lf(p.id), rw = w ? w.row : ls.getLastRow() + 1, vals = ls.getRange(rw, 1, 1, Math.max(ls.getLastColumn(), LINK_HEAD.length)).getValues()[0];
      var put = function (names, v) { var cc = col_(lm, names); if (cc) vals[cc - 1] = v; };
      put(['name'], String(p.name || '').trim().slice(0, 80) || 'Calendar'); put(['link', 'url'], url); put(['id'], String(p.id || Utilities.getUuid()).slice(0, 60));
      if (!w) put(['added by'], me.name);
      ls.getRange(rw, 1, 1, vals.length).setValues([vals]);
      var f = feed_({ url: url }, true); info.feed = { n: f.ev.length, err: f.err || '' };
      return ['Calendar: ' + (w ? 'changed' : 'linked') + ' ' + (String(p.name || '').trim() || 'a calendar')];
    }
  }
  return [];
}
// Run this once from the editor (select it, then ▶ Run) so Google asks you to allow reading calendar links.
function allowCalendarLinks() { finishSetup(); }
// Run once from the Apps Script editor after pasting a new Code.gs: allows calendar links and adds the timers.
function finishSetup() {
  UrlFetchApp.fetch('https://calendar.google.com', { muteHttpExceptions: true });
  ensureTriggers_();
  say_('Done. Calendar links are allowed, and the timers that keep the app fast are on.');
}
// the timers the app needs; adds any that are missing and leaves the rest alone
function ensureTriggers_() {
  var ss = ss_(), have = {};
  ScriptApp.getProjectTriggers().forEach(function (t) { have[t.getHandlerFunction()] = true; });
  if (!have.onSheetEdit) ScriptApp.newTrigger('onSheetEdit').forSpreadsheet(ss).onEdit().create();
  if (!have.onSheetChange) ScriptApp.newTrigger('onSheetChange').forSpreadsheet(ss).onChange().create();
  if (!have.dailyBackup) ScriptApp.newTrigger('dailyBackup').timeBased().everyDays(1).atHour(2).create();
  if (!have.refreshFeeds) ScriptApp.newTrigger('refreshFeeds').timeBased().everyMinutes(30).create();
}
// rows or tabs added, removed or moved in the sheet are not "edits": they also tell the app something changed
function onSheetChange(e) {
  try { if (!e || e.changeType !== 'EDIT') bump_(); } catch (err) { /* never block a change */ }
}
function fmtHm_(hm) { var p = hm.split(':').map(Number), h = p[0] % 12 || 12; return h + ':' + (p[1] < 10 ? '0' : '') + p[1] + (p[0] < 12 ? ' AM' : ' PM'); }

/* ===================== one-time setup ===================== */

function onOpen() {
  try { SpreadsheetApp.getUi().createMenu('BHBCapp')
    .addItem('Set up the sheet (first time)', 'setupSheet')
    .addItem('Back up now', 'dailyBackup')
    .addToUi(); } catch (e) { /* not opened from the sheet */ }
}

function sheet_(name) {
  var memo = MEMO_.sheets = MEMO_.sheets || {};
  if (memo[name]) return memo[name];
  var sh = memo[name] = ss_().getSheetByName(name);
  if (!sh) throw new Error('The "' + name + '" tab is missing. Run BHBCapp > Set up the sheet.');
  return sh;
}

function setupSheet() {
  var ss = ss_();
  if (ss.getSheetByName(T_ACCESS) && ss.getSheetByName(T_SCHED)) {
    say_('The sheet is already set up. Nothing was changed.');
    return;
  }
  ss.setSpreadsheetTimeZone('Asia/Bangkok');
  var oldTeam = ss.getSheetByName('Team'), oldData = ss.getSheetByName('Data');
  if (oldTeam) oldTeam.setName('Old Team');
  if (oldData) oldData.setName('Old Data');

  // read the old tabs
  var team = {}, order = [];
  ROLES.forEach(function (r) { team[r.id] = []; });
  if (oldTeam) {
    var v = oldTeam.getDataRange().getValues(), head = v[0].map(function (h) { return String(h).trim().toLowerCase().replace(/s$/, ''); });
    var map = { 'worship leader': 'lead', 'guitarist': 'guitar', 'bassist': 'bass', 'pianist': 'piano', 'cajonist': 'cajon', 'singer': 'singers',
      'usher': 'ushers', 'kids teacher': 'kids', 'juniors teacher': 'juniors', 'rehearsal leader': 'rehearsal' };
    head.forEach(function (h, c) {
      var id = map[h]; if (!id) return;
      for (var r = 1; r < v.length; r++) { var n = String(v[r][c]).trim(); if (n) { team[id].push(n); if (order.indexOf(n) < 0) order.push(n); } }
    });
  }
  SPEAKERS.forEach(function (n) { team.speaker.push(n); if (order.indexOf(n) < 0) order.push(n); });
  var access = [];
  if (oldData) oldData.getDataRange().getValues().slice(1).forEach(function (r) {
    var n = String(r[0]).trim(); if (n) access.push([n.toLowerCase(), n, String(r[1]).trim() || 'User', String(r[3]).trim(), '', '']);
  });

  // Start here
  var st = ss.insertSheet(T_START, 0);
  st.getRange('A1:A14').setValues([
    ['BHBCapp · how this spreadsheet works'], [''],
    ['This spreadsheet is the data for the BHBCapp app. The app reads and saves here, and you can edit it here too.'], [''],
    ['Team · one row per person: User Name, Display Name (the name shown in the app), then tick the roles they can do. Max a month / Max a year limit their turns. Away dates: e.g. Mar 7, Apr 11-25, Jul'],
    ['Access · who can log in with their User Name. The Display Name is the name shown in the app and on the Schedule. Role: Admin or User. Admin access: Super User, Full Access, Worship Team, Sunday School Teachers or Usher. To set or reset a password, type it in the hidden Password column (or clear the cell so the person makes their own). The app scrambles it after the first log-in.'],
    ['Schedule · one row per Sunday. Each cell is a dropdown of people who can do that role. Names you type here count as "set by hand", so rebuilding in the app keeps them.'],
    ["Can't make it · filled by the app when someone says they can't make a Sunday. You can add rows too."],
    ['Rules · limits for everyone, who leads rehearsal, pairs who are never on the same Sunday, and the church name and service time shown in the app.'],
    ['Change log · every change, newest first. Meetings · summaries saved from the app. Prayer Meeting · who can do each part on Wednesdays. Prayer Meeting Schedule · one row per Wednesday meeting.'], [''],
    ['Colours on the Schedule: red = open slot or someone in two roles · amber = said they can\'t make it · grey text = past Sundays.'], [''],
    ['Tip: don\'t rename the tabs or the header row. Add people and Sundays freely.']]);
  st.getRange('A1').setFontSize(18).setFontWeight('bold').setFontColor(NAVY);
  st.getRange('A3:A14').setWrap(true).setFontSize(11);
  st.setColumnWidth(1, 820); st.setHiddenGridlines(true);

  // Team
  var tm = ss.insertSheet(T_TEAM, 1);
  tm.getRange(1, 1, 1, ROLES.length + 6).setValues([['User Name', 'Display Name'].concat(ROLES.map(function (r) { return r.team; }), ['Max a month', 'Max a year', 'Away dates', 'Notes'])]);
  var rows = order.map(function (n) { return [n.toLowerCase(), n].concat(ROLES.map(function (r) { return team[r.id].indexOf(n) >= 0; }), ['', '', '', '']); });
  if (rows.length) tm.getRange(2, 1, rows.length, 16).setValues(rows);
  styleTeam_(tm, Math.max(rows.length + 20, 60));

  // Access
  var ac = ss.insertSheet(T_ACCESS, 2);
  ac.getRange(1, 1, 1, 6).setValues([['User Name', 'Display Name', 'Role', 'Admin access', 'Last log-in', 'Password']]);
  ac.getRange('F2:F500').setNumberFormat('@');
  if (access.length) ac.getRange(2, 1, access.length, 6).setValues(access);
  header_(ac, 6);
  ac.getRange('C2:C500').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Admin', 'User'], true).build());
  ac.getRange('D2:D500').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Super User', 'Full Access', 'Worship Team', 'Sunday School Teachers', 'Usher', 'Junior student'], true).setAllowInvalid(true).build());
  ac.getRange('E2:E500').setNumberFormat('mmm d, yyyy h:mm am/pm');
  ac.setColumnWidths(1, 5, 170); ac.hideColumns(6);
  ac.getRange('F1:F500').protect().setDescription('Passwords. Type one to set it (it is scrambled after the first log-in), or clear a cell so the person makes their own.').setWarningOnly(true);

  // _lists: who can do each role, for the Schedule dropdowns
  var li = ss.insertSheet(T_LISTS);
  ROLES.forEach(function (r, i) {
    li.getRange(1, i + 1).setValue(r.team);
    var col = String.fromCharCode(67 + i);
    li.getRange(2, i + 1).setFormula('=IFERROR(SORT(FILTER(Team!B2:B,Team!' + col + '2:' + col + '=TRUE)),"")');
  });
  li.hideSheet();

  // Schedule
  var sc = ss.insertSheet(T_SCHED, 3);
  var slots = slotIds_();
  sc.getRange(1, 1, 1, slots.length + 3 + XS).setValues([['Sunday'].concat(slots.map(function (s) { return label_(s.r, s.j); }), ['Status', 'Set by hand', label_('singers', 3), label_('singers', 4), label_('singers', 5)])]);
  styleSchedule_(sc);

  // Can't make it
  var ou = ss.insertSheet(T_OUT, 4);
  ou.getRange(1, 1, 1, 5).setValues([['Sunday', 'Name', 'Reason', 'Added on', 'Added by']]);
  header_(ou, 5); ou.getRange('A2:A').setNumberFormat('ddd mmm d, yyyy'); ou.getRange('D2:D').setNumberFormat('mmm d, h:mm am/pm');
  ou.setColumnWidths(1, 5, 160); ou.setColumnWidth(3, 260);

  // Rules
  var ru = ss.insertSheet(T_RULES, 5);
  ru.getRange(1, 1, 1, 5).setValues([['Setting', 'Value', '', 'Never on the same Sunday: person', 'and person']]);
  writeRules_({ defM: 0, rl: { piano: true, first: '' }, roleLim: {}, rulesTxt: '' });
  writeChurch_({ name: '', time: '9:00 AM' });
  header_(ru, 5); ru.getRange('C1').setBackground(null);
  ru.getRange('B3').insertCheckboxes();
  ru.getRange('B3').setValue(true);
  ru.getRange('B4').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInRange(ss.getRange('Team!B2:B'), true).setAllowInvalid(true).build());
  ru.getRange('D2:E200').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInRange(ss.getRange('Team!B2:B'), true).setAllowInvalid(true).build());
  ru.setColumnWidth(1, 380); ru.setColumnWidth(2, 160); ru.setColumnWidth(3, 30); ru.setColumnWidths(4, 2, 200);

  // Change log, Meetings
  var lg = ss.insertSheet(T_LOG, 6);
  lg.getRange(1, 1, 1, 3).setValues([['When', 'Who', 'What changed']]); header_(lg, 3);
  lg.getRange('A2:A').setNumberFormat('mmm d, yyyy h:mm am/pm'); lg.setColumnWidth(1, 170); lg.setColumnWidth(2, 170); lg.setColumnWidth(3, 560);
  var mt = ss.insertSheet(T_MEET, 7);
  mt.getRange(1, 1, 1, 6).setValues([['Date', 'Title', 'Key points', 'Decisions', 'Action items', 'Saved by']]); header_(mt, 6);
  mt.getRange('A2:A').setNumberFormat('mmm d, yyyy'); mt.setColumnWidths(2, 4, 280); mt.getRange('C2:E').setWrap(true).setVerticalAlignment('top');

  // triggers: edits in the sheet, daily backup
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ensureTriggers_();
  subfolder_('meetings'); subfolder_('lineups'); subfolder_('backups');
  props_().setProperty('ver', '1');
  ss.setActiveSheet(st);
  say_('Done. The new tabs are ready, and your old tabs are kept as "Old Team" and "Old Data".\n\nNext: Deploy > New deployment > Web app.');
}

/* ===================== styling ===================== */

function header_(sh, cols) {
  sh.getRange(1, 1, 1, cols).setBackground(NAVY).setFontColor('#ffffff').setFontWeight('bold').setVerticalAlignment('middle').setWrap(true);
  sh.setRowHeight(1, 40); sh.setFrozenRows(1);
}

function styleTeam_(sh, rows) {
  var tc = teamCols_();
  header_(sh, tc.w); if (tc.name) sh.setFrozenColumns(tc.name);
  if (tc.user) sh.setColumnWidth(tc.user, 130);
  if (tc.name) sh.setColumnWidth(tc.name, 170);
  ROLES.forEach(function (r) {
    var c = tc.roles[r.id]; if (!c) return;
    sh.getRange(2, c, rows, 1).insertCheckboxes();
    sh.getRange(1, c).setHorizontalAlignment('center'); sh.setColumnWidth(c, 92);
    if (WT.indexOf(r.id) >= 0 || r.id === 'rehearsal') sh.getRange(1, c).setBackground('#2b4677'); // Worship Team roles
  });
  [tc.maxM, tc.maxY].forEach(function (c) { if (c) { sh.setColumnWidth(c, 90); sh.getRange(2, c, rows, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireNumberBetween(0, 53).setAllowInvalid(false).build()); } });
  if (tc.away) sh.setColumnWidth(tc.away, 200);
  if (tc.notes) sh.setColumnWidth(tc.notes, 220);
  var band = sh.getRange(2, 1, rows, tc.w);
  sh.setConditionalFormatRules([SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=ISEVEN(ROW())').setBackground(BAND).setRanges([band]).build()]);
}

function styleSchedule_(sh) {
  var slots = slotIds_(), width = slots.length + 3, rows = Math.max(sh.getMaxRows() - 1, 60);
  header_(sh, width); sh.setFrozenColumns(1);
  sh.getRange('A2:A').setNumberFormat('ddd mmm d, yyyy').setFontWeight('bold');
  sh.setColumnWidth(1, 150); sh.setColumnWidths(2, slots.length, 128); sh.setColumnWidth(width - 1, 90);
  sh.getRange(1, 2, 1, 10).setBackground('#2b4677'); // Worship Team columns, rehearsal leader included
  // dropdowns: only people who can do that role (other names are allowed, with a warning)
  slots.forEach(function (s, i) {
    var col = ROLES.map(function (r) { return r.id; }).indexOf(s.r);
    var src = ss_().getSheetByName(T_LISTS).getRange(2, col + 1, 200, 1);
    sh.getRange(2, i + 2, rows, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInRange(src, true).setAllowInvalid(true).build());
  });
  sh.hideColumns(width);
  var body = sh.getRange(2, 1, rows, width - 1), names = sh.getRange(2, 2, rows, slots.length);
  var R = SpreadsheetApp.newConditionalFormatRule;
  sh.setConditionalFormatRules([
    R().whenFormulaSatisfied('=AND($A2<>"",$A2<TODAY())').setFontColor('#9aa3b2').setRanges([body]).build(),
    R().whenFormulaSatisfied('=AND($A2<>"",B2="")').setBackground(RED).setRanges([names]).build(),
    R().whenFormulaSatisfied("=AND(B2<>\"\",COUNTIFS(INDIRECT(\"'Can''t make it'!A:A\"),$A2,INDIRECT(\"'Can''t make it'!B:B\"),B2)>0)").setBackground(AMBER).setRanges([names]).build(),
    // someone in two roles (the rehearsal leader may also be on the Worship Team)
    R().whenFormulaSatisfied('=AND(B2<>"",COLUMN(B2)<>11,COUNTIF($B2:$J2,B2)+COUNTIF($L2:$P2,B2)>1)').setBackground(RED).setFontColor('#b42318').setRanges([names]).build(),
    R().whenFormulaSatisfied('=AND(B2<>"",COLUMN(B2)=11,COUNTIF($L2:$P2,B2)>0)').setBackground(RED).setFontColor('#b42318').setRanges([names]).build(),
    R().whenFormulaSatisfied('=AND($A2<>"",ISODD(MONTH($A2)))').setBackground(BAND).setRanges([body]).build(),
    R().whenTextStartsWith('✓').setFontColor('#1d7a4a').setRanges([sh.getRange(2, width - 1, rows, 1)]).build()
  ]);
}

/* ===================== Admin tab (Super User only) ===================== */
// The Access tab from the app: who can log in, their access level and extra sections, password resets.
var LEVELS = { user: ['User', ''], wt: ['Admin', 'Worship Team'], ss: ['Admin', 'Sunday School Teachers'], us: ['Admin', 'Usher'], full: ['Admin', 'Full Access'], super: ['Admin', 'Super User'], student: ['User', 'Junior student'] };
var LEVEL_NAME = { user: 'Member', wt: 'Worship Team admin', ss: 'Teaching admin', us: 'Usher admin', full: 'Full Access', super: 'Super User', student: 'Junior student' };
var TAB_NAME = { schedules: 'Schedules', survey: 'Survey', finance: 'Finance', meetings: 'Meetings', pastor: 'Pastor', announce: 'Announcement', calendar: 'Calendar', dgroup: 'DGroup Leader' };
function adminLog_(me, lines) {
  if (!lines.length) return;
  var ls = sheet_(T_LOG), now = new Date();
  ls.insertRowsAfter(1, lines.length);
  ls.getRange(2, 1, lines.length, 3).setValues(lines.map(function (t) { return [now, me.name, t]; }));
}
// end every session of one person (all their phones)
function endUserSessions_(user) {
  var props = props_(), all = props.getProperties(), n = 0;
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('s_') !== 0) return;
    try { if (JSON.parse(all[k]).user === user) { props.deleteProperty(k); n++; } } catch (e) { /* not a session */ }
  });
  return n;
}
// View as: a view-only session for someone else, for 2 hours, written to the admin log
function viewAs_(me, req) {
  var t = accessRows_().filter(function (x) { return x.user === normUser_(req.user); })[0];
  if (!t) return { ok: false, error: 'That person is no longer on the Access tab.' };
  if (t.user === me.user) return { ok: false, error: 'This is you.' };
  var token = Utilities.getUuid() + Utilities.getUuid().slice(0, 8);
  props_().setProperty('s_' + token, JSON.stringify({ user: t.user, by: me.user, exp: Date.now() + 2 * 36e5 }));
  adminLog_(me, ['Admin: viewed the app as ' + t.name]);
  return { ok: true, token: token, name: t.name, access: t.access, tabs: t.tabs };
}
function adminList_(noTeam, kept) {
  var sh = sheet_(T_ACCESS), c = accessCols_(), last = lastRow_(sh), out = [], rows = last >= 2 ? vals_(sh, 2, 1, last - 1, c.w) : [];
  var fails = CacheService.getScriptCache().getAll(rows.map(function (r) { return 'fail_' + normUser_(r[c.user - 1]); })) || {}; // everyone in one go
  rows.forEach(function (r) {
    var g = function (i) { return i ? r[i - 1] : ''; }, user = normUser_(g(c.user)); if (!user) return;
    var lvl = accessOf_(g(c.role), g(c.acc)), pw = String(g(c.pw) || ''), lastIn = g(c.last);
    out.push({ user: user, userRaw: String(g(c.user)).trim(), name: String(g(c.name)).trim() || String(g(c.user)).trim(), level: lvl,
      tabs: lvl === 'super' ? EXTRA_TABS.slice() : lvl === 'student' ? [] : tabsOf_(g(c.tabs)), last: lastIn instanceof Date ? lastIn.toISOString() : '',
      pw: isCode_(pw) ? 'code' : pw ? 'yes' : '', locked: +(fails['fail_' + user] || 0) >= 5 });
  });
  if (noTeam) return { ok: true, people: out };
  // the names on the Team tab, kept under the current version (every change raises it). After a save they are read again.
  var tk = 'tmn_' + ver_(), team = kept ? cacheGet_(tk) : null;
  if (!team) {
    var tc = teamCols_(), tsh = sheet_(T_TEAM), tl = lastRow_(tsh); team = [];
    if (tc.name && tl >= 2) vals_(tsh, 2, 1, tl - 1, tc.w).forEach(function (r) { var n = String(r[tc.name - 1]).trim(); if (n) team.push(n); });
    if (kept) cachePut_(tk, team, 21600);
  }
  return { ok: true, people: out, team: team, nm: 1, sv: 1, ca: 1, st: SS_OPEN ? 1 : 0 }; // ca: knows the Calendar section, nm: a new display name goes to the schedules too, sv: a save looks by itself if someone else changed the person
}
/* ----- a new Display Name goes everywhere ----- */
// The app links people to the schedules by their Display Name. So when it changes (Ivan to Bro. Ivan), on the Admin tab or on the Access tab of the
// sheet, the same change is made on every tab that holds the name. What was written in the change log, and typed texts, stay as they were.
var TITLE_RE = /^(?:bro|sis|ptr|pas|pstr|pastor|brother|sister|rev|elder|deacon|dr|mr|mrs|ms|mama|papa)(?:\.\s*|\s+)(?=\S)/i;
var nm_ = function (s) { return String(s == null ? '' : s).trim().replace(/\s+/g, ' '); };
var bare_ = function (s) { return nm_(s).replace(TITLE_RE, '').toLowerCase(); };
function teamNames_() {
  var tc = teamCols_(), sh = sheet_(T_TEAM), last = lastRow_(sh), o = {};
  if (tc.name && last >= 2) vals_(sh, 2, 1, last - 1, tc.w).forEach(function (r) { var n = nm_(r[tc.name - 1]); if (n) o[n.toLowerCase()] = n; });
  return o;
}
// What must change for one person: { map: { old name in small letters: new name } } or { error }. rows: the Access tab, self: this person's row there.
function renamePlan_(was, name, rows, self, team) {
  var lo = name.toLowerCase(), o = nm_(was).toLowerCase(), map = {};
  var others = rows.filter(function (x) { return x !== self && x.row !== (self || {}).row; });
  if (others.some(function (x) { return x.name.toLowerCase() === lo; })) return { map: {}, error: 'Someone else already has the display name “' + name + '”.' };
  if (o && nm_(was) !== name && !(self && self.access === 'student')) {
    if (others.some(function (x) { return x.name.toLowerCase() === o; })) return { map: {}, error: 'Two people have the display name “' + was + '”, so the app can’t tell whose schedule to change.' };
    if (o !== lo && team[o] && team[lo]) return { map: {}, error: 'Both “' + was + '” and “' + name + '” are on the Team tab. Remove one of them there first.' };
    map[o] = name;
  }
  return { map: map };
}
// The same person, spelled in two ways on the lists
var SPELL = [['emmie', 'emme'], ['yvon', 'yvonne'], ['bheb', 'beb']];
// { name as a schedule may still have it, in small letters: Display Name now }, for everyone on the Access tab: the name without its title, in its
// other spelling, or the user name. A name that could be two people is left alone, and so is one that is on the Team tab next to the new name.
function linkMap_(rows, team) {
  rows = rows.filter(function (x) { return x.access !== 'student'; }); // a child is never on the schedules
  var map = {}, full = {}, twice = {};
  rows.forEach(function (x) { full[x.name.toLowerCase()] = 1; });
  var add = function (keyOf) {
    var got = {};
    rows.forEach(function (x) { var k = keyOf(x); if (!k || full[k] || map[k]) return; if (got[k]) twice[k] = 1; got[k] = x.name; });
    Object.keys(got).forEach(function (k) { if (!twice[k] && !(team[k] && team[got[k].toLowerCase()])) map[k] = got[k]; });
  };
  add(function (x) { return bare_(x.name); });
  add(function (x) { var b = bare_(x.name), s = SPELL.filter(function (p) { return p.indexOf(b) >= 0; })[0]; return s ? s[s[0] === b ? 1 : 0] : ''; });
  add(function (x) { return x.user; });
  return map;
}
function relink_() { return renameAll_(linkMap_(accessRead_(), teamNames_())); }
// Name changes that still have to go to the schedules and lists: kept in 'linkDue' until linkDue_ has done them
function linkLater_(map) {
  var pr = props_(), due = json_(pr.getProperty('linkDue'), {}), out = {};
  // Ivan to Bro. Ivan to Ptr. Ivan, before the first one was done: Ivan becomes Ptr. Ivan
  Object.keys(due).forEach(function (k) { var v = due[k]; out[k] = map[v.toLowerCase()] || v; });
  Object.keys(map).forEach(function (k) { out[k] = map[k]; });
  pr.setProperty('linkDue', JSON.stringify(out));
}
function linkDue_(quick) { // quick: someone else is at it, so don't wait for them
  var pr = props_(); if (!pr.getProperty('linkDue')) return;
  var lock = lock_(); if (quick) { if (!lock.tryLock(500)) return; } else lock.waitLock(25000);
  try {
    var due = json_(pr.getProperty('linkDue'), null); if (!due) return;
    var n = renameAll_(due) + relink_(); pr.deleteProperty('linkDue');
    if (n) { adminLog_({ name: 'BHBC Portal' }, ['Matched the schedules and lists to the Display Names (' + n + ' places)']); accReset_(); bump_(); }
  } finally { lock.releaseLock(); }
}
// once: the Display Names got their titles (Bro., Sis.) before the script could change the schedules with them
function linkOnce_() {
  var pr = props_();
  if (pr.getProperty('link1') === '1' || !ss_().getSheetByName(T_ACCESS) || !ss_().getSheetByName(T_TEAM)) return;
  var lock = lock_(); lock.waitLock(25000);
  try {
    if (pr.getProperty('link1') === '1') return;
    var n = relink_(); pr.setProperty('link1', '1');
    if (n) { adminLog_({ name: 'BHBC Portal' }, ['Matched the schedules and lists to the Display Names of the Access tab (' + n + ' places)']); accReset_(); bump_(); }
  } finally { lock.releaseLock(); }
}
function renameAll_(map) {
  if (!Object.keys(map).length) return 0;
  var ss = ss_(), n = 0;
  var block = function (sh, r, c, w, alias) {
    var last = sh.getLastRow(); if (!c || w < 1 || last < r || c > sh.getLastColumn()) return;
    var rg = sh.getRange(r, c, last - r + 1, w), v = rg.getValues(), hit = 0;
    v.forEach(function (row) { for (var i = 0; i < row.length; i++) {
      if (typeof row[i] !== 'string' || !row[i]) continue;
      var k = nm_(row[i]).toLowerCase(); if (alias && PM_ALIAS[k]) k = PM_ALIAS[k].toLowerCase();
      if (Object.prototype.hasOwnProperty.call(map, k) && row[i] !== map[k]) { row[i] = map[k]; hit++; }
    } });
    if (hit) { rg.setValues(v); n += hit; }
  };
  var tab = function (name, fn) { var sh = ss.getSheetByName(name); if (sh && sh.getLastRow() > 1) fn(sh); };
  tab(T_TEAM, function (sh) { block(sh, 2, teamCols_().name, 1); });
  tab(T_SCHED, function (sh) { var w = slotIds_().length; block(sh, 2, 2, w); block(sh, 2, w + 4, Math.min(XS, sh.getLastColumn() - w - 3)); });
  tab(T_OUT, function (sh) { block(sh, 2, 2, 1); });
  tab(T_RULES, function (sh) { if (sh.getLastRow() >= 4) { var c = sh.getRange(4, 2), k = nm_(c.getValue()).toLowerCase(); if (map[k]) { c.setValue(map[k]); n++; } } block(sh, 2, 4, 2); });
  tab(T_PM, function (sh) { var m = heads_(sh); [['song leader*'], ['prayer leader*'], ['pm speaker*', 'speaker*']].forEach(function (h) { block(sh, 2, col_(m, h), 1, true); }); });
  tab(T_PMS, function (sh) { var c = pmCols_(sh); [c.speaker, c.song].concat(c.leaders).forEach(function (x) { block(sh, 2, x, 1); }); });
  tab(T_CAL, function (sh) { block(sh, 2, calCols_(sh).by, 1); }); // so people keep the events they added
  // who wrote it: the name is what shows the photo beside a post or comment
  [[T_ANN, 5], [T_PC, 6], [T_PCC, 3], [T_PIC, 1], [T_VERSE, 1], [T_PRN, 8], [T_TSO, 3], [T_SURV, 3], [T_SSL, 10], [T_SSN, 4], [T_SSW, 9]].forEach(function (t) { tab(t[0], function (sh) { block(sh, 2, t[1], 1); }); });
  [[T_GRP, 2], [T_SSC, 3]].forEach(function (t) { tab(t[0], function (sh) {
    var rg = sh.getRange(2, t[1], sh.getLastRow() - 1, 1), hit = 0, v = rg.getValues().map(function (r) {
      return [String(r[0]).split(', ').map(function (x) { var k = nm_(x).toLowerCase(); if (map[k] && map[k] !== x) { hit++; return map[k]; } return x; }).join(', ')]; });
    if (hit) rg.setValues(v);
  }); });
  picNew_(); if (ss.getSheetByName(T_PRN)) prnNew_(); if (ss.getSheetByName(T_TSO)) tsKeep_(null); delete MEMO_.sheets;
  return n;
}
// Display Names changed on the Access tab itself, one or many at a time
function accessNames_(e) {
  var c = accessCols_(), rg = e.range; if (!c.name || rg.getColumn() > c.name || rg.getLastColumn() < c.name || rg.getLastRow() < 2) return;
  var lock = lock_(); lock.waitLock(25000);
  try {
    var rows = accessRead_(), team = teamNames_(), map = {}, log = [], one = rg.getRow() === rg.getLastRow() && rg.getColumn() === rg.getLastColumn();
    rows.forEach(function (x) {
      if (x.row < rg.getRow() || x.row > rg.getLastRow()) return;
      var p = renamePlan_(one && e.oldValue ? String(e.oldValue) : x.name, x.name, rows, x, team);
      if (p.error) log.push('Name not changed on the schedules: ' + p.error);
      Object.keys(p.map).forEach(function (k) { map[k] = p.map[k]; });
    });
    var n = renameAll_(map); n += relink_(); Object.keys(map).forEach(function (k) { log.push('Changed the name to ' + map[k] + ' on the schedules and lists'); });
    if (n && !log.length) log.push('Matched the schedules and lists to the Display Names (' + n + ' places)');
    if (log.length) adminLog_({ name: 'Access tab' }, log);
  } finally { lock.releaseLock(); }
}

function admin_(me, req) {
  if (me.access !== 'super') return { ok: false, error: 'Only a Super User can do this.' };
  if (req.op === 'list') { var al = adminList_(false, true); if (req.log) al.log = histList_().log; return al; } // log: the Login History in the same trip
  if (req.op === 'viewas') return viewAs_(me, req);
  if (req.op === 'logins') return histList_();
  if (req.op === 'link') { linkDue_(); try { base_(); } catch (e) { console.error('warm: ' + e); } return adminList_(); } // the app asks for this in the background, right after a save
  var lock = lock_(); lock.waitLock(25000);
  try {
    MEMO_.grid = []; // the Access tab is read once, whole
    var rows = accessRows_(true), c = accessCols_(), sh = sheet_(T_ACCESS);
    var find = function (u) { return rows.filter(function (x) { return x.user === normUser_(u); })[0]; };
    var supers = rows.filter(function (x) { return x.access === 'super'; }).length, log = [], res = { ok: true };
    if (req.op === 'put') {
      var p = req.person || {}, was = p.orig ? find(p.orig) : null, user = normUser_(p.user), name = String(p.name || '').trim().replace(/\s+/g, ' ');
      var lvl = LEVELS[p.level] ? p.level : 'user';
      if (p.orig && !was) return { ok: false, error: 'That person is no longer on the Access tab. Close this and try again.' };
      // p.seen: how the person was on the screen. Someone else may have changed them since: then nothing is saved and the newest is shown
      if (was && p.seen) { var nowP = adminList_(true).people.filter(function (x) { return x.user === was.user; })[0], sn = p.seen, tj = function (t) { return (t || []).slice().sort().join(); };
        if (!nowP || nowP.name !== sn.name || nowP.userRaw !== sn.userRaw || nowP.level !== sn.level || tj(nowP.tabs) !== tj(sn.tabs)) return { ok: false, changed: true, error: 'Someone else just changed this person. This is the newest. Make your change again.', people: adminList_(true).people }; }
      if (!user) return { ok: false, error: 'Type a user name.' };
      if (!name) return { ok: false, error: 'Type a display name.' };
      if (rows.some(function (x) { return x.user === user && x !== was; })) return { ok: false, error: 'Someone already has the user name “' + user + '”.' };
      if (was && was.user === me.user && lvl !== 'super') return { ok: false, error: 'You can’t take away your own Super User.' };
      if (was && was.access === 'super' && lvl !== 'super' && supers <= 1) return { ok: false, error: 'There must always be one Super User.' };
      var plan = renamePlan_(was ? was.name : '', name, rows, was, was && was.name !== name ? teamNames_() : {});
      if (plan.error) return { ok: false, error: plan.error };
      if (!c.tabs) { MEMO_.grid = null; ensureTabsCol_(); MEMO_.grid = []; c = accessCols_(); }
      var grid = grid_(sh), row = was ? was.row : grid.length + 1, vals = (grid[row - 1] || []).slice(); while (vals.length < c.w) vals.push('');
      var set = function (i, v) { if (i) vals[i - 1] = v; };
      set(c.user, String(p.user).trim()); set(c.name, name); set(c.role, LEVELS[lvl][0]); set(c.acc, LEVELS[lvl][1]);
      set(c.tabs, lvl === 'super' || lvl === 'student' ? '' : (p.tabs || []).filter(function (t) { return TAB_NAME[t]; }).map(function (t) { return TAB_NAME[t]; }).join(', '));
      sh.getRange(row, 1, 1, c.w).setValues([vals]); grid[row - 1] = vals;
      // Changing the schedules and lists takes longer (about 15 tabs, and nobody can save meanwhile), so it is written down here and done right after
      // the answer, and only when a name can be different: not for a new level or section. The app asks for 'link' each time, to get the data ready.
      if (!was || was.name !== name || was.user !== user || (was.access === 'student') !== (lvl === 'student') || p.match) linkLater_(plan.map);
      res.link = true;
      if (!was) log.push('Admin: added ' + name + ' (' + LEVEL_NAME[lvl] + ')');
      else {
        var ch = [];
        if (was.name !== name) ch.push('name ' + was.name + ' → ' + name);
        if (was.user !== user) { ch.push('user name ' + was.user + ' → ' + user); endUserSessions_(was.user); annUser_(was.user, user); }
        if (was.access !== lvl) ch.push(LEVEL_NAME[was.access] + ' → ' + LEVEL_NAME[lvl]);
        var t0 = was.tabs.slice().sort().join(), t1 = lvl === 'super' ? EXTRA_TABS.slice().sort().join() : tabsOf_(vals[c.tabs - 1]).sort().join();
        if (t0 !== t1) ch.push('sections ' + (t1 ? t1.split(',').map(function (t) { return { schedules: 'Prayer Meeting', survey: 'Surveys', finance: 'Finance', meetings: 'Meetings', pastor: 'Preachers’ Corner', announce: 'Announcement', calendar: 'Calendar', dgroup: 'DGroup Leader' }[t]; }).join(', ') : 'none'));
        if (ch.length) log.push('Admin: changed ' + name + ': ' + ch.join('; '));
      }
    } else if (req.op === 'del') {
      var d = find(req.user); if (!d) return { ok: false, error: 'That person is no longer on the Access tab.' };
      if (d.user === me.user) return { ok: false, error: 'You can’t remove yourself.' };
      if (d.access === 'super' && supers <= 1) return { ok: false, error: 'There must always be one Super User.' };
      sh.deleteRow(d.row); endUserSessions_(d.user); annUser_(d.user, ''); log.push('Admin: removed ' + d.name + ' from the Access tab');
    } else if (req.op === 'reset') {
      var r = find(req.user); if (!r) return { ok: false, error: 'That person is no longer on the Access tab.' };
      if (!c.pw) return { ok: false, error: 'The Access tab has no Password column.' };
      var code = String(100000 + Math.floor(Math.random() * 900000)), salt = Utilities.getUuid();
      sh.getRange(r.row, c.pw).setValue('code$' + (Date.now() + 48 * 3600e3) + '$' + salt + '$' + hash_(salt, code));
      CacheService.getScriptCache().remove('fail_' + r.user); endUserSessions_(r.user);
      log.push('Admin: reset the password for ' + r.name); res.code = code; res.user = r.user;
    } else if (req.op === 'signout') {
      var o = find(req.user); if (!o) return { ok: false, error: 'That person is no longer on the Access tab.' };
      res.n = endUserSessions_(o.user); log.push('Admin: signed ' + o.name + ' out on every device');
    } else return { ok: false, error: 'Unknown admin action.' };
    adminLog_(me, log); accReset_(); bump_();
    if (req.op !== 'put') MEMO_.grid = null; // rows moved or changed: read again
    res.people = adminList_(true).people;
    return res;
  } finally { MEMO_.grid = null; lock.releaseLock(); }
}
