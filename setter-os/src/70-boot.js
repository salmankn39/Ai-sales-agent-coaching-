/* ───────────── 13. Export, import, clipboard ───────────── */
let downloadsP = null;
function csvCell(v) {
  if (v == null) return '';
  if (typeof v === 'number') return String(v);
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function toCSV(rows) { return '﻿' + rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n'; }
async function saveFile(filename, data) {
  try {
    const dl = downloadsP ? await downloadsP : null;
    if (dl) { await dl.save({ filename, data }); toast('Saved ' + filename); return; }
  } catch (e) {
    if (e && e.code === 'declined') { toast('Download cancelled.'); return; }
    if (e && e.code === 'rate_limited') { toast('A download is already waiting for you to confirm.'); return; }
  }
  openSheet('text', { title: filename, text: data, note: 'Downloads aren’t available here. Copy this text and save it as ' + filename + '.' });
}
function copyText(text, okMsg) {
  const fallback = () => openSheet('text', { title: 'Copy your report', text, note: 'Your browser blocked automatic copying. Tap Copy, or select the text and copy it.' });
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => toast(okMsg), fallback);
    else fallback();
  } catch (e) { fallback(); }
}
function buildBackup() {
  const days = {};
  for (const d of Object.keys(E.days).sort()) {
    const t = E.totals[d] || {};
    const counts = {};
    for (const k of COUNTED) if (t[k]) counts[k] = t[k];
    const notes = E.days[d].notes || {};
    const meta = E.meta[d];
    if (Object.keys(counts).length || meta || notes.worked || notes.bad || notes.improve) { days[d] = { counts, notes: { worked: notes.worked || '', bad: notes.bad || '', improve: notes.improve || '' } }; if (meta) days[d].meta = clone(meta); }
  }
  return { app: 'SETTER OS', format: 1, exportedAt: new Date().toISOString(), timezone: TZ, metrics: COUNTED, days, leads: allLeads(), calls: allCalls(), settings: { targets: targets(), prefs: prefs() } };
}
function daysCSV() {
  const rows = [['Date', 'Day'].concat(METRICS.map(m => m.label), ['Total activity', 'Outreach', 'Replies', 'Conversations', 'Calls booked (unique)', 'What worked', 'What went badly', 'Improve tomorrow'])];
  for (const d of eachDay(firstDataDate(), today)) {
    const r = rangeData(d, d);
    const n = (E.days[d] && E.days[d].notes) || {};
    const cell = k => M[k].booked ? r.c[k] : isUnknown(d, k) && !r.c[k] ? 'unknown' : isEstimated(d, k) ? r.c[k] + ' (est.)' : r.c[k];
    rows.push([d, DAYS[dow(d)]].concat(METRICS.map(m => cell(m.k)), [r.activity, r.outreach, r.replies, r.conv, r.uniqueBooked, n.worked || '', n.bad || '', n.improve || '']));
  }
  return toCSV(rows);
}
function callsCSV(list) {
  const rows = [['Prospect name', 'TikTok username', 'Lead source', 'Reactivation-assisted', 'Date booked', 'Appointment date', 'Appointment time', 'Assigned closer', 'Attendance', 'Sales outcome', 'Deal value (£)', 'Cash collected (£)', 'Times rescheduled', 'Original appointment', 'Notes']];
  for (const c of list) rows.push([c.name, c.username ? '@' + c.username : '', c.source === 'in' ? 'Inbound' : 'Outbound', c.reactivation ? 'Yes' : 'No', c.dateBooked, c.apptDate, c.apptTime, c.closer, c.attendance, c.outcome, c.dealValue, c.cash, c.reschedules.length, c.origAppt && c.origAppt.date ? c.origAppt.date + ' ' + (c.origAppt.time || '') : '', c.notes]);
  return toCSV(rows);
}
function leadsCSV() {
  const rows = [['TikTok username', 'Original source', 'Reactivation lead', 'Date added', 'Next follow-up date', 'Next follow-up time', 'Stage', 'Priority', 'Completed', 'Follow-ups logged', 'Notes']];
  for (const l of allLeads().sort((a, b) => a.dateAdded.localeCompare(b.dateAdded))) rows.push(['@' + l.username, l.source === 'in' ? 'Inbound' : 'Outbound', l.reactivation ? 'Yes' : 'No', l.dateAdded, l.nextDate, l.nextTime, l.stage, l.priority, l.completed ? 'Yes' : 'No', l.fuCount || 0, l.notes]);
  return toCSV(rows);
}
function weekCSV(ws) {
  const W = weekData(ws), P = weekData(addDays(ws, -7));
  const head = ['Metric'].concat(W.days.map(x => fmtShort(x.d)), ['Week total', 'Previous week', 'Change']);
  const rows = [['SETTER OS Weekly Scorecard', rangeText(ws, W.we) + ' (UK time)'], head];
  const line = (label, f, total, prev) => rows.push([label].concat(W.days.map(x => f(x.d, x.r)), [total, prev, chg(total, prev).txt]));
  for (const m of METRICS) line(m.label + (m.k === 're_booked' ? ' (also under original source)' : ''), (d, r) => r.c[m.k], W.R.c[m.k], P.R.c[m.k]);
  line('Total unique calls booked', (d, r) => r.uniqueBooked, W.R.uniqueBooked, P.R.uniqueBooked);
  const ad = (d, key) => apptData(d, d)[key];
  line('Showed (by appointment date)', d => ad(d, 'showed'), W.AP.showed, P.AP.showed);
  line('No-show', d => ad(d, 'noShow'), W.AP.noShow, P.AP.noShow);
  line('Cancelled', d => ad(d, 'cancelled'), W.AP.cancelled, P.AP.cancelled);
  line('Rescheduled (moved)', d => ad(d, 'reschedEvents'), W.AP.reschedEvents, P.AP.reschedEvents);
  line('Deals won', d => ad(d, 'won'), W.AP.won, P.AP.won);
  line('Deal value (£)', d => ad(d, 'dealValue'), W.AP.dealValue, P.AP.dealValue);
  line('Cash collected (£)', d => ad(d, 'cash'), W.AP.cash, P.AP.cash);
  line('Outreach', (d, r) => r.outreach, W.R.outreach, P.R.outreach);
  line('Replies', (d, r) => r.replies, W.R.replies, P.R.replies);
  line('Conversations', (d, r) => r.conv, W.R.conv, P.R.conv);
  line('Total activity', (d, r) => r.activity, W.R.activity, P.R.activity);
  rows.push([]);
  rows.push(['Closing rate', '', '', '', '', '', '', '', pct(W.AP.won, W.AP.showed), pct(P.AP.won, P.AP.showed)]);
  rows.push(['Show-up rate', '', '', '', '', '', '', '', pct(W.AP.showed, W.AP.showed + W.AP.noShow), pct(P.AP.showed, P.AP.showed + P.AP.noShow)]);
  rows.push(['Average daily outreach', '', '', '', '', '', '', '', n1(W.avgOutreach), n1(P.avgOutreach)]);
  rows.push(['Highest activity day', W.hi ? fmtShort(W.hi.d) + ' (' + W.hi.r.activity + ')' : '']);
  return toCSV(rows);
}
function importBackup(obj) {
  if (!obj || obj.app !== 'SETTER OS' || !isObj(obj.days)) throw new Error('This file isn’t a SETTER OS backup.');
  let nd = 0, nl = 0, nc = 0;
  const now = Date.now();
  for (const d of Object.keys(obj.days)) {
    if (!validDate(d)) continue;
    const rec = obj.days[d] || {};
    const counts = {};
    for (const k of COUNTED) { const v = Math.max(0, Math.round(Number(rec.counts && rec.counts[k]) || 0)); if (v) counts[k] = v; }
    const n = rec.notes || {};
    const body = { date: d, c: { K: counts }, notes: { worked: str(n.worked, 4000), bad: str(n.bad, 4000), improve: str(n.improve, 4000) }, t: now };
    if (isObj(rec.meta)) body.meta = { label: str(rec.meta.label, 200), estimated: (Array.isArray(rec.meta.estimated) ? rec.meta.estimated : []).filter(k => COUNTED.indexOf(k) >= 0), unknown: (Array.isArray(rec.meta.unknown) ? rec.meta.unknown : []).filter(k => COUNTED.indexOf(k) >= 0) };
    queue(pDay(d), 'set', body);
    nd++;
  }
  for (const l of (Array.isArray(obj.leads) ? obj.leads : [])) {
    if (!l || !l.id || !/^[A-Za-z0-9_-]{1,60}$/.test(l.id)) continue;
    const L = normLead(l, l.id); L.username = normUser(L.username); if (!L.username) continue;
    L.updatedAt = Math.max(Number(L.updatedAt) || 0, now);
    queue(pLead(L.id), 'set', L); nl++;
  }
  for (const c of (Array.isArray(obj.calls) ? obj.calls : [])) {
    if (!c || !c.id || !/^[A-Za-z0-9_-]{1,60}$/.test(c.id) || !validDate(c.dateBooked)) continue;
    const C = normCall(c, c.id); C.updatedAt = Math.max(Number(C.updatedAt) || 0, now);
    queue(pCall(C.id), 'set', C); nc++;
  }
  if (obj.settings && isObj(obj.settings.targets)) saveSettings({ targets: obj.settings.targets });
  return { nd, nl, nc };
}
function eraseAll() {
  for (const d of Object.keys(E.days)) queue(pDay(d), 'delete');
  for (const id of Object.keys(E.leads)) queue(pLead(id), 'delete');
  for (const id of Object.keys(E.calls)) queue(pCall(id), 'delete');
  queue('settings', 'set', { targets: {}, prefs: { introDismissed: false }, t: Date.now() });
  undoStack = []; saveUndo();
  toast('All data erased.');
}

