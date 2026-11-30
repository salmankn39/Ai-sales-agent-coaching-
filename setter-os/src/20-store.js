/* ───────────── 4. Storage engine ─────────────
   Where data lives (cloud mode): the viewer's private subtree data/users/<id>/app in the
   artifact's db — readable and writable only by that signed-in person, synced across devices.
     data/users/<id>/app              settings doc (targets, preferences)
     data/users/<id>/app/days/<date>  one doc per London date: counts + notes
     data/users/<id>/app/leads/<id>   one doc per follow-up lead
     data/users/<id>/app/calls/<id>   one doc per booked call
   Counts: every page load writes only its own slot c[<LOAD>] with absolute values, and a day's
   total is the sum of all slots. Two devices therefore never overwrite each other, retries are
   idempotent, and undo/corrections are just adjustments to this load's slot.
   Every change is queued, coalesced per document, journaled to localStorage until the store
   confirms it, and retried with backoff — so nothing is lost on refresh, app switch or a bad signal. */
const LOAD = 'L' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const LS = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
  keys() { try { return Object.keys(localStorage); } catch (e) { return []; } },
};
const SS = {
  get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* ignore */ } },
};

const server = { days: {}, leads: {}, calls: {}, settings: null };
const loaded = { days: false, leads: false, calls: false, settings: false };
const fresh = { days: false, leads: false, calls: false, settings: false };
const pending = new Map(); // logical path -> { kind, data, v, ts, done, failed, attempts, retryAt, replay, nojournal }
const busy = new Set();    // paths with a write in flight (one write at a time per document)
let adapter = null;
let journalKey = null;
let inflightCount = 0;
let flushTimer = 0, retryTimer = 0, firstDirty = 0;

const pDay = d => 'days/' + d;
const pLead = id => 'leads/' + id;
const pCall = id => 'calls/' + id;
function collOf(path) { return path === 'settings' ? 'settings' : path.split('/')[0]; }
function serverDoc(path) {
  if (path === 'settings') return server.settings;
  const i = path.indexOf('/');
  const col = server[path.slice(0, i)];
  return col ? col[path.slice(i + 1)] : undefined;
}

function queue(path, kind, data, opts) {
  opts = opts || {};
  if (S.readOnly) { toast('Changes can’t be saved right now. Reload SETTER OS to reconnect.', { kind: 'err' }); return false; }
  const cur = pending.get(path);
  let e;
  if (kind === 'merge' && cur && cur.kind !== 'delete') { e = cur; deepMerge(e.data, data); }
  else e = { kind, data: kind === 'delete' ? null : clone(data) };
  e.v = (cur ? cur.v : 0) + 1;
  e.ts = Date.now();
  e.done = false; e.failed = false;
  e.attempts = cur ? (cur.attempts || 0) : 0;   // keep any retry backoff while offline
  e.retryAt = cur ? (cur.retryAt || 0) : 0;
  e.nojournal = !!opts.nojournal && (!cur || !!cur.nojournal);
  pending.set(path, e);
  recompute();
  saveJournal();
  scheduleFlush();
  render();
  return true;
}

function eff(path, sd) {
  const e = pending.get(path);
  if (!e) return sd;
  if (e.kind === 'delete') return undefined;
  if (e.kind === 'set') return e.data;
  return deepMerge(clone(sd) || {}, e.data);
}

function reflected(path, e) {
  const sd = serverDoc(path);
  if (e.kind === 'delete') return !sd;
  if (!sd) return false;
  if (e.kind === 'set') return (Number(sd.updatedAt) || Number(sd.t) || 0) >= (Number(e.data.updatedAt) || Number(e.data.t) || 0);
  return (Number(sd.t) || 0) >= (Number(e.data.t) || 0);
}

function reconcile() {
  const now = Date.now();
  for (const [path, e] of pending) {
    if (e.done && (reflected(path, e) || now - e.doneAt > 300000)) pending.delete(path);
  }
}

