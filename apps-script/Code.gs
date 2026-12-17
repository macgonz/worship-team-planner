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
var SUBFOLDERS = { meetings: 'Meetings', lineups: 'Line-ups', backups: 'Backups', finance: 'Finance' };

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
  { id: 'ushers', team: 'Usher', one: 'Usher', n: 2 }
];
var WT = ['lead', 'guitar', 'bass', 'piano', 'cajon', 'singers', 'rehearsal'];
// What each kind of admin may change on the line-up.
// Super User can do everything Full Access can, and also sees every setting in the app.
function isFull_(a) { return a === 'full' || a === 'super'; }

var EDIT = { full: null, super: null, wt: WT, ss: ['kids', 'juniors'], us: ['ushers'], user: [] };

var T_START = 'Start here', T_TEAM = 'Team', T_ACCESS = 'Access', T_SCHED = 'Schedule',
  T_OUT = "Can't make it", T_RULES = 'Rules', T_LOG = 'Change log', T_MEET = 'Meetings', T_LISTS = '_lists',
  T_PM = 'Prayer Meeting', T_PMS = 'Prayer Meeting Schedule', T_FIN = 'Finance', T_FINCAT = 'Finance Categories',
  T_SURV = 'Surveys', T_SURVDEF = 'Survey Setup';

var NAVY = '#1e3257', ORANGE = '#f89a54', SOFT = '#fff1e6', BAND = '#f4f6fa', RED = '#fde2e0', AMBER = '#fff0c2';
var SESSION_DAYS = 60;

/* ===================== web app ===================== */

function doGet() {
  return ContentService.createTextOutput('BHBCapp data source is running.');
}

