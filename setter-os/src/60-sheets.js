/* ───────────── 11. Sheets (dialogs) ───────────── */
function openSheet(name, params) {
  const def = SHEETS[name];
  if (!def) return;
  S.sheet = { name, params: params || {} };
  const wrap = $('#sheet');
  wrap.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title"><div class="sheet-h"><h2 id="sheet-title">' + def.title(S.sheet.params) + '</h2><button class="b-icon" data-act="close-sheet" aria-label="Close">' + icon('x') + '</button></div><div id="sheet-body">' + def.body(S.sheet.params) + '</div></div>';
  wrap.hidden = false;
  document.body.classList.add('locked');
  hideTip();
  const f = wrap.querySelector('[autofocus]');
  if (f) setTimeout(() => { try { f.focus(); if (f.select) f.select(); } catch (e) { /* ignore */ } }, 30);
}
function closeSheet() {
  S.sheet = null;
  const wrap = $('#sheet');
  wrap.hidden = true; wrap.innerHTML = '';
  document.body.classList.remove('locked');
  render();
}
function renderSheet() {
  if (!S.sheet) return;
  const def = SHEETS[S.sheet.name];
  if (def && def.live) morphInto($('#sheet-body'), def.body(S.sheet.params));
}
function formError(f, msg) {
  let el = f.querySelector('.form-err');
  if (!el) { el = document.createElement('p'); el.className = 'form-err'; el.setAttribute('role', 'alert'); f.insertBefore(el, f.querySelector('.form-acts')); }
  el.textContent = msg;
}
function opt(list, cur) { return list.map(v => '<option' + (v === cur ? ' selected' : '') + '>' + esc(v) + '</option>').join(''); }
function radio(name, val, label, cur) { return '<label class="seg-o"><input type="radio" name="' + name + '" value="' + val + '"' + (val === cur ? ' checked' : '') + '><span>' + label + '</span></label>'; }
function rchip(name, val, label, cur) { return '<label><input type="radio" name="' + name + '" value="' + val + '"' + (val === cur ? ' checked' : '') + '><span>' + label + '</span></label>'; }
function histList(h) {
  if (!h || !h.length) return '';
  return '<ul class="hist">' + h.slice().reverse().map(x => '<li><time>' + fmtStamp(x.t) + '</time><span>' + esc(x.a) + '</span></li>').join('') + '</ul>';
}
const acts = (label, extra) => '<div class="form-acts">' + (extra || '') + '<button type="button" class="b-sec" data-act="close-sheet">Cancel</button><button type="submit" class="b-pri">' + label + '</button></div>';

