/* ───────────── 7. Rendering core ─────────────
   Views return HTML strings; morph() patches the live DOM in place, so a button under your
   finger or a field you're typing in is never replaced when a sync update arrives. */
function sameNode(a, b) {
  if (a.nodeType !== b.nodeType) return false;
  if (a.nodeType !== 1) return true;
  return a.tagName === b.tagName && a.getAttribute('data-key') === b.getAttribute('data-key');
}
function morphNode(a, b) {
  if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
  const keepOpen = a.tagName === 'DETAILS';
  for (let i = a.attributes.length - 1; i >= 0; i--) {
    const n = a.attributes[i].name;
    if (keepOpen && n === 'open') continue;
    if (!b.hasAttribute(n)) a.removeAttribute(n);
  }
  for (let i = 0; i < b.attributes.length; i++) {
    const at = b.attributes[i];
    if (keepOpen && at.name === 'open') continue;
    if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value);
  }
  const tag = a.tagName;
  const focused = document.activeElement === a;
  if (tag === 'INPUT') {
    if (a.type === 'checkbox' || a.type === 'radio') a.checked = b.hasAttribute('checked');
    else if (!focused && a.type !== 'file') { const v = b.getAttribute('value') || ''; if (a.value !== v) a.value = v; }
    return;
  }
  if (tag === 'TEXTAREA') { if (!focused) { const v = b.value; if (a.value !== v) a.value = v; } return; }
  morphChildren(a, b);
  if (tag === 'SELECT' && !focused) {
    const sel = b.querySelector('option[selected]');
    const v = sel ? sel.value : (a.options[0] ? a.options[0].value : '');
    if (a.value !== v) a.value = v;
  }
}
function morphChildren(from, to) {
  let cur = from.firstChild;
  let next = to.firstChild;
  while (next) {
    const nextSib = next.nextSibling;
    if (cur && sameNode(cur, next)) {
      morphNode(cur, next);
      cur = cur.nextSibling;
    } else {
      let match = null;
      const key = next.nodeType === 1 ? next.getAttribute('data-key') : null;
      if (key) for (let n = cur; n; n = n.nextSibling) if (n.nodeType === 1 && n.getAttribute('data-key') === key && n.tagName === next.tagName) { match = n; break; }
      if (match) { from.insertBefore(match, cur); morphNode(match, next); }
      else from.insertBefore(next, cur);
    }
    next = nextSib;
  }
  while (cur) { const n = cur.nextSibling; from.removeChild(cur); cur = n; }
}
function morphInto(el, html) {
  if (!el) return;
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  morphChildren(el, tpl.content);
}

let renderQueued = false;
function render() {
  if (renderQueued) return;
  renderQueued = true;
  queueMicrotask(doRender);
}
function doRender() {
  renderQueued = false;
  const t = todayKey();
  if (t !== today) { today = t; memo.clear(); if (S.actDate && S.actDate >= today) S.actDate = ''; }
  try {
    morphInto($('#top'), topHtml());
    morphInto($('#side-nav'), navHtml(true));
    morphInto($('#bnav'), navHtml(false));
    morphInto($('#side-foot'), sideFootHtml());
    morphInto($('#view'), bannersHtml() + (VIEWS[S.route] || VIEWS.home)());
    renderSheet();
  } catch (err) {
    console.error('[SETTER OS] render failed', err);
    morphInto($('#view'), '<div class="banner bad"><div>Something went wrong drawing this page: ' + esc(err && err.message) + '. Your data is safe. Try another tab or reload.</div></div>');
  }
}