function doPost(e) {
  var out;
  try {
    var req = JSON.parse(e.postData.contents || '{}');
    out = handle_(req);
  } catch (err) {
    out = { ok: false, error: String(err && err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function handle_(req) {
  if (req.action === 'login' || req.action === 'load') ensureTabsCol_();
  switch (req.action) {
    case 'ver': return { ok: true, ver: ver_() };
    case 'login': return login_(req);
    case 'logout': endSession_(req.token); return { ok: true };
  }
  var me = session_(req.token);
  if (!me) return { ok: false, error: 'login', message: 'Please log in again.' };
  switch (req.action) {
    case 'load': return loadFor_(me);
    case 'save': return save_(me, req.ops || []);
    case 'password': return changePassword_(me, req);
    case 'file': return saveFile_(me, req);
  }
  return { ok: false, error: 'Unknown action.' };
}

/* ===================== log-in ===================== */

function accessOf_(role, access) {
  role = String(role || '').trim().toLowerCase();
  access = String(access || '').trim().toLowerCase();
  if (role.indexOf('super') === 0 || access.indexOf('super') === 0) return 'super';
  if (role !== 'admin') return 'user';
  if (access.indexOf('full') === 0) return 'full';
  if (access.indexOf('worship') === 0) return 'wt';
  if (access.indexOf('sunday') === 0 || access.indexOf('teach') === 0) return 'ss';
  if (access.indexOf('usher') === 0) return 'us';
  return 'user';
}

/* Columns are found by their header, so columns can be moved or added in the sheet. */
function heads_(sh) {
  var w = Math.max(sh.getLastColumn(), 1), m = { _w: w };
  sh.getRange(1, 1, 1, w).getValues()[0].forEach(function (h, i) { var k = String(h).trim().toLowerCase(); if (k && !m[k]) m[k] = i + 1; });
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

function accessRows_() {
  var sh = sheet_(T_ACCESS), last = sh.getLastRow(), c = accessCols_();
  if (last < 2) return [];
  var get = function (r, i) { return i ? r[i - 1] : ''; };
  return sh.getRange(2, 1, last - 1, c.w).getValues().map(function (r, i) {
    var name = String(get(r, c.name)).trim(), user = normUser_(get(r, c.user));
    var access = accessOf_(get(r, c.role), get(r, c.acc));
    return { row: i + 2, user: user, name: name || String(get(r, c.user)).trim(), access: access, hash: String(get(r, c.pw) || ''),
      tabs: access === 'super' ? EXTRA_TABS.slice() : tabsOf_(get(r, c.tabs)) };
  }).filter(function (a) { return a.user; });
}

// Stored passwords look like v1$salt$hash. Anything else was typed into the sheet by hand.
function isHashed_(stored) { return /^v1\$[^$]+\$[^$]+$/.test(stored); }

function pwOk_(stored, pw) {
  if (isHashed_(stored)) { var p = stored.split('$'); return hash_(p[1], pw) === p[2]; }
  return String(stored).trim() !== '' && String(stored).trim() === String(pw).trim();
}

function setPw_(row, pw) {
  var salt = Utilities.getUuid();
  var c = accessCols_();
  if (!c.pw) throw new Error('The Access tab has no Password column.');
  sheet_(T_ACCESS).getRange(row, c.pw).setValue('v1$' + salt + '$' + hash_(salt, String(pw)));
}

function hash_(salt, pw) {
  var v = salt + '|' + pw;
  for (var i = 0; i < 300; i++) {
    v = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, v, Utilities.Charset.UTF_8));
  }
  return v;
}

function login_(req) {
  var user = normUser_(req.user != null ? req.user : req.name), pw = String(req.password || '');
  var WRONG = 'User name or password is wrong.';
  if (!user) return { ok: false, error: 'Type your user name.' };
  var found = accessRows_().filter(function (x) { return x.user === user; });
  if (found.length > 1) return { ok: false, error: 'That user name is on the Access tab more than once. Ask Mark to fix it.' };
  var a = found[0];
  if (!a) return { ok: false, error: WRONG };
  var cache = CacheService.getScriptCache(), fk = 'fail_' + a.user, fails = +(cache.get(fk) || 0);
  if (fails >= 5) return { ok: false, error: 'Too many wrong passwords. Try again in 10 minutes.' };
  if (!a.hash) {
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
  var lc = accessCols_().last;
  if (lc) sheet_(T_ACCESS).getRange(a.row, lc).setValue(new Date());
  var token = Utilities.getUuid() + Utilities.getUuid().slice(0, 8);
  PropertiesService.getScriptProperties().setProperty('s_' + token, JSON.stringify({ user: a.user, exp: Date.now() + SESSION_DAYS * 864e5 }));
  return { ok: true, token: token, name: a.name, access: a.access, tabs: a.tabs };
}

function session_(token) {
  if (!token) return null;
  var props = PropertiesService.getScriptProperties(), raw = props.getProperty('s_' + token);
  if (!raw) return null;
  var s = JSON.parse(raw);
  if (s.exp < Date.now()) { props.deleteProperty('s_' + token); return null; }
  // access is read fresh each time, so a change on the Access tab applies at once
  // sessions from before user names have no user: they log in again once
  if (!s.user) { props.deleteProperty('s_' + token); return null; }
  var a = accessRows_().filter(function (x) { return x.user === s.user; })[0];
  if (!a) return null;
  return { user: a.user, name: a.name, access: a.access, row: a.row, hash: a.hash, tabs: a.tabs };
}

function endSession_(token) {
  if (token) PropertiesService.getScriptProperties().deleteProperty('s_' + token);
}

function changePassword_(me, req) {
  if (me.hash && !pwOk_(me.hash, String(req.old || ''))) return { ok: false, error: 'Your current password is wrong.' };
  if (String(req.password || '').length < 4) return { ok: false, error: 'Use at least 4 characters.' };
  setPw_(me.row, req.password);
  return { ok: true };
}

/* ===================== reading ===================== */

function tz_() { return ss_().getSpreadsheetTimeZone(); }
function key_(d) { return Utilities.formatDate(d, tz_(), 'yyyy-M-d'); }
function dateOf_(k) { var p = String(k).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
function ver_() { return +(PropertiesService.getScriptProperties().getProperty('ver') || 1); }
function bump_() { var v = ver_() + 1; PropertiesService.getScriptProperties().setProperty('ver', String(v)); return v; }

function slotIds_() {
  var ids = [];
  ROLES.forEach(function (r) { for (var j = 0; j < r.n; j++) ids.push({ r: r.id, j: j, tag: r.n > 1 ? r.id + (j + 1) : r.id }); });
  return ids;
}

function readAll_() {
  var team = {}, limits = {}, away = {};
  ROLES.forEach(function (r) { team[r.id] = []; });
  var ts = sheet_(T_TEAM), tl = ts.getLastRow(), tc = teamCols_();
  var at = function (r, i) { return i ? r[i - 1] : ''; };
  if (tl > 1 && tc.name) ts.getRange(2, 1, tl - 1, tc.w).getValues().forEach(function (r) {
    var name = String(at(r, tc.name)).trim(); if (!name) return;
    ROLES.forEach(function (role) { if (at(r, tc.roles[role.id]) === true) team[role.id].push(name); });
    var m = +at(r, tc.maxM) || 0, y = +at(r, tc.maxY) || 0;
    if (m || y) limits[name] = { m: m || '', y: y || '' };
    if (String(at(r, tc.away)).trim()) away[name] = String(at(r, tc.away)).trim();
  });

  var rules = { rulesTxt: '', defM: 0, roleLim: {}, rl: { piano: true, first: '' } }, church = { name: '', time: '' };
  var rs = sheet_(T_RULES), rlast = rs.getLastRow();
  if (rlast > 1) {
    rs.getRange(2, 1, rlast - 1, 2).getValues().forEach(function (r) {
      var label = String(r[0]).trim().toLowerCase(), v = r[1];
      if (!label) return;
      if (label.indexOf(CHURCH_NAME.toLowerCase()) === 0) church.name = String(v || '').trim();
      else if (label.indexOf(CHURCH_TIME.toLowerCase()) === 0) church.time = v instanceof Date ? Utilities.formatDate(v, tz_(), 'h:mm a') : String(v || '').trim();
      else if (label.indexOf('everyone serves at most') === 0) rules.defM = +v || 0;
      else if (label.indexOf('pianist leads rehearsal') === 0) rules.rl.piano = v === true || String(v).toLowerCase() === 'true' || String(v).toLowerCase() === 'yes';
      else if (label.indexOf('also leads rehearsal') === 0) rules.rl.first = String(v || '').trim();
      else ROLES.forEach(function (role) { if (label === (role.team + ', most a month').toLowerCase() && +v) rules.roleLim[role.id] = +v; });
    });
    rules.rulesTxt = rs.getRange(2, 4, rlast - 1, 2).getValues()
      .filter(function (r) { return String(r[0]).trim() && String(r[1]).trim(); })
      .map(function (r) { return String(r[0]).trim() + ' and ' + String(r[1]).trim(); }).join('\n');
  }

  var sched = {}, pins = {}, slots = slotIds_();
  var ss = sheet_(T_SCHED), sl = ss.getLastRow();
  if (sl > 1) ss.getRange(2, 1, sl - 1, slots.length + 3).getValues().forEach(function (r) {
    if (!(r[0] instanceof Date)) return;
    var k = key_(r[0]), day = {};
    ROLES.forEach(function (role) { day[role.id] = []; });
    slots.forEach(function (s, i) { day[s.r][s.j] = String(r[1 + i] || '').trim(); });
    sched[k] = day;
    String(r[slots.length + 2] || '').split(',').forEach(function (t) {
      t = t.trim(); var s = slots.filter(function (x) { return x.tag === t; })[0];
      if (s) pins[k + '|' + s.r + '|' + s.j] = true;
    });
  });

  var outs = {}, why = {};
  var os = sheet_(T_OUT), ol = os.getLastRow();
  if (ol > 1) os.getRange(2, 1, ol - 1, 3).getValues().forEach(function (r) {
    if (!(r[0] instanceof Date) || !String(r[1]).trim()) return;
    var k = key_(r[0]), n = String(r[1]).trim();
    (outs[k] = outs[k] || []).push(n);
    if (String(r[2]).trim()) why[k + '|' + n] = String(r[2]).trim();
  });
  return { church: church, team: team, limits: limits, away: away, rules: rules, sched: sched, pins: pins, outs: outs, outWhy: why };
}

function loadFor_(me) {
  var d = readAll_();
  d.ok = true; d.ver = ver_(); d.me = { name: me.name, access: me.access, tabs: me.tabs };
  d.pm = pmFor_(me);
  if (canFin_(me)) d.fin = finRead_();
  d.surveys = surveysFor_(me);
  // the Claude key is kept by the script (not in the sheet) and given only to Full Access and Super User
  if (isFull_(me.access)) d.claudeKey = PropertiesService.getScriptProperties().getProperty('claudeKey') || '';
  if (me.access === 'user') {
    // Users see the whole line-up for this month only (the month of the coming Sunday);
    // other months show only their own turns.
    var now = new Date(); now.setHours(0, 0, 0, 0);
    var next = Object.keys(d.sched).map(dateOf_).filter(function (x) { return x >= now; }).sort(function (a, b) { return a - b; })[0] || now;
    var y = next.getFullYear(), m = next.getMonth();
    Object.keys(d.sched).forEach(function (k) {
      var dt = dateOf_(k);
      if (dt.getFullYear() === y && dt.getMonth() === m) return;
      var day = d.sched[k];
      Object.keys(day).forEach(function (r) { day[r] = day[r].map(function (p) { return p === me.name ? p : ''; }); });
    });
    Object.keys(d.outs).forEach(function (k) { d.outs[k] = d.outs[k].filter(function (p) { return p === me.name; }); if (!d.outs[k].length) delete d.outs[k]; });
    d.pins = {}; d.limits = {}; d.away = {}; d.rules.rulesTxt = '';
    Object.keys(d.outWhy).forEach(function (k) { if (k.split('|')[1] !== me.name) delete d.outWhy[k]; });
  }
  return d;
}

/* ===================== saving ===================== */

function save_(me, ops) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var log = [], rejected = 0, cells = [], outOps = [];
    ops.forEach(function (op) {
      if (op.t === 'cell') {
        var ok = isFull_(me.access) || (EDIT[me.access] || []).indexOf(op.r) >= 0;
        if (ok) cells.push(op); else rejected++;
      } else if (op.t === 'out') {
        if (me.access === 'user' && op.name !== me.name) rejected++; else outOps.push(op);
      } else if (op.t === 'team' || op.t === 'rules') {
        if (!isFull_(me.access)) { rejected++; return; }
        if (op.t === 'team') { writeTeam_(op); log.push('Updated the team list'); }
        else { writeRules_(op); log.push('Updated the rules'); }
      } else if (op.t === 'church' || op.t === 'claudeKey') {
        if (me.access !== 'super') { rejected++; return; }
        if (op.t === 'church') { writeChurch_(op); log.push('Church name / service time: ' + (op.name || 'BHBCapp') + ' · ' + (op.time || '9:00 AM')); }
        else {
          var pr = PropertiesService.getScriptProperties(), kv = String(op.key || '').trim();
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
        log = log.concat(writeSurvey_(me, op));
      } else if (op.t === 'answer') {
        var r = answer_(me, op);
        if (!r) rejected++; else if (r !== 'anon') log.push(r); // anonymous answers are not in the change log
      } else if (op.t === 'fin') {
        if (!canFin_(me)) { rejected++; return; }
        log = log.concat(writeFin_(me, op));
      } else if (op.t === 'pm') {
        if (!canPM_(me)) { rejected++; return; }
        log = log.concat(writePM_(op));
      } else rejected++;
    });
    if (cells.length) log = log.concat(writeCells_(cells));
    outOps.forEach(function (op) { log.push(writeOut_(me, op)); });
    if (log.length) {
      var ls = sheet_(T_LOG), now = new Date();
      var lines = log.length > 12 ? log.slice(0, 10).concat(['…and ' + (log.length - 10) + ' more changes']) : log;
      ls.insertRowsAfter(1, lines.length);
      ls.getRange(2, 1, lines.length, 3).setValues(lines.map(function (t) { return [now, me.name, t]; }));
    }
    var v = log.length ? bump_() : ver_();
    return { ok: true, ver: v, rejected: rejected };
  } finally { lock.releaseLock(); }
}

function writeCells_(cells) {
  var sh = sheet_(T_SCHED), slots = slotIds_(), width = slots.length + 3, last = sh.getLastRow();
  var data = last > 1 ? sh.getRange(2, 1, last - 1, width).getValues() : [];
  var rowOf = {}, log = [], added = false;
  data.forEach(function (r, i) { if (r[0] instanceof Date) rowOf[key_(r[0])] = i; });
  cells.forEach(function (op) {
    var i = rowOf[op.k];
    if (i == null) { var nr = [dateOf_(op.k)]; for (var c = 1; c < width; c++) nr.push(''); data.push(nr); i = rowOf[op.k] = data.length - 1; added = true; }
    var col = 0; slots.forEach(function (s, n) { if (s.r === op.r && s.j === op.j) col = n + 1; });
    if (!col) return;
    var was = String(data[i][col] || ''), now = String(op.p || '');
    data[i][col] = now;
    var tags = String(data[i][width - 1] || '').split(',').map(function (t) { return t.trim(); }).filter(String), tag = slots[col - 1].tag;
    tags = tags.filter(function (t) { return t !== tag; }); if (op.hand) tags.push(tag);
    data[i][width - 1] = tags.join(',');
    if (was !== now) log.push(Utilities.formatDate(dateOf_(op.k), tz_(), 'EEE MMM d') + ' · ' + label_(op.r, op.j) + ': ' + (was || 'open') + ' → ' + (now || 'open'));
  });
  if (added) data.sort(function (a, b) { return a[0] - b[0]; });
  data.forEach(function (r, i) { r[width - 2] = '=IF(COUNTBLANK(B' + (i + 2) + ':O' + (i + 2) + ')=0,"✓ All set",COUNTBLANK(B' + (i + 2) + ':O' + (i + 2) + ')&" open")'; });
  if (data.length) sh.getRange(2, 1, data.length, width).setValues(data);
  if (added) styleSchedule_(sh);
  return log;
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

// Church name and service time live on the Rules tab, under the limits. Only a Super User changes them from the app.
var CHURCH_NAME = 'Church name shown in the app', CHURCH_TIME = 'Sunday service time';

function writeChurch_(op) {
  var sh = sheet_(T_RULES), last = Math.max(sh.getLastRow(), 1);
  var labels = sh.getRange(1, 1, last, 1).getValues().map(function (r) { return String(r[0]).trim().toLowerCase(); });
  [[CHURCH_NAME, String(op.name || '').trim()], [CHURCH_TIME, String(op.time || '').trim()]].forEach(function (p) {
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
  var d = readAll_(), stamp = Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd');
  d.prayer = pmRead_(); d.finance = finRead_();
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
var EXTRA_TABS = ['schedules', 'survey', 'finance'];
function tabsOf_(v) {
  var out = [];
  String(v || '').toLowerCase().split(/[,;\/\n]+/).forEach(function (w) {
    w = w.trim();
    var t = /^(schedule|prayer|wednesday)/.test(w) ? 'schedules' : /^survey/.test(w) ? 'survey' : /^financ/.test(w) ? 'finance' : '';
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
    .requireValueInList(['Schedules', 'Survey', 'Finance', 'Schedules, Survey', 'Schedules, Survey, Finance'], true).setAllowInvalid(true)
    .setHelpText('Tabs this person gets on top of the usual ones: Schedules, Survey, Finance (separate with commas).').build());
}

/* ===================== Wednesday prayer meeting ===================== */

// "Prayer Meeting" tab: who can do each part (one column each). "Prayer Meeting Schedule": one row per meeting.
var PM_DEFAULT_N = 3;
function canPM_(me) { return me.access === 'super' || (me.tabs || []).indexOf('schedules') >= 0; }
function pmSheet_() {
  var ss = ss_(), sh = ss.getSheetByName(T_PMS);
  if (!sh) sh = ss.insertSheet(T_PMS);
  if (sh.getLastRow() < 1 || !String(sh.getRange(1, 1).getValue()).trim()) pmHeader_(sh, PM_DEFAULT_N);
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
  var sh = pmSheet_(), c = pmCols_(sh), last = sh.getLastRow(), days = {};
  if (last >= 2 && c.date) sh.getRange(2, 1, last - 1, c.w).getValues().forEach(function (r) {
    var d = r[c.date - 1]; if (!(d instanceof Date)) return;
    var g = function (i) { return i ? String(r[i - 1] == null ? '' : r[i - 1]).trim() : ''; };
    days[key_(d)] = { note: g(c.note), speaker: g(c.speaker), focus: g(c.focus), song: g(c.song), leaders: c.leaders.map(g) };
  });
  return { days: days, n: c.leaders.length || PM_DEFAULT_N };
}
// the lists of who can do each part, from the Prayer Meeting tab
// nicknames on the Prayer Meeting tab, and the Display Name they stand for
var PM_ALIAS = { 'chacha': 'Chacha', 'cha cha': 'Chacha', 'emmie': 'Emme', 'neng': 'Neneng', 'mac': 'Macel', 'yvon': 'Yvonne',
  'anthony': 'Mark Anthony', 'nay tita': 'Tita', 'mel': 'Melcris', 'mec': 'Melcah' };
function pmLists_() {
  var sh = ss_().getSheetByName(T_PM), out = { focus: [], song: [], leaders: [], speaker: [] };
  if (!sh || sh.getLastRow() < 2) return out;
  var m = heads_(sh), v = sh.getRange(2, 1, sh.getLastRow() - 1, m._w).getValues();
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
function pmFor_(me) {
  pmSeed_();
  var pm = pmRead_();
  if (canPM_(me)) { pm.edit = true; pm.lists = pmLists_(); return pm; }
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
  ['2027-1-27', '', 'Bem', 'John Fred', ['Macel', 'Lisha', 'Emme']],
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
  var pr = PropertiesService.getScriptProperties();
  if (pr.getProperty('pmSeeded')) return;
  var sh = pmSheet_();
  if (sh.getLastRow() < 2) writePM_({ days: PM_SEED.map(function (r) { return { k: r[0], note: r[1], focus: r[2], song: r[3], speaker: '', leaders: r[4] }; }) });
  pr.setProperty('pmSeeded', '1');
}

/* ===================== Finance ===================== */

// "Finance" tab: one row per income or expense, in Thai Baht. "Finance Categories": the categories to pick from.
// Only people with Finance in Extra tabs (and the Super User) can read or change them.
var FIN_HEAD = ['Date', 'Type', 'Category', 'Description', 'Amount (THB)', 'Added by', 'Changed on', 'ID'];
var FIN_CATS = { income: ['Tithes', 'Offerings', 'Love gifts', 'Other income'],
  expense: ['Rent', 'Utilities', 'Honorarium', 'Food and fellowship', 'Ministry supplies', 'Transportation', 'Events', 'Gifts', 'Other expenses'] };
function canFin_(me) { return me.access === 'super' || (me.tabs || []).indexOf('finance') >= 0; }
function finSheet_() {
  var ss = ss_(), sh = ss.getSheetByName(T_FIN);
  if (!sh) sh = ss.insertSheet(T_FIN);
  if (sh.getLastRow() < 1 || !String(sh.getRange(1, 1).getValue()).trim()) {
    sh.getRange(1, 1, 1, FIN_HEAD.length).setValues([FIN_HEAD]); header_(sh, FIN_HEAD.length);
    sh.getRange('A2:A').setNumberFormat('ddd mmm d, yyyy'); sh.getRange('E2:E').setNumberFormat('#,##0.00');
    sh.getRange('G2:G').setNumberFormat('mmm d, yyyy h:mm am/pm');
    sh.setColumnWidth(1, 150); sh.setColumnWidth(3, 170); sh.setColumnWidth(4, 320); sh.setColumnWidth(5, 120); sh.hideColumns(8);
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
function finCols_(sh) {
  var m = heads_(sh);
  return { w: m._w, date: col_(m, ['date']), type: col_(m, ['type']), cat: col_(m, ['category']), desc: col_(m, ['description']),
    amt: col_(m, ['amount*']), by: col_(m, ['added by']), on: col_(m, ['changed on']), id: col_(m, ['id']) };
}
function finRead_() {
  var sh = finSheet_(), c = finCols_(sh), last = sh.getLastRow(), rows = [];
  if (last >= 2) sh.getRange(2, 1, last - 1, c.w).getValues().forEach(function (r, i) {
    var d = r[c.date - 1]; if (!(d instanceof Date) && String(d).trim()) d = new Date(d);
    if (!(d instanceof Date) || isNaN(d)) return;
    var g = function (x) { return x ? r[x - 1] : ''; }, amt = Number(String(g(c.amt)).replace(/[^0-9.\-]/g, '')) || 0;
    var type = /^inc|^in$|cash in/i.test(String(g(c.type)).trim()) ? 'income' : 'expense';
    rows.push({ id: String(g(c.id) || ('row' + (i + 2))), k: key_(d), type: type, cat: String(g(c.cat)).trim(), desc: String(g(c.desc)).trim(), amt: Math.abs(amt) });
  });
  var cs = finCatSheet_(), cats = { income: [], expense: [] };
  if (cs.getLastRow() >= 2) cs.getRange(2, 1, cs.getLastRow() - 1, 2).getValues().forEach(function (r) {
    if (String(r[0]).trim()) cats.income.push(String(r[0]).trim());
    if (String(r[1]).trim()) cats.expense.push(String(r[1]).trim());
  });
  return { rows: rows, cats: cats };
}
// op: { t:'fin', put: [{ id, k, type, cat, desc, amt }], del: [id], cats: { income: [], expense: [] } }
function writeFin_(me, op) {
  var sh = finSheet_(), c = finCols_(sh), cur = finRead_(), log = [], byId = {}, money = function (n) { return '฿' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }); };
  cur.rows.forEach(function (r) { byId[r.id] = r; });
  var changed = false, now = new Date(), touched = {};
  (op.del || []).forEach(function (id) { if (byId[id]) { log.push('Finance: removed ' + byId[id].desc + ' ' + money(byId[id].amt)); delete byId[id]; changed = true; } });
  (op.put || []).forEach(function (x) {
    if (!/^\d{4}-\d{1,2}-\d{1,2}$/.test(String(x.k || '')) || !x.id) return;
    var r = { id: String(x.id).slice(0, 60), k: x.k, type: x.type === 'income' ? 'income' : 'expense', cat: String(x.cat || '').trim().slice(0, 60),
      desc: String(x.desc || '').trim().slice(0, 200), amt: Math.round(Math.abs(Number(x.amt) || 0) * 100) / 100 };
    var was = byId[r.id];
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
      if (touched[r.id] || !old) { row[c.by - 1] = me.name; row[c.on - 1] = now; }
      return row;
    });
    if (last >= 2) sh.getRange(2, 1, last - 1, c.w).clearContent();
    if (rows.length) sh.getRange(2, 1, rows.length, c.w).setValues(rows);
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

// "Survey Setup": one row per survey (its questions are stored as text the app reads).
// "Surveys": the answers, one row per answer. People with Survey in Extra tabs (and the Super User) make surveys.
var SURV_DEF_HEAD = ['Survey', 'Description', 'Status', 'Anonymous', 'Closes on', 'Made by', 'Made on', 'Questions (for the app)', 'ID'];
var SURV_HEAD = ['Survey', 'Answered on', 'Name', 'Question', 'Answer', 'Survey ID', 'Response ID', 'Key'];
var Q_TYPES = ['text', 'long', 'one', 'many', 'rating', 'yesno'];
function canSurvey_(me) { return me.access === 'super' || (me.tabs || []).indexOf('survey') >= 0; }
function survSheet_(name, head, hide) {
  var ss = ss_(), sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() < 1 || !String(sh.getRange(1, 1).getValue()).trim()) {
    sh.getRange(1, 1, 1, head.length).setValues([head]); header_(sh, head.length);
    sh.setColumnWidth(1, 240); hide.forEach(function (c) { sh.hideColumns(c); });
  }
  return sh;
}
var defSheet_ = function () { return survSheet_(T_SURVDEF, SURV_DEF_HEAD, [8, 9]); };
var ansSheet_ = function () { var sh = survSheet_(T_SURV, SURV_HEAD, [6, 7, 8]); return sh; };
function survKey_(id, user) {
  var pr = PropertiesService.getScriptProperties(), salt = pr.getProperty('surveySalt');
  if (!salt) { salt = Utilities.getUuid(); pr.setProperty('surveySalt', salt); }
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + id + '|' + user, Utilities.Charset.UTF_8)).slice(0, 24);
}
function survDefs_() {
  var sh = defSheet_(), m = heads_(sh), last = sh.getLastRow(), out = [];
  var c = { title: col_(m, ['survey']), desc: col_(m, ['description']), status: col_(m, ['status']), anon: col_(m, ['anonymous']), closes: col_(m, ['closes on']),
    by: col_(m, ['made by']), on: col_(m, ['made on']), qs: col_(m, ['questions*']), id: col_(m, ['id']) };
  if (last >= 2) sh.getRange(2, 1, last - 1, m._w).getValues().forEach(function (r, i) {
    var g = function (x) { return x ? r[x - 1] : ''; }, id = String(g(c.id)).trim(); if (!id) return;
    var qs = []; try { qs = JSON.parse(String(g(c.qs)) || '[]'); } catch (e) { qs = []; }
    var cl = g(c.closes);
    out.push({ row: i + 2, id: id, title: String(g(c.title)).trim(), desc: String(g(c.desc)).trim(), open: !/^clos/i.test(String(g(c.status)).trim()),
      anon: g(c.anon) === true || /^(yes|true)$/i.test(String(g(c.anon))), closes: cl instanceof Date ? key_(cl) : '', by: String(g(c.by)), qs: qs });
  });
  return { list: out, cols: c, sh: sh };
}
function survAnswers_() {
  var sh = ansSheet_(), last = sh.getLastRow(), rows = [];
  if (last >= 2) sh.getRange(2, 1, last - 1, SURV_HEAD.length).getValues().forEach(function (r) {
    rows.push({ on: r[1] instanceof Date ? r[1].toISOString() : String(r[1]), name: String(r[2]), q: String(r[3]), a: String(r[4]), sid: String(r[5]), rid: String(r[6]), key: String(r[7]) });
  });
  return rows;
}
// open = not closed, and the close date (if any) not passed
function survOpen_(s) { if (!s.open) return false; if (!s.closes) return true; var t = new Date(); t.setHours(0, 0, 0, 0); return dateOf_(s.closes) >= t; }
function surveysFor_(me) {
  var defs = survDefs_().list, ans = survAnswers_(), done = {};
  ans.forEach(function (a) { done[a.sid + '|' + a.key] = 1; });
  var mine = function (s) { return !!done[s.id + '|' + survKey_(s.id, me.user)]; };
  var out = { todo: defs.filter(function (s) { return survOpen_(s) && !mine(s); }).map(function (s) {
    return { id: s.id, title: s.title, desc: s.desc, anon: s.anon, closes: s.closes, qs: s.qs }; }) };
  if (canSurvey_(me)) {
    out.edit = true;
    out.all = defs.map(function (s) {
      var resp = {};
      ans.filter(function (a) { return a.sid === s.id; }).forEach(function (a) {
        var r = resp[a.rid] = resp[a.rid] || { name: s.anon ? '' : a.name, on: a.on, a: {} };
        r.a[a.q] = a.a;
      });
      return { id: s.id, title: s.title, desc: s.desc, open: s.open, isOpen: survOpen_(s), anon: s.anon, closes: s.closes, by: s.by, qs: s.qs,
        resp: Object.keys(resp).map(function (k) { return resp[k]; }) };
    });
  }
  return out;
}
function cleanQs_(qs) {
  return (qs || []).slice(0, 40).map(function (q, i) {
    var t = Q_TYPES.indexOf(q.type) >= 0 ? q.type : 'text';
    return { id: String(q.id || ('q' + (i + 1))).slice(0, 30), type: t, q: String(q.q || '').trim().slice(0, 300), req: !!q.req,
      opts: (t === 'one' || t === 'many') ? (q.opts || []).map(function (o) { return String(o).trim().slice(0, 120); }).filter(String).slice(0, 20) : [] };
  }).filter(function (q) { return q.q; });
}
// op: { t:'survey', put: { id, title, desc, anon, closes, qs, open } } or { t:'survey', del: id } or { t:'survey', id, open: true|false }
function writeSurvey_(me, op) {
  var D = survDefs_(), sh = D.sh, c = D.cols, find = function (id) { return D.list.filter(function (s) { return s.id === id; })[0]; };
  if (op.del) {
    var s = find(op.del); if (!s) return [];
    sh.deleteRow(s.row); return ['Survey deleted: ' + s.title + ' (its answers stay on the Surveys tab)'];
  }
  if (op.put) {
    var p = op.put, id = String(p.id || '').slice(0, 60); if (!id) return [];
    var qs = cleanQs_(p.qs), title = String(p.title || '').trim().slice(0, 150) || 'Survey', was = find(id);
    var row = was ? sh.getRange(was.row, 1, 1, sh.getLastColumn()).getValues()[0] : Array(Math.max(sh.getLastColumn(), SURV_DEF_HEAD.length)).fill('');
    var set = function (col, v) { if (col) row[col - 1] = v; };
    set(c.title, title); set(c.desc, String(p.desc || '').trim().slice(0, 1000)); set(c.status, p.open === false ? 'Closed' : 'Open');
    set(c.anon, p.anon ? 'Yes' : 'No'); set(c.closes, /^\d{4}-\d{1,2}-\d{1,2}$/.test(String(p.closes || '')) ? dateOf_(p.closes) : '');
    set(c.qs, JSON.stringify(qs)); set(c.id, id);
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
// op: { t:'answer', id, a: { questionId: answer } }. Returns a log line, or '' when not allowed (closed, or already answered).
function answer_(me, op) {
  var s = survDefs_().list.filter(function (x) { return x.id === op.id; })[0];
  if (!s || !survOpen_(s)) return '';
  var key = survKey_(s.id, me.user);
  if (survAnswers_().some(function (a) { return a.sid === s.id && a.key === key; })) return '';
  var a = op.a || {}, now = new Date(), rid = Utilities.getUuid().slice(0, 13), rows = [];
  s.qs.forEach(function (q) {
    var v = a[q.id];
    if (Array.isArray(v)) v = v.map(String).filter(function (x) { return q.opts.indexOf(x) >= 0; }).join(', ');
    else v = String(v == null ? '' : v).trim().slice(0, 2000);
    if (q.type === 'one' && v && q.opts.indexOf(v) < 0) v = '';
    if (q.type === 'rating') v = /^[1-5]$/.test(v) ? +v : '';
    if (q.type === 'yesno') v = /^(yes|no)$/i.test(v) ? (v.charAt(0).toUpperCase() + v.slice(1).toLowerCase()) : '';
    // anonymous: no name, and only the day (an exact time could show who it was)
    rows.push([s.title, s.anon ? dateOf_(key_(now)) : now, s.anon ? '' : me.name, q.q, v, s.id, rid, key]);
  });
  if (!rows.length) return '';
  var sh = ansSheet_();
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, SURV_HEAD.length).setValues(rows);
  if (s.anon) { bump_(); return 'anon'; }
  return 'Answered the survey: ' + s.title;
}

/* ===================== one-time setup ===================== */

function onOpen() {
  try { SpreadsheetApp.getUi().createMenu('BHBCapp')
    .addItem('Set up the sheet (first time)', 'setupSheet')
    .addItem('Back up now', 'dailyBackup')
    .addToUi(); } catch (e) { /* not opened from the sheet */ }
}

function sheet_(name) {
  var sh = ss_().getSheetByName(name);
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
  tm.getRange(1, 1, 1, 16).setValues([['User Name', 'Display Name'].concat(ROLES.map(function (r) { return r.team; }), ['Max a month', 'Max a year', 'Away dates', 'Notes'])]);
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
  ac.getRange('D2:D500').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Super User', 'Full Access', 'Worship Team', 'Sunday School Teachers', 'Usher'], true).setAllowInvalid(true).build());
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
  sc.getRange(1, 1, 1, slots.length + 3).setValues([['Sunday'].concat(slots.map(function (s) { return label_(s.r, s.j); }), ['Status', 'Set by hand'])]);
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
  ScriptApp.newTrigger('onSheetEdit').forSpreadsheet(ss).onEdit().create();
  ScriptApp.newTrigger('dailyBackup').timeBased().everyDays(1).atHour(2).create();
  subfolder_('meetings'); subfolder_('lineups'); subfolder_('backups');
  PropertiesService.getScriptProperties().setProperty('ver', '1');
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
    R().whenFormulaSatisfied('=AND(B2<>"",COLUMN(B2)<>11,COUNTIF($B2:$J2,B2)+COUNTIF($L2:$O2,B2)>1)').setBackground(RED).setFontColor('#b42318').setRanges([names]).build(),
    R().whenFormulaSatisfied('=AND(B2<>"",COLUMN(B2)=11,COUNTIF($L2:$O2,B2)>0)').setBackground(RED).setFontColor('#b42318').setRanges([names]).build(),
    R().whenFormulaSatisfied('=AND($A2<>"",ISODD(MONTH($A2)))').setBackground(BAND).setRanges([body]).build(),
    R().whenTextStartsWith('✓').setFontColor('#1d7a4a').setRanges([sh.getRange(2, width - 1, rows, 1)]).build()
  ]);
}