/* ───────────── 14. Events ───────────── */
// Taps on today's counters are filed under the London date at the moment of the tap. If midnight
// passed since the last redraw, switch the view to the new day first, then record the tap there.
function liveDate(d) {
  if (d.date) return d.date;
  const t = todayKey();
  if (t !== today) { today = t; memo.clear(); if (S.actDate && S.actDate >= today) S.actDate = ''; render(); }
  return today;
}
function haptic() { try { if (navigator.vibrate) navigator.vibrate(8); } catch (e) { /* ignore */ } }

const ACT = {
  inc(d) {
    const date = liveDate(d), n = Number(d.n) || 1;
    if (changeCount(date, d.k, n) && n > 1) toast('Added ' + n + ' · ' + M[d.k].label, { actions: [{ label: 'Undo', fn: () => undoMetric(date, d.k) }] });
    haptic();
  },
  dec(d) { changeCount(liveDate(d), d.k, -1); },
  undo(d) { undoMetric(liveDate(d), d.k); },
  'edit-count'(d) { openSheet('count', { date: d.date || today, k: d.k }); },
  book(d) {
    const date = liveDate(d);
    if (d.k === 're_booked') openSheet('bookSrc', { date });
    else { quickBook(date, d.k === 'in_booked' ? 'in' : 'out', false); haptic(); }
  },
  'book-re'(d) { closeSheet(); quickBook(d.date || today, d.v === 'in' ? 'in' : 'out', true); },
  quick() { openSheet('quick'); },
  settings() { openSheet('settings'); },
  targets() { openSheet('targets'); },
  sync() { openSheet('settings'); },
  'close-sheet'() { closeSheet(); },
  dismiss(d) { S.dismissed[d.key2] = true; render(); },
  'retry-failed'() { retryFailed(); },
  'discard-failed'() { discardFailed(); },
  'intro-ok'() { saveSettings({ prefs: { introDismissed: true } }); },
  go(d) { location.hash = '#' + d.v; },
  'day-step'(d) {
    const cur = S.actDate || today;
    const next = addDays(cur, Number(d.v));
    S.actDate = next >= today ? '' : next;
    render();
  },
  'day-today'() { S.actDate = ''; render(); },
  preset(d) {
    const scope = d.scope === 'hist' ? S.hist : d.scope === 'an' ? S.an : S.callsUI;
    if (d.scope === 'calls') scope.period = d.v; else scope.preset = d.v;
    if (d.v === 'custom' && !scope.from) { scope.from = addDays(today, -6); scope.to = today; }
    if (d.scope === 'hist') S.hist.month = '';
    render();
  },
  'cal-month'(d) { const cur = S.hist.month || histRange().b.slice(0, 7); S.hist.month = addMonths(cur, Number(d.v)); render(); },
  'hist-day'(d) { openSheet('day', { date: d.date }); },
  'an-src'(d) { S.an.src = d.v; render(); },
  'sc-week'(d) { const cur = S.sc.ws || weekStart(today); const n = addDays(cur, Number(d.v)); S.sc.ws = n >= weekStart(today) ? '' : n; render(); },
  'sc-copy'() { copyText(weeklyReportText(S.sc.ws || weekStart(today)), 'Weekly report copied. Paste it into your message to Waseem.'); },
  'sc-csv'() { const ws = S.sc.ws || weekStart(today); saveFile('setter-os-week-' + ws + '.csv', weekCSV(ws)); },
  'calls-tab'(d) { S.callsUI.tab = d.v; S.callsUI.limit = 40; if (S.route !== 'calls') location.hash = '#calls'; render(); },
  'calls-more'() { S.callsUI.limit += 40; render(); },
  'call-add'(d) { const p = {}; if (d.date) p.date = d.date; if (d.src === 'in' || d.src === 'out') p.source = d.src; if (d.src === 're') p.reactivation = true; openSheet('call', p); },
  'call-edit'(d) { openSheet('call', { id: d.id }); },
  'call-resched'(d) { openSheet('cresched', { id: d.id }); },
  'call-delete'(d) {
    const c = E.calls[d.id];
    if (!c) return;
    openSheet('confirm', { title: 'Delete this booked call?', body: 'This removes it from your booked-call counts on ' + fmtShortY(c.dateBooked) + '. To record a cancellation, set attendance to <b>Cancelled</b> instead; it then stays counted as booked.', ok: 'Delete call', danger: true, onOk: () => deleteCall(d.id) });
  },
  'lead-add'() { openSheet('lead'); },
  'lead-edit'(d) { openSheet('lead', { id: d.id }); },
  'lead-fu'(d) { openSheet('fu', { id: d.id }); },
  'lead-resched'(d) { openSheet('lresched', { id: d.id }); },
  'lead-done'(d) { if (S.sheet) closeSheet(); completeLead(d.id, true); },
  'lead-reopen'(d) { if (S.sheet) closeSheet(); completeLead(d.id, false); },
  'lead-book'(d) { openSheet('call', { leadId: d.id }); },
  'lead-delete'(d) { const l = E.leads[d.id]; if (!l) return; openSheet('confirm', { title: 'Delete @' + esc(l.username) + '?', body: 'The lead and its notes will be removed. Counts you already logged stay as they are.', ok: 'Delete lead', danger: true, onOk: () => deleteLead(d.id) }); },
  'leads-done-toggle'() { S.leadsUI.showDone = !S.leadsUI.showDone; render(); },
  'confirm-ok'() {
    const p = S.sheet && S.sheet.params;
    if (!p) return;
    const typed = $('#cf-typed');
    if (p.typed && (!typed || typed.value.trim().toUpperCase() !== p.typed)) { const e = $('#cf-err'); if (e) { e.hidden = false; e.textContent = 'Type ' + p.typed + ' exactly to confirm.'; } return; }
    closeSheet();
    p.onOk();
  },
  'copy-area'() { const ta = $('#copy-area'); if (!ta) return; ta.focus(); ta.select(); copyText(ta.value, 'Copied.'); },
  'export-json'() { saveFile('setter-os-backup-' + today + '.json', JSON.stringify(buildBackup(), null, 2)); },
  'export-days'() { saveFile('setter-os-daily-metrics-' + today + '.csv', daysCSV()); },
  'export-calls'() { saveFile('setter-os-booked-calls-' + today + '.csv', callsCSV(allCalls().sort((a, b) => a.dateBooked.localeCompare(b.dateBooked)))); },
  'export-leads'() { saveFile('setter-os-leads-' + today + '.csv', leadsCSV()); },
  'cleanup-leads'() {
    const old = allLeads().filter(l => l.completed && l.completedAt && Date.now() - l.completedAt > 90 * 86400000);
    if (!old.length) return;
    openSheet('confirm', { title: 'Delete ' + old.length + ' old completed lead' + (old.length === 1 ? '' : 's') + '?', body: 'These leads were completed more than 90 days ago. Download a backup first if you might need them. Your counts and booked calls are not affected.', ok: 'Delete them', danger: true, onOk: () => { for (const l of old) queue(pLead(l.id), 'delete'); toast(old.length + ' old leads deleted.'); } });
  },
  'erase-all'() {
    openSheet('confirm', { title: 'Erase all SETTER OS data?', body: 'Every day, lead, booked call and setting will be deleted from your storage on all devices. Download a backup first. This can’t be undone.', ok: 'Erase everything', danger: true, typed: 'ERASE', onOk: eraseAll });
  },
};
const CHANGE = {
  'set-count'(el) { const v = el.value.trim(); if (/^\d+$/.test(v)) setCount(el.dataset.date, el.dataset.k, Number(v)); else render(); },
  'call-att'(el) { setAttendance(el.dataset.id, el.value); },
  'call-out'(el) { setOutcome(el.dataset.id, el.value); },
  range(el) {
    const scope = el.dataset.scope === 'hist' ? S.hist : el.dataset.scope === 'an' ? S.an : S.callsUI;
    const v = validDate(el.value);
    if (!v) return;
    if (el.dataset.end === 'from') scope.from = v; else scope.to = v;
    if (el.dataset.scope === 'hist') S.hist.month = '';
    render();
  },
  'sc-week'(el) { const v = validDate(el.value); S.sc.ws = !v || v >= weekStart(today) ? '' : v; render(); },
  'pref-batch'(el) { saveSettings({ prefs: { batch: !!el.checked } }); },
  'fu-date'(el) { const r = el.form && el.form.querySelector('input[name="next"][value="custom"]'); if (r) r.checked = true; },
  'import-file'(el) {
    const file = el.files && el.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      let obj;
      try { obj = JSON.parse(String(reader.result)); if (!obj || obj.app !== 'SETTER OS') throw new Error('x'); } catch (e) { toast('That file isn’t a SETTER OS backup.', { kind: 'err' }); return; }
      const nd = isObj(obj.days) ? Object.keys(obj.days).length : 0, nl = Array.isArray(obj.leads) ? obj.leads.length : 0, nc = Array.isArray(obj.calls) ? obj.calls.length : 0;
      openSheet('confirm', { title: 'Restore this backup?', body: 'It contains <b>' + nd + '</b> days, <b>' + nl + '</b> leads and <b>' + nc + '</b> booked calls (exported ' + esc(String(obj.exportedAt || '').slice(0, 10)) + '). Days in the file replace the same days here; leads and calls are added or updated.', ok: 'Restore', onOk: () => { try { const r = importBackup(obj); toast('Restoring ' + r.nd + ' days, ' + r.nl + ' leads and ' + r.nc + ' calls…'); } catch (e) { toast(e.message, { kind: 'err' }); } } });
    };
    reader.readAsText(file);
    el.value = '';
  },
};
const noteTimers = {};
const INPUT = {
  'lead-search'(el) { S.leadsUI.q = el.value; render(); },
  'call-search'(el) { S.callsUI.q = el.value; S.callsUI.limit = 40; render(); },
  note(el) {
    const key = el.dataset.date + '|' + el.dataset.f;
    clearTimeout(noteTimers[key]);
    noteTimers[key] = setTimeout(() => { delete noteTimers[key]; saveNote(el.dataset.date, el.dataset.f, el.value); }, 600);
  },
};
function flushNotes() {
  for (const key of Object.keys(noteTimers)) {
    clearTimeout(noteTimers[key]); delete noteTimers[key];
    const parts = key.split('|');
    const el = document.querySelector('textarea[data-input="note"][data-date="' + parts[0] + '"][data-f="' + parts[1] + '"]');
    if (el) saveNote(parts[0], parts[1], el.value);
  }
}