function saveJournal() {
  if (!journalKey) return;
  const out = {};
  let n = 0;
  for (const [p, e] of pending) {
    if (e.done || e.nojournal) continue;
    out[p] = { kind: e.kind, data: e.data, ts: e.ts };
    n++;
  }
  if (!n) LS.del(journalKey);
  else LS.set(journalKey, JSON.stringify(out));
}

function adoptJournals(prefixes) {
  for (const key of LS.keys()) {
    if (key === journalKey || !prefixes.some(p => key.indexOf(p) === 0)) continue;
    let j = null;
    try { j = JSON.parse(LS.get(key) || 'null'); } catch (e) { j = null; }
    if (j && typeof j === 'object') {
      for (const p of Object.keys(j)) {
        const e = j[p];
        if (!e || !e.kind) continue;
        const cur = pending.get(p);
        if (cur && e.kind === 'merge' && cur.kind !== 'delete') { deepMerge(cur.data, e.data || {}); continue; }
        if (cur) continue;
        pending.set(p, { kind: e.kind, data: e.data || null, v: 1, ts: e.ts || 0, replay: true, attempts: 0 });
      }
    }
    LS.del(key);
  }
}

function scheduleFlush(immediate) {
  if (!adapter || !adapter.ready) return;
  const now = Date.now();
  if (!firstDirty) firstDirty = now;
  const at = immediate ? now : Math.min(now + 350, firstDirty + 1500);
  clearTimeout(flushTimer);
  flushTimer = setTimeout(flush, Math.max(0, at - now));
}

function flush() {
  flushTimer = 0; firstDirty = 0;
  if (!adapter || !adapter.ready) return;
  const now = Date.now();
  let next = Infinity;
  for (const [path, e] of pending) {
    if (e.done || busy.has(path) || e.failed) continue;
    if (e.retryAt && e.retryAt > now) { next = Math.min(next, e.retryAt); continue; }
    if (e.replay && e.kind === 'set' && !fresh[collOf(path)] && !S.loadSlow) { next = Math.min(next, now + 1000); continue; }
    if (inflightCount >= 4) { next = Math.min(next, now + 120); break; }
    writeOne(path, e);
  }
  if (next < Infinity) { clearTimeout(retryTimer); retryTimer = setTimeout(flush, Math.max(60, next - Date.now())); }
  render();
}

async function writeOne(path, e) {
  const v = e.v;
  busy.add(path); inflightCount++;
  try {
    if (e.replay && e.kind === 'set') {
      const sd = serverDoc(path);
      if (sd && (Number(sd.updatedAt) || 0) > (Number(e.data && e.data.updatedAt) || 0)) {
        if (pending.get(path) === e && e.v === v) pending.delete(path); // the stored copy is newer
        return;
      }
    }
    await adapter.write(path, e.kind, clone(e.data));
    S.netErr = false;
    S.lastSaved = Date.now();
    if (pending.get(path) === e && e.v === v) {
      e.done = true; e.doneAt = Date.now(); e.replay = false; e.attempts = 0;
      if (reflected(path, e)) pending.delete(path);
    }
  } catch (err) {
    onWriteError(path, e, err);
  } finally {
    busy.delete(path); inflightCount--;
    saveJournal();
    recompute();
    render();
    for (const [p, x] of pending) { if (!x.done && !busy.has(p) && !x.failed) { scheduleFlush(true); break; } }
  }
}

function onWriteError(path, e, err) {
  const code = (err && err.code) || 'unavailable';
  const msg = (err && err.message) || String(err);
  console.warn('[SETTER OS] save failed', path, code, msg);
  e.attempts = (e.attempts || 0) + 1;
  if (code === 'invalid_argument' || code === 'transform_error') {
    e.failed = true;
    S.fatal = 'One change couldn’t be saved (' + msg + ').';
  } else if (code === 'quota_exceeded') {
    S.quota = msg || 'Storage is full.';
    e.retryAt = Date.now() + 60000;
  } else if (code === 'revoked' || code === 'not_granted' || code === 'capability_disabled' || code === 'capability_removed') {
    S.readOnly = true;
    e.retryAt = Date.now() + 60000;
  } else {
    const base = Math.min(30000, 1000 * Math.pow(2, Math.min(5, e.attempts - 1)));
    e.retryAt = Date.now() + base * (0.75 + Math.random() * 0.5);
    S.netErr = true;
  }
}

