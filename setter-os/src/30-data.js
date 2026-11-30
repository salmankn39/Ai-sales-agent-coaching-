/* ───────────── 5. App state and derived data ───────────── */
const S = {
  route: 'home',
  actDate: '',
  hist: { preset: 'last7', from: '', to: '', month: '' },
  an: { preset: 'week', from: '', to: '', src: 'all' },
  sc: { ws: '' },
  callsUI: { period: 'week', tab: 'upcoming', q: '', from: '', to: '', limit: 40 },
  leadsUI: { q: '', showDone: false },
  sheet: null,
  bump: null, bumpN: 0,
  mode: 'loading', modeNote: '',
  loadSlow: false, readOnly: false, fatal: '', quota: '', netErr: false, lastSaved: 0,
  dismissed: {},
  wide: false,
};
let today = todayKey();

const E = { days: {}, totals: {}, meta: {}, leads: {}, calls: {}, settings: {}, bookedBy: {} };
// Day labels from imports: meta.estimated = metrics entered as estimates; meta.unknown = metrics
// not supplied (unknown, which is different from a confirmed zero). Tapping or correcting a metric clears both.
const memo = new Map();

function sumC(c) {
  const t = {};
  if (!isObj(c)) return t;
  for (const id of Object.keys(c)) {
    const sub = c[id];
    if (!isObj(sub)) continue;
    for (const k of Object.keys(sub)) {
      const v = Number(sub[k]);
      if (Number.isFinite(v)) t[k] = (t[k] || 0) + v;
    }
  }
  return t;
}
function normLead(raw, id) {
  const l = Object.assign({ username: '', source: 'out', reactivation: false, dateAdded: '', nextDate: '', nextTime: '', stage: 'New', priority: 'Medium', notes: '', completed: false, completedAt: 0, fuCount: 0, lastFollowUp: '', reached: {}, history: [], createdAt: 0, updatedAt: 0 }, raw);
  l.id = id;
  l.source = l.source === 'in' ? 'in' : 'out';
  if (!STAGES.includes(l.stage)) l.stage = 'New';
  if (!PRIORITIES.includes(l.priority)) l.priority = 'Medium';
  if (!Array.isArray(l.history)) l.history = [];
  if (!isObj(l.reached)) l.reached = {};
  return l;
}
function normCall(raw, id) {
  const c = Object.assign({ name: '', username: '', source: 'out', reactivation: false, dateBooked: '', apptDate: '', apptTime: '', closer: '', attendance: 'Scheduled', outcome: 'Pending', dealValue: 0, cash: 0, notes: '', quick: false, history: [], reschedules: [], origAppt: null, leadId: '', createdAt: 0, updatedAt: 0 }, raw);
  c.id = id;
  c.source = c.source === 'in' ? 'in' : 'out';
  if (!ATTENDANCE.includes(c.attendance)) c.attendance = 'Scheduled';
  if (!OUTCOMES.includes(c.outcome)) c.outcome = 'Pending';
  c.dealValue = Number(c.dealValue) || 0;
  c.cash = Number(c.cash) || 0;
  if (!Array.isArray(c.history)) c.history = [];
  if (!Array.isArray(c.reschedules)) c.reschedules = [];
  return c;
}
function effColl(name, norm) {
  const out = {};
  const ids = new Set(Object.keys(server[name]));
  for (const p of pending.keys()) if (p.indexOf(name + '/') === 0) ids.add(p.slice(name.length + 1));
  for (const id of ids) {
    const d = eff(name + '/' + id, server[name][id]);
    if (d) out[id] = norm(d, id);
  }
  return out;
}
function recompute() {
  const dates = new Set(Object.keys(server.days));
  for (const p of pending.keys()) if (p.indexOf('days/') === 0) dates.add(p.slice(5));
  const days = {}, totals = {}, meta = {};
  for (const d of dates) {
    const doc = eff(pDay(d), server.days[d]);
    if (doc) { days[d] = doc; totals[d] = sumC(doc.c); if (isObj(doc.meta)) meta[d] = doc.meta; }
  }
  E.days = days; E.totals = totals; E.meta = meta;
  E.leads = effColl('leads', normLead);
  E.calls = effColl('calls', normCall);
  E.settings = eff('settings', server.settings) || {};
  const bb = {};
  for (const id of Object.keys(E.calls)) { const c = E.calls[id]; if (c.dateBooked) (bb[c.dateBooked] = bb[c.dateBooked] || []).push(c); }
  E.bookedBy = bb;
  memo.clear();
}
const allLeads = () => Object.values(E.leads);
const allCalls = () => Object.values(E.calls);
const targets = () => (E.settings && E.settings.targets) || {};
const prefs = () => (E.settings && E.settings.prefs) || {};
const dataReady = () => (S.mode !== 'loading' && allLoaded()) || S.loadSlow;