/* ───────────── 8. Shared components ───────────── */
function navHtml(side) {
  const lb = leadBuckets('');
  const due = lb.overdue.length + lb.today.length;
  const upd = allCalls().filter(c => needsUpdate(c)).length;
  const badge = id => {
    if (id === 'leads' && due) return '<span class="badge' + (lb.overdue.length ? '' : ' acc') + '">' + due + '</span>';
    if (id === 'calls' && upd) return '<span class="badge acc">' + upd + '</span>';
    return '';
  };
  const cur = S.route === 'scorecard' ? 'analytics' : S.route;
  let html = '';
  for (const r of ROUTES) {
    const on = side ? S.route === r.id : cur === r.id;
    html += '<a href="#' + r.id + '"' + (on ? ' aria-current="page"' : '') + '>' + icon(r.icon, side ? 18 : 21) + '<span>' + (side ? r.label : r.short) + '</span>' + badge(r.id) + '</a>';
    if (side && r.id === 'analytics') html += '<a class="subnav" href="#scorecard"' + (S.route === 'scorecard' ? ' aria-current="page"' : '') + '><span>Weekly Scorecard</span></a>';
  }
  return html;
}
function syncPill() {
  const st = syncState();
  const n = unsavedCount();
  let cls = st, label;
  if (st === 'loading') label = 'Loading…';
  else if (st === 'saving') label = 'Saving…';
  else if (st === 'retry') label = 'Offline · ' + n + ' waiting';
  else if (st === 'error') label = 'Not saved';
  else if (S.mode === 'local') { cls = 'local'; label = 'Saved on this device'; }
  else if (S.mode === 'memory') { cls = 'memory'; label = 'Not stored'; }
  else label = 'Saved';
  return '<button class="sync s-' + cls + '" data-act="sync" title="Save status">' + '<i></i><span>' + label + '</span></button>';
}
function topHtml() {
  const r = S.route === 'scorecard' ? { label: 'Weekly Scorecard' } : (ROUTES.find(x => x.id === S.route) || ROUTES[0]);
  return '<div class="top-l"><div class="top-brand">SETTER OS</div><h1 class="top-t">' + esc(r.label) + '</h1><div class="top-d">' + fmtShortY(today) + ' · UK time</div></div>' +
    '<div class="top-r">' + syncPill() +
    '<button class="b-top" data-act="quick" aria-label="Quick log">' + icon('bolt') + '<span>Quick log</span></button>' +
    '<button class="b-top" data-act="settings" aria-label="Settings and backup">' + icon('gear') + '</button></div>';
}
function sideFootHtml() {
  const mode = S.mode === 'cloud' ? 'Private Claude storage · syncs across your devices' : S.mode === 'local' ? 'Saved in this browser only' : S.mode === 'memory' ? 'Not being stored' : 'Connecting…';
  return '<div>' + syncPill() + '</div><div>' + mode + '</div><div>Dates use UK time (Europe/London)</div>';
}
function banner(kind, html, dismissKey) {
  return '<div class="banner ' + kind + '" data-key="bn-' + (dismissKey || slug(html).slice(0, 24)) + '">' + icon(kind === 'acc' ? 'info' : 'alert') + '<div>' + html + '</div>' +
    (dismissKey ? '<button class="b-link" data-act="dismiss" data-key2="' + dismissKey + '">Hide</button>' : '') + '</div>';
}
function bannersHtml() {
  const out = [];
  if (S.mode === 'local' && !S.dismissed.local) out.push(banner('warn', 'Saved in this browser only. ' + esc(S.modeNote) + ' Open SETTER OS from claude.ai while signed in to keep your numbers in your private account storage and see them on your phone and laptop.', 'local'));
  if (S.mode === 'memory') out.push(banner('bad', 'This browser is blocking storage, so nothing will be kept after you close the page. Open SETTER OS from claude.ai while signed in, or download a backup from Settings before closing.'));
  if (S.loadSlow && !allLoaded()) out.push(banner('warn', 'Can’t reach your saved data yet. New taps are kept on this device and will save when the connection returns. Totals may look low until then.'));
  if (S.fatal) out.push(banner('bad', esc(S.fatal) + ' <button class="b-link" data-act="retry-failed">Try again</button> · <button class="b-link" data-act="discard-failed">Discard that change</button>'));
  if (S.quota) out.push(banner('bad', 'Storage is full (' + esc(S.quota) + '). Download a backup, then delete old completed leads in Settings.'));
  if (S.readOnly) out.push(banner('bad', 'SETTER OS can’t save right now because access to your storage was withdrawn. Reload the page to reconnect. Unsaved taps stay on this device.'));
  const st = syncState();
  if (st === 'retry' && Date.now() - oldestUnsaved() > 15000) out.push(banner('warn', '<b>' + unsavedCount() + ' change' + (unsavedCount() === 1 ? '' : 's') + ' not saved yet.</b> You seem to be offline. They’re kept on this device and will save automatically. <button class="b-link" data-act="retry-failed">Retry now</button>'));
  return out.join('');
}
function secDot(sec) { return '<i class="dot" style="background:' + SECTIONS[sec].color + '"></i>'; }
function tiktokLink(u) {
  const name = normUser(u);
  if (!name) return '<span class="muted">No username</span>';
  return '<a class="tt" href="https://www.tiktok.com/@' + encodeURIComponent(name) + '" target="_blank" rel="noopener noreferrer">@' + esc(name) + icon('ext', 13) + '</a>';
}
function srcPill(c) {
  return '<span class="pill"><i class="sw" style="background:' + SECTIONS[c.source].color + '"></i>' + (c.source === 'in' ? 'Inbound' : 'Outbound') + '</span>' + (c.reactivation ? ' <span class="pill"><i class="sw" style="background:var(--s-re)"></i>Reactivation-assisted</span>' : '');
}
function relDate(d) {
  if (!d) return 'No date';
  if (d === today) return 'Today';
  const n = diffDays(today, d);
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  if (n > 1 && n < 7) return DAYS[dow(d)];
  return fmtShort(d);
}
function kpi(label, value, sub, cls, href) {
  const inner = '<div class="kpi-l">' + label + '</div><div class="kpi-v">' + value + '</div><div class="kpi-s">' + sub + '</div>';
  return href ? '<a class="kpi ' + (cls || '') + '" href="' + href + '">' + inner + '</a>' : '<div class="kpi ' + (cls || '') + '">' + inner + '</div>';
}
function tile(label, value, sub, cls) {
  return '<div class="tile ' + (cls || '') + '"><div class="tile-l">' + label + '</div><div class="tile-v">' + value + '</div><div class="tile-s">' + (sub || '&nbsp;') + '</div></div>';
}
function chips(scope, keys, current) {
  return '<div class="chips" role="group" aria-label="Date range">' + keys.map(k => '<button class="chip" data-act="preset" data-scope="' + scope + '" data-v="' + k + '" aria-pressed="' + (k === current) + '">' + PRESET_LABELS[k] + '</button>').join('') + '</div>';
}
function rangeInputs(scope, rg) {
  return '<div class="row2" style="max-width:420px"><div class="field"><label for="' + scope + '-from">From</label><input id="' + scope + '-from" type="date" value="' + rg.a + '" data-change="range" data-scope="' + scope + '" data-end="from"></div>' +
    '<div class="field"><label for="' + scope + '-to">To</label><input id="' + scope + '-to" type="date" value="' + rg.b + '" data-change="range" data-scope="' + scope + '" data-end="to"></div></div>';
}
function bumpCls(date, k) {
  const b = S.bump;
  return b && b.k === k && b.date === date && Date.now() - b.at < 900 ? ' bump' + (b.n % 2) : '';
}

