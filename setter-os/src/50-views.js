/* ───────────── 9. Views: Dashboard, Activity, Reactivation, Leads, Booked Calls ───────────── */
function introCard() {
  if (prefs().introDismissed || !dataReady() || hasAnyData()) return '';
  return '<section class="card intro" data-key="intro"><div class="card-h"><h2 class="card-t">Welcome to SETTER OS</h2><button class="b-link" data-act="intro-ok">Got it</button></div><ul>' +
    '<li>Tap <b>+1</b> every time you finish an activity. Every tap saves on its own; there is nothing to submit.</li>' +
    '<li>Made a mistake? Tap the undo arrow on that counter, or tap the number to type the correct count.</li>' +
    '<li>At midnight UK time the counters start again at zero. Every past day stays in History and can still be edited.</li>' +
    '<li>Log appointments in Booked Calls (or tap +1 on a “calls booked” counter). Each call is counted once, on the day you booked it.</li>' +
    '<li>Lead Follow-Ups is only for prospects who need an individual follow-up, not everyone you message.</li></ul></section>';
}
function vHome() {
  const d = today;
  const R = rangeData(d, d);
  const lb = leadBuckets('');
  const ws = weekStart(d), we = addDays(ws, 6);
  const W = rangeData(ws, we), WA = apptData(ws, we);
  const ready = dataReady();
  const v = x => ready ? n0(x) : '…';
  return introCard() +
    '<section class="home-top" data-key="home-top"><div class="card hero"><div class="eyebrow">' + fmtLong(d) + '</div>' +
    '<div class="hero-row"><div><div class="hero-n">' + v(R.activity) + '</div><div class="hero-l">total activity today</div></div>' +
    '<div class="hero-split"><span>' + secDot('in') + 'Inbound<b>' + v(R.sec.in) + '</b></span><span>' + secDot('out') + 'Outbound<b>' + v(R.sec.out) + '</b></span><span>' + secDot('re') + 'Reactivation<b>' + v(R.sec.re) + '</b></span></div></div>' +
    '<div class="hero-sub">Outreach ' + v(R.outreach) + ' · Replies ' + v(R.replies) + ' · Conversations ' + v(R.conv) + ' · Follow-ups ' + v(R.fu) + '</div></div>' +
    '<div class="kpis">' +
    kpi('Calls booked today', v(R.uniqueBooked), R.c.in_booked + ' inbound · ' + R.c.out_booked + ' outbound' + (R.c.re_booked ? ' · ' + R.c.re_booked + ' reactivation-assisted' : ''), '', '#calls') +
    kpi('Conversations today', v(R.conv), R.c.in_conv + ' in · ' + R.c.out_conv + ' out · ' + R.c.re_conv + ' reactivation') +
    kpi('Follow-ups due', v(lb.overdue.length + lb.today.length), lb.overdue.length + ' overdue · ' + lb.today.length + ' due today', lb.overdue.length ? 'bad' : '', '#leads') +
    kpi('This week (Mon–Sun)', v(W.uniqueBooked) + ' booked', WA.showed + ' showed · ' + money(WA.cash) + ' cash', '', '#scorecard') +
    '</div></section>' +
    attentionCard(lb) + targetsCard(R) +
    '<section class="ctr-cols" data-key="home-ctrs">' + counterSection('in', d) + counterSection('out', d) + '</section>' +
    '<section class="home-bottom" data-key="home-bottom">' + reactSummary(R) + notesCard(d, 'Today’s notes') + '</section>';
}
function attentionCard(lb) {
  const needs = allCalls().filter(needsUpdate);
  const missing = allCalls().filter(c => c.quick || missingDetails(c));
  const appts = allCalls().filter(c => c.apptDate === today && c.attendance !== 'Cancelled').sort((a, b) => (a.apptTime || '99').localeCompare(b.apptTime || '99'));
  if (!lb.overdue.length && !lb.today.length && !needs.length && !missing.length && !appts.length) return '';
  const leadRow = l => '<div class="attn-row" data-key="ar-' + l.id + '"><div class="grow">' + tiktokLink(l.username) + '<span class="pill">' + (l.source === 'in' ? 'Inbound' : 'Outbound') + '</span>' +
    (l.nextDate < today ? '<span class="pill bad">' + diffDays(l.nextDate, today) + 'd overdue</span>' : '<span class="pill acc">Today' + (l.nextTime ? ' ' + l.nextTime : '') + '</span>') +
    '<span class="muted small">' + esc(l.stage) + '</span></div><button class="b-pri sm" data-act="lead-fu" data-id="' + l.id + '">' + icon('check', 16) + 'Followed up</button></div>';
  let html = '<section class="card attn" data-key="attn"><div class="card-h"><h2 class="card-t">Needs attention</h2><a class="b-link" href="#leads">All follow-ups</a></div>';
  if (lb.overdue.length) html += '<div class="attn-group"><div class="attn-h"><span class="pill bad">' + lb.overdue.length + '</span>Overdue follow-ups</div>' + lb.overdue.slice(0, 3).map(leadRow).join('') + (lb.overdue.length > 3 ? '<a class="b-link" href="#leads">+' + (lb.overdue.length - 3) + ' more overdue</a>' : '') + '</div>';
  if (lb.today.length) html += '<div class="attn-group"><div class="attn-h"><span class="pill acc">' + lb.today.length + '</span>Due today</div>' + lb.today.slice(0, 3).map(leadRow).join('') + (lb.today.length > 3 ? '<a class="b-link" href="#leads">+' + (lb.today.length - 3) + ' more due today</a>' : '') + '</div>';
  if (appts.length) html += '<div class="attn-group"><div class="attn-h">Appointments today</div>' + appts.slice(0, 4).map(c => '<div class="attn-row" data-key="ap-' + c.id + '"><div class="grow"><b>' + (c.apptTime || 'Time not set') + '</b><span>' + (esc(c.name) || '') + '</span>' + (c.username ? tiktokLink(c.username) : '') + srcPill(c) + '</div><button class="b-sec sm" data-act="call-edit" data-id="' + c.id + '">Open</button></div>').join('') + '</div>';
  if (needs.length) html += '<div class="attn-row" data-key="attn-upd"><div class="grow"><span class="pill warn">' + needs.length + '</span>past appointment' + (needs.length === 1 ? '' : 's') + ' still marked Scheduled. Record who showed.</div><button class="b-sec sm" data-act="calls-tab" data-v="needs">Update</button></div>';
  if (missing.length) html += '<div class="attn-row" data-key="attn-miss"><div class="grow"><span class="pill warn">' + missing.length + '</span>booked call' + (missing.length === 1 ? '' : 's') + ' missing a name or appointment date.</div><button class="b-sec sm" data-act="calls-tab" data-v="needs">Add details</button></div>';
  return html + '</section>';
}
function targetsCard(R) {
  const t = targets();
  const items = [
    { k: 'out_new', label: 'Outbound DMs', val: R.c.out_new },
    { k: 'conv', label: 'Conversations', val: R.conv },
    { k: 'booked', label: 'Calls booked', val: R.uniqueBooked },
  ];
  if (!items.some(i => Number(t[i.k]) > 0)) {
    return '<section class="card targets empty" data-key="targets"><div><h2 class="card-t">Daily targets</h2><p class="muted small">Set targets for outbound DMs, conversations and calls booked to track your progress here.</p></div><button class="b-sec" data-act="targets">Set targets</button></section>';
  }
  return '<section class="card targets" data-key="targets"><div class="card-h"><h2 class="card-t">Daily targets</h2><button class="b-link" data-act="targets">Edit targets</button></div><div class="tg-grid">' +
    items.map(i => {
      const tv = Number(t[i.k]) || 0;
      if (!tv) return '<div class="tg"><div class="tg-top"><span>' + i.label + '</span><span class="muted">No target</span></div><div class="bar"><i style="width:0"></i></div></div>';
      const p = i.val / tv;
      return '<div class="tg"><div class="tg-top"><span>' + i.label + '</span><span><b>' + n0(i.val) + '</b> / ' + n0(tv) + '</span></div><div class="bar' + (p >= 1 ? ' good' : '') + '"><i style="width:' + Math.min(100, p * 100) + '%"></i></div><div class="tg-pct' + (p >= 1 ? ' good' : '') + '">' + (p >= 1 ? 'Target hit' : Math.round(p * 100) + '% · ' + n0(tv - i.val) + ' to go') + '</div></div>';
    }).join('') + '</div></section>';
}
function reactSummary(R) {
  const c = R.c;
  return '<section class="card" data-key="react-sum"><div class="card-h"><h2 class="card-t">' + secDot('re') + ' Reactivation today</h2><a class="b-link" href="#reactivation">Open</a></div>' +
    '<div class="sumgrid"><div><span>Old leads contacted</span><b>' + n0(c.re_contacted) + '</b></div><div><span>Follow-ups</span><b>' + n0(c.re_fu) + '</b></div><div><span>Responded</span><b>' + n0(c.re_resp) + '</b></div><div><span>Conversations</span><b>' + n0(c.re_conv) + '</b></div><div><span>Calls booked</span><b>' + n0(c.re_booked) + '</b></div><div><span>Total</span><b>' + n0(R.sec.re) + '</b></div></div>' +
    '<p class="muted small">Use the Reactivation tab or Quick log to tap these.</p></section>';
}
function notesCard(date, title) {
  const n = (E.days[date] && E.days[date].notes) || {};
  const f = (key, label, ph) => '<div class="field"><label for="note-' + key + '-' + date + '">' + label + '</label><textarea id="note-' + key + '-' + date + '" rows="2" data-input="note" data-date="' + date + '" data-f="' + key + '" placeholder="' + ph + '">' + esc(n[key] || '') + '</textarea></div>';
  return '<section class="card notes" data-key="notes-' + date + '"><div class="card-h"><h2 class="card-t">' + title + '</h2><span class="muted small">Saves as you type</span></div>' +
    f('worked', 'What worked', 'Openers or angles that got replies') + f('bad', 'What went badly', 'Where conversations stalled') + f('improve', 'What to improve tomorrow', 'One thing to change tomorrow') + '</section>';
}
function dateNav(d) {
  const label = d === today ? 'Today' : d === addDays(today, -1) ? 'Yesterday' : fmtShort(d);
  return '<div class="datenav" data-key="datenav"><button class="b-icon" data-act="day-step" data-v="-1" aria-label="Previous day">' + icon('left') + '</button>' +
    '<div class="datenav-l"><b>' + label + '</b><span>' + fmtLong(d) + '</span></div>' +
    '<button class="b-icon" data-act="day-step" data-v="1" aria-label="Next day"' + (d >= today ? ' disabled' : '') + '>' + icon('right') + '</button>' +
    (d !== today ? '<button class="b-sec sm" data-act="day-today">Back to today</button>' : '') + '</div>';
}
function vActivity() {
  const d = S.actDate || today;
  return dateNav(d) +
    (d !== today ? banner('warn', 'You are logging to <b>' + fmtLong(d) + '</b>. Taps here are saved to that date, not today.') : '') +
    '<section class="ctr-cols" data-key="act-ctrs">' + counterSection('in', d) + counterSection('out', d) + '</section>' +
    '<p class="foot-note">A conversation means a meaningful back-and-forth with a prospect, not just a message sent. Calls booked come from the Booked Calls table, so each booking is counted once, on the date it was booked.</p>';
}
function vReact() {
  const d = S.actDate || today;
  const ws = weekStart(d), we = addDays(ws, 6);
  const R = rangeData(d, d), W = rangeData(ws, we);
  const recent = allCalls().filter(c => c.reactivation).sort((a, b) => b.dateBooked.localeCompare(a.dateBooked) || b.createdAt - a.createdAt).slice(0, 6);
  const dayLbl = d === today ? 'Today' : fmtShort(d);
  const wkLbl = ws === weekStart(today) ? 'This week' : 'Week of ' + fmtDM(ws);
  return dateNav(d) +
    '<p class="lede">Track restarted conversations with leads who went quiet. A reactivation-assisted booking keeps the lead’s original inbound or outbound source, so the call is still only counted once.</p>' +
    '<div class="grid-2" data-key="react-grid">' + counterSection('re', d) + '<div class="stack">' +
    '<section class="card"><div class="card-h"><h2 class="card-t">Daily and weekly totals</h2><span class="muted small">' + rangeText(ws, we) + '</span></div><div class="tbl-wrap"><table class="tbl compact"><thead><tr><th>Metric</th><th class="num">' + dayLbl + '</th><th class="num">' + wkLbl + '</th></tr></thead><tbody>' +
    SEC_KEYS.re.map(k => '<tr><td>' + M[k].label + '</td><td class="num">' + n0(R.c[k]) + '</td><td class="num">' + n0(W.c[k]) + '</td></tr>').join('') +
    '<tr class="tot"><td>Total reactivation activity</td><td class="num">' + n0(R.sec.re) + '</td><td class="num">' + n0(W.sec.re) + '</td></tr></tbody></table></div></section>' +
    '<section class="card"><div class="card-h"><h2 class="card-t">' + wkLbl + '’s rates</h2><span class="tag act">Period activity ratio</span></div>' +
    ratioRow('Reactivation response rate', W.c.re_resp, W.c.re_contacted, 'Responded', 'Old leads contacted') +
    ratioRow('Reactivation booking rate', W.c.re_booked, W.c.re_contacted, 'Calls booked', 'Old leads contacted') + '</section>' +
    '<section class="card"><div class="card-h"><h2 class="card-t">Recent reactivation-assisted bookings</h2><a class="b-link" href="#calls">All calls</a></div>' +
    (recent.length ? '<div class="tbl-wrap"><table class="tbl compact"><tbody>' + recent.map(c => '<tr><td>' + (esc(c.name) || tiktokLink(c.username)) + '</td><td>' + (c.source === 'in' ? 'Inbound' : 'Outbound') + '</td><td class="nowrap">' + fmtShort(c.dateBooked) + '</td><td>' + esc(c.attendance) + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="muted small">None yet. Tap +1 on “Calls booked through reactivation”, or tick “Reactivation-assisted” when adding a booked call.</p>') +
    '</section></div></div>';
}

/* Lead Follow-Ups */
function leadCard(l) {
  const nowT = london().time;
  let due;
  if (l.completed) due = '<span class="pill good">Completed' + (l.completedAt ? ' ' + fmtDM(london(l.completedAt).date) : '') + '</span>';
  else if (!l.nextDate) due = '<span class="pill">No follow-up date</span>';
  else if (l.nextDate < today) { const n = diffDays(l.nextDate, today); due = '<span class="pill bad">' + n + ' day' + (n > 1 ? 's' : '') + ' overdue</span><span class="muted">was due ' + fmtShort(l.nextDate) + (l.nextTime ? ' ' + l.nextTime : '') + '</span>'; }
  else if (l.nextDate === today) due = '<span class="pill acc">Due today' + (l.nextTime ? ' · ' + l.nextTime : '') + '</span>' + (l.nextTime && l.nextTime <= nowT ? '<span class="pill warn">Time passed</span>' : '');
  else due = '<span class="muted">Next follow-up: ' + relDate(l.nextDate) + (l.nextTime ? ' · ' + l.nextTime : '') + '</span>';
  const overdue = !l.completed && l.nextDate && l.nextDate < today;
  return '<article class="lead' + (overdue ? ' overdue' : '') + '" data-key="lead-' + l.id + '"><div class="lead-h"><span class="prio p-' + l.priority.toLowerCase() + '" title="' + l.priority + ' priority" aria-label="' + l.priority + ' priority"></span>' + tiktokLink(l.username) +
    '<span class="pill"><i class="sw" style="background:' + SECTIONS[l.source].color + '"></i>' + (l.source === 'in' ? 'Inbound' : 'Outbound') + '</span>' + (l.reactivation ? '<span class="pill"><i class="sw" style="background:var(--s-re)"></i>Reactivation</span>' : '') + '<span class="pill">' + esc(l.stage) + '</span></div>' +
    '<div class="lead-due">' + due + (l.fuCount ? '<span class="muted small">· ' + l.fuCount + ' follow-up' + (l.fuCount > 1 ? 's' : '') + ' logged</span>' : '') + '</div>' +
    (l.notes ? '<p class="lead-notes">' + esc(l.notes) + '</p>' : '') +
    '<div class="lead-acts">' + (l.completed ? '<button class="b-sec sm" data-act="lead-reopen" data-id="' + l.id + '">Reopen</button>' :
      '<button class="b-pri sm" data-act="lead-fu" data-id="' + l.id + '">' + icon('check', 16) + 'Followed up</button><button class="b-sec sm" data-act="lead-resched" data-id="' + l.id + '">Reschedule</button>') +
    '<button class="b-sec sm" data-act="lead-edit" data-id="' + l.id + '">Edit / notes</button>' + (l.completed ? '' : '<button class="b-ghost sm" data-act="lead-done" data-id="' + l.id + '">Mark complete</button>') + '</div></article>';
}
function leadGroup(title, list, cls, key) {
  if (!list.length) return '';
  return '<section class="group" data-key="lg-' + key + '"><h2 class="group-h ' + cls + '">' + title + '<span class="count">' + list.length + '</span></h2><div class="lead-list">' + list.map(leadCard).join('') + '</div></section>';
}
function vLeads() {
  const q = normUser(S.leadsUI.q).toLowerCase();
  const lb = leadBuckets(q);
  const total = allLeads().length;
  let html = '<div class="toolbar" data-key="lead-tools"><div class="search">' + icon('search') + '<input id="lead-search" type="search" placeholder="Search TikTok usernames" value="' + esc(S.leadsUI.q) + '" data-input="lead-search" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Search TikTok usernames"></div>' +
    '<button class="b-pri" data-act="lead-add">' + icon('plus') + 'Add lead</button></div>' +
    '<div class="lead-sum" data-key="lead-sum"><span class="pill bad">' + lb.overdue.length + ' overdue</span><span class="pill acc">' + lb.today.length + ' due today</span><span class="pill">' + lb.upcoming.length + ' upcoming</span><span class="pill good">' + lb.done.length + ' completed</span></div>';
  if (total > 1500) html += banner('warn', 'You have ' + total + ' leads saved. Download a backup, then clear completed leads older than 90 days in Settings to keep things fast.');
  if (!total) return html + '<div class="empty" data-key="lead-empty"><b>No follow-up leads yet</b><span>Add a prospect who needs an individual follow-up or special attention. You don’t need to add everyone you message.</span><button class="b-pri" data-act="lead-add">' + icon('plus') + 'Add your first lead</button></div>';
  html += leadGroup('Overdue', lb.overdue, 'bad', 'over') + leadGroup('Due today', lb.today, 'acc', 'today') + leadGroup('Upcoming', lb.upcoming, '', 'up');
  if (q && !lb.overdue.length && !lb.today.length && !lb.upcoming.length && !lb.done.length) html += '<div class="empty" data-key="lead-none"><b>No leads match “' + esc(S.leadsUI.q) + '”</b></div>';
  if (lb.done.length) {
    html += '<section class="group" data-key="lg-done"><h2 class="group-h">Completed<span class="count">' + lb.done.length + '</span><button class="b-link" data-act="leads-done-toggle">' + (S.leadsUI.showDone || q ? 'Hide' : 'Show') + '</button></h2>' +
      (S.leadsUI.showDone || q ? '<div class="lead-list">' + lb.done.slice(0, 100).map(leadCard).join('') + '</div>' + (lb.done.length > 100 ? '<p class="muted small">Showing the 100 most recent. Search to find older ones.</p>' : '') : '') + '</section>';
  }
  return html;
}

/* Booked Calls */
function callsPeriod() { return presetRange(S.callsUI.period, S.callsUI.from, S.callsUI.to); }
function attSelect(c) { return '<select id="att-' + c.id + '" class="sel att-' + slug(c.attendance) + '" data-change="call-att" data-id="' + c.id + '" aria-label="Attendance">' + ATTENDANCE.map(a => '<option' + (a === c.attendance ? ' selected' : '') + '>' + a + '</option>').join('') + '</select>'; }
function outSelect(c) { return '<select id="out-' + c.id + '" class="sel out-' + slug(c.outcome) + '" data-change="call-out" data-id="' + c.id + '" aria-label="Sales outcome">' + OUTCOMES.map(a => '<option' + (a === c.outcome ? ' selected' : '') + '>' + a + '</option>').join('') + '</select>'; }
function apptText(c) { return c.apptDate ? fmtShort(c.apptDate) + (c.apptTime ? ' · ' + c.apptTime : '') : '<span class="pill warn">Not set</span>'; }
function callRow(c) {
  return '<tr data-key="cr-' + c.id + '"><td><div class="who">' + (esc(c.name) || '<span class="muted">No name</span>') + (c.reported ? ' <span class="flag rep">User-reported</span>' : '') + '</div><div class="sub">' + tiktokLink(c.username) + '</div></td>' +
    '<td>' + srcPill(c) + '</td><td class="nowrap">' + fmtShort(c.dateBooked) + '</td><td class="nowrap">' + apptText(c) + (c.reschedules.length ? '<div class="sub">Rescheduled ×' + c.reschedules.length + '</div>' : '') + '</td>' +
    '<td>' + (esc(c.closer) || '<span class="muted">—</span>') + '</td><td>' + attSelect(c) + '</td><td>' + outSelect(c) + '</td>' +
    '<td class="num">' + money(c.dealValue) + '</td><td class="num">' + money(c.cash) + '</td><td class="notes-cell" title="' + esc(c.notes) + '">' + esc(c.notes) + '</td>' +
    '<td><button class="b-sec sm" data-act="call-edit" data-id="' + c.id + '">Edit</button></td></tr>';
}
function callCard(c) {
  return '<article class="call" data-key="cc-' + c.id + '"><div class="call-h"><div><div class="who">' + (esc(c.name) || '<span class="muted">No name yet</span>') + (c.reported ? ' <span class="flag rep">User-reported</span>' : '') + '</div><div class="sub">' + tiktokLink(c.username) + '</div></div><div class="pills">' + srcPill(c) + '</div></div>' +
    '<div class="call-meta"><div><span class="k">Booked on</span>' + fmtShort(c.dateBooked) + '</div><div><span class="k">Appointment</span>' + apptText(c) + '</div>' +
    (c.closer ? '<div><span class="k">Closer</span>' + esc(c.closer) + '</div>' : '') + (c.reschedules.length ? '<div><span class="k">Rescheduled</span>×' + c.reschedules.length + (c.origAppt && c.origAppt.date ? ' (first: ' + fmtDM(c.origAppt.date) + ')' : '') + '</div>' : '') + '</div>' +
    '<div class="call-sel"><div class="field"><label for="att-' + c.id + '">Attendance</label>' + attSelect(c) + '</div><div class="field"><label for="out-' + c.id + '">Sales outcome</label>' + outSelect(c) + '</div></div>' +
    '<div class="call-money"><span>Deal value <b>' + money(c.dealValue) + '</b></span><span>Cash collected <b>' + money(c.cash) + '</b></span></div>' +
    (c.notes ? '<p class="lead-notes">' + esc(c.notes) + '</p>' : '') +
    '<div class="call-acts"><button class="b-sec sm" data-act="call-edit" data-id="' + c.id + '">Edit details</button>' + (isOpen(c) ? '<button class="b-ghost sm" data-act="call-resched" data-id="' + c.id + '">Reschedule</button>' : '') + '</div></article>';
}
function callList(tab, q) {
  let list = allCalls();
  if (q) list = list.filter(c => (c.name + ' ' + c.username).toLowerCase().indexOf(q) >= 0);
  const byAppt = (a, b) => (a.apptDate || '9999').localeCompare(b.apptDate || '9999') || (a.apptTime || '99').localeCompare(b.apptTime || '99');
  if (tab === 'upcoming') return list.filter(c => isOpen(c) && (!c.apptDate || c.apptDate >= today)).sort(byAppt);
  if (tab === 'needs') return list.filter(c => needsUpdate(c) || c.quick || missingDetails(c)).sort(byAppt);
  return list.sort((a, b) => (b.apptDate || b.dateBooked).localeCompare(a.apptDate || a.dateBooked) || b.createdAt - a.createdAt);
}
function vCalls() {
  const ui = S.callsUI;
  const rg = callsPeriod();
  const R = rangeData(rg.a, rg.b);
  const AP = apptData(rg.a, rg.b);
  const q = ui.q.trim().toLowerCase().replace(/^@/, '');
  const counts = { upcoming: callList('upcoming', '').length, needs: callList('needs', '').length, all: allCalls().length };
  const list = callList(ui.tab, q);
  const shown = list.slice(0, ui.limit);
  let html = '<div class="toolbar" data-key="calls-tools">' + chips('calls', ['week', 'lastweek', 'month', 'all', 'custom'], ui.period) + '<button class="b-pri" data-act="call-add">' + icon('plus') + 'Add booked call</button></div>' +
    (ui.period === 'custom' ? rangeInputs('calls', rg) : '') +
    '<section class="tiles" data-key="calls-tiles">' +
    tile('Calls booked', n0(R.uniqueBooked), R.c.in_booked + ' inbound · ' + R.c.out_booked + ' outbound' + (R.c.re_booked ? ' · ' + R.c.re_booked + ' reactivation-assisted' : '')) +
    tile('Showed', n0(AP.showed), 'Show-up ' + pct(AP.showed, AP.showed + AP.noShow), 'good') +
    tile('No-shows', n0(AP.noShow), 'of ' + n0(AP.showed + AP.noShow) + ' completed', 'bad') +
    tile('Cancelled', n0(AP.cancelled), AP.reschedEvents ? AP.reschedEvents + ' rescheduled' : '', 'bad') +
    tile('Deals won', n0(AP.won), 'Closing rate ' + pct(AP.won, AP.showed), 'good') +
    tile('Deal value', money(AP.dealValue), 'won deals') +
    tile('Cash collected', money(AP.cash), 'actually paid so far') + '</section>' +
    '<p class="foot-note" data-key="calls-note">' + rg.label + ' (' + rangeText(rg.a, rg.b) + '). Calls booked are counted by <b>booking date</b>; attendance, deals and cash by <b>appointment date</b>. Cancelled and rescheduled calls stay counted as booked.</p>' +
    '<div class="tabs" role="group" aria-label="Which calls" data-key="calls-tabs">' +
    [['upcoming', 'Upcoming'], ['needs', 'Needs update'], ['all', 'All calls']].map(t => '<button data-act="calls-tab" data-v="' + t[0] + '" aria-pressed="' + (ui.tab === t[0]) + '">' + t[1] + ' (' + counts[t[0]] + ')</button>').join('') + '</div>' +
    '<div class="search" data-key="calls-search">' + icon('search') + '<input id="call-search" type="search" placeholder="Search name or TikTok username" value="' + esc(ui.q) + '" data-input="call-search" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Search calls"></div>';
  if (!list.length) {
    const msg = !allCalls().length ? '<b>No booked calls yet</b><span>Add an appointment when a prospect books. It counts once, as inbound or outbound, on the day you booked it.</span><button class="b-pri" data-act="call-add">' + icon('plus') + 'Add booked call</button>'
      : ui.tab === 'upcoming' ? '<b>No upcoming appointments</b>' : ui.tab === 'needs' ? '<b>Nothing needs updating</b><span>Every past appointment has an attendance result.</span>' : '<b>No calls match your search</b>';
    return html + '<div class="empty" data-key="calls-empty">' + msg + '</div>';
  }
  if (S.wide) html += '<div class="card tbl-wrap" data-key="calls-table" style="padding:4px 6px"><table class="tbl"><thead><tr><th>Prospect</th><th>Source</th><th>Booked</th><th>Appointment</th><th>Closer</th><th>Attendance</th><th>Outcome</th><th class="num">Deal</th><th class="num">Cash</th><th>Notes</th><th></th></tr></thead><tbody>' + shown.map(callRow).join('') + '</tbody></table></div>';
  else html += '<div class="call-list" data-key="calls-cards">' + shown.map(callCard).join('') + '</div>';
  if (list.length > shown.length) html += '<button class="b-sec" data-act="calls-more" data-key="calls-more">Show more (' + (list.length - shown.length) + ' more)</button>';
  return html;
}
