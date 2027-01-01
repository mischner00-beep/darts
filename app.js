// Oberfläche: Ansichten als Funktionen, die HTML liefern. Klicks laufen über data-a="aktion".
'use strict';
{
const $ = (q, r = document) => r.querySelector(q);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nf = (n, d = 1) => n == null || !isFinite(n) ? '–' : n.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = n => n == null ? '–' : nf(n * 100, 0) + ' %';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const time = t => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const dayName = k => { const [y, m, d] = k.split('-').map(Number); return k === dayKey(Date.now()) ? 'Heute' : new Date(y, m - 1, d).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }); };
const prefs = (() => { try { return JSON.parse(Store.ls.get('dart:prefs')) || {}; } catch { return {}; } })();
const human = g => g.players.filter(p => !isBot(p));
const savePrefs = () => Store.ls.set('dart:prefs', JSON.stringify(prefs));
const V = { v: 'home', gid: null, setup: null, scope: 'all', out: 'all', range: 'all', set: 'all', log: 'games', logP: 'all', more: 1, mult: 1 };

/* Daten */
const players = () => {
  const l = [...Store.recs].filter(([p, d]) => p.startsWith('players/') && d && d.name).map(([p, d]) => ({ id: p.slice(8), ...d }));
  if (!l.some(p => p.id === 'jan')) l.push({ id: 'jan', name: 'Jan', created: 0, goal: 100 });
  return l.sort((a, b) => a.created - b.created);
};
const active = () => players().filter(p => !p.hidden);
const pname = id => (BOTS.find(b => b.id === id) || players().find(p => p.id === id) || { name: 'Gelöschtes Profil' }).name;
// Dart-Sets: die beiden ersten sind fest vorgegeben, bis man sie bearbeitet.
const SETS0 = [{ id: 'standard', name: 'Standard-Darts', note: 'Waren bei der Dartscheibe dabei', created: 0 }, { id: 'crivit', name: 'Crivit Darts', weight: 22, length: 164, created: 1 }];
const sets = () => {
  const l = [...Store.recs].filter(([p, d]) => p.startsWith('sets/') && d && d.name).map(([p, d]) => ({ id: p.slice(5), ...d }));
  for (const s of SETS0) if (!l.some(x => x.id === s.id)) l.push(s);
  return l.sort((a, b) => a.created - b.created);
};
const setsOn = () => sets().filter(s => !s.hidden);
const sname = id => id ? (sets().find(s => s.id === id) || { name: 'Unbekanntes Set' }).name : 'Nicht zugeordnet';
const sinfo = s => [s.weight && nf(s.weight, s.weight % 1 ? 1 : 0) + ' g', s.length && nf(s.length, 0) + ' mm', s.note && esc(s.note)].filter(Boolean).join(', ');
// Aktuelles Können: Average der letzten 450 Darts in 501 und Co, ersatzweise aus dem freien Modus.
function form(pid) {
  for (const [mode, f] of [['x01', 1], ['free', 0.93]]) {
    let d = 0, p = 0;
    for (const g of games()) { if (g.mode !== mode || d >= 450) continue; const i = g.players.indexOf(pid); if (i >= 0) for (const v of R(g).visits) if (v.p === i) { d += v.darts.length; p += v.scored; } }
    if (d >= 30) return p / d * 3 * f;
  }
  return null;
}
// Tagesform: feste Bots schwanken wenig, der angepasste mal deutlich nach oben oder unten.
function botAvg(id, pl) {
  const b = BOTS.find(b => b.id === id), mine = b.avg == null, base = mine ? form(pl.find(p => !isBot(p))) || 30 : b.avg;
  return Math.round(Math.min(110, Math.max(12, base * (1 + Math.max(-2, Math.min(2, gauss(Math.random))) * (mine ? 0.1 : 0.04)))) * 10) / 10;
}
// Womit wirft ein Spieler gerade: letzte Wahl, sonst das Set aus seinem letzten Spiel, sonst sein Standard.
function gear(pid) {
  const ok = id => setsOn().some(s => s.id === id), w = (prefs.sets || {})[pid]; if (ok(w)) return w;
  for (const g of games()) { const i = g.players.indexOf(pid), t = i < 0 ? null : g.d.findLast(t => t[0] === i && t[4] != null); if (t && ok(g.sets[t[4]])) return setGear(pid, g.sets[t[4]]); }
  return stdSet(pid);
}
const stdSet = pid => { const p = players().find(x => x.id === pid), l = setsOn(); return p && l.some(s => s.id === p.set) ? p.set : l[0].id; };
const setGear = (pid, id) => { prefs.sets = { ...prefs.sets, [pid]: id }; savePrefs(); return id; };
const setIdx = (c, id) => { c.sets = c.sets || []; const i = c.sets.indexOf(id); return i < 0 ? c.sets.push(id) - 1 : i; };
const me = () => active().some(p => p.id === prefs.me) ? prefs.me : active()[0].id;
const allGames = () => [...Store.recs].filter(([p, g]) => p.includes('/games/') && g && Array.isArray(g.d) && Array.isArray(g.players) && MODE_NAMES[modeKeySafe(g)]).map(e => e[1]);
const modeKeySafe = g => { try { return modeKey(g); } catch { return ''; } };
const games = () => allGames().filter(g => !g.del && g.d.length).sort((a, b) => b.start - a.start);
const gpath = g => 'months/' + g.mon + '/games/' + g.id;
const game = id => allGames().find(g => g.id === id) || (V.fresh && V.fresh.id === id ? V.fresh : null);
const cache = new Map();
const R = g => { const k = g.id, c = cache.get(k); if (c && c.g === g && c.u === g.upd) return c.s; const s = replay(g); cache.set(k, { g, u: g.upd, s }); return s; };
const isOver = g => g.ended || R(g).over;
function saveGame(g) {
  const m = 'months/' + g.mon; if (!Store.recs.has(m)) Store.put(m, { m: g.mon });
  Store.put(gpath(g), g); if (V.fresh === g) V.fresh = null;
}
const edit = (g, f) => { const c = structuredClone(g); f(c); saveGame(c); return c; };
const label = g => MODE_NAMES[modeKey(g)] + (g.mode === 'x01' && !g.cfg.pro ? ', ' + OUT_NAMES[g.cfg.out] : '');
const names = g => g.players.map(pname).join(' gegen ');
const avgOf = (S, i) => { let d = 0, p = 0; for (const v of S.visits) if (v.p === i) { d += v.darts.length; p += v.scored; } return d ? p / d * 3 : null; };

/* Kleine Helfer */
let toastT; const toast = s => { const t = $('#toast'); t.textContent = s; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 1800); };
const dlg = $('#dlg'); let dlgAct = {};
const openDlg = (html, act = {}) => { dlgAct = act; dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); };
const closeDlg = () => { if (dlg.open) dlg.close(); };
const ask = (title, text, yes, fn) => openDlg(`<h3>${esc(title)}</h3><p class="dim">${esc(text)}</p><div class="row"><button class="quiet grow" data-a="close">Abbrechen</button><button class="go grow" data-a="ok">${esc(yes)}</button></div>`, { ok() { closeDlg(); fn(); } });


/* Dartscheibe: Ringe breiter als echt, damit man sie treffen kann */
const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
const arc = (r1, r2, i) => { const a = (i * 18 - 99) * Math.PI / 180, b = a + Math.PI / 10, P = (r, t) => (r * Math.cos(t)).toFixed(1) + ' ' + (r * Math.sin(t)).toFixed(1); return `M${P(r1, a)}L${P(r2, a)}A${r2} ${r2} 0 0 1 ${P(r2, b)}L${P(r1, b)}A${r1} ${r1} 0 0 0 ${P(r1, a)}Z`; };
function board({ heat, aim, attrs = '' } = {}) {
  const max = heat ? Math.max(1, ...Object.entries(heat).filter(([k]) => k !== '0|0').map(e => e[1])) : 1;
  const mix = (a, b, t) => '#' + [0, 2, 4].map(i => Math.round(parseInt(a.substr(i, 2), 16) * (1 - t) + parseInt(b.substr(i, 2), 16) * t).toString(16).padStart(2, '0')).join('');
  const col = (s, m, base) => { if (!heat) return base; const n = heat[s + '|' + m] || 0; return n ? mix('4a2a20', 'ffd9a0', Math.sqrt(n / max)) : '#221b16'; };
  const ring = (s, m, d, base) => `<path d="${d}" fill="${aim && aim[0] === s && aim[1] === m ? '#ffe9b0' : col(s, m, base)}" stroke="${aim && aim[0] === s && aim[1] === m ? '#fff' : '#0f0c0a'}" stroke-width="${aim && aim[0] === s && aim[1] === m ? 3 : 1.2}" data-s="${s}" data-m="${m}"/>`;
  let o = '';
  ORDER.forEach((s, i) => { const e = i % 2 === 0, A = e ? '#1b1613' : '#e9d6a8', B = e ? '#c8352b' : '#1f7a4d';
    o += ring(s, 1, arc(34, 92, i), A) + ring(s, 3, arc(92, 118, i), B) + ring(s, 1, arc(118, 160, i), A) + ring(s, 2, arc(160, 186, i), B); });
  const c = (s, m, r, b) => `<circle r="${r}" fill="${aim && aim[0] === s && aim[1] === m ? '#ffe9b0' : col(s, m, b)}" stroke="#0f0c0a" stroke-width="1.2" data-s="${s}" data-m="${m}"/>`;
  o += c(25, 1, 34, '#1f7a4d') + c(25, 2, 16, '#c8352b');
  ORDER.forEach((s, i) => { const a = (i * 18 - 90) * Math.PI / 180; o += `<text x="${(203 * Math.cos(a)).toFixed(1)}" y="${(203 * Math.sin(a) + 8).toFixed(1)}" text-anchor="middle" font-family="Barlow Condensed,Arial Narrow,sans-serif" font-weight="700" font-size="24" fill="#f6ead0">${s}</text>`; });
  return `<svg class="board" viewBox="-220 -220 440 440" role="img" aria-label="Dartscheibe" ${attrs}><circle r="219" fill="#0f0c0a" data-s="0" data-m="1"/>${o}</svg>`;
}

