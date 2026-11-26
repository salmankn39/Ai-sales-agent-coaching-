/* ───────────── 1. Definitions ───────────── */
const TZ = 'Europe/London';

const SECTIONS = {
  in: { name: 'Inbound', color: 'var(--s-in)' },
  out: { name: 'Outbound', color: 'var(--s-out)' },
  re: { name: 'Reactivation', color: 'var(--s-re)' },
};

// Booked metrics are never stored as counts: they are derived from the Booked Calls table,
// so every appointment is counted exactly once, on its booking date, under its original source.
const METRICS = [
  { k: 'in_new', s: 'in', label: 'New inbound DMs received', short: 'New DMs' },
  { k: 'in_replied', s: 'in', label: 'Inbound DMs replied to', short: 'Replied to' },
  { k: 'in_fu1', s: 'in', label: 'Inbound follow-up 1 sent', short: 'Follow-up 1' },
  { k: 'in_fu2', s: 'in', label: 'Inbound follow-up 2 sent', short: 'Follow-up 2' },
  { k: 'in_back', s: 'in', label: 'Inbound prospects who replied back', short: 'Replied back' },
  { k: 'in_conv', s: 'in', label: 'Inbound conversations had', short: 'Conversations' },
  { k: 'in_booked', s: 'in', label: 'Inbound calls booked', short: 'Calls booked', booked: true },
  { k: 'out_new', s: 'out', label: 'New outbound DMs sent', short: 'New DMs' },
  { k: 'out_fu1', s: 'out', label: 'Outbound follow-up 1 sent', short: 'Follow-up 1' },
  { k: 'out_fu2', s: 'out', label: 'Outbound follow-up 2 sent', short: 'Follow-up 2' },
  { k: 'out_replied', s: 'out', label: 'Outbound prospects who replied', short: 'Replies' },
  { k: 'out_conv', s: 'out', label: 'Outbound conversations had', short: 'Conversations' },
  { k: 'out_booked', s: 'out', label: 'Outbound calls booked', short: 'Calls booked', booked: true },
  { k: 're_contacted', s: 're', label: 'Leads reactivated / old leads contacted', short: 'Old leads contacted' },
  { k: 're_fu', s: 're', label: 'Reactivation follow-ups sent', short: 'Follow-ups' },
  { k: 're_resp', s: 're', label: 'Leads who responded to reactivation', short: 'Responded' },
  { k: 're_conv', s: 're', label: 'Conversations restarted', short: 'Conversations' },
  { k: 're_booked', s: 're', label: 'Calls booked through reactivation', short: 'Calls booked', booked: true },
];
const M = {};
for (const m of METRICS) M[m.k] = m;
const COUNTED = METRICS.filter(m => !m.booked).map(m => m.k);
const SEC_KEYS = { in: [], out: [], re: [] };
for (const m of METRICS) SEC_KEYS[m.s].push(m.k);
const OUTREACH_KEYS = ['out_new', 'in_replied', 'in_fu1', 'in_fu2', 'out_fu1', 'out_fu2', 're_contacted', 're_fu'];
const REPLY_KEYS = ['in_back', 'out_replied', 're_resp'];
const CONV_KEYS = ['in_conv', 'out_conv', 're_conv'];
const FU_KEYS = ['in_fu1', 'in_fu2', 'out_fu1', 'out_fu2', 're_fu'];

const STAGES = ['New', 'Conversing', 'Follow-Up 1 Due', 'Follow-Up 2 Due', 'Interested', 'Booked', 'Nurture', 'Closed'];
const PRIORITIES = ['High', 'Medium', 'Low'];
const ATTENDANCE = ['Scheduled', 'Showed', 'No-Show', 'Cancelled', 'Rescheduled'];
const OUTCOMES = ['Pending', 'Won', 'Lost', 'Follow-Up Needed'];

const ROUTES = [
  { id: 'home', label: 'Dashboard', short: 'Home', icon: 'home' },
  { id: 'activity', label: 'Activity', short: 'Activity', icon: 'activity' },
  { id: 'reactivation', label: 'Reactivation', short: 'Reactivate', icon: 'revive' },
  { id: 'leads', label: 'Lead Follow-Ups', short: 'Leads', icon: 'leads' },
  { id: 'calls', label: 'Booked Calls', short: 'Calls', icon: 'calls' },
  { id: 'history', label: 'History', short: 'History', icon: 'history' },
  { id: 'analytics', label: 'Analytics', short: 'Stats', icon: 'chart' },
];
const ROUTE_IDS = ROUTES.map(r => r.id).concat('scorecard');