function rangeData(a, b) {
  const key = 'r|' + a + '|' + b;
  if (memo.has(key)) return memo.get(key);
  const c = {};
  for (const k of COUNTED) c[k] = 0;
  for (const d of Object.keys(E.totals)) {
    if (d < a || d > b) continue;
    const t = E.totals[d];
    for (const k of COUNTED) c[k] += t[k] || 0;
  }
  const unk = {}, est = {};
  for (const d of Object.keys(E.meta)) {
    if (d < a || d > b) continue;
    const m = E.meta[d];
    for (const k of (Array.isArray(m.unknown) ? m.unknown : [])) unk[k] = true;
    for (const k of (Array.isArray(m.estimated) ? m.estimated : [])) est[k] = true;
  }
  const booked = [];
  for (const d of Object.keys(E.bookedBy)) if (d >= a && d <= b) booked.push.apply(booked, E.bookedBy[d]);
  c.in_booked = booked.filter(x => x.source === 'in').length;
  c.out_booked = booked.filter(x => x.source === 'out').length;
  c.re_booked = booked.filter(x => x.reactivation).length;
  const sum = ks => ks.reduce((s, k) => s + (c[k] || 0), 0);
  const any = (flags, ks) => ks.some(k => flags[k]);
  const r = {
    a, b, c, booked, uniqueBooked: booked.length, unk, est,
    reported: booked.filter(x => x.reported).length, noAppt: booked.filter(x => !x.apptDate).length,
    unkOf: ks => any(unk, ks), estOf: ks => any(est, ks),
    outreach: sum(OUTREACH_KEYS), replies: sum(REPLY_KEYS), conv: sum(CONV_KEYS), fu: sum(FU_KEYS),
    sec: { in: sum(SEC_KEYS.in), out: sum(SEC_KEYS.out), re: sum(SEC_KEYS.re) },
  };
  // Total activity counts each booked call once, even when it is also reactivation-assisted.
  r.activity = sum(COUNTED) + booked.length;
  memo.set(key, r);
  return r;
}
function curCount(date, k) {
  if (M[k].booked) { const r = rangeData(date, date); return r.c[k]; }
  return (E.totals[date] && E.totals[date][k]) || 0;
}
const isOpen = c => c.attendance === 'Scheduled' || c.attendance === 'Rescheduled';
const needsUpdate = c => isOpen(c) && !!c.apptDate && c.apptDate < today;
const missingDetails = c => !c.apptDate || (!c.username && !c.name);
function srcMatch(x, src) { return src === 'all' || (src === 're' ? !!x.reactivation : x.source === src); }