function counterRow(date, k, live) {
  const m = M[k];
  const ready = dataReady();
  const val = curCount(date, k);
  const dd = live ? '' : ' data-date="' + date + '"';
  const undo = lastUndoFor(date, k);
  const unknown = !m.booked && isUnknown(date, k) && !val;
  const valTxt = !ready ? '…' : unknown ? '—' : n0(val);
  const flag = unknown ? ' <span class="flag unk">Unknown</span>' : (!m.booked && isEstimated(date, k)) ? ' <span class="flag est">Estimated</span>' : '';
  if (m.booked) {
    const rep = (E.bookedBy[date] || []).filter(x => x.reported && (k === 're_booked' ? x.reactivation : x.source === k.slice(0, -7))).length;
    return '<div class="ctr booked" data-key="ctr-' + k + '"><div class="ctr-label">' + m.label + '<span class="ctr-hint">from Booked Calls' + (rep ? ' · ' + rep + ' user-reported' : '') + '</span></div>' +
      '<div class="ctr-row"><span class="ctr-val' + (ready ? '' : ' loading') + bumpCls(date, k) + '">' + valTxt + '</span><div class="ctr-btns">' +
      '<button class="b-icon" data-act="undo" data-k="' + k + '"' + dd + (undo ? '' : ' disabled') + ' aria-label="Undo last booking logged here">' + icon('undo') + '</button>' +
      '<a class="b-ghost" href="#calls">Details</a>' +
      '<button class="b-plus" data-act="book" data-k="' + k + '"' + dd + ' aria-label="Log a booked call: ' + m.label + '">+1</button></div></div></div>';
  }
  const batch = prefs().batch !== false;
  return '<div class="ctr" data-key="ctr-' + k + '"><div class="ctr-label">' + m.label + flag + '</div>' +
    '<div class="ctr-row"><button class="ctr-val' + (ready ? '' : ' loading') + bumpCls(date, k) + '" data-act="edit-count" data-k="' + k + '" data-date="' + date + '" aria-label="Correct ' + m.label + ', currently ' + val + '">' + valTxt + '</button><div class="ctr-btns">' +
    '<button class="b-icon" data-act="undo" data-k="' + k + '"' + dd + (undo ? '' : ' disabled') + ' aria-label="Undo last change to ' + m.label + '">' + icon('undo') + '</button>' +
    (batch ? '<button class="b-batch" data-act="inc" data-n="5" data-k="' + k + '"' + dd + ' aria-label="Add 5">+5</button><button class="b-batch" data-act="inc" data-n="10" data-k="' + k + '"' + dd + ' aria-label="Add 10">+10</button>' : '') +
    '<button class="b-plus" data-act="inc" data-n="1" data-k="' + k + '"' + dd + ' aria-label="Add 1 to ' + m.label + '">+1</button></div></div></div>';
}
function counterSection(sec, date) {
  const live = date === today; // today's counters always file taps under the current London date
  const r = rangeData(date, date);
  const when = date === today ? 'today' : fmtShort(date);
  return '<div class="sec" data-key="sec-' + sec + '"><div class="sec-h"><div class="sec-t">' + secDot(sec) + SECTIONS[sec].name + '</div><div class="sec-tot">' + (dataReady() ? n0(r.sec[sec]) : '…') + '<span>' + when + (r.unkOf(SEC_KEYS[sec]) ? ' · partial' : '') + '</span></div></div>' +
    SEC_KEYS[sec].map(k => counterRow(date, k, live)).join('') + '</div>';
}
function rv(R, ks) { return [].concat(ks).reduce((s, k) => s + (R.c[k] || 0), 0); }
// A count with its labels: Unknown (not supplied), partial (unknown on some days), est. (estimated input).
function cntHtml(R, ks) {
  ks = [].concat(ks);
  const v = rv(R, ks), u = R.unkOf(ks), e = R.estOf(ks);
  if (u && !v) return '<span class="unk">Unknown</span>';
  return n0(v) + (u ? ' <span class="flag unk">partial</span>' : '') + (e ? ' <span class="flag est">est.</span>' : '');
}
function ratioK(R, label, numKs, denKs, numName, denName) {
  const all = [].concat(numKs, denKs);
  return ratioRow(label, rv(R, numKs), rv(R, denKs), numName, denName, { unk: R.unkOf(all), est: R.estOf(all) });
}
function ratioRow(label, num, den, numName, denName, fl) {
  fl = fl || {};
  if (fl.unk) return '<div class="rr"><div class="rr-top"><span class="rr-label">' + label + '</span><span class="rr-pct na">Unknown</span></div><div class="bar"><i style="width:0"></i></div><div class="rr-nums">Not calculated: ' + numName.toLowerCase() + ' or ' + denName.toLowerCase() + ' weren’t recorded for every day in this period.</div></div>';
  const p = pctNum(num, den);
  const over = p != null && p > 100;
  return '<div class="rr"><div class="rr-top"><span class="rr-label">' + label + (fl.est ? ' <span class="flag est">est.</span>' : '') + '</span><span class="rr-pct' + (p == null ? ' na' : '') + '">' + fmtPct(p) + '</span></div>' +
    '<div class="bar"><i style="width:' + (p == null ? 0 : Math.min(100, p)) + '%"></i></div>' +
    '<div class="rr-nums">' + numName + ': <b>' + n0(num) + '</b> · ' + denName + ': <b>' + n0(den) + '</b>' + (p == null ? ' · needs at least one ' + denName.toLowerCase() : '') + (over ? ' · over 100% because some came from earlier days’ messages' : '') + '</div></div>';
}
function moneyRow(label, total, n, unit) {
  const v = n ? total / n : null;
  return '<div class="rr"><div class="rr-top"><span class="rr-label">' + label + '</span><span class="rr-pct' + (v == null ? ' na' : '') + '">' + (v == null ? 'N/A' : money(Math.round(v * 100) / 100)) + '</span></div>' +
    '<div class="rr-nums">' + money(total) + ' ÷ <b>' + n0(n) + '</b> ' + unit + (v == null ? ' · needs at least one' : '') + '</div></div>';
}