/* Spielen */
const sync = () => { const [c, t] = Store.status(); return `<span id="sync" class="${c}">${t}</span>`; };
const MODES = [
  ['501pro', 'Volle Konzentration. Double Out, zählt als Tournament Average.'],
  ['x01', 'Entspannt spielen, auch 101, 301 und 701'], ['free', 'Einfach werfen, jederzeit auf 501 wechseln'],
  ['around', 'Von 1 bis 20, dann Bull'], ['cricket', '15 bis 20 und Bull schließen'], ['bob', 'Doppel von 1 bis Bull'], ['drill', 'Zufälliger Rest, 3 Darts'],
];
function home() {
  const id = me(), P = players().find(p => p.id === id), all = games(), st = stats(all, id, R), d = st.days[dayKey(Date.now())] || { darts: 0 }, goal = P.goal || 100;
  const open = all.filter(g => !isOver(g)).slice(0, 2);
  return `<div class="row sp"><h1>Darts</h1>${sync()}</div>
  <section class="hero">${board()}<div><button class="chip" data-a="who" style="background:#0004">${esc(P.name)}, wechseln</button>
  <b class="big">${nf(st.avg)}</b><div>${st.avg == null ? 'Dein Average erscheint nach dem ersten Dart' : 'Gesamt-Average mit 3 Darts'}</div>
  <div class="small" style="margin-top:12px">Heute ${d.darts} von ${goal} Darts</div><div class="bar"><i style="width:${Math.min(100, d.darts / goal * 100)}%"></i></div></div></section>
  ${open.map(g => `<div class="openg"><button class="resume" data-a="open" data-id="${esc(g.id)}"><b>Weiterspielen: ${esc(label(g))}</b>${esc(names(g))}, ${g.d.length} Darts</button><button class="x" data-a="drop" data-id="${esc(g.id)}" aria-label="Angefangenes Spiel entfernen">✕</button></div>`).join('')}
  <div class="modes">${MODES.map(([k, t], i) => `<button class="${i ? '' : 'go'}" data-a="mode" data-k="${k}"><b>${k === 'x01' ? '501' : esc(MODE_NAMES[k])}</b><span>${t}</span></button>`).join('')}</div>`;
}
const press = (on) => `aria-pressed="${!!on}"`;
const segm = (key, val, opts) => `<div class="seg">${opts.map(([v, t]) => `<button data-a="set" data-k="${key}" data-v="${v}" ${press(String(val) === String(v))}>${t}</button>`).join('')}</div>`;
const HELP = {
  around: 'Triff die Zahlen der Reihe nach. Single, Double und Triple zählen gleich. Zählt nicht in den Average.',
  cricket: 'Jede Zahl dreimal treffen, dann ist sie zu. Danach bringt sie Punkte, solange sie bei einem Gegner offen ist. Zählt nicht in den Average.',
  bob: 'Start mit 27 Punkten, je 3 Darts auf D1, D2 bis Bull. Treffer addieren den Wert, ohne Treffer wird er abgezogen. Bei 0 ist Schluss. Zählt nicht in den Average.',
  drill: 'Du bekommst einen Rest und hast 3 Darts zum Checken mit Double Out. Zählt nicht in den Average.',
  free: 'Werfen und eintragen, ohne Ende und ohne Ziel. Zählt in den Average.',
  '501pro': '501 mit Double Out. Daraus entsteht dein Tournament Average.',
};
function setupView() {
  const s = V.setup, k = s.k;
  return `<div class="row"><button class="quiet" data-a="nav" data-v="home">Zurück</button><h1>${k === 'x01' ? s.start : esc(MODE_NAMES[k])}</h1></div>
  ${HELP[k] ? `<p class="dim">${HELP[k]}</p>` : ''}
  ${k === 'x01' ? `<div class="field"><span>Punkte</span>${segm('start', s.start, [[101, '101'], [301, '301'], [501, '501'], [701, '701']])}</div>
  <div class="field"><span>Checkout</span>${segm('out', s.out, [['double', 'Double'], ['single', 'Single'], ['triple', 'Triple']])}</div>` : ''}
  ${k === 'x01' || k === '501pro' ? `<div class="field"><span>Gewonnene Legs zum Sieg</span>${segm('legs', s.legs, [1, 2, 3, 5, 7].map(n => [n, n]))}</div>` : ''}
  ${k === 'drill' ? `<div class="field"><span>Rest</span>${segm('range', s.range, [['leicht', '2 bis 40'], ['mittel', '41 bis 100'], ['schwer', '101 bis 170'], ['alle', 'Alle']])}</div><div class="field"><span>Runden</span>${segm('rounds', s.rounds, [5, 10, 20].map(n => [n, n]))}</div>` : ''}
  <div class="field"><span>Wer spielt? Reihenfolge wie angetippt</span><div class="row wrap">${active().map(p => { const i = s.players.indexOf(p.id); return `<button class="chip" data-a="pick" data-id="${esc(p.id)}" ${press(i >= 0)}>${i >= 0 && s.players.length > 1 ? i + 1 + '. ' : ''}${esc(p.name)}</button>`; }).join('')}<button class="chip" data-a="addp">+ Neues Profil</button></div></div>
  <div class="field"><span>Gegen Bots</span><div class="row wrap">${BOTS.map(b => { const i = s.players.indexOf(b.id); return `<button class="chip" data-a="pick" data-id="${b.id}" ${press(i >= 0)}>${i >= 0 && s.players.length > 1 ? i + 1 + '. ' : ''}${esc(b.name.slice(4))}${b.avg ? ', ' + b.avg : ''}</button>`; }).join('')}</div><p class="small dim">${s.players.includes('bot-me') ? botInfo(s) : 'Die Zahl ist der ungefähre Average. „Angepasst“ spielt etwa so stark wie du.'}</p></div>
  ${s.players.length === 2 ? `<div class="field"><span>Direkter Vergleich</span>${duelBox(...s.players)}</div>` : ''}
  ${s.players.some(p => !isBot(p)) ? `<div class="field"><span>Womit wird geworfen?</span>${s.players.filter(p => !isBot(p)).map(id => `<label class="row" style="margin-bottom:8px"><span style="flex:0 0 35%;overflow:hidden;text-overflow:ellipsis">${esc(pname(id))}</span><select id="gear-${esc(id)}" data-gear="${esc(id)}">${setsOn().map(x => `<option value="${esc(x.id)}" ${gear(id) === x.id ? 'selected' : ''}>${esc(x.name)}${x.weight ? ', ' + nf(x.weight, x.weight % 1 ? 1 : 0) + ' g' : ''}</option>`).join('')}</select></label>`).join('')}</div>` : ''}
  <button class="go" style="width:100%;min-height:58px;font-size:20px" data-a="start" ${s.players.some(p => !isBot(p)) ? '' : 'disabled'}>Los geht’s</button>`;
}
const botInfo = s => { const h = s.players.find(p => !isBot(p)); if (!h) return 'Wähle noch dein Profil aus.'; const f = form(h); return f ? `„Angepasst“ richtet sich nach ${esc(pname(h))}, gerade etwa ${nf(f)} Average. Mal spielt er besser, mal schlechter.` : `„Angepasst“ braucht mindestens 30 Darts von ${esc(pname(h))} in 501 oder im freien Modus. Bis dahin spielt er um 30.`; };
function openSetup(k, pl) {
  const s = prefs.setup || {};
  const ids = (pl || s.players || [me()]).filter(i => isBot(i) || active().some(p => p.id === i));
  V.setup = { start: s.start || 501, out: s.out || 'double', legs: s.legs || 1, range: s.range || 'alle', rounds: s.rounds || 10, players: ids.some(i => !isBot(i)) ? ids : [me(), ...ids], k }; go('setup');
}
function startGame() {
  const s = V.setup, k = s.k; prefs.setup = { ...s }; savePrefs();
  const cfg = k === 'x01' ? { start: s.start, out: s.out, legs: s.legs } : k === '501pro' ? { start: 501, out: 'double', legs: s.legs, pro: true } : k === 'drill' ? { range: s.range, rounds: s.rounds, seed: Math.random() * 1e9 | 0 } : {};
  begin(k === '501pro' ? 'x01' : k, cfg, s.players);
}
function begin(mode, cfg, pl) { const t = Date.now(); if (pl.some(isBot)) cfg = { ...cfg, bot: Object.fromEntries(pl.filter(isBot).map(b => [b, botAvg(b, pl)])) }; else delete cfg.bot; V.fresh = { id: uid(), mode, cfg, players: [...pl], start: t, mon: dayKey(t).slice(0, 7), d: [], v: 1 }; V.gid = V.fresh.id; V.mult = 1; go('game'); }