/* ───────────── 2. Utilities ───────────── */
const $ = (sel, root) => (root || document).querySelector(sel);
const pad = n => String(n).padStart(2, '0');
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function uid(prefix) { return (prefix || '') + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
function deepMerge(target, src) {
  for (const k of Object.keys(src)) {
    const v = src[k];
    if (isObj(v) && isObj(target[k])) deepMerge(target[k], v);
    else target[k] = clone(v);
  }
  return target;
}
function sumBy(list, field) { let s = 0; for (const x of list) s += Number(x[field]) || 0; return s; }
const NF = new Intl.NumberFormat('en-GB');
function n0(v) { return NF.format(Math.round(Number(v) || 0)); }
function n1(v) { return (Math.round((Number(v) || 0) * 10) / 10).toLocaleString('en-GB'); }
function money(v) {
  v = Number(v) || 0;
  const frac = Math.round(v * 100) % 100 !== 0;
  return '£' + v.toLocaleString('en-GB', { minimumFractionDigits: frac ? 2 : 0, maximumFractionDigits: 2 });
}
function pctNum(num, den) { return den ? (num / den) * 100 : null; }
function fmtPct(p) { if (p == null) return 'N/A'; const r = Math.round(p * 10) / 10; return (r % 1 ? r.toFixed(1) : String(r)) + '%'; }
function pct(num, den) { return fmtPct(pctNum(num, den)); }
function parseMoney(s) {
  const n = Number(String(s == null ? '' : s).replace(/[£,\s]/g, ''));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 0;
}
function str(v, max) { return String(v == null ? '' : v).trim().slice(0, max || 500); }
function slug(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-'); }
function normUser(s) {
  s = String(s == null ? '' : s).trim();
  const m = s.match(/tiktok\.com\/@([A-Za-z0-9._]+)/i);
  if (m) s = m[1];
  s = s.replace(/^@+/, '').replace(/[^A-Za-z0-9._]/g, '');
  return s.slice(0, 40);
}
function validDate(s) { s = String(s || ''); return /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(parseD(s)) ? s : ''; }
function validTime(s) { s = String(s || ''); return /^\d{2}:\d{2}$/.test(s) ? s : ''; }

/* ───────────── 3. Europe/London calendar logic ─────────────
   Every activity is filed under the Europe/London calendar date at the moment it happens.
   Intl handles GMT/BST changes; date arithmetic runs on plain calendar dates (UTC midnight)
   so a DST switch can never shift a day. */
const DTF = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
function london(ms) {
  const p = {};
  for (const x of DTF.formatToParts(new Date(ms == null ? Date.now() : ms))) p[x.type] = x.value;
  const h = p.hour === '24' ? '00' : p.hour;
  return { date: p.year + '-' + p.month + '-' + p.day, time: h + ':' + p.minute };
}
function todayKey() { return london().date; }
function parseD(s) { const a = String(s).split('-').map(Number); return Date.UTC(a[0], a[1] - 1, a[2]); }
function fmtD(ms) { const d = new Date(ms); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
function addDays(s, n) { return fmtD(parseD(s) + n * 86400000); }
function dow(s) { return new Date(parseD(s)).getUTCDay(); }
function weekStart(s) { return addDays(s, -((dow(s) + 6) % 7)); }
function diffDays(a, b) { return Math.round((parseD(b) - parseD(a)) / 86400000); }
function monthStart(s) { return s.slice(0, 8) + '01'; }
function monthEnd(s) { const a = s.split('-').map(Number); return fmtD(Date.UTC(a[0], a[1], 0)); }
function addMonths(ym, n) { const a = ym.split('-').map(Number); const d = new Date(Date.UTC(a[0], a[1] - 1 + n, 1)); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1); }
function eachDay(a, b) { const out = []; if (!a || !b || a > b) return out; for (let d = a; d <= b; d = addDays(d, 1)) out.push(d); return out; }
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DSH = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MSH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function fmtLong(s) { const a = s.split('-').map(Number); return DAYS[dow(s)] + ' ' + a[2] + ' ' + MONTHS[a[1] - 1] + ' ' + a[0]; }
function fmtShort(s) { if (!s) return ''; const a = s.split('-').map(Number); return DSH[dow(s)] + ' ' + a[2] + ' ' + MSH[a[1] - 1]; }
function fmtShortY(s) { return fmtShort(s) + ' ' + s.slice(0, 4); }
function fmtDM(s) { if (!s) return ''; const a = s.split('-').map(Number); return a[2] + ' ' + MSH[a[1] - 1]; }
function fmtMonth(ym) { const a = ym.split('-').map(Number); return MONTHS[a[1] - 1] + ' ' + a[0]; }
function fmtStamp(ms) { const l = london(ms); return fmtDM(l.date) + ' ' + l.time; }
function rangeText(a, b) { return a === b ? fmtShortY(a) : fmtShort(a) + ' – ' + fmtShortY(b); }

/* Icons (inline, stroke = currentColor) */
const PATHS = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  revive: '<path d="M3 12a9 9 0 1 0 2.64-6.36L3 8.3"/><path d="M3 3v5.3h5.3"/>',
  leads: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="m16 11 2 2 4-4"/>',
  calls: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m9 16 2 2 4-4"/>',
  history: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  chart: '<path d="M3 3v18h18"/><path d="M8 17v-5M13 17V8M18 17v-8"/>',
  score: '<path d="M9 3h6l1 3H8z"/><rect x="4" y="5" width="16" height="16" rx="2"/><path d="M8 11h8M8 15h5"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  gear: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  ext: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
  alert: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
};
function icon(name, size) {
  const s = size || 18;
  return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (PATHS[name] || '') + '</svg>';
}