const SHEETS = {
  count: {
    title: () => 'Correct a count',
    body: p => {
      const v = curCount(p.date, p.k);
      return '<form class="form" data-form="count" data-date="' + p.date + '" data-k="' + p.k + '"><p class="muted">' + M[p.k].label + ' · ' + fmtLong(p.date) + '</p>' +
        '<div class="field"><label for="count-v">Correct total for this day</label><input id="count-v" name="value" type="number" inputmode="numeric" min="0" step="1" value="' + v + '" autofocus required></div>' +
        '<p class="muted small">Only this date changes. Analytics and the weekly scorecard update straight away.</p>' + acts('Save count') + '</form>';
    },
  },
  quick: {
    live: true,
    title: () => 'Quick log · today',
    body: () => {
      const d = today;
      return '<p class="muted small" style="margin-bottom:10px">' + fmtLong(d) + '. Each tap saves instantly.</p>' + ['in', 'out', 're'].map(sec => '<div class="ql-sec"><div class="ql-h">' + secDot(sec) + SECTIONS[sec].name + '</div>' + SEC_KEYS[sec].map(k => {
        const m = M[k], v = curCount(d, k);
        if (m.booked) return '<div class="ql" data-key="ql-' + k + '"><span class="ql-l">' + m.short + '</span><span class="ql-v">' + n0(v) + '</span><button class="b-icon sm" data-act="undo" data-k="' + k + '"' + (lastUndoFor(d, k) ? '' : ' disabled') + ' aria-label="Undo last booking">' + icon('undo', 16) + '</button><button class="b-plus sm" data-act="book" data-k="' + k + '" aria-label="Log ' + m.label + '">+1</button></div>';
        return '<div class="ql" data-key="ql-' + k + '"><span class="ql-l">' + m.short + '</span><span class="ql-v">' + n0(v) + '</span><button class="b-icon sm" data-act="dec" data-k="' + k + '"' + (v ? '' : ' disabled') + ' aria-label="Take 1 off ' + m.label + '">' + icon('minus', 16) + '</button><button class="b-plus sm" data-act="inc" data-n="1" data-k="' + k + '" aria-label="Add 1 to ' + m.label + '">+1</button></div>';
      }).join('') + '</div>').join('');
    },
  },
  bookSrc: {
    title: () => 'Reactivation booking',
    body: p => '<p class="muted" style="margin-bottom:12px">Where did this lead originally come from? The call keeps that source and is labelled reactivation-assisted, so it is only counted once.</p>' +
      '<div class="bigchoice"><button data-act="book-re" data-v="in" data-date="' + p.date + '">' + secDot('in') + 'Inbound</button><button data-act="book-re" data-v="out" data-date="' + p.date + '">' + secDot('out') + 'Outbound</button></div>',
  },
  call: {
    title: p => p.id ? 'Booked call' : 'Add booked call',
    body: p => {
      const c = p.id ? E.calls[p.id] : null;
      const lead = p.leadId ? E.leads[p.leadId] : null;
      const v = c || normCall({ username: lead ? lead.username : '', source: p.source || (lead ? lead.source : 'out'), reactivation: p.reactivation != null ? !!p.reactivation : !!(lead && lead.reactivation), dateBooked: p.date || today, dealValue: '', cash: '' }, '');
      return '<form class="form" data-form="call" data-id="' + (c ? c.id : '') + '" data-lead="' + esc(p.leadId || (c && c.leadId) || '') + '" autocomplete="off">' +
        '<div class="row2"><div class="field"><label for="c-name">Prospect name</label><input id="c-name" name="name" value="' + esc(v.name) + '" placeholder="e.g. Sarah Khan"' + (c ? '' : ' autofocus') + '></div>' +
        '<div class="field"><label for="c-user">TikTok username</label><input id="c-user" name="username" value="' + esc(v.username) + '" placeholder="@username" autocapitalize="off" spellcheck="false"></div></div>' +
        '<div class="field"><span class="flabel">Lead source</span><div class="seg">' + radio('source', 'in', 'Inbound', v.source) + radio('source', 'out', 'Outbound', v.source) + '</div></div>' +
        '<label class="check"><input type="checkbox" name="reactivation"' + (v.reactivation ? ' checked' : '') + '><span>Reactivation-assisted (this lead had gone cold and you restarted the conversation)</span></label>' +
        '<div class="row2"><div class="field"><label for="c-booked">Date booked</label><input id="c-booked" type="date" name="dateBooked" value="' + esc(v.dateBooked) + '" required></div><div class="field"><label for="c-closer">Assigned closer</label><input id="c-closer" name="closer" value="' + esc(v.closer) + '" placeholder="Optional"></div></div>' +
        '<div class="row2"><div class="field"><label for="c-adate">Appointment date</label><input id="c-adate" type="date" name="apptDate" value="' + esc(v.apptDate) + '"></div><div class="field"><label for="c-atime">Appointment time</label><input id="c-atime" type="time" name="apptTime" value="' + esc(v.apptTime) + '"></div></div>' +
        '<div class="row2"><div class="field"><label for="c-att">Attendance</label><select id="c-att" name="attendance">' + opt(ATTENDANCE, v.attendance) + '</select></div><div class="field"><label for="c-out">Sales outcome</label><select id="c-out" name="outcome">' + opt(OUTCOMES, v.outcome) + '</select></div></div>' +
        '<div class="row2"><div class="field"><label for="c-deal">Deal value (£)</label><input id="c-deal" name="dealValue" inputmode="decimal" value="' + (c && v.dealValue ? v.dealValue : '') + '" placeholder="0"></div><div class="field"><label for="c-cash">Cash collected (£)</label><input id="c-cash" name="cash" inputmode="decimal" value="' + (c && v.cash ? v.cash : '') + '" placeholder="0"></div></div>' +
        '<p class="muted small">Cash collected is what has actually been paid so far. It can be less than the deal value.</p>' +
        '<div class="field"><label for="c-notes">Notes</label><textarea id="c-notes" name="notes" rows="3">' + esc(v.notes) + '</textarea></div>' +
        (c ? '<div class="form-sec"><span class="flabel">Booking history</span><p class="muted small">Booked ' + fmtShortY(c.dateBooked) + (c.origAppt && c.origAppt.date ? ' · first appointment ' + fmtShort(c.origAppt.date) + (c.origAppt.time ? ' ' + c.origAppt.time : '') : '') + (c.reschedules.length ? ' · rescheduled ' + c.reschedules.length + '×' : '') + '</p>' + histList(c.history) + '</div>' : '<p class="muted small">Saving counts this call once, as an inbound or outbound booking on the date booked. Editing it later never adds another booking.</p>') +
        acts(c ? 'Save changes' : 'Add booked call', c ? '<button type="button" class="b-ghost" data-act="call-delete" data-id="' + c.id + '" style="margin-right:auto">Delete</button>' + (isOpen(c) ? '<button type="button" class="b-sec" data-act="call-resched" data-id="' + c.id + '">Reschedule</button>' : '') : '') + '</form>';
    },
  },
  cresched: {
    title: () => 'Reschedule appointment',
    body: p => {
      const c = E.calls[p.id];
      if (!c) return '<p class="muted">This call no longer exists.</p>';
      return '<form class="form" data-form="cresched" data-id="' + c.id + '"><p class="muted">' + (esc(c.name) || '@' + esc(c.username) || 'Booked call') + ' · currently ' + (c.apptDate ? fmtShortY(c.apptDate) + (c.apptTime ? ' ' + c.apptTime : '') : 'no date set') + '</p>' +
        '<div class="row2"><div class="field"><label for="r-date">New date</label><input id="r-date" type="date" name="date" value="' + esc(c.apptDate) + '" autofocus></div><div class="field"><label for="r-time">New time</label><input id="r-time" type="time" name="time" value="' + esc(c.apptTime) + '"></div></div>' +
        '<div class="field"><label for="r-note">Note (optional)</label><input id="r-note" name="note" placeholder="Why it moved"></div>' +
        '<p class="muted small">Attendance becomes Rescheduled. The booking date, the original appointment and every change stay in the call’s history, and it is still counted once as booked.</p>' + acts('Save reschedule') + '</form>';
    },
  },
  sale: {
    title: () => 'Record a won deal',
    body: p => {
      const c = E.calls[p.id];
      if (!c) return '<p class="muted">This call no longer exists.</p>';
      return '<form class="form" data-form="sale" data-id="' + c.id + '"><p class="muted">' + (esc(c.name) || '@' + esc(c.username) || 'Booked call') + '</p>' +
        '<div class="row2"><div class="field"><label for="s-deal">Deal value (£)</label><input id="s-deal" name="dealValue" inputmode="decimal" value="' + (c.dealValue || '') + '" placeholder="0" autofocus></div><div class="field"><label for="s-cash">Cash collected so far (£)</label><input id="s-cash" name="cash" inputmode="decimal" value="' + (c.cash || '') + '" placeholder="0"></div></div>' +
        '<p class="muted small">Outcome becomes Won' + (isOpen(c) ? ' and attendance becomes Showed' : '') + '. Update cash collected later as payments come in.</p>' + acts('Save sale') + '</form>';
    },
  },
  lead: {
    title: p => p.id ? 'Lead details' : 'Add a lead',
    body: p => {
      const l = p.id ? E.leads[p.id] : null;
      const v = l || { username: '', source: 'out', reactivation: false, dateAdded: today, nextDate: addDays(today, 1), nextTime: '', stage: 'New', priority: 'Medium', notes: '' };
      return '<form class="form" data-form="lead" data-id="' + (l ? l.id : '') + '" autocomplete="off">' +
        '<div class="field"><label for="l-user">TikTok username</label><input id="l-user" name="username" value="' + esc(v.username) + '" placeholder="@username or profile link" required autocapitalize="off" spellcheck="false"' + (l ? '' : ' autofocus') + '></div>' +
        '<div class="field"><span class="flabel">Original source</span><div class="seg">' + radio('source', 'in', 'Inbound', v.source) + radio('source', 'out', 'Outbound', v.source) + '</div></div>' +
        '<div class="row2"><div class="field"><label for="l-added">Date added</label><input id="l-added" type="date" name="dateAdded" value="' + esc(v.dateAdded) + '" required></div><div class="field"><label for="l-prio">Priority</label><select id="l-prio" name="priority">' + opt(PRIORITIES, v.priority) + '</select></div></div>' +
        '<div class="row2"><div class="field"><label for="l-next">Next follow-up date</label><input id="l-next" type="date" name="nextDate" value="' + esc(v.nextDate) + '"></div><div class="field"><label for="l-time">Time (optional)</label><input id="l-time" type="time" name="nextTime" value="' + esc(v.nextTime) + '"></div></div>' +
        '<div class="field"><label for="l-stage">Current stage</label><select id="l-stage" name="stage">' + opt(STAGES, v.stage) + '</select></div>' +
        '<label class="check"><input type="checkbox" name="reactivation"' + (v.reactivation ? ' checked' : '') + '><span>Reactivation lead (went cold, you’re restarting the conversation)</span></label>' +
        '<div class="field"><label for="l-notes">Notes</label><textarea id="l-notes" name="notes" rows="4" placeholder="Short notes about the conversation">' + esc(v.notes) + '</textarea></div>' +
        (l ? '<div class="form-sec"><div class="btn-row"><button type="button" class="b-sec sm" data-act="lead-book" data-id="' + l.id + '">Log a booked call for this lead</button>' + (l.completed ? '<button type="button" class="b-sec sm" data-act="lead-reopen" data-id="' + l.id + '">Reopen</button>' : '<button type="button" class="b-sec sm" data-act="lead-done" data-id="' + l.id + '">Mark complete</button>') + '</div><span class="flabel">History</span>' + histList(l.history) + '</div>' : '') +
        acts(l ? 'Save changes' : 'Add lead', l ? '<button type="button" class="b-ghost" data-act="lead-delete" data-id="' + l.id + '" style="margin-right:auto">Delete</button>' : '') + '</form>';
    },
  },
  fu: {
    title: () => 'Record follow-up',
    body: p => {
      const l = E.leads[p.id];
      if (!l) return '<p class="muted">This lead no longer exists.</p>';
      const sug = suggestFu(l);
      const pre = l.source === 'in' ? 'in_' : 'out_';
      const sname = l.source === 'in' ? 'Inbound' : 'Outbound';
      const nextStage = sug.slice(-3) === 'fu1' ? 'Follow-Up 2 Due' : sug.slice(-3) === 'fu2' ? 'Nurture' : l.stage;
      return '<form class="form" data-form="fu" data-id="' + l.id + '"><p>' + tiktokLink(l.username) + ' <span class="muted">· ' + sname + ' · ' + esc(l.stage) + (l.fuCount ? ' · ' + l.fuCount + ' earlier follow-up' + (l.fuCount > 1 ? 's' : '') : '') + '</span></p>' +
        '<div class="field"><span class="flabel">Add it to today’s counter</span><div class="radio-chips">' + rchip('metric', pre + 'fu1', sname + ' follow-up 1', sug) + rchip('metric', pre + 'fu2', sname + ' follow-up 2', sug) + rchip('metric', 're_fu', 'Reactivation follow-up', sug) + rchip('metric', '', 'Don’t count', sug) + '</div></div>' +
        '<div class="field"><span class="flabel">Next follow-up</span><div class="radio-chips">' + rchip('next', 'd1', 'Tomorrow', 'd2') + rchip('next', 'd2', 'In 2 days', 'd2') + rchip('next', 'd3', 'In 3 days', 'd2') + rchip('next', 'd7', 'In a week', 'd2') + rchip('next', 'custom', 'Pick a date', 'd2') + rchip('next', 'done', 'No more (complete)', 'd2') + '</div></div>' +
        '<div class="row2"><div class="field"><label for="fu-date">Date (for “Pick a date”)</label><input id="fu-date" type="date" name="date" value="' + addDays(today, 2) + '" data-change="fu-date"></div><div class="field"><label for="fu-time">Time (optional)</label><input id="fu-time" type="time" name="time"></div></div>' +
        '<div class="field"><label for="fu-stage">Stage</label><select id="fu-stage" name="stage">' + opt(STAGES, nextStage) + '</select></div>' +
        '<div class="field"><label for="fu-note">Quick note (optional)</label><input id="fu-note" name="note" placeholder="What you sent or what they said"></div>' + acts('Save follow-up') + '</form>';
    },
  },
  lresched: {
    title: () => 'Reschedule follow-up',
    body: p => {
      const l = E.leads[p.id];
      if (!l) return '<p class="muted">This lead no longer exists.</p>';
      const nextMon = addDays(weekStart(today), 7);
      return '<form class="form" data-form="lresched" data-id="' + l.id + '"><p>' + tiktokLink(l.username) + ' <span class="muted">· currently ' + (l.nextDate ? fmtShort(l.nextDate) + (l.nextTime ? ' ' + l.nextTime : '') : 'no date') + '</span></p>' +
        '<div class="radio-chips">' + rchip('when', today, 'Today', '') + rchip('when', addDays(today, 1), 'Tomorrow', '') + rchip('when', addDays(today, 2), 'In 2 days', '') + rchip('when', addDays(today, 3), 'In 3 days', '') + rchip('when', nextMon, 'Next Monday', '') + rchip('when', addDays(today, 7), 'In a week', '') + '</div>' +
        '<div class="row2"><div class="field"><label for="rs-date">Or pick a date</label><input id="rs-date" type="date" name="date" value="' + esc(l.nextDate || addDays(today, 1)) + '"></div><div class="field"><label for="rs-time">Time (optional)</label><input id="rs-time" type="time" name="time" value="' + esc(l.nextTime) + '"></div></div>' + acts('Save date') + '</form>';
    },
  },
  day: {
    live: true,
    title: p => fmtLong(p.date),
    body: p => {
      const d = p.date;
      const R = rangeData(d, d), AP = apptData(d, d);
      const mt = E.meta[d];
      let html = (mt ? '<div class="banner warn" style="margin-bottom:10px"><div>' + esc(mt.label || 'Imported figures') + '. Fields marked Estimated are estimates; Unknown means not supplied (not zero). Entering a number confirms it and removes the label.</div></div>' : '') + '<p class="muted small" style="margin-bottom:10px">Total activity <b>' + totHtml(R.activity, R.unkOf(COUNTED), R.estOf(COUNTED)) + '</b>. Change any number and it saves for this date; analytics and scorecards update automatically.</p>';
      for (const sec of ['in', 'out', 're']) {
        html += '<div class="ed-sec"><h3>' + secDot(sec) + SECTIONS[sec].name + ' <span class="muted small">' + n0(R.sec[sec]) + '</span></h3>';
        for (const k of SEC_KEYS[sec]) {
          const v = curCount(d, k);
          if (M[k].booked) html += '<div class="ed-row" data-key="ed-' + k + '"><span>' + M[k].label + '</span><div class="ed-ctl"><b>' + n0(v) + '</b><button class="b-sec sm" data-act="call-add" data-date="' + d + '" data-src="' + sec + '">Add call</button></div></div>';
          else html += '<div class="ed-row" data-key="ed-' + k + '"><label for="ed-' + k + '">' + M[k].label + (isUnknown(d, k) && !v ? ' <span class="flag unk">Unknown</span>' : isEstimated(d, k) ? ' <span class="flag est">Estimated</span>' : '') + '</label><div class="ed-ctl"><button class="b-icon sm" data-act="dec" data-k="' + k + '" data-date="' + d + '" aria-label="Take 1 off"' + (v ? '' : ' disabled') + '>' + icon('minus', 16) + '</button><input id="ed-' + k + '" type="number" inputmode="numeric" min="0" step="1" value="' + (isUnknown(d, k) && !v ? '' : v) + '" placeholder="?" data-change="set-count" data-k="' + k + '" data-date="' + d + '"><button class="b-icon sm" data-act="inc" data-n="1" data-k="' + k + '" data-date="' + d + '" aria-label="Add 1">' + icon('plus', 16) + '</button></div></div>';
        }
        html += '</div>';
      }
      const booked = E.bookedBy[d] || [];
      html += '<div class="ed-sec"><h3>Calls booked on this date</h3>' + (booked.length ? booked.map(c => '<div class="ed-row" data-key="eb-' + c.id + '"><span>' + (esc(c.name) || tiktokLink(c.username)) + ' · ' + (c.source === 'in' ? 'Inbound' : 'Outbound') + (c.reactivation ? ' · reactivation-assisted' : '') + ' · ' + esc(c.attendance) + '</span><button class="b-sec sm" data-act="call-edit" data-id="' + c.id + '">Open</button></div>').join('') : '<p class="muted small">None.</p>') + '</div>';
      if (AP.list.length) html += '<div class="ed-sec"><h3>Appointments on this date</h3>' + AP.list.map(c => '<div class="ed-row" data-key="ea-' + c.id + '"><span>' + (c.apptTime || '') + ' ' + (esc(c.name) || '@' + esc(c.username)) + ' · ' + esc(c.attendance) + ' · ' + esc(c.outcome) + '</span><button class="b-sec sm" data-act="call-edit" data-id="' + c.id + '">Open</button></div>').join('') + '</div>';
      return html + notesCard(d, 'Notes for this day');
    },
  },
  targets: {
    title: () => 'Daily targets',
    body: () => {
      const t = targets();
      const f = (k, label) => '<div class="field"><label for="t-' + k + '">' + label + '</label><input id="t-' + k + '" name="' + k + '" type="number" inputmode="numeric" min="0" step="1" value="' + (Number(t[k]) || '') + '" placeholder="No target"></div>';
      return '<form class="form" data-form="targets">' + f('out_new', 'New outbound DMs per day') + f('conv', 'Conversations per day (inbound + outbound + reactivation)') + f('booked', 'Calls booked per day') + '<p class="muted small">Leave a box empty for no target.</p>' + acts('Save targets') + '</form>';
    },
  },
  settings: {
    live: true,
    title: () => 'Settings and backup',
    body: () => {
      const n = unsavedCount();
      const mode = S.mode === 'cloud' ? '<p>Your data is saved to <b>your private SETTER OS storage in your Claude account</b>. It syncs to any phone or computer where you open this page while signed in to claude.ai. Anyone else who opens the link sees an empty tracker, never your numbers.</p>'
        : S.mode === 'local' ? '<p><b>Saved in this browser only.</b> ' + esc(S.modeNote) + ' Open SETTER OS from claude.ai while signed in to save to your account and sync devices. Download a backup regularly.</p>'
          : S.mode === 'memory' ? '<p><b>Nothing is being stored</b> because this browser blocks storage. Download a backup before closing.</p>' : '<p>Connecting to storage…</p>';
      const oldDone = allLeads().filter(l => l.completed && l.completedAt && Date.now() - l.completedAt > 90 * 86400000).length;
      return '<div class="set-list"><section><h3>Storage</h3>' + mode + '<p class="muted small">' + (n ? n + ' change' + (n === 1 ? '' : 's') + ' waiting to save.' : 'All changes saved.') + (S.lastSaved ? ' Last save ' + london(S.lastSaved).time + '.' : '') + ' Dates follow UK time (Europe/London), including the clock changes.</p>' + (n ? '<div><button class="b-sec sm" data-act="retry-failed">Save now</button></div>' : '') + '</section>' +
        '<section><h3>Counters</h3><label class="check"><input type="checkbox" data-change="pref-batch"' + (prefs().batch !== false ? ' checked' : '') + '><span>Show +5 and +10 buttons</span></label><div><button class="b-sec sm" data-act="targets">Edit daily targets</button></div></section>' +
        '<section><h3>Backup and export</h3><p class="muted small">Download everything as one backup file, or spreadsheets (CSV) you can open in Excel or Google Sheets.</p><div class="btn-row">' +
        '<button class="b-pri sm" data-act="export-json">' + icon('download', 16) + 'Full backup (.json)</button><button class="b-sec sm" data-act="export-days">Daily metrics (.csv)</button><button class="b-sec sm" data-act="export-calls">Booked calls (.csv)</button><button class="b-sec sm" data-act="export-leads">Leads (.csv)</button></div></section>' +
        '<section><h3>Restore from a backup</h3><p class="muted small">Days in the file replace the same days here. Leads and calls in the file are added or updated. Nothing else is touched.</p><div><label class="b-sec sm file-btn">' + icon('upload', 16) + 'Choose backup file<input type="file" accept="application/json,.json" data-change="import-file" aria-label="Choose backup file"></label></div></section>' +
        '<section><h3>Housekeeping</h3><p class="muted small">' + oldDone + ' completed lead' + (oldDone === 1 ? '' : 's') + ' older than 90 days.</p><div class="btn-row"><button class="b-sec sm" data-act="cleanup-leads"' + (oldDone ? '' : ' disabled') + '>Delete old completed leads</button><button class="b-ghost sm" data-act="erase-all" style="color:var(--bad-text)">Erase all data</button></div></section></div>';
    },
  },
  confirm: {
    title: p => p.title,
    body: p => '<div class="form"><p>' + p.body + '</p>' + (p.typed ? '<div class="field"><label for="cf-typed">Type ' + p.typed + ' to confirm</label><input id="cf-typed" autocomplete="off" autocapitalize="characters" autofocus></div>' : '') +
      '<p class="form-err" id="cf-err" hidden></p><div class="form-acts"><button type="button" class="b-sec" data-act="close-sheet">Cancel</button><button type="button" class="' + (p.danger ? 'b-danger' : 'b-pri') + '" data-act="confirm-ok">' + p.ok + '</button></div></div>',
  },
  text: {
    title: p => esc(p.title),
    body: p => '<div class="form"><p class="muted small">' + esc(p.note || 'Copy the text below.') + '</p><textarea id="copy-area" rows="14">' + esc(p.text) + '</textarea><div class="form-acts"><button type="button" class="b-sec" data-act="close-sheet">Close</button><button type="button" class="b-pri" data-act="copy-area">' + icon('copy', 16) + 'Copy</button></div></div>',
  },
};