/* Stacked column chart (HTML, to scale, hover/focus tooltips, table fallback) */
function niceStep(max) {
  if (max <= 4) return 1;
  const rough = max / 4;
  const pow = Math.pow(10, Math.floor(Math.log10(rough)));
  const n = rough / pow;
  const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
  return Math.max(1, Math.round(step));
}
function stackChart(o) {
  const buckets = o.buckets, series = o.series;
  const totals = buckets.map(b => b.vals.reduce((s, v) => s + v, 0));
  const max = Math.max(0, ...totals);
  const step = niceStep(max);
  const top = Math.max(step * Math.ceil(max / step), step);
  let grid = '';
  for (let v = 0; v <= top; v += step) grid += '<div class="ch-gl' + (v === 0 ? ' base' : '') + '" style="bottom:' + (v / top * 100) + '%"><span>' + n0(v) + '</span></div>';
  const every = Math.max(1, Math.ceil(buckets.length / 7));
  let cols = '', xs = '';
  buckets.forEach((b, i) => {
    let segs = '', cum = 0;
    const lastIdx = b.vals.reduce((li, v, j) => v > 0 ? j : li, -1);
    b.vals.forEach((v, j) => {
      if (v <= 0) return;
      segs += '<i class="ch-seg' + (j === lastIdx ? ' ch-top' : '') + '" style="bottom:' + (cum / top * 100) + '%;height:' + (v / top * 100) + '%;background:' + series[j].color + '"></i>';
      cum += v;
    });
    const tip = { t: b.tip, r: series.map((s, j) => [s.name, b.vals[j], s.color]), total: totals[i], extra: b.extra || '' };
    cols += '<div class="ch-col" tabindex="0" data-tip="' + esc(JSON.stringify(tip)) + '" aria-label="' + esc(b.tip + ': ' + series.map((s, j) => s.name + ' ' + b.vals[j]).join(', ')) + '">' + segs + '</div>';
    xs += '<span>' + (i % every === 0 ? esc(b.label) : '') + '</span>';
  });
  const legend = series.length > 1 ? '<div class="ch-legend">' + series.map(s => '<span><i style="background:' + s.color + '"></i>' + s.name + '</span>').join('') + '</div>' : '';
  const rows = buckets.map((b, i) => '<tr><td>' + esc(b.tip) + '</td>' + b.vals.map(v => '<td class="num">' + n0(v) + '</td>').join('') + '<td class="num">' + n0(totals[i]) + '</td></tr>').join('');
  return '<div class="chart" role="group" aria-label="' + esc(o.title) + '"><div class="ch-plot">' + grid + '<div class="ch-cols">' + cols + '</div></div><div class="ch-x">' + xs + '</div>' + legend +
    '<details class="ch-table"><summary>Show as table</summary><div class="tbl-wrap"><table class="tbl compact"><thead><tr><th>' + esc(o.unit || 'Period') + '</th>' + series.map(s => '<th class="num">' + s.name + '</th>').join('') + '<th class="num">Total</th></tr></thead><tbody>' + rows + '</tbody></table></div></details></div>';
}
function bucketize(a, b) {
  const n = diffDays(a, b) + 1;
  if (n <= 45) return eachDay(a, b).map(d => ({ a: d, b: d, label: n <= 8 ? DSH[dow(d)] : fmtDM(d), tip: fmtShortY(d) }));
  if (n <= 26 * 7) {
    const out = [];
    for (let w = weekStart(a); w <= b; w = addDays(w, 7)) {
      const s = w < a ? a : w, e = addDays(w, 6) > b ? b : addDays(w, 6);
      out.push({ a: s, b: e, label: fmtDM(w), tip: 'Week of ' + fmtShortY(w) });
    }
    return out;
  }
  const out = [];
  for (let m = a.slice(0, 7); m <= b.slice(0, 7); m = addMonths(m, 1)) {
    const s = m + '-01' < a ? a : m + '-01', e = monthEnd(m + '-01') > b ? b : monthEnd(m + '-01');
    out.push({ a: s, b: e, label: MSH[Number(m.slice(5)) - 1], tip: fmtMonth(m) });
  }
  return out;
}