function syncState() {
  if (S.mode === 'loading') return 'loading';
  let queued = 0, failed = 0, retrying = 0;
  for (const e of pending.values()) {
    if (e.done) continue;
    if (e.failed) failed++;
    else if (e.attempts) retrying++;
    else queued++;
  }
  if (failed) return 'error';
  if (retrying) return 'retry';
  if (queued) return 'saving';
  return 'saved';
}
function unsavedCount() { let n = 0; for (const e of pending.values()) if (!e.done) n++; return n; }
function oldestUnsaved() { let t = 0; for (const e of pending.values()) if (!e.done && (!t || e.ts < t)) t = e.ts; return t; }

function retryFailed() {
  S.fatal = '';
  for (const e of pending.values()) if (e.failed) { e.failed = false; e.attempts = 0; e.retryAt = 0; }
  for (const e of pending.values()) e.retryAt = 0;
  scheduleFlush(true);
  render();
}
function discardFailed() {
  for (const [p, e] of pending) if (e.failed) pending.delete(p);
  S.fatal = '';
  saveJournal(); recompute(); render();
}

/* Adapters */
async function initStorage() {
  journalKey = 'setteros.j1.pre.' + LOAD;
  let db = null, user = null, id = null, reason = '';
  try {
    if (window.claude && typeof window.claude.use === 'function') {
      const r = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
      db = r[0]; user = r[1];
      if (db && user) id = await user.id();
      if (!db) reason = 'Claude storage isn’t available in this view.';
      else if (!id) reason = 'You’re not signed in to claude.ai here.';
    } else reason = 'This copy is running outside claude.ai.';
  } catch (e) { reason = 'Couldn’t connect to Claude storage.'; }
  if (db && id) startCloud(db, id); else startLocal(reason);
}

function startCloud(db, id) {
  S.mode = 'cloud';
  const base = 'data/users/' + id + '/app';
  const prefix = 'setteros.j1.' + id + '.';
  const oldKey = journalKey;
  journalKey = prefix + LOAD;
  adoptJournals([prefix, 'setteros.j1.pre.']);
  LS.del(oldKey);
  saveJournal();
  const real = path => path === 'settings' ? base : base + '/' + path;
  adapter = {
    ready: false,
    async write(path, kind, data) {
      const ref = db.doc(real(path));
      if (kind === 'delete') return ref.delete();
      if (kind === 'set') return ref.set(data);
      try { return await ref.update(data); } catch (err) {
        if (!err || err.code !== 'invalid_argument') throw err;
        const snap = await ref.get(); // update needs an existing doc: create it if it isn't there yet
        if (snap.exists) return ref.update(data);
        return ref.set(data);
      }
    },
  };
  const subscribe = (name, ref, isDoc) => {
    const start = () => {
      ref.onSnapshot(snap => {
        if (isDoc) server.settings = snap.exists ? snap.data() : null;
        else { const m = {}; for (const d of snap.docs) m[d.id] = d.data(); server[name] = m; }
        loaded[name] = true;
        if (!snap.metadata || !snap.metadata.fromCache) fresh[name] = true;
        reconcile(); recompute(); checkReady(); render();
      }, err => {
        const code = err && err.code;
        console.warn('[SETTER OS] subscription ended', name, code, err && err.message);
        if (code === 'revoked' || code === 'not_granted' || code === 'capability_disabled' || code === 'capability_removed') { S.readOnly = true; render(); return; }
        setTimeout(start, code === 'resource_exhausted' ? 30000 : 3000);
      });
    };
    start();
  };
  subscribe('settings', db.doc(base), true);
  subscribe('days', db.collection(base + '/days'));
  subscribe('leads', db.collection(base + '/leads'));
  subscribe('calls', db.collection(base + '/calls'));
  setTimeout(() => {
    if (!adapter.ready) { adapter.ready = true; S.loadSlow = true; render(); flush(); }
  }, 10000);
  render();
}