/* ───────────── 12. Forms ───────────── */
const FORMS = {
  count(f) {
    const raw = String(f.elements.value.value).trim();
    if (!/^\d+$/.test(raw)) return formError(f, 'Enter a whole number, 0 or more.');
    const d = f.dataset.date, k = f.dataset.k;
    const before = curCount(d, k);
    setCount(d, k, Number(raw));
    closeSheet();
    toast(M[k].label + ': ' + before + ' → ' + Number(raw) + ' on ' + fmtShort(d), { actions: [{ label: 'Undo', fn: () => undoMetric(d, k) }] });
  },
  call(f) {
    const fd = new FormData(f);
    const id = f.dataset.id;
    const old = id ? E.calls[id] : null;
    const now = Date.now();
    const v = {
      name: str(fd.get('name'), 80), username: normUser(fd.get('username')),
      source: fd.get('source') === 'in' ? 'in' : 'out', reactivation: fd.get('reactivation') === 'on',
      dateBooked: validDate(fd.get('dateBooked')), apptDate: validDate(fd.get('apptDate')), apptTime: validTime(fd.get('apptTime')),
      closer: str(fd.get('closer'), 60), attendance: ATTENDANCE.includes(fd.get('attendance')) ? fd.get('attendance') : 'Scheduled',
      outcome: OUTCOMES.includes(fd.get('outcome')) ? fd.get('outcome') : 'Pending',
      dealValue: parseMoney(fd.get('dealValue')), cash: parseMoney(fd.get('cash')), notes: str(fd.get('notes'), 4000),
    };
    if (!v.dateBooked) return formError(f, 'Enter the date the call was booked.');
    const bad = x => { x = String(x || '').replace(/[£,\s]/g, ''); return x !== '' && !(Number(x) >= 0); };
    if (bad(fd.get('dealValue')) || bad(fd.get('cash'))) return formError(f, 'Deal value and cash collected must be numbers, like 1500.');
    let note = '';
    if ((v.outcome === 'Won' || v.outcome === 'Lost') && (v.attendance === 'Scheduled' || v.attendance === 'Rescheduled')) { v.attendance = 'Showed'; note = ' Attendance set to Showed.'; }
    const C = old ? clone(old) : normCall({ createdAt: now, leadId: f.dataset.lead || '' }, uid('c'));
    if (!old) hist(C, 'Booked · ' + (v.source === 'in' ? 'inbound' : 'outbound') + (v.reactivation ? ', reactivation-assisted' : '') + ' · booking date ' + fmtShort(v.dateBooked));
    else {
      const ch = [];
      if (old.source !== v.source) ch.push('Source: ' + (old.source === 'in' ? 'Inbound' : 'Outbound') + ' → ' + (v.source === 'in' ? 'Inbound' : 'Outbound'));
      if (old.reactivation !== v.reactivation) ch.push('Reactivation-assisted: ' + (v.reactivation ? 'yes' : 'no'));
      if (old.dateBooked !== v.dateBooked) ch.push('Booking date: ' + fmtShort(old.dateBooked) + ' → ' + fmtShort(v.dateBooked));
      if (old.apptDate !== v.apptDate || old.apptTime !== v.apptTime) ch.push('Appointment: ' + (old.apptDate ? fmtShort(old.apptDate) + ' ' + old.apptTime : 'none') + ' → ' + (v.apptDate ? fmtShort(v.apptDate) + ' ' + v.apptTime : 'none'));
      if (old.attendance !== v.attendance) ch.push('Attendance: ' + old.attendance + ' → ' + v.attendance);
      if (old.outcome !== v.outcome) ch.push('Outcome: ' + old.outcome + ' → ' + v.outcome);
      if (old.dealValue !== v.dealValue) ch.push('Deal value: ' + money(old.dealValue) + ' → ' + money(v.dealValue));
      if (old.cash !== v.cash) ch.push('Cash collected: ' + money(old.cash) + ' → ' + money(v.cash));
      if (ch.length) hist(C, ch.join(' · '));
      if (v.attendance === 'Rescheduled' && (old.attendance !== 'Rescheduled' || old.apptDate !== v.apptDate || old.apptTime !== v.apptTime)) {
        C.reschedules = (C.reschedules || []).concat({ t: now, d: today, fromDate: old.apptDate, fromTime: old.apptTime, toDate: v.apptDate, toTime: v.apptTime });
      }
    }
    if (!C.origAppt && (old ? old.apptDate : v.apptDate)) C.origAppt = old && old.apptDate ? { date: old.apptDate, time: old.apptTime } : { date: v.apptDate, time: v.apptTime };
    Object.assign(C, v);
    C.quick = !!(old && old.quick) && !v.name && !v.username && !v.apptDate;
    putCall(C);
    if (C.leadId && E.leads[C.leadId] && (!old || !old.leadId)) linkLeadToCall(C.leadId, C.id);
    closeSheet();
    toast(old ? 'Booked call saved.' + note : 'Booked call added · counted once as ' + (v.source === 'in' ? 'inbound' : 'outbound') + ' on ' + fmtShort(v.dateBooked) + '.' + note);
  },
  cresched(f) {
    const date = validDate(f.elements.date.value), time = validTime(f.elements.time.value);
    if (!date) return formError(f, 'Pick the new appointment date.');
    rescheduleCall(f.dataset.id, date, time, str(f.elements.note.value, 200));
    closeSheet();
  },
  sale(f) {
    const base = E.calls[f.dataset.id];
    if (!base) return closeSheet();
    const C = clone(base);
    const dv = parseMoney(f.elements.dealValue.value), cash = parseMoney(f.elements.cash.value);
    const ch = ['Sales outcome: ' + C.outcome + ' → Won'];
    if (isOpen(C)) { ch.push('Attendance: ' + C.attendance + ' → Showed'); C.attendance = 'Showed'; }
    if (dv !== C.dealValue) ch.push('Deal value: ' + money(C.dealValue) + ' → ' + money(dv));
    if (cash !== C.cash) ch.push('Cash collected: ' + money(C.cash) + ' → ' + money(cash));
    hist(C, ch.join(' · '));
    C.outcome = 'Won'; C.dealValue = dv; C.cash = cash;
    putCall(C);
    closeSheet();
    toast('Deal won: ' + money(dv) + (cash < dv ? ' · ' + money(cash) + ' collected so far' : ''));
  },
  lead(f) {
    const fd = new FormData(f);
    const id = f.dataset.id;
    const old = id ? E.leads[id] : null;
    const username = normUser(fd.get('username'));
    if (!username) return formError(f, 'Enter a TikTok username (letters, numbers, dots or underscores).');
    const dup = allLeads().find(l => !l.completed && l.id !== id && l.username.toLowerCase() === username.toLowerCase());
    if (dup) return formError(f, '@' + username + ' is already on your follow-up list. Search for it instead.');
    const now = Date.now();
    const L = old ? clone(old) : normLead({ createdAt: now, history: [{ t: now, a: 'Lead added' }] }, uid('l'));
    const stage = STAGES.includes(fd.get('stage')) ? fd.get('stage') : 'New';
    const nextDate = validDate(fd.get('nextDate')), nextTime = validTime(fd.get('nextTime'));
    if (old && (old.nextDate !== nextDate || old.nextTime !== nextTime)) hist(L, 'Next follow-up: ' + (old.nextDate ? fmtShort(old.nextDate) : 'none') + ' → ' + (nextDate ? fmtShort(nextDate) + (nextTime ? ' ' + nextTime : '') : 'none'));
    if (old && old.priority !== fd.get('priority')) hist(L, 'Priority: ' + old.priority + ' → ' + fd.get('priority'));
    L.username = username;
    L.source = fd.get('source') === 'in' ? 'in' : 'out';
    L.reactivation = fd.get('reactivation') === 'on';
    L.dateAdded = validDate(fd.get('dateAdded')) || today;
    L.nextDate = nextDate; L.nextTime = nextTime;
    L.priority = PRIORITIES.includes(fd.get('priority')) ? fd.get('priority') : 'Medium';
    setStage(L, stage);
    L.notes = str(fd.get('notes'), 4000);
    if (stage === 'Closed' && !L.completed) { L.completed = true; L.completedAt = now; hist(L, 'Marked complete'); }
    putLead(L);
    closeSheet();
    const linked = allCalls().some(c => c.leadId === L.id);
    if (stage === 'Booked' && (!old || old.stage !== 'Booked') && !linked) toast('@' + username + ' marked Booked. Add the appointment so it counts?', { actions: [{ label: 'Add booked call', fn: () => openSheet('call', { leadId: L.id }) }], ms: 7000 });
    else toast(old ? 'Lead saved.' : '@' + username + ' added to your follow-ups.');
  },
  fu(f) {
    const fd = new FormData(f);
    const next = fd.get('next');
    let nextDate = '', complete = false;
    if (next === 'done') complete = true;
    else if (next === 'custom') { nextDate = validDate(fd.get('date')); if (!nextDate) return formError(f, 'Pick a date for the next follow-up.'); }
    else nextDate = addDays(today, Number(String(next || 'd2').slice(1)) || 2);
    const metric = fd.get('metric') || '';
    followUp(f.dataset.id, { metric, nextDate, nextTime: validTime(fd.get('time')), stage: fd.get('stage'), note: str(fd.get('note'), 300), complete });
    closeSheet();
  },
  lresched(f) {
    const base = E.leads[f.dataset.id];
    if (!base) return closeSheet();
    const fd = new FormData(f);
    const date = validDate(fd.get('when')) || validDate(fd.get('date'));
    if (!date) return formError(f, 'Pick a date.');
    const L = clone(base);
    const time = validTime(fd.get('time'));
    hist(L, 'Rescheduled follow-up: ' + (L.nextDate ? fmtShort(L.nextDate) : 'none') + ' → ' + fmtShort(date) + (time ? ' ' + time : ''));
    L.nextDate = date; L.nextTime = time;
    if (L.completed) { L.completed = false; L.completedAt = 0; }
    putLead(L);
    closeSheet();
    toast('@' + L.username + ' moved to ' + relDate(date) + '.');
  },
  targets(f) {
    const t = {};
    for (const k of ['out_new', 'conv', 'booked']) { const n = parseInt(f.elements[k].value, 10); t[k] = n > 0 ? Math.min(n, 100000) : 0; }
    saveSettings({ targets: t });
    closeSheet();
    toast('Daily targets saved.');
  },
};
