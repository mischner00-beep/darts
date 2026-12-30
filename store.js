// Speicher: jeder Datensatz liegt unter einem Pfad und hat einen Zeitstempel upd. Der neuere gewinnt.
// Erst aufs Handy (localStorage), dann online (db). Gelöschtes bleibt als Papierkorb-Eintrag stehen.
'use strict';
const Store = (() => {
  const R = 'dart:r:', Q = 'dart:dirty', recs = new Map(), dirty = new Set();
  let db = null, state = 'connect', busy = false, timer = 0, wait = 0, onChange = () => {};
  const ls = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } }, del: k => { try { localStorage.removeItem(k); } catch {} } };
  const saveQ = () => ls.set(Q, JSON.stringify([...dirty]));
  function mirror(path) {
    const s = JSON.stringify(recs.get(path));
    if (ls.set(R + path, s)) return;
    // Handy-Speicher voll: alte Kopien, die online sicher liegen, machen Platz.
    for (const p of [...recs.keys()].filter(p => p.startsWith('months/') && p !== path && !dirty.has(p)).sort()) { ls.del(R + p); if (ls.set(R + path, s)) return; }
  }
  try {
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(R)) try { recs.set(k.slice(R.length), JSON.parse(localStorage.getItem(k))); } catch {} }
    for (const p of JSON.parse(ls.get(Q) || '[]')) if (recs.has(p)) dirty.add(p);
  } catch {}

  function put(path, doc) {
    const old = recs.get(path);
    doc.upd = Math.max(Date.now(), ((old && old.upd) || 0) + 1);
    recs.set(path, doc); dirty.add(path); saveQ(); mirror(path); onChange();
    schedule(300);
  }
  const schedule = ms => { clearTimeout(timer); timer = setTimeout(flush, ms); };
  const limit = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no({ code: 'timeout' }), ms))]);
  async function flush() {
    if (!db || busy || !dirty.size || state === 'denied') return;
    busy = true;
    try {
      for (const path of [...dirty]) {
        const doc = recs.get(path), upd = doc.upd;
        await limit(db.doc(path).set(JSON.parse(JSON.stringify(doc))), 20000);
        if (recs.get(path).upd === upd) { dirty.delete(path); saveQ(); }
      }
      state = 'ok'; wait = 0;
    } catch (e) {
      state = e && e.code === 'invalid_argument' ? 'denied' : e && e.code === 'quota_exceeded' ? 'full' : 'offline';
      wait = Math.min(60000, (wait || 2500) * 2);
    }
    busy = false; onChange();
    if (dirty.size && state !== 'denied') schedule(wait || 300);
  }
  function merge(path, doc) {
    const mine = recs.get(path);
    if (!mine || (doc.upd || 0) > (mine.upd || 0)) { recs.set(path, doc); dirty.delete(path); mirror(path); }
    else if ((doc.upd || 0) < (mine.upd || 0)) dirty.add(path);
  }
  async function pull(prefix, ordered) {
    const seen = new Set(); let last = null, sure = true;
    for (;;) {
      let q = db.collection(prefix);
      if (ordered) { if (last !== null) q = q.where('start', '>=', last); q = q.orderBy('start'); }
      const snap = await limit(q.limit(1000).get(), 25000);
      if (snap.metadata && snap.metadata.fromCache) sure = false;
      let fresh = 0;
      for (const s of snap.docs) { const p = prefix + '/' + s.id, d = JSON.parse(JSON.stringify(s.data())); if (!seen.has(p)) { fresh++; seen.add(p); merge(p, d); } last = d.start; }
      if (!ordered || snap.docs.length < 1000 || !fresh) break;
    }
    // Liegt etwas nur auf dem Handy, wird es wieder hochgeladen.
    if (sure) for (const p of recs.keys()) if (p.startsWith(prefix + '/') && p.split('/').length === prefix.split('/').length + 1 && !seen.has(p)) dirty.add(p);
    return sure;
  }
  let pulling = false;
  async function sync() {
    if (!db || pulling) return; pulling = true;
    try {
      let sure = await pull('players'); sure = await pull('sets') && sure; sure = await pull('months') && sure;
      const ms = new Set([...recs.keys()].filter(p => p.startsWith('months/')).map(p => p.split('/')[1]));
      const n = new Date(); for (const k of [0, 1]) ms.add(dayKey(new Date(n.getFullYear(), n.getMonth() - k, 1)).slice(0, 7));
      for (const m of ms) sure = await pull('months/' + m + '/games', true) && sure;
      state = sure ? 'ok' : 'offline'; saveQ();
    } catch (e) { state = 'offline'; setTimeout(sync, 30000); }
    pulling = false; onChange(true); flush();
  }
  // Nach dem Anmelden: Online-Stand holen und alles Fehlende hochladen.
  function connect() {
    db = Cloud.on() ? Cloud.db : null; state = db ? 'connect' : 'local'; onChange();
    if (db) sync();
  }
  async function start(cb) {
    onChange = cb;
    connect();
    addEventListener('online', () => { wait = 0; if (state === 'offline') sync(); else flush(); });
    let seenAt = Date.now();
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); else if (Date.now() - seenAt > 60000) { seenAt = Date.now(); sync(); } });
  }
  const status = () => {
    const n = dirty.size;
    if (state === 'connect') return ['wait', 'Verbinde'];
    if (state === 'local') return ['ok', 'Auf dem Handy gespeichert'];
    if (db && !Cloud.on()) return ['bad', 'Bitte neu anmelden'];
    if (state === 'full') return ['bad', 'Online-Speicher voll, Kopie auf dem Gerät'];
    if (state === 'offline') return ['wait', n ? 'Offline, gesichert' : 'Offline'];
    return n ? ['wait', 'Speichert'] : ['ok', 'Online gespeichert'];
  };
  return { recs, put, start, connect, status, ls, merge(path, doc) { merge(path, doc); dirty.add(path); saveQ(); schedule(300); } };
})();