function checkReady() {
  if (!adapter) return;
  if (!adapter.ready && loaded.settings && loaded.days && loaded.leads && loaded.calls) { adapter.ready = true; flush(); }
  if (adapter.ready && allLoaded()) S.loadSlow = false;
  if (fresh.days && fresh.calls && !compactScheduled) { compactScheduled = true; setTimeout(maybeCompact, 4000); }
}
function allLoaded() { return loaded.settings && loaded.days && loaded.leads && loaded.calls; }

function startLocal(reason) {
  const KEY = 'setteros.local.v1';
  let mem = {};
  try { mem = JSON.parse(LS.get(KEY) || '{}') || {}; } catch (e) { mem = {}; }
  const canPersist = LS.set('setteros.probe', '1');
  LS.del('setteros.probe');
  S.mode = canPersist ? 'local' : 'memory';
  S.modeNote = reason;
  const oldKey = journalKey;
  journalKey = canPersist ? 'setteros.j1.local.' + LOAD : null;
  if (canPersist) { adoptJournals(['setteros.j1.local.', 'setteros.j1.pre.']); LS.del(oldKey); saveJournal(); }
  const deliver = () => {
    server.days = {}; server.leads = {}; server.calls = {};
    server.settings = mem.settings || null;
    for (const p of Object.keys(mem)) {
      const i = p.indexOf('/');
      if (i < 0) continue;
      const col = server[p.slice(0, i)];
      if (col) col[p.slice(i + 1)] = mem[p];
    }
    for (const k of Object.keys(loaded)) { loaded[k] = true; fresh[k] = true; }
    reconcile(); recompute(); render();
  };
  adapter = {
    ready: true,
    async write(path, kind, data) {
      if (kind === 'delete') delete mem[path];
      else if (kind === 'set') mem[path] = data;
      else mem[path] = deepMerge(mem[path] || {}, data);
      if (canPersist && !LS.set(KEY, JSON.stringify(mem))) throw { code: 'quota_exceeded', message: 'This browser’s storage is full' };
      setTimeout(deliver, 0);
    },
  };
  window.addEventListener('storage', ev => {
    if (ev.key !== KEY) return;
    try { mem = JSON.parse(ev.newValue || '{}') || {}; } catch (e) { mem = {}; }
    deliver();
  });
  deliver();
  flush();
}

/* Old days collect one counter slot per page load that tapped. Once a day is at least two days
   old, fold its slots into one deterministic slot (K) so history stays small to load. */
let compactRuns = 0, compactScheduled = false;
function maybeCompact() {
  if (!adapter || !adapter.ready || !fresh.days || compactRuns >= 20) return;
  const cutoff = addDays(today, -2);
  for (const d of Object.keys(server.days)) {
    if (compactRuns >= 20) break;
    if (d > cutoff || pending.has(pDay(d))) continue;
    const doc = server.days[d];
    const c = doc && doc.c;
    if (!isObj(c)) continue;
    const ids = Object.keys(c);
    if (ids.length < 2) continue;
    const sums = {};
    const t = sumC(c);
    for (const k of Object.keys(t)) if (t[k]) sums[k] = t[k];
    compactRuns++;
    const body = { date: d, c: { K: sums }, notes: clone(doc.notes) || {}, t: Date.now(), compacted: true };
    if (isObj(doc.meta)) body.meta = clone(doc.meta);
    queue(pDay(d), 'set', body, { nojournal: true });
  }
}