function apptData(a, b, src) {
  src = src || 'all';
  const key = 'a|' + a + '|' + b + '|' + src;
  if (memo.has(key)) return memo.get(key);
  const calls = allCalls().filter(x => srcMatch(x, src));
  const list = calls.filter(x => x.apptDate && x.apptDate >= a && x.apptDate <= b);
  const cnt = s => list.filter(x => x.attendance === s).length;
  const won = list.filter(x => x.outcome === 'Won');
  let reschedEvents = 0;
  for (const x of calls) for (const r of x.reschedules) if (r && r.fromDate && r.fromDate >= a && r.fromDate <= b) reschedEvents++;
  const r = {
    list, due: list.length, showed: cnt('Showed'), noShow: cnt('No-Show'), cancelled: cnt('Cancelled'),
    rescheduled: cnt('Rescheduled'), scheduled: cnt('Scheduled'), won: won.length,
    lost: list.filter(x => x.outcome === 'Lost').length, fun: list.filter(x => x.outcome === 'Follow-Up Needed').length,
    dealValue: sumBy(won, 'dealValue'), cash: sumBy(list, 'cash'), reschedEvents,
  };
  memo.set(key, r);
  return r;
}
function bookedCohort(a, b, src) {
  const list = allCalls().filter(x => x.dateBooked >= a && x.dateBooked <= b && srcMatch(x, src || 'all'));
  const won = list.filter(x => x.outcome === 'Won');
  return {
    n: list.length, showed: list.filter(x => x.attendance === 'Showed').length,
    noShow: list.filter(x => x.attendance === 'No-Show').length, won: won.length,
    dealValue: sumBy(won, 'dealValue'), cash: sumBy(list, 'cash'), pending: list.filter(isOpen).length,
  };
}
function leadCohort(a, b) {
  const calls = allCalls();
  const linked = new Set(calls.map(c => c.leadId).filter(Boolean));
  const users = new Set(calls.map(c => (c.username || '').toLowerCase()).filter(Boolean));
  const list = allLeads().filter(l => l.dateAdded >= a && l.dateAdded <= b);
  const isBooked = l => !!(l.reached.booked || l.stage === 'Booked' || linked.has(l.id) || users.has(l.username.toLowerCase()));
  const isInterested = l => isBooked(l) || !!l.reached.interested || l.stage === 'Interested';
  const part = src => { const s = list.filter(l => l.source === src); return { n: s.length, booked: s.filter(isBooked).length, interested: s.filter(isInterested).length }; };
  return { n: list.length, booked: list.filter(isBooked).length, interested: list.filter(isInterested).length, in: part('in'), out: part('out') };
}
function leadBuckets(q) {
  q = (q || '').toLowerCase();
  const pw = p => ({ High: 0, Medium: 1, Low: 2 }[p]);
  const out = { overdue: [], today: [], upcoming: [], done: [] };
  for (const l of allLeads()) {
    if (q && l.username.toLowerCase().indexOf(q) < 0) continue;
    if (l.completed) out.done.push(l);
    else if (l.nextDate && l.nextDate < today) out.overdue.push(l);
    else if (l.nextDate === today) out.today.push(l);
    else out.upcoming.push(l);
  }
  out.overdue.sort((a, b) => a.nextDate.localeCompare(b.nextDate) || pw(a.priority) - pw(b.priority));
  out.today.sort((a, b) => (a.nextTime || '99:99').localeCompare(b.nextTime || '99:99') || pw(a.priority) - pw(b.priority));
  out.upcoming.sort((a, b) => (a.nextDate || '9999').localeCompare(b.nextDate || '9999') || pw(a.priority) - pw(b.priority));
  out.done.sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
  return out;
}
function firstDataDate() {
  let f = '';
  const consider = d => { if (d && (!f || d < f)) f = d; };
  for (const d of Object.keys(E.totals)) if (Object.values(E.totals[d]).some(v => v)) consider(d);
  for (const c of allCalls()) { consider(c.dateBooked); }
  for (const l of allLeads()) consider(l.dateAdded);
  return f && f < today ? f : today;
}
// All time must reach future appointments too, so a cancelled or rescheduled future call is counted.
function lastDataDate() {
  let l = today;
  for (const c of allCalls()) { if (c.apptDate > l) l = c.apptDate; if (c.dateBooked > l) l = c.dateBooked; }
  return l;
}
function hasAnyData() {
  return allCalls().length > 0 || allLeads().length > 0 || Object.keys(E.totals).some(d => Object.values(E.totals[d]).some(v => v));
}