/* Spielansicht */
const MARK = ['', '╱', '✕', '●'];
// Direkter Vergleich: nur fertig gespielte Spiele, in denen genau diese beiden gegeneinander angetreten sind. Neueste zuerst.
function duel(a, b, from = 0) {
  const r = { n: 0, a: 0, b: 0, draw: 0, seq: [], modes: {}, av: [[0, 0], [0, 0]] };
  for (const g of games()) {
    if (g.players.length !== 2 || g.start < from || !g.players.includes(a) || !g.players.includes(b)) continue;
    const S = R(g); if (!S.over) continue;
    const w = S.winner == null ? 'draw' : g.players[S.winner] === a ? 'a' : 'b', m = r.modes[modeKey(g)] || (r.modes[modeKey(g)] = { a: 0, b: 0, draw: 0 });
    r.n++; r[w]++; m[w]++; r.seq.push(w);
    if (g.mode === 'x01') for (const v of S.visits) { const t = r.av[g.players[v.p] === a ? 0 : 1]; t[0] += v.darts.length; t[1] += v.scored; }
  }
  return r;
}
const plays = n => n === 1 ? '1 Spiel' : n + ' Spiele';
function duelBox(a, b, tap = false, from = 0) {
  const d = duel(a, b, from), t = tap ? 'button' : 'div';
  return `<${t} class="duel" ${tap ? `data-a="duel" data-x="${esc(a)}" data-y="${esc(b)}"` : ''}><span>${esc(pname(a))}</span><b>${d.a} : ${d.b}</b><span>${esc(pname(b))}</span><small>${d.n ? plays(d.n) + ' gegeneinander' + (d.draw ? `, ${d.draw} unentschieden` : '') : 'Noch kein Spiel gegeneinander'}</small></${t}>`;
}
function duelDlg(a, b) {
  const from = fromOf(V.range), d = duel(a, b, from), A = pname(a), B = pname(b); let best = { a: 0, b: 0 }, run = 0, prev = '';
  for (const w of d.seq) { run = w === prev ? run + 1 : 1; prev = w; if (w !== 'draw') best[w] = Math.max(best[w], run); }
  const av = i => nf(d.av[i][0] ? d.av[i][1] / d.av[i][0] * 3 : null), pc = x => Math.round(x / d.n * 100) + ' %';
  const rows = [['Siege', d.a, d.b], ['Siegquote', pc(d.a), pc(d.b)], ['Average in 501 und Co', av(0), av(1)], ['Längste Siegesserie', best.a, best.b], ...Object.entries(d.modes).map(([k, m]) => ['Siege ' + MODE_NAMES[k], m.a, m.b])];
  openDlg(`<h3>${esc(A)} gegen ${esc(B)}</h3>${duelBox(a, b, false, from)}<table><tr><th></th><th>${esc(A)}</th><th>${esc(B)}</th></tr>${rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')}</table><p class="dim">Letzte Spiele, neuestes zuerst: ${d.seq.slice(0, 5).map(w => w === 'draw' ? 'unentschieden' : esc(w === 'a' ? A : B)).join(', ')}</p><div class="row"><button class="go grow" data-a="close">Schließen</button></div>`);
}
function gameTop(g) {
  const S = R(g), n = g.players.length, cur = S.cur, h = hint(g, S), over = isOver(g);
  const last = i => S.visits.filter(v => v.p === i && !v.open).at(-1);
  const main = (P, i) => g.mode === 'x01' || g.mode === 'drill' ? P.rest : g.mode === 'free' ? P.sum : g.mode === 'around' ? (P.idx > 19 ? (P.idx > 20 ? '✓' : 'Bull') : AROUND[P.idx]) : g.mode === 'bob' ? P.score : P.pts;
  const sub = (P, i) => g.mode === 'x01' ? `Ø ${nf(avgOf(S, i))}${g.cfg.legs > 1 ? ', Legs ' + S.legWins[i] + ' von ' + g.cfg.legs : ''}` : g.mode === 'free' ? `Ø ${nf(avgOf(S, i))}, ${S.visits.filter(v => v.p === i).reduce((a, v) => a + v.darts.length, 0)} Darts` : g.mode === 'around' ? `${P.idx} von 21 geschafft` : g.mode === 'bob' ? (P.dead ? 'Ausgeschieden' : P.idx > 20 ? 'Fertig' : `Ziel: ${P.idx === 20 ? 'Bull' : 'D' + (P.idx + 1)}`) : g.mode === 'drill' ? `${P.wins} gecheckt, Runde ${Math.min(P.round + 1, g.cfg.rounds)} von ${g.cfg.rounds}` : 'Punkte';
  const cards = `<div class="players ${g.mode === 'cricket' ? 'cr' : n === 1 ? 'one' : ''}">${S.P.map((P, i) => { const l = last(i); return `<div class="pl ${i === S.turn && !over ? 'on' : ''}"><div class="who">${isBot(g.players[i]) ? `<b>${esc(pname(g.players[i]))}</b>` : ''}<button ${isBot(g.players[i]) ? 'hidden' : ''} class="nm" data-a="whoNow" data-i="${i}" aria-label="Spieler wechseln, gerade ${esc(pname(g.players[i]))}">${esc(pname(g.players[i]))} ⇄</button>${over || isBot(g.players[i]) ? '' : `<button data-a="gearNow" data-i="${i}" aria-label="Darts wechseln, gerade ${esc(sname(gear(g.players[i])))}">${esc(sname(gear(g.players[i])))} ⇄</button>`}</div><div class="rest">${main(P, i)}</div><div class="small">${sub(P, i)}</div><div class="small dim">${l ? (l.bust ? 'Überworfen' : 'Zuletzt ' + (l.scored)) + ' (' + l.darts.map(d => dartName(d.f)).join(' ') + ')' : 'Noch keine Aufnahme'}</div></div>`; }).join('')}</div>`;
  const cricket = g.mode === 'cricket' ? `<table class="cricket"><tr><th></th>${CRICKET.map(c => `<th>${c}</th>`).join('')}</tr>${S.P.map((P, i) => `<tr><td>${esc(pname(g.players[i]))}</td>${P.marks.map(m => `<td class="${m > 2 ? 'zu' : ''}">${MARK[m] || '·'}</td>`).join('')}</tr>`).join('')}</table>` : '';
  const target = S.P[S.turn];
  const goal = g.mode === 'around' ? `Ziel <b>${target.idx > 19 ? 'Bull' : AROUND[target.idx] || ''}</b>` : g.mode === 'bob' ? `Ziel <b>${target.idx > 19 ? 'Bull' : 'D' + (target.idx + 1)}</b>` : '';
  const hintBox = over ? '' : h ? (h.way ? `<div class="hint"><span>${h.rest} Rest mit ${h.left} ${h.left > 1 ? 'Darts' : 'Dart'}</span><b>${h.way.map(dartName).join('  ')}</b></div>` : h.rest <= 230 && h.setup ? `<div class="hint" style="background:var(--card)"><span>Kein Finish. Stell dir ${h.setup.leaves}</span><b>${dartName(h.setup.dart)}</b></div>` : `<div class="hint" style="background:var(--card)"><span class="dim">${h.rest <= 170 ? 'Kein Finish mit ' + h.left + (h.left > 1 ? ' Darts' : ' Dart') : 'Noch kein Finish möglich'}</span></div>`) : goal ? `<div class="hint"><span>${goal}</span></div>` : '';
  const slots = over ? '' : `<div class="slots">${[0, 1, 2].map(i => { const d = cur && cur.darts[i], j = i - (cur ? cur.darts.length : 0); return d ? `<button data-a="dart" data-i="${d.i}" class="${d.hit ? 'hit' : ''}" aria-label="Dart ${i + 1} ändern">${dartName(d.f)}</button>` : `<div class="ghost">${h && h.way && h.way[j] ? dartName(h.way[j]) : ''}</div>`; }).join('')}<div class="sum">${cur ? cur.darts.reduce((a, d) => a + d.pts, 0) : ''}</div></div>`;
  return `<div class="row sp"><button class="quiet" data-a="nav" data-v="home">Zurück</button><div style="text-align:center"><b>${esc(label(g))}</b><br>${sync()}</div><button class="quiet" data-a="menu">Menü</button></div>${cards}${cricket}${over ? overBox(g, S) : hintBox + slots}`;
}
function overBox(g, S) {
  const w = S.winner, solo = g.players.length === 1;
  const line = i => g.mode === 'x01' || g.mode === 'free' ? 'Ø ' + nf(avgOf(S, i)) : g.mode === 'bob' ? S.P[i].score + ' Punkte' : g.mode === 'drill' ? S.P[i].wins + ' von ' + g.cfg.rounds + ' gecheckt' : S.visits.filter(v => v.p === i).reduce((a, v) => a + v.darts.length, 0) + ' Darts';
  return `<div class="pl" style="opacity:1;background:var(--green);flex:none"><h2 style="margin:0 0 6px">${!S.over ? 'Beendet' : solo ? 'Geschafft' : w == null ? 'Unentschieden' : esc(pname(g.players[w])) + ' gewinnt'}</h2>${g.players.map((p, i) => `<div class="row sp"><span>${esc(pname(p))}</span><b>${line(i)}</b></div>`).join('')}${g.players.length === 2 ? duelBox(...g.players) : ''}</div>
  <div class="row"><button class="go grow" data-a="again">${solo ? 'Nochmal' : 'Revanche'}</button><button class="grow" data-a="gdetail">Details</button></div><button class="quiet" data-a="undo">Letzten Dart zurücknehmen</button>`;
}
function pad(aim, extra = true) {
  return `<div class="mult">${[[1, 'Single'], [2, 'Double'], [3, 'Triple']].map(([m, t]) => `<button data-a="mult" data-m="${m}" ${press(V.mult === m)}>${t}</button>`).join('')}</div>
  <div class="nums m${V.mult}">${[...Array(20).keys()].map(i => `<button class="n ${aim === i + 1 ? 'aim' : ''}" data-a="hit" data-n="${i + 1}">${i + 1}</button>`).join('')}
  <button class="w" data-a="hit" data-n="0">Daneben</button><button class="${aim === 25 ? 'aim' : ''}" data-a="hit" data-n="25">25</button><button class="${aim === 25 ? 'aim' : ''}" data-a="hit" data-n="50">Bull</button>${extra ? '<button class="undo" data-a="undo">Rückgängig</button>' : ''}</div>`;
}
function padArea(g) {
  if (isOver(g)) return '';
  const S = R(g), P = S.P[S.turn], t = g.mode === 'around' || g.mode === 'bob' ? AROUND[P.idx] : 0;
  const h = hint(g, S), a = h && (h.way ? h.way[0] : h.setup && h.setup.dart);
  if (prefs.board) return board({ aim: a || (t ? [t, t === 25 ? (g.mode === 'bob' ? 2 : 1) : g.mode === 'bob' ? 2 : 1] : null) }) + `<div class="row" style="margin-top:6px"><button class="grow" data-a="hit" data-n="0">Daneben</button><button class="quiet grow" data-a="undo">Rückgängig</button></div>`;
  return pad(t);
}
const botTurn = g => !isOver(g) && isBot(g.players[R(g).turn]);
const gameView = g => `<div id="gtop">${gameTop(g)}</div><div id="pad" class="${botTurn(g) ? 'wait' : ''}">${padArea(g)}</div>`;

