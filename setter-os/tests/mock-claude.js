// Test double for the claude.ai Artifact runtime (window.claude.use) used by SETTER OS.
// Mirrors the db contract the app relies on: doc/collection paths with even/odd segment checks,
// set (replace), update (deep merge, rejects invalid_argument when missing), delete, get,
// onSnapshot for docs and collections with latency-compensated local writes, and cross-tab
// delivery through localStorage "storage" events. Failure injection: localStorage.__mockfail = code.
(function () {
  const KEY = '__mockdb__';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } };
  const save = s => localStorage.setItem(KEY, JSON.stringify(s));
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  const merge = (t, s) => { for (const k of Object.keys(s)) { if (isObj(s[k]) && isObj(t[k])) merge(t[k], s[k]); else t[k] = JSON.parse(JSON.stringify(s[k])); } return t; };
  const listeners = new Set();
  const segs = p => p.split('/').filter(Boolean);
  const fail = () => { const c = localStorage.getItem('__mockfail'); return c ? Promise.reject({ code: c, message: 'mock failure: ' + c }) : null; };
  const delay = () => new Promise(r => setTimeout(r, Number(localStorage.getItem('__mockdelay') || 5)));
  window.__mockWrites = 0;
  function notify() { for (const l of listeners) l(); }
  window.addEventListener('storage', e => { if (e.key === KEY) notify(); });
  function snapDoc(path, store) {
    const id = segs(path).slice(-1)[0];
    const d = store[path];
    return { id, exists: !!d, data: () => (d ? JSON.parse(JSON.stringify(d)) : undefined), metadata: { fromCache: false, hasPendingWrites: false } };
  }
  function docRef(path) {
    if (segs(path).length % 2 !== 0) throw new TypeError('document path needs an even number of segments: ' + path);
    return {
      id: segs(path).slice(-1)[0], path,
      async get() { await delay(); return snapDoc(path, load()); },
      async set(data) { await delay(); const f = fail(); if (f) return f; const s = load(); s[path] = JSON.parse(JSON.stringify(data)); save(s); window.__mockWrites++; notify(); },
      async update(data) { await delay(); const f = fail(); if (f) return f; const s = load(); if (!s[path]) throw { code: 'invalid_argument', message: 'document does not exist' }; merge(s[path], data); save(s); window.__mockWrites++; notify(); },
      async delete() { await delay(); const f = fail(); if (f) return f; const s = load(); delete s[path]; save(s); window.__mockWrites++; notify(); },
      onSnapshot(next) {
        let last = null;
        const fire = () => { const s = snapDoc(path, load()); const j = JSON.stringify(s.data() || null); if (j !== last) { last = j; next(s); } };
        listeners.add(fire); setTimeout(fire, 10);
        return () => listeners.delete(fire);
      },
      collection(sub) { return collRef(path + '/' + sub); },
    };
  }
  function collRef(path) {
    if (segs(path).length % 2 !== 1) throw new TypeError('collection path needs an odd number of segments: ' + path);
    const n = segs(path).length;
    return {
      path,
      doc(id) { return docRef(path + '/' + (id || Math.random().toString(36).slice(2))); },
      async add(data) { const r = this.doc(); await r.set(data); return r; },
      where() { return this; }, orderBy() { return this; }, limit() { return this; },
      async get() { await delay(); return query(load()); },
      onSnapshot(next) {
        let last = null;
        const fire = () => { const q = query(load()); const j = JSON.stringify(q.docs.map(d => [d.id, d.data()])); if (j !== last) { last = j; next(q); } };
        listeners.add(fire); setTimeout(fire, 15);
        return () => listeners.delete(fire);
      },
    };
    function query(store) {
      const docs = Object.keys(store).filter(p => p.indexOf(path + '/') === 0 && segs(p).length === n + 1).sort().map(p => snapDoc(p, store));
      return { docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: { fromCache: false, hasPendingWrites: false } };
    }
  }
  const db = Object.freeze({ doc: docRef, collection: collRef });
  const user = Object.freeze({ id: async () => 'u_test_owner', isOwner: async () => true, canEdit: async () => true, can: async () => true, me: async () => ({ id: 'u_test_owner', name: '', isOwner: true, canEdit: true }) });
  window.__downloads = [];
  const downloads = Object.freeze({ save: async req => { window.__downloads.push({ filename: req.filename, data: String(req.data) }); return { status: 'saved' }; } });
  window.claude = { use: name => Promise.resolve(name === 'db' ? db : name === 'user' ? user : name === 'downloads' ? downloads : null) };
})();