function presetRange(key, from, to) {
  const t = today;
  switch (key) {
    case 'today': return { a: t, b: t, label: 'Today' };
    case 'yesterday': { const y = addDays(t, -1); return { a: y, b: y, label: 'Yesterday' }; }
    case 'last7': return { a: addDays(t, -6), b: t, label: 'Last 7 days' };
    case 'week': { const w = weekStart(t); return { a: w, b: addDays(w, 6), label: 'This week' }; }
    case 'lastweek': { const w = addDays(weekStart(t), -7); return { a: w, b: addDays(w, 6), label: 'Last week' }; }
    case 'month': return { a: monthStart(t), b: monthEnd(t), label: 'This month' };
    case 'last30': return { a: addDays(t, -29), b: t, label: 'Last 30 days' };
    case 'all': return { a: firstDataDate(), b: lastDataDate(), label: 'All time' };
    case 'custom': {
      let a = validDate(from) || addDays(t, -6), b = validDate(to) || t;
      if (a > b) { const x = a; a = b; b = x; }
      return { a, b, label: 'Custom range' };
    }
    default: return { a: t, b: t, label: 'Today' };
  }
}
const PRESET_LABELS = { today: 'Today', yesterday: 'Yesterday', last7: 'Last 7 days', week: 'This week', lastweek: 'Last week', month: 'This month', last30: 'Last 30 days', all: 'All time', custom: 'Custom range' };

/* ───────────── 6. Actions ───────────── */
let undoStack = [];
try { undoStack = JSON.parse(SS.get('setteros.undo') || '[]') || []; } catch (e) { undoStack = []; }
function saveUndo() { SS.set('setteros.undo', JSON.stringify(undoStack.slice(-300))); }
function pushUndo(entry) { entry.t = Date.now(); undoStack.push(entry); if (undoStack.length > 300) undoStack.shift(); saveUndo(); }
function lastUndoFor(date, k) {
  for (let i = undoStack.length - 1; i >= 0; i--) {
    const e = undoStack[i];
    if (e.date === date && (e.k === k || (e.keys && e.keys.indexOf(k) >= 0))) return e;
  }
  return null;
}

function changeCount(date, k, delta, opts) {
  opts = opts || {};
  delta = Math.round(Number(delta) || 0);
  if (!delta || !M[k] || M[k].booked || !validDate(date)) return 0;
  const cur = curCount(date, k);
  if (cur + delta < 0) delta = -cur;
  if (!delta) return 0;
  const slot = E.days[date] && E.days[date].c && E.days[date].c[LOAD];
  const mine = ((slot && Number(slot[k])) || 0) + delta;
  const patch = { date, c: {}, t: Date.now() };
  patch.c[LOAD] = {};
  patch.c[LOAD][k] = mine;
  const meta = E.meta[date];
  if (meta && ((meta.unknown || []).indexOf(k) >= 0 || (meta.estimated || []).indexOf(k) >= 0)) {
    patch.meta = { unknown: (meta.unknown || []).filter(x => x !== k), estimated: (meta.estimated || []).filter(x => x !== k) };
  }
  if (!queue(pDay(date), 'merge', patch)) return 0;
  if (opts.undo !== false) pushUndo({ type: 'count', date, k, d: delta });
  S.bump = { k, date, n: ++S.bumpN, at: Date.now() };
  return delta;
}
function setCount(date, k, target) {
  target = Math.round(Number(target));
  if (!Number.isFinite(target)) return 0;
  target = Math.max(0, Math.min(1000000, target));
  const delta = target - curCount(date, k);
  if (!delta && isLabelled(date, k)) { const m = E.meta[date]; queue(pDay(date), 'merge', { date, meta: { unknown: (m.unknown || []).filter(x => x !== k), estimated: (m.estimated || []).filter(x => x !== k) }, t: Date.now() }); return 0; }
  return changeCount(date, k, delta);
}
function isLabelled(date, k) { const m = E.meta[date]; return !!(m && ((m.unknown || []).indexOf(k) >= 0 || (m.estimated || []).indexOf(k) >= 0)); }
const isUnknown = (date, k) => !!(E.meta[date] && (E.meta[date].unknown || []).indexOf(k) >= 0);
const isEstimated = (date, k) => !!(E.meta[date] && (E.meta[date].estimated || []).indexOf(k) >= 0);
function undoEntry(e) {
  const i = undoStack.indexOf(e);
  if (i >= 0) undoStack.splice(i, 1);
  saveUndo();
  if (e.type === 'count') {
    changeCount(e.date, e.k, -e.d, { undo: false });
    toast('Undone: ' + M[e.k].label + (e.d !== 1 ? ' (' + (e.d > 0 ? '−' : '+') + Math.abs(e.d) + ')' : ''));
  } else if (e.type === 'call') {
    const c = E.calls[e.id];
    if (!c) toast('That booking was already removed.');
    else if (c.quick) { queue(pCall(e.id), 'delete'); toast('Booking removed. Booked counts updated.'); }
    else toast('This booking has details now. Delete it from Booked Calls if it was a mistake.');
  }
  render();
}
function undoMetric(date, k) {
  const e = lastUndoFor(date, k);
  if (!e) { toast('Nothing to undo for this count.'); return; }
  undoEntry(e);
}

