// Online-Kopie über Supabase. Bietet dieselben Aufrufe wie der Speicher in Claude: doc().set() und collection().get().
'use strict';
const Cloud = (() => {
  const { url, key } = DARTS_CONFIG, K = 'dart:session', ready = !!(url && key);
  let ses = null, refreshing = null;
  try { ses = JSON.parse(localStorage.getItem(K)); } catch {}
  const keep = s => { ses = s; try { s ? localStorage.setItem(K, JSON.stringify(s)) : localStorage.removeItem(K); } catch {} };
  async function auth(path, body) {
    let r; try { r = await fetch(url + '/auth/v1/' + path, { method: 'POST', headers: { apikey: key, 'content-type': 'application/json' }, body: JSON.stringify(body) }); } catch { throw { code: 'network' }; }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw { code: j.error_code || j.code || 'http', status: r.status };
    if (j.access_token) keep({ at: j.access_token, rt: j.refresh_token, exp: Date.now() + (j.expires_in - 60) * 1000, email: j.user && j.user.email });
    return j;
  }
  const refresh = () => refreshing || (refreshing = auth('token?grant_type=refresh_token', { refresh_token: ses.rt })
    .catch(e => { if (e.status >= 400 && e.status < 500 && e.status !== 429) keep(null); throw e; }).finally(() => { refreshing = null; }));
  async function rest(q, opt = {}, again = true) {
    if (!ses) throw { code: 'auth' };
    if (Date.now() > ses.exp) await refresh();
    const r = await fetch(url + '/rest/v1/darts_records' + q, { ...opt, headers: { apikey: key, authorization: 'Bearer ' + ses.at, 'content-type': 'application/json', ...opt.headers } });
    if (r.status === 401 && again) { await refresh(); return rest(q, opt, false); }
    if (!r.ok) throw { code: 'http', status: r.status };
    return opt.method ? null : r.json();
  }
  const query = (coll, o = {}) => ({
    where: (f, op, v) => query(coll, { ...o, from: v }), orderBy: () => query(coll, { ...o, order: true }), limit: n => query(coll, { ...o, n }),
    async get() {
      const rows = await rest(`?select=path,data&coll=eq.${encodeURIComponent(coll)}${o.from != null ? '&start=gte.' + o.from : ''}&order=${o.order ? 'start,path' : 'path'}&limit=${o.n || 1000}`);
      return { docs: rows.map(r => ({ id: r.path.split('/').pop(), data: () => r.data })), metadata: { fromCache: false } };
    },
  });
  const db = {
    doc: path => ({ set: data => rest('?on_conflict=user_id,path', { method: 'POST', headers: { prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ path, coll: path.split('/').slice(0, -1).join('/'), start: data.start ?? null, upd: data.upd, data }) }) }),
    collection: coll => query(coll),
  };
  return { ready, db, user: () => ses && ses.email, on: () => !!ses,
    login: (email, password) => auth('token?grant_type=password', { email, password }), signup: (email, password) => auth('signup', { email, password }), logout: () => keep(null) };
})();