let botT = 0;
function botPlay() {
  clearTimeout(botT); const g = V.v === 'game' && game(V.gid); if (!g || dlg.open || !botTurn(g)) return;
  const cur = R(g).cur; botT = setTimeout(() => {
    const g = V.v === 'game' && game(V.gid); if (!g || dlg.open || !botTurn(g)) return;
    const S = R(g), id = g.players[S.turn], [s, m] = botDart(g, S, (g.cfg.bot || {})[id] || BOTS.find(b => b.id === id).avg || 30); throwDart(s, m, true);
  }, cur ? 750 : 1200);
}
function throwDart(s, m, bot = false) {
  let g = game(V.gid); if (!g || isOver(g) || botTurn(g) !== bot) return;
  const S0 = R(g);
  g = edit(g, c => { c.d.push([S0.turn, s, m, Math.max(0, Math.round((Date.now() - c.start) / 1000)), ...bot ? [] : [setIdx(c, gear(c.players[S0.turn]))]]); });
  const S = R(g), v = S.visits.at(-1); V.mult = 1;
  if (!v.open) {
    const who = pname(g.players[v.p]);
    if (v.bust) { toast('Überworfen'); }
    else if (v.out && g.mode === 'x01') { toast(S.over ? who + ' checkt ' + v.before : 'Leg für ' + who); }
    else if (g.mode === 'drill') { toast(v.out ? 'Gecheckt' : 'Nicht gecheckt'); }
    else if (g.mode === 'x01' || g.mode === 'free') { toast(String(v.scored)); }
  }
  if (g.mode === 'free' && g.d.length >= 3000 && !S.cur) { edit(g, c => { c.ended = true; }); begin('free', {}, g.players); toast('Neue Aufzeichnung begonnen, alles ist gespeichert'); return; }
  render();
}
function undo() { const g = game(V.gid); if (!g) return; if (!g.d.length) return toast('Nichts zum Zurücknehmen'); edit(g, c => { while (c.d.length && isBot(c.players[c.d.at(-1)[0]])) c.d.pop(); c.d.pop(); delete c.ended; }); V.mult = 1; render(); }

/* Dart nachträglich ändern */
function editDart(id, i) {
  const g = game(id); if (isBot(g.players[g.d[i][0]])) return toast('Würfe vom Bot lassen sich nicht ändern'); V.mult = g.d[i][2];
  const draw = () => openDlg(`<h3>Dart ändern</h3><p class="dim">Eingetragen: ${dartName([g.d[i][1], g.d[i][2]])}. Tippe an, was es wirklich war.</p>${pad(0, false)}<div class="row"><button class="quiet grow" data-a="close">Abbrechen</button><button class="quiet grow" data-a="rm">Dart löschen</button></div>`, {
    mult(e) { V.mult = +e.dataset.m; draw(); }, hit(e) { const n = +e.dataset.n; apply(c => { c.d[i][1] = n === 50 ? 25 : n; c.d[i][2] = n === 50 ? 2 : n === 25 || n === 0 ? 1 : V.mult; }); }, rm() { apply(c => c.d.splice(i, 1)); } });
  const apply = f => {
    const c = structuredClone(g); f(c); V.mult = 1;
    if (!replay(c).valid) { closeDlg(); return toast('Geht nicht: danach würde der Spielverlauf nicht mehr stimmen'); }
    saveGame(c); closeDlg(); render(); toast('Geändert');
  };
  draw();
}
function swapPlayer(id) {
  const g = game(id);
  const step = i => openDlg(`<h3>${esc(pname(g.players[i]))} ersetzen durch</h3><p class="dim">Alle Darts aus diesem Spiel wandern zum neuen Profil.</p><div class="row wrap">${active().filter(p => !g.players.includes(p.id)).map(p => `<button class="chip" data-a="to" data-id="${esc(p.id)}">${esc(p.name)}</button>`).join('') || '<p>Lege zuerst unter Profile ein weiteres Profil an.</p>'}</div><div class="row"><button class="quiet grow" data-a="close">Abbrechen</button></div>`, { to(e) { const to = e.dataset.id; edit(g, c => { c.players[i] = to; }); closeDlg(); render(); toast('Darts gehören jetzt ' + pname(to)); } });
  if (human(g).length === 1) return step(g.players.findIndex(p => !isBot(p)));
  openDlg(`<h3>Welches Profil war falsch?</h3><div class="row wrap">${g.players.map((p, i) => isBot(p) ? '' : `<button class="chip" data-a="from" data-i="${i}">${esc(pname(p))}</button>`).join('')}</div><div class="row"><button class="quiet grow" data-a="close">Abbrechen</button></div>`, { from(e) { step(+e.dataset.i); } });
}
// Spieler im laufenden Spiel wechseln: für alles bisher Geworfene oder erst ab jetzt.
function pickPlayer(id, i) {
  const g = game(id), old = pname(g.players[i]), mine = g.d.filter(t => t[0] === i).length;
  const replace = to => { if (V.fresh === g) g.players[i] = to; else edit(g, c => { c.players[i] = to; }); closeDlg(); render(); toast('Jetzt wirft ' + pname(to)); };
  const chosen = to => {
    if (!mine) return replace(to);
    const solo = g.players.length === 1 && !isOver(g);
    openDlg(`<h3>${esc(pname(to))} statt ${esc(old)}</h3><p class="dim">${esc(old)} hat hier schon ${mine} ${mine === 1 ? 'Dart' : 'Darts'} geworfen.</p>${solo ? `<button class="go" style="width:100%;margin-top:8px" data-a="now">Ab jetzt wirft ${esc(pname(to))}</button><p class="small dim">Die Darts bleiben bei ${esc(old)}. Für ${esc(pname(to))} beginnt ${g.mode === 'free' ? 'eine neue Aufzeichnung' : 'ein neues Spiel'}.</p>` : ''}<button style="width:100%;margin-top:8px" data-a="all">War die ganze Zeit ${esc(pname(to))}</button><p class="small dim">Alle Darts wandern von ${esc(old)} zu ${esc(pname(to))}.</p><div class="row"><button class="quiet grow" data-a="close">Abbrechen</button></div>`, {
      now() { edit(g, c => { c.ended = true; }); closeDlg(); const c = { ...g.cfg }; if (c.seed) c.seed = Math.random() * 1e9 | 0; begin(g.mode, c, [to]); toast('Jetzt wirft ' + pname(to)); }, all() { replace(to); } });
  };
  openDlg(`<h3>Wer wirft statt ${esc(old)}?</h3><div class="row wrap">${active().filter(p => !g.players.includes(p.id)).map(p => `<button class="chip" data-a="to" data-id="${esc(p.id)}">${esc(p.name)}</button>`).join('')}<button class="chip" data-a="newp">+ Neues Profil</button></div><div class="row"><button class="quiet grow" data-a="close">Abbrechen</button></div>`, { to(e) { chosen(e.dataset.id); }, newp() { editPlayer(null, chosen); } });
}
// Dart-Set wählen: im laufenden Spiel für die nächsten Würfe, im Verlauf nachträglich für alle Würfe des Spielers.
function pickSet(id, later, who) {
  const g = game(id);
  const step = i => openDlg(`<h3>${later ? 'Womit hat ' + esc(pname(g.players[i])) + ' geworfen?' : 'Darts von ' + esc(pname(g.players[i]))}</h3><p class="dim">${later ? 'Gilt für alle Würfe in diesem Spiel.' : 'Gilt ab dem nächsten Dart.'}</p><div class="row wrap">${setsOn().map(s => `<button class="chip" data-a="to" data-id="${esc(s.id)}" ${press(!later && gear(g.players[i]) === s.id)}>${esc(s.name)}</button>`).join('')}</div><div class="row"><button class="quiet grow" data-a="close">Abbrechen</button></div>`, { to(e) { const sid = e.dataset.id; if (later) edit(g, c => { const k = setIdx(c, sid); for (const t of c.d) if (t[0] === i) t[4] = k; }); else setGear(g.players[i], sid); closeDlg(); render(); toast(sname(sid)); } });
  if (who != null) return step(who);
  if (human(g).length === 1) return step(g.players.findIndex(p => !isBot(p)));
  openDlg(`<h3>Für wen?</h3><div class="row wrap">${g.players.map((p, i) => isBot(p) ? '' : `<button class="chip" data-a="from" data-i="${i}">${esc(pname(p))}</button>`).join('')}</div><div class="row"><button class="quiet grow" data-a="close">Abbrechen</button></div>`, { from(e) { step(+e.dataset.i); } });
}
function editSet(id) {
  const s = id ? sets().find(x => x.id === id) : {};
  openDlg(`<h3>${id ? 'Darts bearbeiten' : 'Neue Darts'}</h3><label class="field" style="display:block"><span>Name</span><input id="sn" maxlength="30" value="${esc(s.name)}" autocomplete="off"></label><div class="row"><label class="grow"><span>Gewicht in Gramm</span><input id="sw" inputmode="decimal" value="${esc(s.weight ? String(s.weight).replace('.', ',') : '')}"></label><label class="grow"><span>Länge in mm</span><input id="sl" inputmode="decimal" value="${esc(s.length ? String(s.length).replace('.', ',') : '')}"></label></div><label class="field" style="display:block"><span>Notiz</span><input id="so" maxlength="60" value="${esc(s.note)}" autocomplete="off"></label>${id && stdSet(me()) !== id ? `<button style="width:100%;margin-bottom:8px" data-a="std">Als Standard für ${esc(pname(me()))}</button>` : ''}${id && setsOn().length > 1 ? '<button class="quiet" style="width:100%" data-a="hide">Ausblenden, Würfe bleiben erhalten</button>' : ''}<div class="row"><button class="quiet grow" data-a="close">Abbrechen</button><button class="go grow" data-a="ok">Speichern</button></div>`, {
    ok() { const name = $('#sn').value.trim(), num = q => { const n = parseFloat($(q).value.replace(',', '.')); return n > 0 ? n : null; }; if (!name) return toast('Bitte einen Namen eingeben');
      Store.put('sets/' + (id || uid()), { name, weight: num('#sw'), length: num('#sl'), note: $('#so').value.trim(), created: id ? s.created : Date.now() }); closeDlg(); render(); },
    std() { const { id: pid, ...p } = players().find(x => x.id === me()); Store.put('players/' + pid, { ...p, set: id }); setGear(pid, id); closeDlg(); render(); toast(s.name + ' ist jetzt dein Standard'); },
    hide() { const { id: _, ...d } = s; Store.put('sets/' + id, { ...d, hidden: true }); closeDlg(); render(); } });
}
const trash = id => ask('Spiel löschen?', 'Die Darts verschwinden aus allen Statistiken. Im Verlauf unter Papierkorb kannst du sie zurückholen.', 'Löschen', () => { edit(game(id), c => { c.del = Date.now(); }); go('log'); toast('In den Papierkorb gelegt'); });