function quickBook(date, source, reactivation) {
  const id = uid('c');
  const now = Date.now();
  const call = normCall({
    source, reactivation: !!reactivation, dateBooked: date, quick: true,
    history: [{ t: now, a: 'Booked from the ' + (reactivation ? 'reactivation ' : '') + 'counter · counted once as ' + (source === 'in' ? 'inbound' : 'outbound') + ' on ' + fmtShort(date) }],
    createdAt: now, updatedAt: now,
  }, id);
  if (!queue(pCall(id), 'set', call)) return;
  const keys = [source === 'in' ? 'in_booked' : 'out_booked'];
  if (reactivation) keys.push('re_booked');
  pushUndo({ type: 'call', id, date, keys });
  S.bump = { k: keys[0], date, n: ++S.bumpN, at: now };
  toast((source === 'in' ? 'Inbound' : 'Outbound') + ' call booked' + (reactivation ? ' (reactivation-assisted)' : '') + ' · counted once', {
    actions: [
      { label: 'Undo', fn: () => { const e = undoStack.find(x => x.type === 'call' && x.id === id); if (e) undoEntry(e); } },
      { label: 'Add details', fn: () => openSheet('call', { id }) },
    ],
    ms: 6000,
  });
}

function saveNote(date, field, value) {
  const patch = { date, notes: {}, t: Date.now() };
  patch.notes[field] = String(value || '').slice(0, 4000);
  queue(pDay(date), 'merge', patch);
}
function saveSettings(patch) { patch.t = Date.now(); queue('settings', 'merge', patch); }

function hist(entity, text) {
  entity.history = (entity.history || []).concat({ t: Date.now(), a: text }).slice(-40);
}
function setStage(L, stage) {
  if (stage === L.stage) return;
  hist(L, 'Stage: ' + L.stage + ' → ' + stage);
  L.stage = stage;
  L.reached = L.reached || {};
  const key = { Conversing: 'conversing', Interested: 'interested', Booked: 'booked' }[stage];
  if (key && !L.reached[key]) L.reached[key] = Date.now();
}
function putLead(L) { L.updatedAt = Date.now(); return queue(pLead(L.id), 'set', L); }
function putCall(C) { C.updatedAt = Date.now(); return queue(pCall(C.id), 'set', C); }