document.addEventListener('click', ev => {
  const col = ev.target.closest && ev.target.closest('.ch-col');
  if (col) { showTip(col); return; }
  hideTip();
  const el = ev.target.closest && ev.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = ACT[el.dataset.act];
  if (fn) { ev.preventDefault(); fn(el.dataset, el); }
});
document.addEventListener('change', ev => { const el = ev.target.closest && ev.target.closest('[data-change]'); if (el && CHANGE[el.dataset.change]) CHANGE[el.dataset.change](el); });
document.addEventListener('input', ev => { const el = ev.target; if (el && el.dataset && INPUT[el.dataset.input]) INPUT[el.dataset.input](el); });
document.addEventListener('focusout', ev => { const el = ev.target; if (el && el.dataset && el.dataset.input === 'note') flushNotes(); });
document.addEventListener('submit', ev => { const f = ev.target; if (f && f.dataset && FORMS[f.dataset.form]) { ev.preventDefault(); FORMS[f.dataset.form](f); } else ev.preventDefault(); });
document.addEventListener('pointerover', ev => { const col = ev.target.closest && ev.target.closest('.ch-col'); if (col && ev.pointerType === 'mouse') showTip(col); });
document.addEventListener('pointerout', ev => { const col = ev.target.closest && ev.target.closest('.ch-col'); if (col && ev.pointerType === 'mouse' && !col.contains(ev.relatedTarget)) hideTip(); });
document.addEventListener('focusin', ev => { const col = ev.target.closest && ev.target.closest('.ch-col'); if (col) showTip(col); });
document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && S.sheet) closeSheet(); });
window.addEventListener('scroll', hideTip, { passive: true });
$('#sheet').addEventListener('click', ev => { if (ev.target === ev.currentTarget) closeSheet(); });