/* Statistik */
const RANGE = { all: 'Gesamt', today: 'Heute', '7': '7 Tage', '30': '30 Tage' };
const fromOf = r => { if (r === 'all') return 0; const d = new Date(); d.setHours(0, 0, 0, 0); if (r !== 'today') d.setDate(d.getDate() - (+r - 1)); return +d; };
const tile = (v, t) => `<div><b>${v}</b><span>${t}</span></div>`;
function statsView() {
  const id = me(), from = fromOf(V.range), all = games().filter(g => g.players.includes(id)), st = (l, f = {}) => stats(l, id, R, { from, set: V.set, ...f });
  const row = (key, out, name, l, cls = '') => { const s = st(l); if (!s.darts && key !== 'all' && key !== '501pro') return ''; const training = !AVG_MODES.includes(key) && key !== 'all';
    return `<tr><td><button class="${cls}" data-a="scope" data-k="${key}" data-o="${out}" ${press(V.scope === key && V.out === out)}><span class="${out !== 'all' ? 'sub' : ''}">${name}</span><b>${training ? '–' : nf(s.avg)}</b><span>${s.darts}</span></button></td></tr>`; };
  let rows = row('all', 'all', 'Gesamt', all, 'top');
  for (const k of [...AVG_MODES, 'around', 'cricket', 'bob', 'drill']) {
    const l = all.filter(g => modeKey(g) === k);
    rows += row(k, 'all', k === '501pro' ? '501 Pro, Tournament Average' : MODE_NAMES[k], l);
    if (['501', '301', '701', '101'].includes(k)) for (const o of ['double', 'single', 'triple']) rows += row(k, o, OUT_NAMES[o], l.filter(g => g.cfg.out === o));
  }
  const sel = all.filter(g => (V.scope === 'all' || modeKey(g) === V.scope) && (V.out === 'all' || g.cfg.out === V.out));
  const used = [...sets().map(x => x.id), 'none'].map(k => [k, st(sel, { set: k })]).filter(x => x[1].darts);
  const s = st(sel, V.scope === 'all' ? { legStart: 501 } : {}), isAvg = V.scope === 'all' || AVG_MODES.includes(V.scope), x01 = isAvg && V.scope !== 'free';
  const title = V.scope === 'all' ? 'Alle Modi' : MODE_NAMES[V.scope] + (V.out !== 'all' ? ', ' + OUT_NAMES[V.out] : '');
  let body = '';
  if (!s.darts) body = '<p class="dim">In diesem Zeitraum gibt es hier noch keine Darts.</p>';
  else {
    const hit = Object.entries(s.seg), cnt = f => hit.reduce((a, [k, n]) => a + (f(...k.split('|').map(Number)) ? n : 0), 0);
    if (isAvg) body += `<div class="tiles">${x01 ? tile(nf(s.first9), 'Average erste 9 Darts') + tile(pct(s.outRate), `Checkout-Quote, ${s.outs} von ${s.chances}`) + tile(s.highOut || '–', 'Höchstes Finish') + tile(s.bestLeg ? s.bestLeg + ' Darts' : '–', V.scope === 'all' ? 'Bestes Leg bei 501' : 'Bestes Leg') : ''}${tile(s.bestVisit, 'Höchste Aufnahme')}${tile(s.darts, 'Darts geworfen')}${tile(pct(cnt((a, m) => m === 3) / s.darts), 'Triple-Quote')}${tile(pct(cnt(a => a === 0) / s.darts), 'Daneben')}</div>${x01 ? '<p class="small dim">Checkout-Quote: Als Versuch zählt jeder Dart, mit dem du hättest beenden können.</p>' : ''}`;
    else body += training(V.scope, sel, id);
    if (isAvg) {
      const V4 = [['180', s.b180], ['140 bis 179', s.b140], ['100 bis 139', s.b100], ['60 bis 99', s.b60]], mx = Math.max(1, ...V4.map(v => v[1]));
      body += `<h2>Average pro Tag</h2><div id="chart" style="position:relative"></div><h2>Hohe Aufnahmen</h2><div class="bars">${V4.map(([t, n]) => `<span>${t}</span><i style="width:${n / mx * 100}%"></i><b>${n}</b>`).join('')}</div>`;
      const ps = s.pos.map(([n, p]) => n ? p / n : 0), pm = Math.max(1, ...ps);
      body += `<h2>Punkte je Dart der Aufnahme</h2><div class="bars">${ps.map((p, i) => `<span>${i + 1}. Dart</span><i style="width:${p / pm * 100}%"></i><b>${nf(p)}</b>`).join('')}</div>`;
    }
    const top = hit.filter(([k]) => k !== '0|0').sort((a, b) => b[1] - a[1]).slice(0, 8), tm = top.length ? top[0][1] : 1;
    body += `<h2>Wo deine Darts landen</h2><div id="heat">${board({ heat: s.seg, attrs: 'style="display:block;width:min(100%,440px);margin:0 auto"' })}</div><p id="heatT" class="dim" style="text-align:center">Je heller, desto öfter getroffen. Tippe ein Feld an.</p>
    <h2>Meistgetroffene Felder</h2><div class="bars">${top.map(([k, n]) => `<span>${dartName(k.split('|').map(Number))}</span><i style="width:${n / tm * 100}%"></i><b>${n}</b>`).join('')}</div>`;
    const days = Object.entries(s.days).sort((a, b) => a[0] < b[0] ? 1 : -1).slice(0, 14);
    body += `<h2>Letzte Tage</h2><table><tr><th>Tag</th><th>Darts</th><th>Average</th></tr>${days.map(([k, d]) => `<tr><td>${dayName(k)}</td><td>${d.darts}</td><td>${d.avgDarts ? nf(d.avgPoints / d.avgDarts * 3) : '–'}</td></tr>`).join('')}</table>`;
    V.chart = Object.entries(s.days).filter(([, d]) => d.avgDarts).sort((a, b) => a[0] < b[0] ? -1 : 1).slice(-30).map(([k, d]) => [k, d.avgPoints / d.avgDarts * 3]);
  }
  if (used.length > 1 || (used.length && used[0][0] !== 'none')) body += `<h2>Deine Darts im Vergleich</h2><table><tr><th>Set</th><th>Average</th><th>Triple</th><th>Darts</th></tr>${used.map(([k, x]) => `<tr><td>${esc(k === 'none' ? 'Nicht zugeordnet' : sname(k))}</td><td>${isAvg ? nf(x.avg) : '–'}</td><td>${pct(Object.entries(x.seg).reduce((a, [f, n]) => a + (f.endsWith('|3') ? n : 0), 0) / x.darts)}</td><td>${x.darts}</td></tr>`).join('')}</table>`;
  const foes = [...new Set(all.filter(g => g.players.length === 2 && g.start >= from && R(g).over).map(g => g.players.find(p => p !== id)))];
  const duels = foes.length ? `<h2>Direkte Duelle</h2><p class="small dim">Tippe ein Duell an, um mehr zu sehen.</p>${foes.map(o => duelBox(id, o, true, from)).join('')}` : '';
  return `<div class="row sp"><h1>Statistik</h1>${sync()}</div><div class="row" style="margin:14px 0"><select id="who" aria-label="Profil">${active().map(p => `<option value="${esc(p.id)}" ${p.id === id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select><select id="range" aria-label="Zeitraum">${Object.entries(RANGE).map(([k, t]) => `<option value="${k}" ${k === V.range ? 'selected' : ''}>${t}</option>`).join('')}</select></div><select id="setF" aria-label="Darts" style="margin-bottom:14px"><option value="all">Mit allen Darts</option>${[...sets().map(x => [x.id, x.name]), ['none', 'Nicht zugeordnet']].map(([k, t]) => `<option value="${esc(k)}" ${k === V.set ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
  <div class="row small dim" style="display:grid;grid-template-columns:minmax(0,1fr) 72px 72px;padding:0 14px;text-align:right;gap:0"><span style="text-align:left">Modus antippen für Details</span><span>Average</span><span>Darts</span></div><table class="av">${rows}</table>${duels}<h2>${esc(title)}</h2>${body}`;
}
function training(k, l, id) {
  const from = fromOf(V.range), L = l.filter(g => g.start >= from), all = L.map(g => ({ g, S: R(g), i: g.players.indexOf(id) })), vis = r => r.S.visits.filter(v => v.p === r.i).map(v => V.set === 'all' ? v : { ...v, darts: v.darts.filter(d => (d.set || 'none') === V.set) }).filter(v => v.darts.length), rs = all.filter(r => vis(r).length), nd = r => vis(r).reduce((a, v) => a + v.darts.length, 0);
  const darts = rs.reduce((a, r) => a + nd(r), 0), hits = rs.reduce((a, r) => a + vis(r).reduce((b, v) => b + v.darts.filter(d => d.hit).length, 0), 0);
  if (k === 'around') { const f = rs.filter(r => r.S.P[r.i].idx > 20).map(nd); return `<div class="tiles">${tile(f.length ? Math.min(...f) : '–', 'Wenigste Darts')}${tile(f.length ? nf(f.reduce((a, b) => a + b, 0) / f.length, 0) : '–', 'Darts im Schnitt')}${tile(f.length, 'Runden geschafft')}${tile(pct(darts ? hits / darts : null), 'Trefferquote')}</div>`; }
  if (k === 'cricket') { const m = rs.reduce((a, r) => a + vis(r).reduce((b, v) => b + v.darts.reduce((c, d) => c + (d.marks || 0), 0), 0), 0); return `<div class="tiles">${tile(nf(darts ? m / darts * 3 : null, 2), 'Treffer je Aufnahme (MPR)')}${tile(rs.length, 'Spiele')}${tile(darts, 'Darts')}</div>`; }
  if (k === 'bob') { const f = rs.filter(r => r.S.P[r.i].dead || r.S.P[r.i].idx > 20).map(r => r.S.P[r.i].score); return `<div class="tiles">${tile(f.length ? Math.max(...f) : '–', 'Bestes Ergebnis')}${tile(f.length ? nf(f.reduce((a, b) => a + b, 0) / f.length, 0) : '–', 'Ergebnis im Schnitt')}${tile(pct(darts ? hits / darts : null), 'Doppel-Quote')}${tile(rs.length, 'Spiele')}</div>`; }
  const w = rs.reduce((a, r) => a + r.S.P[r.i].wins, 0), n = rs.reduce((a, r) => a + r.S.P[r.i].round, 0), hi = Math.max(0, ...rs.flatMap(r => vis(r).filter(v => v.out).map(v => v.before)));
  return `<div class="tiles">${tile(pct(n ? w / n : null), `Gecheckt, ${w} von ${n}`)}${tile(hi || '–', 'Höchstes Finish')}${tile(rs.length, 'Trainings')}</div>`;
}
function drawChart() {
  const el = $('#chart'); if (!el) return; const D = V.chart || [];
  if (D.length < 2) { el.innerHTML = '<p class="dim">Der Verlauf erscheint, sobald du an zwei Tagen gespielt hast.</p>'; return; }
  const W = el.clientWidth, H = 200, L = 34, B = 24, vs = D.map(d => d[1]), lo = Math.max(0, Math.floor(Math.min(...vs) / 10) * 10), hi = Math.max(lo + 10, Math.ceil(Math.max(...vs) / 10) * 10);
  const x = i => L + 8 + i * (W - L - 24) / (D.length - 1), y = v => 10 + (hi - v) / (hi - lo) * (H - B - 10), short = k => k.slice(8) + '.' + k.slice(5, 7) + '.';
  const step = Math.max(10, Math.ceil((hi - lo) / 40) * 10); let grid = ''; for (let v = lo; v <= hi; v += step) grid += `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="#40362d"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end" font-size="13" fill="#b9aa8f">${v}</text>`;
  el.innerHTML = `<svg width="${W}" height="${H}" style="display:block;touch-action:pan-y" role="img" aria-label="Average pro Tag">${grid}<polyline fill="none" stroke="#e9d6a8" stroke-width="2" stroke-linejoin="round" points="${D.map((d, i) => x(i) + ',' + y(d[1])).join(' ')}"/><line id="cx" y1="10" y2="${H - B}" stroke="#b9aa8f" visibility="hidden"/><circle id="cd" r="5" fill="#e9d6a8" stroke="#171310" stroke-width="2" cx="${x(D.length - 1)}" cy="${y(D.at(-1)[1])}"/><text x="${L}" y="${H - 4}" font-size="13" fill="#b9aa8f">${short(D[0][0])}</text><text x="${W - 2}" y="${H - 4}" text-anchor="end" font-size="13" fill="#b9aa8f">${short(D.at(-1)[0])}</text></svg><p id="ct" class="small" style="text-align:center">${dayName(D.at(-1)[0])}: ${nf(D.at(-1)[1])}</p>`;
  const mv = e => { const r = el.getBoundingClientRect(), i = Math.max(0, Math.min(D.length - 1, Math.round((e.clientX - r.left - L - 8) / ((W - L - 24) / (D.length - 1))))); $('#cx').setAttribute('x1', x(i)); $('#cx').setAttribute('x2', x(i)); $('#cx').setAttribute('visibility', 'visible'); $('#cd').setAttribute('cx', x(i)); $('#cd').setAttribute('cy', y(D[i][1])); $('#ct').textContent = dayName(D[i][0]) + ': ' + nf(D[i][1]); };
  const sv = $('svg', el); sv.addEventListener('pointermove', mv); sv.addEventListener('pointerdown', mv);
}

/* Verlauf */
function logView() {
  const tab = `<div class="seg" style="margin:14px 0">${[['games', 'Spiele'], ['throws', 'Jeder Wurf'], ['trash', 'Papierkorb']].map(([k, t]) => `<button data-a="logtab" data-k="${k}" ${press(V.log === k)}>${t}</button>`).join('')}</div>`;
  const sel = `<select id="logP" aria-label="Profil"><option value="all">Alle Profile</option>${players().map(p => `<option value="${esc(p.id)}" ${V.logP === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>`;
  const mine = g => V.logP === 'all' || g.players.includes(V.logP);
  let o = '', more = false;
  if (V.log === 'throws') {
    const N = V.more * 60, vs = []; let total = 0;
    for (const g of games().filter(mine)) { for (const v of R(g).visits) if (V.logP === 'all' || g.players[v.p] === V.logP) { total++; vs.push({ g, v, at: g.start + v.at * 1000 }); } if (total > N + 400) break; }
    vs.sort((a, b) => b.at - a.at); more = vs.length > N; let d = '';
    for (const { g, v, at } of vs.slice(0, N)) { const k = dayKey(at); if (k !== d) { d = k; o += `<h3 style="margin:20px 0 6px">${dayName(k)}</h3>`; } o += visit(g, v, `${time(at)} ${esc(pname(g.players[v.p]))}<br><span class="small dim">${esc(MODE_NAMES[modeKey(g)])}</span>`); }
  } else {
    const tr = V.log === 'trash', l = tr ? allGames().filter(g => g.del && mine(g)).sort((a, b) => b.del - a.del) : games().filter(mine), N = V.more * 40; more = l.length > N; let d = '';
    if (tr && l.length) o += '<p class="dim">Diese Spiele zählen in keiner Statistik. Antippen zum Wiederherstellen.</p>';
    o += '<div class="list">'; for (const g of l.slice(0, N)) { const k = dayKey(g.start); if (k !== d) { d = k; o += `<h3 style="margin:20px 0 8px">${dayName(k)}</h3>`; }
      const S = R(g), res = g.players.length > 1 && S.winner != null ? 'Sieg ' + esc(pname(g.players[S.winner])) : g.mode === 'x01' || g.mode === 'free' ? 'Ø ' + nf(avgOf(S, 0)) : '';
      o += `<button data-a="${tr ? 'restore' : 'detail'}" data-id="${esc(g.id)}"><span><b>${esc(label(g))}</b><br><span class="small dim">${time(g.start)}, ${esc(names(g))}</span></span><span>${res}<br><span class="small dim">${g.d.length} Darts${isOver(g) ? '' : ', offen'}</span></span></button>`; } o += '</div>';
  }
  return `<div class="row sp"><h1>Verlauf</h1>${sync()}</div>${tab}${sel}${o && o !== '<div class="list"></div>' ? o : `<p class="dim" style="margin-top:20px">${V.log === 'trash' ? 'Der Papierkorb ist leer.' : 'Hier steht nach dem ersten Dart jeder Wurf mit Tag, Uhrzeit und Spieler.'}</p>`}${more ? '<button class="quiet" style="width:100%;margin-top:12px" data-a="more">Mehr anzeigen</button>' : ''}`;
}
const visit = (g, v, left) => `<div class="vis"><span>${left}</span><span class="ds">${v.darts.map(d => `<button data-a="dart" data-id="${esc(g.id)}" data-i="${d.i}" aria-label="Dart ${dartName(d.f)} ändern">${dartName(d.f)}</button>`).join('')}</span><b>${v.bust ? '<span class="small">Bust</span>' : v.darts.reduce((a, d) => a + d.pts, 0)}</b></div>`;
function detail(g) {
  const S = R(g); let o = '', leg = -1;
  for (const v of S.visits) { if (g.mode === 'x01' && g.cfg.legs > 1 && v.leg !== leg) { leg = v.leg; o += `<h3 style="margin:20px 0 6px">Leg ${leg + 1}</h3>`; } o += visit(g, v, `${esc(pname(g.players[v.p]))}${v.before != null ? `<br><span class="small dim">Rest ${v.before}${v.out ? ', gecheckt' : ''}</span>` : ''}`); }
  return `<button class="quiet" data-a="nav" data-v="log">Zurück</button><h1 style="margin-top:14px">${esc(label(g))}</h1><p class="dim">${dayName(dayKey(g.start))}, ${time(g.start)}, ${g.d.length} Darts<br>${g.players.map((p, i) => isBot(p) ? `${esc(pname(p))}: ${g.cfg.bot && g.cfg.bot[p] ? 'Stärke ' + nf(g.cfg.bot[p]) : ''}` : esc(pname(p)) + ': ' + [...new Set(S.visits.filter(v => v.p === i).flatMap(v => v.darts.map(d => esc(sname(d.set)))))].join(', ')).join('<br>')}</p>
  <div class="tiles">${g.players.map((p, i) => tile(g.mode === 'x01' || g.mode === 'free' ? nf(avgOf(S, i)) : g.mode === 'bob' ? S.P[i].score : g.mode === 'cricket' ? S.P[i].pts : g.mode === 'drill' ? S.P[i].wins : S.P[i].idx, esc(pname(p)) + (S.winner === i && g.players.length > 1 ? ', Sieg' : ''))).join('')}</div>
  <div class="row wrap" style="margin:18px 0">${isOver(g) ? '' : `<button class="go grow" data-a="open" data-id="${esc(g.id)}">Weiterspielen</button>`}<button class="grow" data-a="swap">Falsches Profil?</button><button class="grow" data-a="setLater">Darts zuordnen</button><button class="quiet grow" data-a="trash">Spiel löschen</button></div><p class="small dim">Tippe einen Dart an, um ihn zu ändern oder zu löschen.</p>${o}`;
}

/* Profile und Daten */
function profilesView() {
  const all = games();
  return `<div class="row sp"><h1>Profile</h1>${sync()}</div><div class="list" style="margin-top:14px">${active().map(p => { const s = stats(all, p.id, R); return `<button data-a="editp" data-id="${esc(p.id)}"><span><b>${esc(p.name)}</b>${p.id === me() ? ' <span class="small dim">aktiv</span>' : ''}<br><span class="small dim">${s.darts} Darts insgesamt</span></span><span><b style="font:700 26px/1 var(--num)">${nf(s.avg)}</b><br><span class="small dim">Average</span></span></button>`; }).join('')}</div><button class="go" style="width:100%" data-a="addp">Neues Profil</button>
  <h2>Dart-Sets</h2><p class="dim">Average von ${esc(pname(me()))} mit jedem Set.</p><div class="list">${setsOn().map(x => { const s = stats(all, me(), R, { set: x.id }); return `<button data-a="editSet" data-id="${esc(x.id)}"><span><b>${esc(x.name)}</b>${stdSet(me()) === x.id ? ' <span class="small dim">Standard</span>' : ''}<br><span class="small dim">${sinfo(x) || 'Keine Angaben'}</span></span><span><b style="font:700 26px/1 var(--num)">${nf(s.avg)}</b><br><span class="small dim">${s.darts} Darts</span></span></button>`; }).join('')}</div><button style="width:100%" data-a="addSet">Neue Darts anlegen</button>
  <h2>Einstellungen</h2><div class="field"><span>Eingabe</span><div class="seg"><button data-a="inp" data-v="" ${press(!prefs.board)}>Tasten</button><button data-a="inp" data-v="1" ${press(prefs.board)}>Dartscheibe</button></div></div>
  ${Cloud.ready ? `<h2>Online-Kopie</h2>${Cloud.on() ? `<p class="dim">Angemeldet als ${esc(Cloud.user())}. Neue Darts werden automatisch hochgeladen, sobald Internet da ist.</p><button class="quiet" style="width:100%" data-a="logout">Abmelden</button>` : '<p class="dim">Melde dich einmal an, dann wird jeder Dart zusätzlich online gesichert.</p><button class="go" style="width:100%" data-a="login">Anmelden oder Konto anlegen</button>'}` : ''}
  <h2>Deine Daten</h2><p class="dim">Jeder Dart liegt auf diesem Handy. Die Sicherung enthält alles und lässt sich wieder einlesen.</p>
  <div class="row wrap"><button class="grow" data-a="backup">Sicherung speichern</button><button class="grow" data-a="csv">Alle Würfe als Tabelle</button><button class="quiet grow" data-a="import">Sicherung einlesen</button></div><input type="file" id="file" accept=".json,application/json" hidden>`;
}
function editPlayer(id, then) {
  const p = id ? players().find(x => x.id === id) : { name: '', goal: 100 };
  openDlg(`<h3>${id ? 'Profil bearbeiten' : 'Neues Profil'}</h3><label class="field" style="display:block"><span>Name</span><input id="pn" maxlength="24" value="${esc(p.name)}" autocomplete="off"></label><label class="field" style="display:block"><span>Tagesziel in Darts</span><input id="pg" type="number" inputmode="numeric" min="1" max="5000" value="${+p.goal || 100}"></label>${id && active().length > 1 ? '<button class="quiet" style="width:100%" data-a="hide">Profil ausblenden, Würfe bleiben erhalten</button>' : ''}<div class="row"><button class="quiet grow" data-a="close">Abbrechen</button><button class="go grow" data-a="ok">Speichern</button></div>`, {
    ok() { const name = $('#pn').value.trim(); if (!name) return toast('Bitte einen Namen eingeben'); const same = players().find(x => x.name.toLowerCase() === name.toLowerCase() && x.id !== id);
      if (same && !same.hidden) return toast('Den Namen gibt es schon'); const nid = same ? same.id : id || uid();
      Store.put('players/' + nid, { ...(same || p).set ? { set: (same || p).set } : {}, name, goal: Math.max(1, +$('#pg').value || 100), created: same ? same.created : id ? p.created : Date.now() }); if (!id && V.v === 'setup') V.setup.players.push(nid); closeDlg(); render(); if (then) then(nid); },
    hide() { Store.put('players/' + id, { ...p.set ? { set: p.set } : {}, name: p.name, goal: p.goal || 100, created: p.created, hidden: true }); closeDlg(); render(); } });
}
function login() {
  const msg = e => ({ network: 'Kein Internet', invalid_credentials: 'E-Mail oder Passwort stimmt nicht', email_not_confirmed: 'Bitte zuerst den Link in der E-Mail antippen', user_already_exists: 'Dieses Konto gibt es schon', weak_password: 'Das Passwort ist zu schwach', signup_disabled: 'Neue Konten sind gesperrt' })[e && e.code] || 'Das hat nicht geklappt';
  const run = async f => { const m = $('#lm'), em = $('#le').value.trim(), pw = $('#lp').value; if (!em || pw.length < 8) { m.textContent = 'E-Mail und mindestens 8 Zeichen Passwort eingeben'; return; } m.textContent = 'Einen Moment'; try { await f(em, pw); } catch (e) { m.textContent = msg(e); return; } if (Cloud.on()) { closeDlg(); Store.connect(); render(); toast('Angemeldet'); } else m.textContent = 'Konto angelegt. Tippe den Link in der E-Mail an und melde dich dann hier an.'; };
  openDlg(`<h3>Online-Kopie einschalten</h3><label class="field" style="display:block"><span>E-Mail</span><input id="le" type="email" autocomplete="username" autocapitalize="off"></label><label class="field" style="display:block"><span>Passwort</span><input id="lp" type="password" autocomplete="current-password"></label><p id="lm" class="dim" role="status"></p><div class="row"><button class="quiet grow" data-a="new">Konto anlegen</button><button class="go grow" data-a="ok">Anmelden</button></div><div class="row"><button class="quiet grow" data-a="close">Abbrechen</button></div>`, { ok() { run(Cloud.login); }, new() { run(Cloud.signup); } });
}
const stamp = () => dayKey(Date.now());
async function save(filename, data) {
  const file = new File([data], filename, { type: filename.endsWith('.csv') ? 'text/csv' : 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] }) && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); toast('Gespeichert');
}
function csv() {
  const q = s => { s = String(s); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }, o = ['Datum;Uhrzeit;Spieler;Modus;Checkout;Spiel;Aufnahme;Dart;Feld;Punkte;Überworfen;Dart-Set'];
  for (const g of games().reverse()) R(g).visits.forEach((v, n) => v.darts.forEach((d, k) => { const t = g.start + (g.d[d.i][3] || 0) * 1000; o.push([dayKey(t), time(t), q(pname(g.players[v.p])), MODE_NAMES[modeKey(g)], g.mode === 'x01' ? OUT_NAMES[g.cfg.out] : '', g.id, n + 1, k + 1, d.f[0] ? dartName(d.f) : 'Daneben', d.pts, v.bust ? 'ja' : '', q(sname((g.sets || [])[g.d[d.i][4]]))].join(';')); }));
  return '\ufeff' + o.join('\n');
}
async function importFile(f) {
  try {
    const j = JSON.parse(await f.text()); if (j.app !== 'darts' || !j.recs) throw 0; let n = 0;
    for (const [p, d] of Object.entries(j.recs)) if (/^((?:players|sets)\/[\w-]+|months\/\d{4}-\d\d(\/games\/[\w-]+)?)$/.test(p) && d && typeof d === 'object') { Store.merge(p, d); n++; }
    cache.clear(); render(); toast(n + ' Einträge eingelesen');
  } catch { toast('Das ist keine Sicherung aus dieser App'); }
}

/* Steuerung */
function render(keep = true) {
  const m = $('#main'), g = V.gid && game(V.gid); document.body.classList.toggle('play', V.v === 'game' && !!g);
  if ((V.v === 'game' || V.v === 'detail') && !g) V.v = 'home';
  if (V.v === 'setup' && !V.setup) V.v = 'home';
  const y = scrollY;
  m.innerHTML = V.v === 'home' ? home() : V.v === 'setup' ? setupView() : V.v === 'game' ? gameView(g) : V.v === 'detail' ? detail(g) : V.v === 'stats' ? statsView() : V.v === 'log' ? logView() : profilesView();
  const nv = { setup: 'home', detail: 'log' }[V.v] || V.v; for (const b of document.querySelectorAll('#nav button')) b.dataset.v === nv ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  if (V.v === 'game') { const on = $('.pl.on'), box = $('.players'); if (on && box) box.scrollLeft = on.offsetLeft - box.offsetLeft - 20; }
  if (V.v === 'stats') drawChart();
  botPlay();
  scrollTo(0, keep ? y : 0);
}
const go = v => { V.v = v; V.more = 1; render(false); };
const A = {
  login, logout: () => ask('Abmelden?', 'Deine Darts bleiben auf diesem Handy, werden aber nicht mehr online gesichert.', 'Abmelden', () => { Cloud.logout(); Store.connect(); render(); }),
  nav: e => go(e.dataset.v), mode: e => openSetup(e.dataset.k), addp: () => editPlayer(null), editp: e => editPlayer(e.dataset.id), start: startGame,
  who: () => openDlg(`<h3>Wer bist du gerade?</h3><div class="row wrap">${active().map(p => `<button class="chip" data-a="iam" data-id="${esc(p.id)}" ${press(p.id === me())}>${esc(p.name)}</button>`).join('')}<button class="chip" data-a="newp">+ Neues Profil</button></div>`, { iam(e) { prefs.me = e.dataset.id; if (prefs.setup) prefs.setup.players = [prefs.me]; savePrefs(); closeDlg(); render(); }, newp() { editPlayer(null); } }),
  set(e) { const { k, v } = e.dataset; V.setup[k] = isNaN(v) ? v : +v; render(); },
  pick(e) { const l = V.setup.players, i = l.indexOf(e.dataset.id); if (i < 0) l.push(e.dataset.id); else l.splice(i, 1); render(); },
  open(e) { V.gid = e.dataset.id; V.mult = 1; go('game'); }, detail(e) { V.gid = e.dataset.id; go('detail'); }, gdetail: () => go('detail'), duel(e) { duelDlg(e.dataset.x, e.dataset.y); },
  mult(e) { const m = +e.dataset.m; V.mult = V.mult === m ? 1 : m; $('#pad').innerHTML = padArea(game(V.gid)); },
  hit(e) { const n = +e.dataset.n; n === 50 ? throwDart(25, 2) : n === 25 ? throwDart(25, 1) : n === 0 ? throwDart(0, 1) : throwDart(n, V.mult); },
  undo, dart(e) { editDart(e.dataset.id || V.gid, +e.dataset.i); }, swap: () => swapPlayer(V.gid), whoNow: e => pickPlayer(V.gid, +e.dataset.i), gearNow: e => pickSet(V.gid, false, +e.dataset.i), setLater: () => pickSet(V.gid, true), editSet: e => editSet(e.dataset.id), addSet: () => editSet(null), trash: () => trash(V.gid),
  again() { const g = game(V.gid), c = { ...g.cfg }; if (c.seed) c.seed = Math.random() * 1e9 | 0; begin(g.mode, c, [...g.players.slice(1), g.players[0]]); },
  drop(e) {
    const id = e.dataset.id, g = game(id), done = t => { closeDlg(); render(); toast(t); };
    openDlg(`<h3>Angefangenes Spiel entfernen</h3><p class="dim">${esc(label(g))}, ${esc(names(g))}, ${g.d.length} Darts. Sollen die Darts in deiner Statistik bleiben?</p><button class="go" style="width:100%" data-a="fin">Beenden, Darts behalten</button><button style="width:100%;margin-top:8px" data-a="del">Löschen, Darts zählen nicht</button><button class="quiet" style="width:100%;margin-top:8px" data-a="close">Abbrechen</button>`, {
      fin() { edit(game(id), c => { c.ended = true; }); done('Beendet und gespeichert'); }, del() { edit(game(id), c => { c.del = Date.now(); }); done('In den Papierkorb gelegt'); } });
  },
  menu() {
    const g = game(V.gid), over = isOver(g), b = (a, t) => `<button style="width:100%;margin-top:8px" data-a="${a}">${t}</button>`;
    openDlg(`<h3>${esc(label(g))}</h3>${g.mode === 'free' ? b('to501', 'Auf 501 wechseln') + b('toPro', 'Auf 501 Pro wechseln') : b('toFree', 'In den freien Modus wechseln')}${over ? '' : b('gear', 'Andere Darts nehmen')}${b('inp', prefs.board ? 'Eingabe über Tasten' : 'Eingabe über Dartscheibe')}${g.d.length ? b('swap', 'Falsches Profil? Tauschen') + (over ? '' : b('fin', 'Beenden und speichern')) + b('del', 'Löschen') : ''}${b('close', 'Schließen')}`, {
      to501() { sw('x01'); }, toPro() { sw('501pro'); }, toFree() { fin(); closeDlg(); begin('free', {}, g.players); }, inp() { prefs.board = !prefs.board; savePrefs(); closeDlg(); render(); },
      gear() { pickSet(g.id); }, swap() { swapPlayer(g.id); }, fin() { fin(); closeDlg(); render(); }, del() { trash(g.id); } });
    const fin = () => { if (g.d.length && !isOver(g)) edit(g, c => { c.ended = true; }); }, sw = k => { fin(); closeDlg(); openSetup(k, g.players); };
  },
  scope(e) { V.scope = e.dataset.k; V.out = e.dataset.o; render(); }, logtab(e) { V.log = e.dataset.k; V.more = 1; render(); }, more() { V.more++; render(); },
  restore(e) { const id = e.dataset.id; openDlg(`<h3>Gelöschtes Spiel</h3><p class="dim">Wiederherstellen bringt alle Darts zurück in die Statistik. Endgültig löschen lässt sich nicht rückgängig machen.</p><div class="row"><button class="quiet grow" data-a="purge">Endgültig löschen</button><button class="go grow" data-a="ok">Wiederherstellen</button></div><div class="row"><button class="quiet grow" data-a="close">Abbrechen</button></div>`, { ok() { edit(game(id), c => { delete c.del; }); closeDlg(); render(); toast('Wieder da'); }, purge() { const g = game(id); Store.put(gpath(g), { id, start: g.start, mon: g.mon, purged: true }); closeDlg(); render(); toast('Endgültig gelöscht'); } }); },
  inp(e) { prefs.board = !!e.dataset.v; savePrefs(); render(); },
  backup: () => save('darts-sicherung-' + stamp() + '.json', JSON.stringify({ app: 'darts', saved: new Date().toISOString(), recs: Object.fromEntries(Store.recs) })), csv: () => save('darts-wuerfe-' + stamp() + '.csv', csv()), import: () => $('#file').click(),
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'), inD = dlg.contains(e.target);
  if (b) { const a = b.dataset.a; if (inD) { if (a === 'close') closeDlg(); else if (dlgAct[a]) dlgAct[a](b); } else if (A[a]) A[a](b); return; }
  if (e.target === dlg) return closeDlg();
  const f = e.target.closest('[data-s]'); if (!f) return;
  const s = +f.dataset.s, m = +f.dataset.m;
  if (f.closest('#pad')) throwDart(s, m);
  else if (f.closest('#heat') && s) { const sg = stats(games().filter(g => (V.scope === 'all' || modeKey(g) === V.scope) && (V.out === 'all' || g.cfg.out === V.out)), me(), R, { from: fromOf(V.range), set: V.set }), n = sg.seg[s + '|' + m] || 0; $('#heatT').textContent = `${dartName([s, m])}: ${n} mal getroffen, ${pct(n / sg.darts)} deiner Darts`; }
});
document.addEventListener('change', e => { const t = e.target; if (t.id === 'who') { prefs.me = t.value; savePrefs(); render(); } if (t.dataset.gear) setGear(t.dataset.gear, t.value); if (t.id === 'setF') { V.set = t.value; render(); } if (t.id === 'range') { V.range = t.value; render(); } if (t.id === 'logP') { V.logP = t.value; V.more = 1; render(); } if (t.id === 'file' && t.files[0]) { importFile(t.files[0]); t.value = ''; } });
dlg.addEventListener('close', botPlay);
dlg.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && dlgAct.ok) { e.preventDefault(); dlgAct.ok(); } });
const ro = new ResizeObserver(() => { if (V.v === 'stats') drawChart(); }); ro.observe(document.body);

const boot = d => {
  if (d && d.v) Object.assign(V, d);
  render();
  Store.start(full => { if (full && !dlg.open) return render(); const s = $('#sync'); if (s) { const [c, t] = Store.status(); s.className = c; s.textContent = t; } });
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
};
boot();
}