function suggestFu(L) {
  if (L.reactivation) return 're_fu';
  const pre = L.source === 'in' ? 'in_' : 'out_';
  if (L.stage === 'Follow-Up 2 Due') return pre + 'fu2';
  if (L.stage === 'Follow-Up 1 Due') return pre + 'fu1';
  return (L.fuCount || 0) >= 1 ? pre + 'fu2' : pre + 'fu1';
}
function followUp(id, o) {
  const base = E.leads[id];
  if (!base) return;
  const L = clone(base);
  const now = Date.now();
  let counted = '';
  if (o.metric && M[o.metric] && !M[o.metric].booked) { changeCount(today, o.metric, 1); counted = M[o.metric].label; }
  L.fuCount = (L.fuCount || 0) + 1;
  L.lastFollowUp = today;
  hist(L, 'Followed up' + (counted ? ' · counted as ' + counted : ' · not counted') + (o.note ? ' · ' + o.note : ''));
  if (o.note) L.notes = (L.notes ? L.notes + '\n' : '') + '[' + fmtDM(today) + '] ' + o.note;
  if (o.stage && STAGES.includes(o.stage)) setStage(L, o.stage);
  if (o.complete) { L.completed = true; L.completedAt = now; hist(L, 'Marked complete'); }
  else { L.nextDate = o.nextDate || ''; L.nextTime = o.nextTime || ''; }
  putLead(L);
  toast('Follow-up recorded for @' + L.username + (counted ? ' · +1 ' + counted : ''));
}
function completeLead(id, done) {
  const base = E.leads[id];
  if (!base) return;
  const L = clone(base);
  L.completed = !!done;
  L.completedAt = done ? Date.now() : 0;
  hist(L, done ? 'Marked complete' : 'Reopened');
  putLead(L);
  toast(done ? '@' + L.username + ' marked complete' : '@' + L.username + ' reopened', done ? { actions: [{ label: 'Undo', fn: () => completeLead(id, false) }] } : {});
}
function linkLeadToCall(leadId, callId) {
  const base = E.leads[leadId];
  if (!base) return;
  const L = clone(base);
  setStage(L, 'Booked');
  L.reached.booked = L.reached.booked || Date.now();
  hist(L, 'Booked call logged');
  putLead(L);
}
function rescheduleCall(id, toDate, toTime, note) {
  const base = E.calls[id];
  if (!base) return;
  const C = clone(base);
  C.reschedules = (C.reschedules || []).concat({ t: Date.now(), d: today, fromDate: C.apptDate, fromTime: C.apptTime, toDate, toTime });
  if (!C.origAppt && C.apptDate) C.origAppt = { date: C.apptDate, time: C.apptTime };
  hist(C, 'Rescheduled: ' + (C.apptDate ? fmtShort(C.apptDate) + (C.apptTime ? ' ' + C.apptTime : '') : 'no date') + ' → ' + (toDate ? fmtShort(toDate) + (toTime ? ' ' + toTime : '') : 'date to be confirmed') + (note ? ' · ' + note : ''));
  C.apptDate = toDate; C.apptTime = toTime; C.attendance = 'Rescheduled';
  if (note) C.notes = (C.notes ? C.notes + '\n' : '') + '[' + fmtDM(today) + '] ' + note;
  putCall(C);
  toast('Rescheduled. The original booking stays in this call’s history.');
}
function setAttendance(id, value) {
  const base = E.calls[id];
  if (!base || !ATTENDANCE.includes(value) || base.attendance === value) return;
  if (value === 'Rescheduled') { openSheet('cresched', { id }); render(); return; }
  const C = clone(base);
  hist(C, 'Attendance: ' + C.attendance + ' → ' + value);
  C.attendance = value;
  putCall(C);
  toast('Attendance set to ' + value + (value === 'Cancelled' ? '. It still counts as booked on ' + fmtShort(C.dateBooked) + '.' : ''));
}
function setOutcome(id, value) {
  const base = E.calls[id];
  if (!base || !OUTCOMES.includes(value) || base.outcome === value) return;
  if (value === 'Won') { openSheet('sale', { id }); render(); return; }
  const C = clone(base);
  hist(C, 'Sales outcome: ' + C.outcome + ' → ' + value);
  C.outcome = value;
  let extra = '';
  if (value === 'Lost' && isOpen(C)) { hist(C, 'Attendance: ' + C.attendance + ' → Showed'); C.attendance = 'Showed'; extra = ' Attendance set to Showed.'; }
  putCall(C);
  toast('Outcome set to ' + value + '.' + extra);
}
function deleteCall(id) {
  const c = E.calls[id];
  if (!c) return;
  queue(pCall(id), 'delete');
  undoStack = undoStack.filter(e => !(e.type === 'call' && e.id === id));
  saveUndo();
  toast('Booked call deleted. Booked counts updated.');
}
function deleteLead(id) { if (E.leads[id]) { queue(pLead(id), 'delete'); toast('Lead deleted.'); } }