function route() {
  const h = (location.hash || '').replace('#', '');
  const next = ROUTE_IDS.indexOf(h) >= 0 ? h : 'home';
  if (next !== S.route) { S.route = next; if (next !== 'activity' && next !== 'reactivation') S.actDate = ''; window.scrollTo(0, 0); }
  render();
}
window.addEventListener('hashchange', route);
const mq = window.matchMedia('(min-width: 900px)');
S.wide = mq.matches;
const onMq = () => { S.wide = mq.matches; render(); };
if (mq.addEventListener) mq.addEventListener('change', onMq); else if (mq.addListener) mq.addListener(onMq);

function flushNow() { flushNotes(); scheduleFlush(true); }
document.addEventListener('visibilitychange', () => { if (document.hidden) flushNow(); else render(); });
window.addEventListener('pagehide', flushNow);
window.addEventListener('online', () => { for (const e of pending.values()) e.retryAt = 0; scheduleFlush(true); });

// Midnight rollover: today's date is recomputed from the clock every second (and on every tap),
// so the dashboard switches to a fresh day at 00:00 UK time without touching past days.
let lastMinute = '';
setInterval(() => {
  const l = london();
  if (l.date !== today || l.time !== lastMinute) { lastMinute = l.time; render(); }
}, 1000);
setInterval(() => { reconcile(); if (pending.size) { recompute(); render(); } }, 5000);

/* Boot */
try { if (window.claude && typeof window.claude.use === 'function') downloadsP = window.claude.use('downloads'); } catch (e) { downloadsP = null; }
recompute();
route();
initStorage();