/* Tooltip */
function showTip(col) {
  const tipEl = $('#tip');
  let d;
  try { d = JSON.parse(col.getAttribute('data-tip')); } catch (e) { return; }
  tipEl.textContent = '';
  const t = document.createElement('div'); t.className = 'tip-t'; t.textContent = d.t; tipEl.appendChild(t);
  for (const r of d.r) {
    const row = document.createElement('div'); row.className = 'tip-r';
    const k = document.createElement('i'); k.className = 'k'; k.style.background = r[2];
    const b = document.createElement('b'); b.textContent = n0(r[1]);
    const s = document.createElement('span'); s.textContent = r[0];
    row.append(k, b, s); tipEl.appendChild(row);
  }
  const tot = document.createElement('div'); tot.className = 'tip-r';
  const tb = document.createElement('b'); tb.textContent = n0(d.total);
  const ts = document.createElement('span'); ts.textContent = 'Total' + (d.extra ? ' · ' + d.extra : '');
  tot.append(document.createElement('i'), tb, ts); tipEl.appendChild(tot);
  tipEl.hidden = false;
  const r = col.getBoundingClientRect();
  const w = tipEl.offsetWidth, h = tipEl.offsetHeight;
  let x = r.left + r.width / 2 - w / 2;
  x = Math.max(8, Math.min(window.innerWidth - w - 8, x));
  let y = r.top - h - 8;
  if (y < 8) y = r.bottom + 8;
  tipEl.style.left = x + 'px'; tipEl.style.top = y + 'px';
  document.querySelectorAll('.ch-col.on').forEach(el => { if (el !== col) el.classList.remove('on'); });
  col.classList.add('on');
}
function hideTip() { const t = $('#tip'); if (t) t.hidden = true; document.querySelectorAll('.ch-col.on').forEach(el => el.classList.remove('on')); }

/* Toast */
let toastTimer = 0;
function toast(msg, opts) {
  opts = opts || {};
  const el = $('#toast');
  if (!el) return;
  el.textContent = '';
  const span = document.createElement('span'); span.textContent = msg; el.appendChild(span);
  for (const a of (opts.actions || [])) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = a.label;
    b.addEventListener('click', () => { hideToast(); a.fn(); });
    el.appendChild(b);
  }
  el.className = 'toast' + (opts.kind ? ' ' + opts.kind : '');
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, opts.ms || (opts.actions ? 5000 : 3000));
}
function hideToast() { const el = $('#toast'); if (el) el.hidden = true; }
