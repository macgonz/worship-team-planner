/* Meeting recorder: microphone recording, live transcript, summary (Claude or quick), exports, past meetings. */
'use strict';
(function () {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const CLAUDE_MODEL = 'claude-opus-5-5';
  const mm = s => s == null ? '' : pad2(Math.floor(s / 60)) + ':' + pad2(Math.floor(s % 60));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  let meetings = load(KEYS.meetings) || [];
  let cur = blankMeeting();
  let state = 'idle'; // idle | rec | paused
  let stream = null, mediaRec = null, chunks = [], audioBlob = null, audioUrl = null, mime = '';
  let audioCtx = null, analyser = null, raf = 0, tickIv = 0, recog = null, wantRecog = false, wakeLock = null;

  function blankMeeting() {
    return { id: uid(), title: '', date: todayStr(), dur: 0, lines: [], summary: null, by: null };
  }
  function saveMeetings() {
    if (!cur.lines.length && !cur.summary) return;
    cur.title = $('mtitle').value.trim();
    const i = meetings.findIndex(m => m.id === cur.id);
    if (i >= 0) meetings[i] = cur; else meetings.unshift(cur);
    store(KEYS.meetings, meetings); renderPast();
  }
  const titleOf = m => m.title || 'Team meeting';
  const dateOf = m => { const [y, mo, d] = m.date.split('-').map(Number); return new Date(y, mo - 1, d); };

  /* ---------- speaker list ---------- */
  function fillSpeakers() {
    const keep = $('speaker').value;
    const names = (window.teamPeople ? window.teamPeople() : []).slice().sort((a, b) => a.localeCompare(b));
    $('speaker').innerHTML = '<option value="">Not set</option>' + ['Pastor', ...names, 'Guest'].map(n => `<option>${esc(n)}</option>`).join('');
    if ([...$('speaker').options].some(o => o.value === keep)) $('speaker').value = keep;
  }

  /* ---------- waveform ---------- */
  const W = $('wave'); W.innerHTML = Array.from({ length: 48 }, () => '<i></i>').join(''); const bars = [...W.children];
  function draw() {
    if (!analyser) return;
    const data = new Uint8Array(analyser.frequencyBinCount); analyser.getByteFrequencyData(data);
    bars.forEach((b, i) => { const v = data[Math.floor(i * data.length / bars.length * 0.7)] / 255; b.style.height = (6 + v * 92) + '%'; });
    raf = requestAnimationFrame(draw);
  }
  function flatBars() { cancelAnimationFrame(raf); bars.forEach(b => b.style.height = '6%'); }

  /* ---------- transcript ---------- */
  function renderLines() {
    const T = $('trans');
    if (!cur.lines.length) { T.innerHTML = '<div class="empty">' + (state === 'rec' ? 'Listening…' : 'The transcript appears here as people speak.') + '</div>'; return; }
    T.innerHTML = cur.lines.map((l, i) => `<div class="line" data-i="${i}"><time>${mm(l.t)}</time><div><span class="who" contenteditable="true" data-f="who" aria-label="Speaker">${esc(l.who || '')}</span><span class="tx" contenteditable="true" data-f="text">${esc(l.text)}</span></div><button class="del" type="button" data-del="${i}">Remove</button></div>`).join('') + '<div class="line interim" id="interim"><time></time><div></div></div>';
    T.scrollTop = T.scrollHeight;
  }
  function addLine(text, who, t) {
    text = String(text).replace(/\s+/g, ' ').trim(); if (!text) return;
    cur.lines.push({ t: t === undefined ? cur.dur : t, who: who === undefined ? $('speaker').value : who, text });
    renderLines(); updateButtons(); saveSoon();
  }
  function setInterim(text) { const el = $('interim'); if (el) el.lastElementChild.textContent = text; else if (text) { renderLines(); const e2 = $('interim'); if (e2) e2.lastElementChild.textContent = text; } }
  $('trans').addEventListener('input', e => {
    const f = e.target.dataset.f; if (!f) return;
    const i = +e.target.closest('.line').dataset.i; cur.lines[i][f] = e.target.textContent.trim(); saveSoon();
  });
  $('trans').addEventListener('click', e => {
    const d = e.target.dataset.del; if (d === undefined) return;
    cur.lines.splice(+d, 1); renderLines(); updateButtons(); saveSoon();
  });
  $('addForm').addEventListener('submit', e => { e.preventDefault(); addLine($('addText').value); $('addText').value = ''; $('addText').focus(); });
  $('showPaste').onclick = () => { $('pasteBox').hidden = !$('pasteBox').hidden; if (!$('pasteBox').hidden) $('pasteText').focus(); };
  $('usePaste').onclick = () => {
    const rows = $('pasteText').value.split('\n').map(s => s.trim()).filter(Boolean);
    if (!rows.length) { toast('Paste some text first.'); return; }
    rows.forEach(r => {
      const m = r.match(/^(?:\[?(\d{1,2}:\d{2})\]?\s*)?([A-Za-z][\w .'-]{0,30}?):\s+(.+)$/);
      if (m && m[2].split(' ').length <= 4) { const t = m[1] ? +m[1].split(':')[0] * 60 + +m[1].split(':')[1] : null; addLine(m[3], m[2], t); }
      else addLine(r, '', null);
    });
    $('pasteText').value = ''; $('pasteBox').hidden = true; toast('Transcript added. Check it, then press Summarize meeting.');
  };
  let clearArmed = 0;
  $('clearTr').onclick = () => {
    if (!cur.lines.length) return;
    if (Date.now() - clearArmed > 4000) { clearArmed = Date.now(); $('clearTr').textContent = 'Tap again to clear'; setTimeout(() => $('clearTr').textContent = 'Clear transcript', 4000); return; }
    cur.lines = []; clearArmed = 0; $('clearTr').textContent = 'Clear transcript'; renderLines(); updateButtons(); saveSoon();
  };
  let saveT = 0; function saveSoon() { clearTimeout(saveT); saveT = setTimeout(saveMeetings, 600); }

  /* ---------- recording ---------- */
  function warn(msg) { const w = $('srWarn'); w.textContent = msg; w.hidden = !msg; }
  function pickMime() {
    if (!window.MediaRecorder) return '';
    for (const t of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']) if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) return t;
    return '';
  }
  async function start() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { warn('This browser can’t record audio. Use Chrome, Edge or Safari, and open the site over https.'); return; }
    if (cur.summary) { newMeeting(); }
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch (e) { warn(e.name === 'NotAllowedError' ? 'Microphone access was blocked. Allow the microphone for this site in your browser settings, then try again.' : 'Couldn’t open the microphone: ' + e.message); return; }
    warn('');
    chunks = []; mime = pickMime();
    if (window.MediaRecorder) {
      mediaRec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      mediaRec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
      mediaRec.onstop = finishAudio;
      mediaRec.start(1000);
    }
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); const src = audioCtx.createMediaStreamSource(stream); analyser = audioCtx.createAnalyser(); analyser.fftSize = 256; src.connect(analyser); draw(); } catch (e) { analyser = null; }
    startRecog();
    if (!SR) warn('Live transcript isn’t available in this browser, but the audio is recording. For a live transcript use Chrome or Edge. You can also type notes or paste a transcript.');
    try { if (navigator.wakeLock) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { wakeLock = null; }
    state = 'rec'; tickIv = setInterval(() => { if (state === 'rec') { cur.dur++; $('clock').textContent = mm(cur.dur); } }, 1000);
    if (!$('mtitle').value.trim()) $('mtitle').value = 'Team meeting ' + fmt(new Date(), { month: 'short', day: 'numeric' });
    updateButtons(); renderLines();
  }
  function startRecog() {
    if (!SR) return;
    recog = new SR(); recog.continuous = true; recog.interimResults = true; recog.lang = $('lang').value;
    recog.onresult = e => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) addLine(r[0].transcript); else interim += r[0].transcript;
      }
      setInterim(interim);
    };
    recog.onerror = e => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { wantRecog = false; warn('Live transcript was blocked by the browser. The audio is still recording.'); }
      else if (e.error === 'network') warn('Live transcript needs an internet connection. The audio is still recording.');
      else if (e.error === 'language-not-supported') { wantRecog = false; warn('This browser can’t transcribe that language. Pick another in Transcript language.'); }
    };
    recog.onend = () => { setInterim(''); if (wantRecog) setTimeout(() => { if (wantRecog) try { recog.start(); } catch (e) { /* already started */ } }, 250); };
    wantRecog = true; try { recog.start(); } catch (e) { /* ignore */ }
  }
  function stopRecog() { wantRecog = false; if (recog) try { recog.stop(); } catch (e) { /* ignore */ } }
  function pause() {
    if (state === 'rec') { state = 'paused'; if (mediaRec && mediaRec.state === 'recording') mediaRec.pause(); stopRecog(); flatBars(); }
    else if (state === 'paused') { state = 'rec'; if (mediaRec && mediaRec.state === 'paused') mediaRec.resume(); startRecog(); draw(); }
    updateButtons();
  }
  function stop() {
    state = 'idle'; clearInterval(tickIv); stopRecog(); flatBars();
    if (mediaRec && mediaRec.state !== 'inactive') mediaRec.stop(); else finishAudio();
    if (stream) stream.getTracks().forEach(t => t.stop());
    if (audioCtx) audioCtx.close().catch(() => {}); audioCtx = null; analyser = null;
    if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
    saveMeetings(); updateButtons(); renderLines();
  }
  function finishAudio() {
    if (!chunks.length) return;
    audioBlob = new Blob(chunks, { type: (mime || 'audio/webm').split(';')[0] });
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    audioUrl = URL.createObjectURL(audioBlob); $('player').src = audioUrl; $('audioBox').hidden = false;
  }
  $('dlAudio').onclick = () => { if (!audioBlob) return; const ext = /mp4/.test(audioBlob.type) ? 'm4a' : /ogg/.test(audioBlob.type) ? 'ogg' : 'webm'; saveFile(safeName(titleOf({ title: $('mtitle').value }) + ' ' + cur.date) + '.' + ext, audioBlob); };
  $('mic').onclick = () => state === 'idle' ? start() : stop();
  $('pause').onclick = pause;
  $('lang').onchange = () => { if (state === 'rec') { stopRecog(); setTimeout(startRecog, 300); } };
  addEventListener('beforeunload', e => { if (state !== 'idle') { e.preventDefault(); e.returnValue = ''; } });
  document.addEventListener('visibilitychange', async () => { if (document.visibilityState === 'visible' && state === 'rec' && navigator.wakeLock && !wakeLock) try { wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { /* ignore */ } });

  function updateButtons() {
    const mic = $('mic');
    mic.classList.toggle('on', state !== 'idle');
    mic.setAttribute('aria-label', state === 'idle' ? 'Start recording' : 'Stop recording');
    $('pause').disabled = state === 'idle'; $('pause').textContent = state === 'paused' ? 'Resume' : 'Pause';
    W.classList.toggle('live', state === 'rec');
    $('mstat').textContent = state === 'rec' ? 'Recording · tap to stop' : state === 'paused' ? 'Paused' : cur.dur ? 'Stopped · ' + mm(cur.dur) + ' recorded' : 'Tap to start recording';
    $('summ').disabled = !cur.lines.length || state === 'rec';
    $('clock').textContent = mm(cur.dur);
  }

  function newMeeting() {
    saveMeetings(); cur = blankMeeting(); $('mtitle').value = ''; $('sum').hidden = true; $('audioBox').hidden = true; audioBlob = null;
    renderLines(); updateButtons();
  }

  /* ---------- summaries ---------- */
  const SCHEMA = {
    type: 'object', additionalProperties: false, required: ['key_points', 'decisions', 'action_items'],
    properties: {
      key_points: { type: 'array', items: { type: 'string' } },
      decisions: { type: 'array', items: { type: 'string' } },
      action_items: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['task', 'owner', 'due'], properties: { task: { type: 'string' }, owner: { type: 'string' }, due: { type: 'string' } } } }
    }
  };
  const SYSTEM = `You write meeting notes for a church worship team leader.

The transcript comes from automatic speech recognition, so expect misheard words and missing punctuation. Fix obvious mistakes, especially names: when a name sounds like someone on the team list, use the team list spelling. Speaker labels may be missing or wrong.

Return:
- key_points: 3 to 7 short sentences covering what was discussed, in the order it came up.
- decisions: things the group clearly agreed on or settled. Use an empty list if nothing was decided.
- action_items: concrete tasks someone took on or was asked to do. "task" starts with a verb. "owner" is the person's name (team list spelling when it matches), "Whole team" for everyone, or "" if nobody was named. "due" is the deadline written like "Fri, Dec 18", worked out from the meeting date, or "" if none was said.

Only include what the transcript supports; never add facts. Write in the same language as the transcript.`;

  async function claudeSummary(key) {
    const { default: Anthropic } = await import(new URL('vendor/anthropic-sdk.mjs', document.baseURI).href);
    const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true });
    const d = dateOf(cur), names = window.teamPeople ? window.teamPeople() : [];
    const transcript = cur.lines.map(l => (l.t != null ? '[' + mm(l.t) + '] ' : '') + (l.who ? l.who + ': ' : '') + l.text).join('\n');
    let resp;
    try {
      resp = await client.beta.messages.create({
        model: CLAUDE_MODEL,
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
        system: SYSTEM,
        messages: [{ role: 'user', content: `Meeting title: ${titleOf({ title: $('mtitle').value })}\nMeeting date: ${fmt(d, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}\nTeam list: ${names.join(', ') || '(none)'}\n\n<transcript>\n${transcript}\n</transcript>` }]
      });
    } catch (e) {
      const err = new Error(e.message);
      if (e instanceof Anthropic.AuthenticationError) err.userMessage = 'Claude didn’t accept the API key. Check it in Settings.';
      else if (e instanceof Anthropic.PermissionDeniedError) err.userMessage = 'This API key isn’t allowed to use that model. Check your Claude Console account.';
      else if (e instanceof Anthropic.RateLimitError) err.userMessage = 'Too many requests right now. Wait a minute and try again.';
      else if (e instanceof Anthropic.APIConnectionError) err.userMessage = 'Couldn’t reach Claude. Check your internet connection.';
      else if (e instanceof Anthropic.APIError) err.userMessage = 'Claude returned an error: ' + e.message;
      else err.userMessage = 'Summary failed: ' + e.message;
      throw err;
    }
    if (resp.stop_reason === 'refusal') { const e = new Error('refusal'); e.userMessage = 'Claude declined to summarize this transcript. A quick summary was made instead.'; e.fallbackQuick = true; throw e; }
    const text = resp.content.filter(b => b.type === 'text').map(b => b.text).join('');
    let data;
    try { data = JSON.parse(text); } catch (e) { const er = new Error('parse'); er.userMessage = resp.stop_reason === 'max_tokens' ? 'The summary was cut off. Try again.' : 'Claude’s answer couldn’t be read. Try again.'; throw er; }
    return { kp: data.key_points || [], dec: data.decisions || [], acts: (data.action_items || []).map(a => [a.task || '', a.owner || '', a.due || '']) };
  }

  /* No-AI fallback: picks sentences by simple cues. */
  function quickSummary() {
    const names = (window.teamPeople ? window.teamPeople() : []);
    const first = n => n.split(' ')[0].toLowerCase();
    const sents = [];
    cur.lines.forEach(l => l.text.split(/(?<=[.!?])\s+/).forEach(s => { s = s.trim(); if (s) sents.push({ s, who: l.who }); }));
    const actRe = /\b(i'?ll|i will|we'?ll|we will|will you|can you|could you|please|need to|needs to|have to|has to|make sure|let'?s|assign|in charge of)\b/i;
    const decRe = /\b(decided|agreed|agree|approved|confirmed|settled|final(ly)?|we'?ll go with|that works|works for everyone|sounds good)\b/i;
    const dueRe = /\b(?:by |on |before |this |next )?((?:mon|tues|wednes|thurs|fri|satur|sun)day|tomorrow|tonight|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?|the \d{1,2}(?:st|nd|rd|th))\b/i;
    const acts = [], dec = [], rest = [];
    sents.forEach(({ s, who }) => {
      if (decRe.test(s)) dec.push(s);
      if (actRe.test(s)) {
        let owner = '';
        const named = names.find(n => new RegExp('\\b' + first(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(s));
        if (/^(i'?ll|i will)\b/i.test(s) && who) owner = who; else if (named) owner = named; else if (/\b(everyone|all of us|whole team)\b/i.test(s)) owner = 'Whole team';
        const due = (s.match(dueRe) || [])[1] || '';
        acts.push([s.replace(/^(okay|ok|so|and|um|uh),?\s+/i, ''), owner, due ? due.charAt(0).toUpperCase() + due.slice(1) : '']);
      } else if (!decRe.test(s)) rest.push(s);
    });
    const kp = rest.map((s, i) => ({ s, i })).filter(x => x.s.split(' ').length >= 7).sort((a, b) => b.s.length - a.s.length).slice(0, 5).sort((a, b) => a.i - b.i).map(x => x.s);
    return { kp: kp.length ? kp : rest.slice(0, 3), dec, acts };
  }

  async function summarize(btn) {
    if (!cur.lines.length) { toast('There’s no transcript yet.'); return; }
    cur.title = $('mtitle').value.trim();
    const key = getApiKey();
    await busy(btn, key ? 'Claude is summarizing…' : 'Summarizing…', async () => {
      let note = '';
      if (key) {
        try { cur.summary = await claudeSummary(key); cur.by = 'claude'; }
        catch (e) { if (!e.fallbackQuick) throw e; cur.summary = quickSummary(); cur.by = 'quick'; note = e.userMessage; }
      } else { cur.summary = quickSummary(); cur.by = 'quick'; }
      showSummary(); saveMeetings();
      if (note) toast(note);
    }, null);
  }
  $('summ').onclick = e => summarize(e.currentTarget);

  function showSummary() {
    const s = cur.summary; if (!s) { $('sum').hidden = true; return; }
    $('sum').hidden = false;
    $('stitle').textContent = titleOf(cur);
    $('smeta').innerHTML = esc(fmt(dateOf(cur), { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) + (cur.dur ? ' · ' + mm(cur.dur) : '') + ' · ' + cur.lines.length + ' lines') + `<span class="badge">${cur.by === 'claude' ? 'Summary by Claude' : 'Quick summary'}</span>`;
    $('sumNote').textContent = cur.by === 'claude' ? 'Click any line to fix a word or a name before you export.' : 'Made without AI by picking sentences with cue words, so check it. Add a Claude API key in Settings for a full summary. Click any line to edit it.';
    const li = arr => arr.map(x => `<li contenteditable="true">${esc(x)}</li>`).join('') + '';
    $('kp').innerHTML = li(s.kp) || '<li contenteditable="true"></li>';
    $('dec').innerHTML = li(s.dec) || '<li contenteditable="true"></li>';
    $('acts').innerHTML = '<thead><tr><th>Task</th><th>Owner</th><th>Due</th></tr></thead><tbody>' + (s.acts.length ? s.acts : [['', '', '']]).map(a => `<tr>${a.map(x => `<td contenteditable="true">${esc(x)}</td>`).join('')}</tr>`).join('') + '</tbody>';
    $('xmsg').textContent = '';
    gNote();
    $('sum').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }
  const txt = el => el.textContent.replace(/\s+/g, ' ').trim();
  function readSummary() {
    return { kp: [...$('kp').children].map(txt).filter(Boolean), dec: [...$('dec').children].map(txt).filter(Boolean), acts: [...$('acts').querySelectorAll('tbody tr')].map(r => [...r.cells].map(txt)).filter(a => a.some(Boolean)) };
  }
  $('sum').addEventListener('input', () => { if (cur.summary) { cur.summary = readSummary(); saveSoon(); } });
  $('sum').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'LI') { e.preventDefault(); const n = document.createElement('li'); n.contentEditable = 'true'; e.target.after(n); n.focus(); } });

  /* ---------- exports ---------- */
  function gather() {
    const s = readSummary(), inc = id => $(id).checked;
    return {
      title: titleOf(cur), meta: $('smeta').firstChild ? $('smeta').firstChild.textContent : '',
      kp: inc('x-kp') ? s.kp : [], dec: inc('x-dec') ? s.dec : [], acts: inc('x-acts') ? s.acts : [],
      tr: inc('x-tr') ? cur.lines.map(l => [mm(l.t), l.who || '', l.text]) : []
    };
  }
  const anyChecked = () => ['x-kp', 'x-dec', 'x-acts', 'x-tr'].some(id => $(id).checked);
  const fileBase = () => safeName(titleOf(cur) + ' ' + cur.date);
  async function meetingPdf() {
    const S = gather();
    const P = await pdfStart({ title: S.title, sub: 'Meeting notes  ·  ' + S.meta });
    if (S.kp.length) { P.head('Key points'); P.bullets(S.kp); }
    if (S.dec.length) { P.head('Decisions'); P.bullets(S.dec); }
    if (S.acts.length) { P.head('Action items'); P.table([{ label: 'Task', w: .52 }, { label: 'Owner', w: .26 }, { label: 'Due', w: .22 }], S.acts, { check: true }); }
    if (S.tr.length) { P.head('Transcript'); P.table([{ label: 'Time', w: .09 }, { label: 'Speaker', w: .17 }, { label: 'What was said', w: .74 }], S.tr, { size: 10 }); }
    return P.finish((settings.name || 'Beacon of Hope Baptist Church') + '  ·  ' + S.title);
  }
  function meetingTabs() {
    const S = gather(), sum = [['Meeting', S.title], ['Details', S.meta], ['Exported', todayStr()], []];
    if (S.kp.length) { sum.push(['Key points']); S.kp.forEach(k => sum.push(['', k])); sum.push([]); }
    if (S.dec.length) { sum.push(['Decisions']); S.dec.forEach(k => sum.push(['', k])); }
    const tabs = [{ name: 'Summary', rows: sum, widths: [14, 100], freeze: 0 }];
    if (S.acts.length) tabs.push({ name: 'Action items', rows: [['Task', 'Owner', 'Due', 'Status'], ...S.acts.map(a => [...a, 'Open'])], widths: [50, 20, 16, 10] });
    if (S.tr.length) tabs.push({ name: 'Transcript', rows: [['Time', 'Speaker', 'What was said'], ...S.tr], widths: [8, 16, 100] });
    return tabs;
  }
  const need = () => { if (!anyChecked()) { $('xmsg').textContent = 'Tick at least one thing to include.'; return false; } return true; };
  $('m-pdf').onclick = e => need() && busy(e.currentTarget, 'Making PDF…', async () => { saveFile(fileBase() + '.pdf', await meetingPdf()); $('xmsg').textContent = 'PDF downloaded.'; }, $('xmsg'));
  // shared Drive folder (through the spreadsheet's web app): the PDF goes to Meetings, the summary to the Meetings tab
  $('m-drive').onclick = e => need() && busy(e.currentTarget, 'Saving to Drive…', async () => {
    const f = await BHBC.saveToDrive('meetings', fileBase() + '.pdf', await meetingPdf());
    const s = readSummary();
    const j = await BHBC.call('save', { ops: [{ t: 'meeting', date: cur.date, title: titleOf(cur), kp: s.kp, dec: s.dec, acts: s.acts }] });
    if (!j.ok) throw new Error(j.error || 'The PDF was saved, but the summary could not be added to the spreadsheet.');
    const x = $('xmsg'); x.textContent = 'Saved “' + f.name + '” in the Meetings folder, and the summary in the spreadsheet. ';
    const a = document.createElement('a'); a.href = f.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Open the PDF'; x.appendChild(a);
  }, $('xmsg'));
  $('m-xlsx').onclick = e => need() && busy(e.currentTarget, 'Making file…', async () => { saveFile(fileBase() + '.xlsx', await makeWorkbook(meetingTabs())); $('xmsg').textContent = 'Downloaded. In Google Sheets: File, Import, Upload.'; }, $('xmsg'));
  $('m-gsheet').onclick = e => {
    if (!need()) return;
    if (!settings.gid) { $('xmsg').textContent = 'To save straight to Google Sheets, add your Google OAuth client ID in Settings. Until then, use Download file or Copy rows.'; return; }
    const tp = googleToken(); tp.catch(() => {});
    busy(e.currentTarget, 'Saving to Google…', async () => { const url = await createGoogleSheet(fileBase(), meetingTabs(), tp); showSheetLink($('xmsg'), url, 'Saved to Google Sheets.'); }, $('xmsg'));
  };
  $('m-copy').onclick = async () => {
    const rows = [['Task', 'Owner', 'Due', 'Status'], ...readSummary().acts.map(a => [...a, 'Open'])];
    $('xmsg').textContent = await copyText(rows.map(r => r.join('\t')).join('\n')) ? 'Copied ' + (rows.length - 1) + ' action items. Click cell A1 in your Google Sheet and paste.' : 'Your browser blocked copying.';
  };
  function gNote() { $('m-gs-note').textContent = settings.gid ? 'Creates a new Sheet in your Google Drive with Summary, Action items and Transcript tabs.' : 'Set up once in Settings (see the README). Then it creates a Sheet in your Google Drive.'; }
  document.addEventListener('settingschange', () => { gNote(); fillSpeakers(); });

  /* ---------- past meetings ---------- */
  const delArm = {};
  function renderPast() {
    const L = $('plist');
    if (!meetings.length) { L.innerHTML = '<div class="empty2">No meetings yet. Your recorded meetings appear here.</div>'; return; }
    L.innerHTML = meetings.map(m => `<div class="pitem"><h3>${esc(titleOf(m))}</h3><p>${esc(fmt(dateOf(m), { month: 'short', day: 'numeric', year: 'numeric' }) + (m.dur ? ' · ' + Math.max(1, Math.round(m.dur / 60)) + ' min' : '') + ' · ' + (m.summary ? m.summary.acts.length + ' action items' : 'not summarized'))}</p><div class="pbtns"><button data-open="${esc(m.id)}">Open</button><button data-delm="${esc(m.id)}">${delArm[m.id] ? 'Tap again to delete' : 'Delete'}</button></div></div>`).join('');
  }
  $('plist').addEventListener('click', e => {
    const o = e.target.dataset.open, d = e.target.dataset.delm;
    if (o) {
      if (state !== 'idle') { toast('Stop the recording first.'); return; }
      saveMeetings(); const m = meetings.find(x => x.id === o); if (!m) return;
      cur = JSON.parse(JSON.stringify(m)); $('mtitle').value = cur.title; $('audioBox').hidden = true; audioBlob = null;
      renderLines(); updateButtons(); if (cur.summary) showSummary(); else { $('sum').hidden = true; $('trans').scrollIntoView({ block: 'center' }); }
    }
    if (d) {
      if (!delArm[d]) { delArm[d] = 1; renderPast(); setTimeout(() => { delete delArm[d]; renderPast(); }, 4000); return; }
      meetings = meetings.filter(x => x.id !== d); store(KEYS.meetings, meetings); delete delArm[d];
      if (cur.id === d) { cur = blankMeeting(); $('mtitle').value = ''; $('sum').hidden = true; renderLines(); updateButtons(); }
      renderPast(); toast('Meeting deleted.');
    }
  });
  $('mtitle').addEventListener('input', () => { if (cur.lines.length || cur.summary) saveSoon(); });

  /* start */
  fillSpeakers(); renderLines(); updateButtons(); renderPast(); gNote();
  document.addEventListener('viewchange', e => { if (e.detail === 'meetings') fillSpeakers(); });
  if (!SR) warn('Live transcript works in Chrome and Edge (and Safari on some devices). In this browser the audio still records, and you can type notes or paste a transcript.');
  if (location.protocol === 'http:' && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) warn('Recording needs a secure (https) address. GitHub Pages is https, so it will work once the site is published there.');
})();
