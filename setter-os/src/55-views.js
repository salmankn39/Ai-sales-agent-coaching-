/* ───────────── 10. Views: History, Analytics, Weekly Scorecard ───────────── */
function histRange() { return presetRange(S.hist.preset, S.hist.from, S.hist.to); }
function calendar(ym, rg) {
  const first = ym + '-01';
  const start = weekStart(first), end = addDays(weekStart(monthEnd(first)), 6);
  const days = eachDay(start, end);
  const acts = days.map(d => rangeData(d, d).activity);
  const max = Math.max(1, ...acts);
  let cells = DSH.slice(1).concat('Sun').map(x => '<div class="dh">' + x + '</div>').join('');
  days.forEach((d, i) => {
    const a = acts[i];
    const lvl = a ? Math.max(1, Math.ceil(a / max * 4)) : 0;
    const bk = (E.bookedBy[d] || []).length;
    const cls = 'cd l' + lvl + (d.slice(0, 7) !== ym ? ' om' : '') + (d === today ? ' today' : '') + (d >= rg.a && d <= rg.b ? ' inr' : '');
    cells += '<button class="' + cls + '" data-act="hist-day" data-date="' + d + '"' + (d > today ? ' disabled' : '') + ' aria-label="' + fmtLong(d) + ': ' + a + ' activities' + (bk ? ', ' + bk + ' calls booked' : '') + '"><span>' + Number(d.slice(8)) + '</span>' + (a ? '<span class="cn">' + n0(a) + '</span>' : '') + (bk ? '<i class="bk"></i>' : '') + '</button>';
  });
  return '<div class="cal-h"><button class="b-icon sm" data-act="cal-month" data-v="-1" aria-label="Previous month">' + icon('left') + '</button><b>' + fmtMonth(ym) + '</b><button class="b-icon sm" data-act="cal-month" data-v="1" aria-label="Next month"' + (ym >= today.slice(0, 7) ? ' disabled' : '') + '>' + icon('right') + '</button></div>' +
    '<div class="cal">' + cells + '</div><div class="cal-legend"><span><i style="background:rgba(61,139,253,.3)"></i>Activity (darker = busier)</span><span><i style="background:var(--good);border-radius:50%"></i>Calls booked</span><span>Tap a day to see or edit it</span></div>';
}
function metricTable(R, AP) {
  let rows = '';
  for (const sec of ['in', 'out', 're']) {
    rows += '<tr class="grp"><td colspan="2">' + secDot(sec) + ' ' + SECTIONS[sec].name + '</td></tr>';
    for (const k of SEC_KEYS[sec]) rows += '<tr><td>' + M[k].label + (k === 're_booked' ? ' <span class="muted small">(also under original source)</span>' : '') + '</td><td class="num">' + n0(R.c[k]) + '</td></tr>';
  }
  rows += '<tr class="grp"><td colspan="2">Appointments (by appointment date)</td></tr>' +
    [['Showed', AP.showed], ['No-shows', AP.noShow], ['Cancelled', AP.cancelled], ['Rescheduled (moved)', AP.reschedEvents], ['Deals won', AP.won]].map(r => '<tr><td>' + r[0] + '</td><td class="num">' + n0(r[1]) + '</td></tr>').join('') +
    '<tr><td>Deal value</td><td class="num">' + money(AP.dealValue) + '</td></tr><tr><td>Cash collected</td><td class="num">' + money(AP.cash) + '</td></tr>';
  return '<div class="tbl-wrap"><table class="tbl compact"><tbody>' + rows + '</tbody></table></div>';
}
function vHistory() {
  const rg = histRange();
  const R = rangeData(rg.a, rg.b), AP = apptData(rg.a, rg.b);
  const ym = S.hist.month || rg.b.slice(0, 7);
  const days = eachDay(rg.a, rg.b > today ? today : rg.b).reverse();
  const list = days.map(d => {
    const r = rangeData(d, d);
    const n = (E.days[d] && E.days[d].notes) || {};
    const hasNotes = !!(n.worked || n.bad || n.improve);
    return '<tr data-key="hd-' + d + '"><td><button class="rowlink" data-act="hist-day" data-date="' + d + '">' + fmtShortY(d) + '</button></td><td class="num">' + n0(r.activity) + '</td><td class="num">' + n0(r.c.out_new) + '</td><td class="num">' + n0(r.c.in_replied) + '</td><td class="num">' + n0(r.conv) + '</td><td class="num">' + n0(r.uniqueBooked) + '</td><td>' + (hasNotes ? '<span class="pill">Notes</span>' : '') + '</td></tr>';
  }).join('');
  return chips('hist', ['today', 'yesterday', 'last7', 'week', 'lastweek', 'month', 'custom'], S.hist.preset) +
    (S.hist.preset === 'custom' ? rangeInputs('hist', rg) : '') +
    '<div class="grid-hist" data-key="hist-grid"><section class="card">' + calendar(ym, rg) + '</section>' +
    '<section class="card"><div class="card-h"><h2 class="card-t">' + rg.label + '</h2><span class="muted small">' + rangeText(rg.a, rg.b) + '</span></div>' +
    '<div class="sumgrid"><div><span>Total activity</span><b>' + n0(R.activity) + '</b></div><div><span>Outreach</span><b>' + n0(R.outreach) + '</b></div><div><span>Replies</span><b>' + n0(R.replies) + '</b></div><div><span>Conversations</span><b>' + n0(R.conv) + '</b></div><div><span>Calls booked</span><b>' + n0(R.uniqueBooked) + '</b></div><div><span>Cash collected</span><b>' + money(AP.cash) + '</b></div></div>' +
    metricTable(R, AP) + '</section></div>' +
    '<section class="card" data-key="hist-days"><div class="card-h"><h2 class="card-t">Day by day</h2><span class="muted small">Tap a date to see every metric or fix a count</span></div>' +
    (days.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th class="num">Total</th><th class="num">Outbound DMs</th><th class="num">Inbound replied</th><th class="num">Conversations</th><th class="num">Calls booked</th><th></th></tr></thead><tbody>' + list + '</tbody></table></div>' : '<p class="muted">No past days in this range yet.</p>') + '</section>';
}

/* Analytics */
function anRange() { return presetRange(S.an.preset, S.an.from, S.an.to); }
function funnelCard(sec, R) {
  const c = R.c;
  let rows;
  if (sec === 'in') rows = [
    ['Reply coverage (you replied)', c.in_replied, c.in_new, 'Inbound DMs replied to', 'New inbound DMs'],
    ['Reply-back rate', c.in_back, c.in_replied, 'Prospects who replied back', 'Inbound DMs replied to'],
    ['Conversation rate', c.in_conv, c.in_new, 'Conversations', 'New inbound DMs'],
    ['DM-to-booking rate', c.in_booked, c.in_new, 'Calls booked', 'New inbound DMs'],
    ['Conversation-to-booking rate', c.in_booked, c.in_conv, 'Calls booked', 'Conversations'],
  ];
  else if (sec === 'out') rows = [
    ['Reply rate', c.out_replied, c.out_new, 'Replies', 'Outbound DMs'],
    ['Conversation rate', c.out_conv, c.out_new, 'Conversations', 'Outbound DMs'],
    ['DM-to-booking rate', c.out_booked, c.out_new, 'Calls booked', 'Outbound DMs'],
    ['Conversation-to-booking rate', c.out_booked, c.out_conv, 'Calls booked', 'Conversations'],
  ];
  else rows = [
    ['Reactivation response rate', c.re_resp, c.re_contacted, 'Responded', 'Old leads contacted'],
    ['Conversation rate', c.re_conv, c.re_contacted, 'Conversations restarted', 'Old leads contacted'],
    ['Reactivation booking rate', c.re_booked, c.re_contacted, 'Calls booked', 'Old leads contacted'],
    ['Conversation-to-booking rate', c.re_booked, c.re_conv, 'Calls booked', 'Conversations restarted'],
  ];
  const fu = sec === 're' ? 'Reactivation follow-ups: ' + n0(c.re_fu) : 'Follow-ups sent: FU1 ' + n0(c[sec + '_fu1']) + ' · FU2 ' + n0(c[sec + '_fu2']);
  return '<section class="card" data-key="fun-' + sec + '"><div class="card-h"><h2 class="card-t">' + secDot(sec) + ' ' + SECTIONS[sec].name + '</h2><span class="tag act">Period activity ratio</span></div>' +
    rows.map(r => ratioRow(r[0], r[1], r[2], r[3], r[4])).join('') + '<p class="muted small" style="margin-top:8px">' + fu + '</p></section>';
}
function callsCohortCard(rg) {
  const src = S.an.src;
  const AP = apptData(rg.a, rg.b, src), BC = bookedCohort(rg.a, rg.b, src);
  const segs = [['all', 'All calls'], ['in', 'Inbound'], ['out', 'Outbound'], ['re', 'Reactivation-assisted']];
  const sr = (l, v) => '<div><span>' + l + '</span><b>' + v + '</b></div>';
  return '<section class="card" data-key="an-calls"><div class="card-h"><h2 class="card-t">Booked calls and sales</h2><span class="tag coh">True cohort</span></div>' +
    '<div class="seg" role="group" aria-label="Lead source" style="margin-bottom:12px">' + segs.map(s => '<button data-act="an-src" data-v="' + s[0] + '" aria-pressed="' + (src === s[0]) + '">' + s[1] + '</button>').join('') + '</div>' +
    '<div class="grid-2"><div><h3 class="sub-t">Appointments in this period <span class="muted small">(by appointment date)</span></h3>' +
    '<div class="statrows">' + sr('Appointments', n0(AP.due)) + sr('Showed', n0(AP.showed)) + sr('No-shows', n0(AP.noShow)) + sr('Cancelled', n0(AP.cancelled)) + sr('Rescheduled (moved)', n0(AP.reschedEvents)) + sr('Still scheduled', n0(AP.scheduled + AP.rescheduled)) + '</div>' +
    ratioRow('Call show-up rate', AP.showed, AP.showed + AP.noShow, 'Showed', 'Showed + no-shows') +
    ratioRow('No-show rate', AP.noShow, AP.showed + AP.noShow, 'No-shows', 'Showed + no-shows') +
    ratioRow('Closing rate', AP.won, AP.showed, 'Deals won', 'Calls showed') +
    moneyRow('Revenue per completed call', AP.dealValue, AP.showed, 'calls that showed') +
    moneyRow('Cash per completed call', AP.cash, AP.showed, 'calls that showed') + '</div>' +
    '<div><h3 class="sub-t">Calls booked in this period <span class="muted small">(by booking date)</span></h3>' +
    '<div class="statrows">' + sr('Booked', n0(BC.n)) + sr('Showed so far', n0(BC.showed)) + sr('No-shows', n0(BC.noShow)) + sr('Deals won', n0(BC.won)) + sr('Deal value', money(BC.dealValue)) + sr('Cash collected', money(BC.cash)) + '</div>' +
    moneyRow('Revenue per booked call', BC.dealValue, BC.n, 'calls booked') +
    moneyRow('Cash per booked call', BC.cash, BC.n, 'calls booked') +
    (BC.pending ? '<p class="muted small">' + BC.pending + ' of these calls haven’t happened yet (or have no attendance result), so these figures can still rise.</p>' : '') + '</div></div></section>';
}
function leadCohortCard(rg) {
  const LC = leadCohort(rg.a, rg.b);
  return '<section class="card" data-key="an-leads"><div class="card-h"><h2 class="card-t">Tracked leads</h2><span class="tag coh">True cohort</span></div>' +
    '<p class="muted small" style="margin-bottom:6px">Leads you added to Lead Follow-Ups in this period, followed through to today. Only covers prospects on that list, not every DM.</p>' +
    (LC.n ? ratioRow('Lead-to-booking rate', LC.booked, LC.n, 'Booked', 'Leads added') + ratioRow('Interested or better', LC.interested, LC.n, 'Interested or booked', 'Leads added') +
      '<div class="statrows" style="margin-top:8px"><div><span>Inbound leads booked</span><b>' + LC.in.booked + ' / ' + LC.in.n + '</b></div><div><span>Outbound leads booked</span><b>' + LC.out.booked + ' / ' + LC.out.n + '</b></div></div>' + (LC.n < 20 ? '<p class="muted small">Small sample (' + LC.n + ' leads). Treat these rates as rough.</p>' : '')
      : '<p class="muted">No leads were added in this period.</p>') + '</section>';
}
function activityChart(rg) {
  const buckets = bucketize(rg.a, rg.b).map(b => { const r = rangeData(b.a, b.b); return { label: b.label, tip: b.tip, vals: [r.sec.in - r.c.in_booked, r.sec.out - r.c.out_booked, r.sec.re - r.c.re_booked].map(x => Math.max(0, x)), extra: r.uniqueBooked + ' calls booked' }; });
  return '<div class="card-h"><h2 class="card-t">Activity logged</h2><span class="muted small">' + (buckets.length && bucketize(rg.a, rg.b)[0].a !== bucketize(rg.a, rg.b)[0].b ? 'per week/month' : 'per day') + '</span></div>' +
    stackChart({ title: 'Activity logged by section', unit: 'Period', buckets, series: [{ name: 'Inbound', color: 'var(--s-in)' }, { name: 'Outbound', color: 'var(--s-out)' }, { name: 'Reactivation', color: 'var(--s-re)' }] });
}
function callsChart(rg) {
  const buckets = bucketize(rg.a, rg.b).map(b => { const r = rangeData(b.a, b.b); return { label: b.label, tip: b.tip, vals: [r.c.in_booked, r.c.out_booked], extra: r.c.re_booked ? r.c.re_booked + ' reactivation-assisted' : '' }; });
  return '<div class="card-h"><h2 class="card-t">Calls booked</h2><span class="muted small">by booking date</span></div>' +
    stackChart({ title: 'Calls booked by original source', unit: 'Period', buckets, series: [{ name: 'Inbound', color: 'var(--s-in)' }, { name: 'Outbound', color: 'var(--s-out)' }] });
}
function subTabs(cur) {
  return '<div class="seg subtabs" role="group" aria-label="Analytics views" data-key="subtabs" style="max-width:420px"><button data-act="go" data-v="analytics" aria-pressed="' + (cur === 'analytics') + '">Conversion analytics</button><button data-act="go" data-v="scorecard" aria-pressed="' + (cur === 'scorecard') + '">Weekly Scorecard</button></div>';
}
function vAnalytics() {
  const rg = anRange();
  const R = rangeData(rg.a, rg.b);
  return subTabs('analytics') + chips('an', ['today', 'yesterday', 'last7', 'week', 'lastweek', 'month', 'last30', 'all', 'custom'], S.an.preset) +
    (S.an.preset === 'custom' ? rangeInputs('an', rg) : '') +
    '<div class="explain" data-key="explain"><p><b>' + rg.label + '</b><span class="muted">' + rangeText(rg.a, rg.b) + '</span></p>' +
    '<p><span class="tag act">Period activity ratio</span><span>Compares counts you logged in the same period. Replies and bookings often arrive days after the first message, so these are not exact conversion rates for the same people.</span></p>' +
    '<p><span class="tag coh">True cohort</span><span>Follows individual records (booked calls, tracked leads) from start to outcome.</span></p>' +
    '<p class="muted">N/A means there is nothing to divide by yet.</p></div>' +
    '<div class="grid-3" data-key="funnels">' + funnelCard('in', R) + funnelCard('out', R) + funnelCard('re', R) + '</div>' +
    callsCohortCard(rg) +
    '<div class="grid-2" data-key="charts"><section class="card">' + activityChart(rg) + '</section><section class="card">' + callsChart(rg) + '</section></div>' +
    leadCohortCard(rg);
}

/* Weekly Scorecard (Monday–Sunday, UK time) */
function weekData(ws) {
  const we = addDays(ws, 6);
  const R = rangeData(ws, we), AP = apptData(ws, we);
  const cur = weekStart(today);
  const elapsed = ws === cur ? diffDays(ws, today) + 1 : ws > cur ? 0 : 7;
  const days = eachDay(ws, we).map(d => ({ d, r: rangeData(d, d) }));
  let hi = null;
  for (const x of days) if (x.r.activity > 0 && (!hi || x.r.activity > hi.r.activity)) hi = x;
  return { ws, we, R, AP, elapsed, days, hi, avgOutreach: elapsed ? R.outreach / elapsed : 0, avgActivity: elapsed ? R.activity / elapsed : 0 };
}
function chg(cur, prev, kind) {
  if (kind === 'pp') {
    if (cur == null || prev == null) return { txt: '—', cls: '' };
    const d = Math.round((cur - prev) * 10) / 10;
    return { txt: (d > 0 ? '+' : d < 0 ? '−' : '±') + Math.abs(d).toFixed(1) + ' pts', cls: d > 0 ? 'up' : d < 0 ? 'down' : '' };
  }
  if (!prev) return { txt: cur ? 'New' : '—', cls: cur ? 'up' : '' };
  const p = (cur - prev) / prev * 100;
  const r = Math.round(p * 10) / 10;
  return { txt: (r > 0 ? '+' : r < 0 ? '−' : '±') + Math.abs(r).toFixed(1) + '%', cls: r > 0 ? 'up' : r < 0 ? 'down' : '' };
}
function scRows(W, P) {
  const a = W.R, b = P.R, A = W.AP, B = P.AP, c = a.c, d = b.c;
  const p = (n, m) => pctNum(n, m);
  return {
    Outreach: [
      ['New outbound DMs', c.out_new, d.out_new],
      ['Inbound DMs replied to', c.in_replied, d.in_replied],
      ['Follow-ups sent (total)', a.fu - c.re_fu, b.fu - d.re_fu, 'Inbound FU1 ' + c.in_fu1 + ' · FU2 ' + c.in_fu2 + ' · Outbound FU1 ' + c.out_fu1 + ' · FU2 ' + c.out_fu2],
      ['Inbound follow-up 1 / 2', c.in_fu1 + c.in_fu2, d.in_fu1 + d.in_fu2, c.in_fu1 + ' FU1 · ' + c.in_fu2 + ' FU2'],
      ['Outbound follow-up 1 / 2', c.out_fu1 + c.out_fu2, d.out_fu1 + d.out_fu2, c.out_fu1 + ' FU1 · ' + c.out_fu2 + ' FU2'],
      ['Reactivation attempts', c.re_contacted + c.re_fu, d.re_contacted + d.re_fu, c.re_contacted + ' old leads contacted · ' + c.re_fu + ' follow-ups'],
    ],
    Engagement: [
      ['Total replies', a.replies, b.replies, c.in_back + ' inbound reply-backs · ' + c.out_replied + ' outbound · ' + c.re_resp + ' reactivation'],
      ['Conversations: inbound', c.in_conv, d.in_conv],
      ['Conversations: outbound', c.out_conv, d.out_conv],
      ['Conversations: reactivation', c.re_conv, d.re_conv],
    ],
    Appointments: [
      ['Inbound calls booked', c.in_booked, d.in_booked],
      ['Outbound calls booked', c.out_booked, d.out_booked],
      ['Reactivation-assisted', c.re_booked, d.re_booked, 'already included above'],
      ['Total unique calls booked', a.uniqueBooked, b.uniqueBooked],
      ['Showed', A.showed, B.showed, 'by appointment date'],
      ['No-showed', A.noShow, B.noShow, null, true],
      ['Cancelled', A.cancelled, B.cancelled, null, true],
      ['Rescheduled', A.reschedEvents, B.reschedEvents, 'appointments moved', true],
    ],
    Sales: [
      ['Deals won', A.won, B.won],
      ['Closing rate', p(A.won, A.showed), p(B.won, B.showed), A.won + ' of ' + A.showed + ' who showed', false, 'pct'],
      ['Total deal value', A.dealValue, B.dealValue, null, false, 'money'],
      ['Cash collected', A.cash, B.cash, null, false, 'money'],
    ],
    Performance: [
      ['Outbound reply rate', p(c.out_replied, c.out_new), p(d.out_replied, d.out_new), c.out_replied + ' / ' + c.out_new + ' DMs', false, 'pct'],
      ['Outbound DM-to-booking', p(c.out_booked, c.out_new), p(d.out_booked, d.out_new), c.out_booked + ' / ' + c.out_new, false, 'pct'],
      ['Inbound conversation-to-booking', p(c.in_booked, c.in_conv), p(d.in_booked, d.in_conv), c.in_booked + ' / ' + c.in_conv, false, 'pct'],
      ['Reactivation response rate', p(c.re_resp, c.re_contacted), p(d.re_resp, d.re_contacted), c.re_resp + ' / ' + c.re_contacted, false, 'pct'],
      ['Call show-up rate', p(A.showed, A.showed + A.noShow), p(B.showed, B.showed + B.noShow), A.showed + ' / ' + (A.showed + A.noShow), false, 'pct'],
      ['Average daily outreach', W.avgOutreach, P.avgOutreach, W.elapsed < 7 ? 'over ' + W.elapsed + ' day' + (W.elapsed === 1 ? '' : 's') + ' so far' : 'over 7 days', false, 'dec'],
      ['Total activity', a.activity, b.activity],
    ],
  };
}
function fmtVal(v, kind) { if (kind === 'pct') return fmtPct(v); if (kind === 'money') return money(v); if (kind === 'dec') return n1(v); return n0(v); }
function vScorecard() {
  const ws = S.sc.ws || weekStart(today);
  const W = weekData(ws), P = weekData(addDays(ws, -7));
  const rows = scRows(W, P);
  const cur = weekStart(today);
  let opts = '';
  for (let i = 0; i < 52; i++) { const w = addDays(cur, -7 * i); opts += '<option value="' + w + '"' + (w === ws ? ' selected' : '') + '>' + (i === 0 ? 'This week · ' : i === 1 ? 'Last week · ' : '') + fmtDM(w) + ' – ' + fmtDM(addDays(w, 6)) + (w.slice(0, 4) !== today.slice(0, 4) ? ' ' + w.slice(0, 4) : '') + '</option>'; }
  const card = (title, list) => '<section class="card" data-key="sc-' + slug(title) + '"><h2 class="card-t" style="margin-bottom:6px">' + title + '</h2><div class="scr head"><span>Metric</span><span class="scr-v">This wk</span><span class="scr-p">Last wk</span><span class="scr-c">Change</span></div>' +
    list.map(r => { const kind = r[5]; const ch = chg(r[1], r[2], kind === 'pct' ? 'pp' : ''); const inv = r[4]; const cls = inv ? (ch.cls === 'up' ? 'down' : ch.cls === 'down' ? 'up' : '') : ch.cls; return '<div class="scr"><div class="scr-l">' + r[0] + (r[3] ? '<span>' + r[3] + '</span>' : '') + '</div><div class="scr-v">' + fmtVal(r[1], kind) + '</div><div class="scr-p">' + fmtVal(r[2], kind) + '</div><div class="scr-c ' + cls + '">' + ch.txt + '</div></div>'; }).join('') + '</section>';
  const dayRows = W.days.map(x => '<tr' + (W.hi && W.hi.d === x.d ? ' class="tot"' : '') + '><td class="nowrap">' + fmtShort(x.d) + (W.hi && W.hi.d === x.d ? ' <span class="pill good">Highest</span>' : '') + '</td><td class="num">' + n0(x.r.activity) + '</td><td class="num">' + n0(x.r.outreach) + '</td><td class="num">' + n0(x.r.conv) + '</td><td class="num">' + n0(x.r.uniqueBooked) + '</td></tr>').join('');
  return subTabs('scorecard') +
    '<div class="weeknav" data-key="weeknav"><button class="b-icon" data-act="sc-week" data-v="-7" aria-label="Previous week">' + icon('left') + '</button><select id="sc-week" data-change="sc-week" aria-label="Choose a week">' + opts + '</select><button class="b-icon" data-act="sc-week" data-v="7" aria-label="Next week"' + (ws >= cur ? ' disabled' : '') + '>' + icon('right') + '</button></div>' +
    '<div class="sc-actions" data-key="sc-actions"><button class="b-pri" data-act="sc-copy">' + icon('copy') + 'Copy Weekly Report</button><button class="b-sec" data-act="sc-csv">' + icon('download') + 'Export CSV</button></div>' +
    '<p class="foot-note" data-key="sc-note">Week ' + rangeText(ws, W.we) + ' (Monday to Sunday, UK time)' + (ws === cur ? ', still in progress' : '') + '. Compared with ' + rangeText(P.ws, P.we) + '. Calls booked use booking date; attendance and sales use appointment date.</p>' +
    '<div class="sc-grid" data-key="sc-grid">' + Object.keys(rows).map(t => card(t, rows[t])).join('') +
    '<section class="card" data-key="sc-days"><div class="card-h"><h2 class="card-t">Day by day</h2><span class="muted small">' + (W.hi ? 'Highest: ' + fmtShort(W.hi.d) + ' (' + n0(W.hi.r.activity) + ')' : 'No activity yet') + '</span></div><div class="tbl-wrap"><table class="tbl compact"><thead><tr><th>Day</th><th class="num">Activity</th><th class="num">Outreach</th><th class="num">Conv.</th><th class="num">Booked</th></tr></thead><tbody>' + dayRows + '</tbody></table></div></section></div>';
}
function weeklyReportText(ws) {
  const W = weekData(ws), P = weekData(addDays(ws, -7));
  const a = W.R, c = a.c, A = W.AP, b = P.R, B = P.AP;
  const ch = (x, y) => chg(x, y).txt;
  const L = [];
  L.push('SETTER OS · Weekly Scorecard');
  L.push('Week: ' + rangeText(ws, W.we) + ' (Mon–Sun, UK time)' + (W.elapsed < 7 ? ' · in progress, ' + W.elapsed + ' day' + (W.elapsed === 1 ? '' : 's') + ' so far' : ''));
  L.push('');
  L.push('OUTREACH');
  L.push('• New outbound DMs: ' + n0(c.out_new) + ' (last week ' + n0(b.c.out_new) + ', ' + ch(c.out_new, b.c.out_new) + ')');
  L.push('• Inbound DMs replied to: ' + n0(c.in_replied));
  L.push('• Follow-ups: ' + n0(c.in_fu1 + c.in_fu2 + c.out_fu1 + c.out_fu2) + ' (inbound FU1 ' + c.in_fu1 + ', FU2 ' + c.in_fu2 + ' · outbound FU1 ' + c.out_fu1 + ', FU2 ' + c.out_fu2 + ')');
  L.push('• Reactivation attempts: ' + n0(c.re_contacted + c.re_fu) + ' (' + c.re_contacted + ' old leads contacted, ' + c.re_fu + ' follow-ups)');
  L.push('');
  L.push('ENGAGEMENT');
  L.push('• Total replies: ' + n0(a.replies) + ' (inbound reply-backs ' + c.in_back + ', outbound ' + c.out_replied + ', reactivation ' + c.re_resp + ')');
  L.push('• Conversations: inbound ' + c.in_conv + ' · outbound ' + c.out_conv + ' · reactivation ' + c.re_conv);
  L.push('');
  L.push('APPOINTMENTS');
  L.push('• Calls booked: ' + a.uniqueBooked + ' unique (inbound ' + c.in_booked + ', outbound ' + c.out_booked + ')' + (c.re_booked ? ', of which ' + c.re_booked + ' reactivation-assisted' : '') + ' · last week ' + b.uniqueBooked + ' (' + ch(a.uniqueBooked, b.uniqueBooked) + ')');
  L.push('• Showed ' + A.showed + ' · No-show ' + A.noShow + ' · Cancelled ' + A.cancelled + ' · Rescheduled ' + A.reschedEvents + ' (by appointment date)');
  L.push('');
  L.push('SALES');
  L.push('• Deals won: ' + A.won + ' · Closing rate ' + pct(A.won, A.showed) + ' (' + A.won + '/' + A.showed + ' showed)');
  L.push('• Deal value: ' + money(A.dealValue) + ' · Cash collected: ' + money(A.cash));
  L.push('');
  L.push('PERFORMANCE');
  L.push('• Outbound reply rate: ' + pct(c.out_replied, c.out_new) + ' (' + c.out_replied + '/' + c.out_new + ')');
  L.push('• Outbound DM → booking: ' + pct(c.out_booked, c.out_new) + ' (' + c.out_booked + '/' + c.out_new + ')');
  L.push('• Inbound conversation → booking: ' + pct(c.in_booked, c.in_conv) + ' (' + c.in_booked + '/' + c.in_conv + ')');
  L.push('• Reactivation response rate: ' + pct(c.re_resp, c.re_contacted) + ' (' + c.re_resp + '/' + c.re_contacted + ')');
  L.push('• Show-up rate: ' + pct(A.showed, A.showed + A.noShow) + ' (' + A.showed + '/' + (A.showed + A.noShow) + ')');
  L.push('• Average daily outreach: ' + n1(W.avgOutreach) + (W.elapsed < 7 ? ' (over ' + W.elapsed + ' days)' : ''));
  L.push('• Highest activity day: ' + (W.hi ? fmtShort(W.hi.d) + ' (' + n0(W.hi.r.activity) + ' actions)' : 'none yet'));
  L.push('• vs last week: outreach ' + ch(a.outreach, b.outreach) + ', conversations ' + ch(a.conv, b.conv) + ', calls booked ' + ch(a.uniqueBooked, b.uniqueBooked) + ', shows ' + ch(A.showed, B.showed));
  L.push('');
  L.push('Rates are period activity ratios (same-week counts), except show-up and closing rates, which follow individual booked calls.');
  return L.join('\n');
}

const VIEWS = { home: vHome, activity: vActivity, reactivation: vReact, leads: vLeads, calls: vCalls, history: vHistory, analytics: vAnalytics, scorecard: vScorecard };
