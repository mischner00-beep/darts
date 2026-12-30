// Spiellogik ohne Oberfläche. Ein Spiel ist nur { mode, cfg, players, d }, alles andere wird aus den Würfen berechnet.
// Ein Wurf ist [spielerIndex, feld, multiplikator, sekundenSeitStart, setIndex]. setIndex zeigt in g.sets, fehlt er, ist kein Dart-Set zugeordnet. feld 0 = daneben, 25 = Bull.
'use strict';
// Hauptwege Double Out, 170 bis 41, nach der Checkout-Tabelle von dolfdarts.com/checkouts (Stand 24.11.2026).
const CHART_170_41 = '170:T20 T20 DB,167:T20 T19 DB,164:T20 T18 DB,161:T20 T17 DB,160:T20 T20 D20,158:T20 T20 D19,157:T20 T19 D20,156:T20 T20 D18,155:T20 T19 D19,154:T20 T18 D20,153:T20 T19 D18,152:T20 T20 D16,151:T20 T17 D20,150:T20 T18 D18,149:T20 T19 D16,148:T20 T20 D14,147:T20 T17 D18,146:T20 T18 D16,145:T20 T15 D20,144:T20 T20 D12,143:T20 T17 D16,142:T20 T14 D20,141:T20 T19 D12,140:T20 T20 D10,139:T19 T14 D20,138:T20 T18 D12,137:T20 T19 D10,136:T20 T20 D8,135:T20 T17 D12,134:T20 T14 D16,133:T20 T19 D8,132:T20 T16 D12,131:T20 T13 D16,130:T20 T20 D5,129:T19 T16 D12,128:T18 T14 D16,127:T20 T17 D8,126:T19 T19 D6,125:SB T20 D20,124:T20 T16 D8,123:T19 T16 D9,122:T18 T18 D7,121:T20 T11 D14,120:T20 S20 D20,119:T19 T10 D16,118:T20 S18 D20,117:T20 S17 D20,116:T19 S19 D20,115:T20 S15 D20,114:T20 S14 D20,113:T19 S16 D20,112:T20 S12 D20,111:T20 S19 D16,110:T20 S18 D16,109:T19 S20 D16,108:T20 S16 D16,107:T19 S18 D16,106:T20 S14 D16,105:T19 S16 D16,104:T18 S18 D16,103:T20 S3 D20,102:T20 S10 D16,101:T20 S9 D16,100:T20 D20,99:T19 S10 D16,98:T20 D19,97:T19 D20,96:T20 D18,95:T19 D19,94:T18 D20,93:T19 D18,92:T20 D16,91:T17 D20,90:T20 D15,89:T19 D16,88:T20 D14,87:T17 D18,86:T18 D16,85:T15 D20,84:T20 D12,83:T17 D16,82:DB D16,81:T19 D12,80:T20 D10,79:T19 D11,78:T18 D12,77:T19 D10,76:T20 D8,75:T17 D12,74:T14 D16,73:T19 D8,72:T16 D12,71:T13 D16,70:T10 D20,69:T19 D6,68:T20 D4,67:T17 D8,66:T10 D18,65:T19 D4,64:T16 D8,63:T13 D12,62:T10 D16,61:T15 D8,60:S20 D20,59:S19 D20,58:S18 D20,57:S17 D20,56:T16 D4,55:S15 D20,54:S14 D20,53:S13 D20,52:S12 D20,51:S11 D20,50:DB,49:S9 D20,48:S16 D16,47:S7 D20,46:S6 D20,45:S13 D16,44:S12 D16,43:S3 D20,42:S10 D16,41:S9 D16';
// 40 bis 2: gerade Zahlen direkt auf Doppel, ungerade erst mit Single auf ein gutes Doppel stellen.
const CHART_40_2 = '39:S7 D16,37:S5 D16,35:S3 D16,33:S1 D16,31:S15 D8,29:S13 D8,27:S11 D8,25:S9 D8,23:S7 D8,21:S5 D8,19:S3 D8,17:S1 D8,15:S7 D4,13:S5 D4,11:S3 D4,9:S1 D4,7:S3 D2,5:S1 D2,3:S1 D1';

const parseDart = t => t === 'DB' ? [25, 2] : t === 'SB' ? [25, 1] : [+t.slice(1), 'SDT'.indexOf(t[0]) + 1];
const CHART = {};
for (const e of (CHART_170_41 + ',' + CHART_40_2).split(',')) { const [n, r] = e.split(':'); CHART[n] = r.split(' ').map(parseDart); }
for (let n = 2; n <= 40; n += 2) CHART[n] = [[n / 2, 2]];

const val = d => d[0] * d[1];
const dartName = ([s, m]) => s === 0 ? '0' : s === 25 ? (m === 2 ? 'Bull' : '25') : (m === 1 ? '' : 'SDT'[m - 1]) + s;
const FIELDS = [];
for (let s = 20; s >= 1; s--) for (const m of [1, 2, 3]) FIELDS.push([s, m]);
FIELDS.push([25, 1], [25, 2]);

const canFinish = ([s, m], out) => s > 0 && (out === 'single' || (out === 'double' ? m === 2 : m === 3));
const oneDart = (rest, out) => FIELDS.some(f => val(f) === rest && canFinish(f, out));
const isBust = (rest, out) => rest < 0 || (out === 'double' && rest === 1) || (out === 'triple' && (rest === 1 || rest === 2));

const GOOD_DOUBLES = [20, 16, 8, 12, 18, 10, 4, 14, 6, 2];
const aim = ([s, m]) => s === 25 ? (m === 2 ? 5 : 3) : [0, 1, 3.2, 2.8][m] + (20 - s) * 0.01;
function lastCost(f, out) {
  if (out === 'single') return aim(f);
  if (out === 'triple') return 3 + (20 - f[0]) * 0.02;
  if (f[0] === 25) return 6;
  const i = GOOD_DOUBLES.indexOf(f[0]);
  return 3 + (i < 0 ? 1.2 : i * 0.06);
}
const memo = new Map();
// Genau ein Weg für Rest und verbleibende Darts, oder null.
function checkout(rest, darts, out = 'double') {
  if (rest < 1 || rest > 180 || darts < 1) return null;
  if (out === 'double' && CHART[rest] && CHART[rest].length <= darts) return CHART[rest];
  const key = rest + '|' + darts + '|' + out;
  if (memo.has(key)) return memo.get(key);
  let best = null, cost = Infinity;
  const go = (left, n, path, c) => {
    if (c >= cost) return;
    for (const f of FIELDS) {
      const l = left - val(f);
      if (l < 0) continue;
      if (l === 0) { if (canFinish(f, out) && c + lastCost(f, out) < cost) { cost = c + lastCost(f, out); best = [...path, f]; } }
      else if (n > 1) go(l, n - 1, [...path, f], c + aim(f) * (1 + n * 0.01));
    }
  };
  go(rest, darts, [], 0);
  if (best && out === 'single') best.sort((a, b) => val(b) - val(a));
  memo.set(key, best);
  return best;
}
// Kein Finish möglich: mit dem nächsten Dart einen guten Rest stellen.
function setup(rest, out = 'double') {
  if (out !== 'double' || rest > 230) return null;
  for (const m of [1, 3]) for (const l of [40, 32, 36, 24, 16, 20, 8, 12, 4]) {
    const v = rest - l;
    if (v > 0 && v % m === 0 && v / m <= 20) return { dart: [v / m, m], leaves: l };
  }
  for (const s of [20, 19, 18, 17]) if (CHART[rest - s * 3]) return { dart: [s, 3], leaves: rest - s * 3 };
  return null;
}

const CRICKET = [20, 19, 18, 17, 16, 15, 25];
const AROUND = [...Array(20).keys()].map(i => i + 1).concat(25);
const BOB = AROUND;
const RANGES = { leicht: [2, 40], mittel: [41, 100], schwer: [101, 170], alle: [2, 170] };
function drillTarget(cfg, round) {
  const [a, b] = RANGES[cfg.range] || RANGES.alle;
  const list = []; for (let n = a; n <= b; n++) if (CHART[n]) list.push(n);
  let x = (cfg.seed + round * 7919 + 1) | 0;
  x = Math.imul(x ^ x >>> 15, 0x2c1b3c6d); x = Math.imul(x ^ x >>> 12, 0x297a2d39); x = (x ^ x >>> 15) >>> 0;
  return list[x % list.length];
}

// Spielt alle Würfe nach. Rückgängig heißt: letzten Wurf entfernen und neu nachspielen.
function replay(g) {
  const n = g.players.length, c = g.cfg, all = f => Array.from({ length: n }, f);
  const S = { visits: [], cur: null, turn: 0, over: false, winner: null, valid: true, leg: 0, starter: 0, legWins: all(() => 0), P: all(() => ({})) };
  const init = i => {
    const p = S.P[i];
    if (g.mode === 'x01') p.rest = c.start;
    if (g.mode === 'around') p.idx = 0;
    if (g.mode === 'cricket') { p.marks = [0, 0, 0, 0, 0, 0, 0]; p.pts = 0; }
    if (g.mode === 'bob') { p.score = 27; p.idx = 0; p.dead = false; }
    if (g.mode === 'drill') { p.round = 0; p.wins = 0; p.rest = drillTarget(c, 0); }
    if (g.mode === 'free') p.sum = 0;
  };
  for (let i = 0; i < n; i++) init(i);
  const next = () => { S.turn = (S.turn + 1) % n; };
  const end = v => { v.open = false; S.cur = null; };
  const win = i => { S.over = true; S.winner = i; };

  g.d.forEach((t, i) => {
    if (S.over) { S.valid = false; return; }
    const p = S.turn, P = S.P[p];
    if (t[0] !== p) S.valid = false;
    if (!S.cur) {
      S.cur = { p, darts: [], scored: 0, bust: false, out: false, open: true, leg: S.leg, before: P.rest, at: t[3] };
      if (g.mode === 'around' || g.mode === 'bob') S.cur.target = AROUND[P.idx];
      S.visits.push(S.cur);
    }
    const v = S.cur, f = [t[1], t[2]], pts = val(f), D = { i, f, pts, hit: false, set: (g.sets && g.sets[t[4]]) || null };
    v.darts.push(D);
    const full = v.darts.length === 3;

    if (g.mode === 'free') { v.scored += pts; P.sum += pts; if (full) { end(v); next(); } }

    else if (g.mode === 'x01' || g.mode === 'drill') {
      const out = g.mode === 'drill' ? 'double' : c.out;
      D.rest = P.rest; D.chance = oneDart(P.rest, out);
      const r = P.rest - pts;
      const roundUp = () => { P.round++; if (P.round < c.rounds) P.rest = drillTarget(c, P.round); };
      if (isBust(r, out) || (r === 0 && !canFinish(f, out))) {
        v.bust = true; v.scored = 0; P.rest = v.before; end(v);
        if (g.mode === 'drill') roundUp();
        next();
      } else if (r === 0) {
        v.scored += pts; v.out = true; P.rest = 0; end(v);
        if (g.mode === 'drill') { P.wins++; roundUp(); next(); }
        else {
          S.legWins[p]++;
          if (S.legWins[p] >= c.legs) win(p);
          else { S.leg++; S.starter = (S.starter + 1) % n; S.turn = S.starter; for (let k = 0; k < n; k++) init(k); }
        }
      } else {
        v.scored += pts; P.rest = r;
        if (full) { end(v); if (g.mode === 'drill') roundUp(); next(); }
      }
      if (g.mode === 'drill' && S.P.every(q => q.round >= c.rounds)) {
        S.over = true; const m = Math.max(...S.P.map(q => q.wins)), w = S.P.filter(q => q.wins === m);
        S.winner = w.length === 1 ? S.P.indexOf(w[0]) : null;
      }
    }

    else if (g.mode === 'around') {
      D.target = AROUND[P.idx];
      if (f[0] === D.target) { D.hit = true; P.idx++; v.scored++; }
      if (P.idx >= AROUND.length) { end(v); win(p); } else if (full) { end(v); next(); }
    }

    else if (g.mode === 'cricket') {
      const k = CRICKET.indexOf(f[0]);
      if (k >= 0) {
        D.marks = 0;
        for (let m = 0; m < f[1]; m++) {
          if (P.marks[k] < 3) { P.marks[k]++; D.marks++; }
          else if (S.P.some((q, j) => j !== p && q.marks[k] < 3)) { P.pts += CRICKET[k]; v.scored += CRICKET[k]; D.marks++; }
        }
        D.hit = D.marks > 0;
      }
      if (P.marks.every(m => m >= 3) && S.P.every(q => q.pts <= P.pts)) { end(v); win(p); } else if (full) { end(v); next(); }
    }

    else if (g.mode === 'bob') {
      D.target = BOB[P.idx];
      if (f[0] === D.target && f[1] === 2) D.hit = true;
      if (full) {
        const h = v.darts.filter(d => d.hit).length, w = D.target * 2;
        v.scored = h ? h * w : -w; P.score += v.scored; P.idx++;
        if (P.score <= 0) P.dead = true;
        end(v);
        const done = q => q.dead || q.idx >= BOB.length;
        if (S.P.every(done)) {
          S.over = true; const m = Math.max(...S.P.map(q => q.score)), w2 = S.P.filter(q => q.score === m);
          S.winner = w2.length === 1 ? S.P.indexOf(w2[0]) : null;
        } else do next(); while (done(S.P[S.turn]));
      }
    }
  });
  return S;
}

// Was der Spieler am Zug als Nächstes werfen sollte.
function hint(g, S) {
  if (S.over || (g.mode !== 'x01' && g.mode !== 'drill')) return null;
  const out = g.mode === 'drill' ? 'double' : g.cfg.out, rest = S.P[S.turn].rest, left = 3 - (S.cur ? S.cur.darts.length : 0);
  const way = checkout(rest, left, out);
  if (way) return { way, left, rest };
  return { way: null, left, rest, setup: setup(rest, out) };
}

const modeKey = g => g.mode !== 'x01' ? g.mode : g.cfg.pro ? '501pro' : String(g.cfg.start);
const MODE_NAMES = { free: 'Freier Modus', '501': '501', '501pro': '501 Pro', '301': '301', '701': '701', '101': '101', around: 'Around the World', cricket: 'Cricket', bob: 'Bob’s 27', drill: 'Checkout-Training' };
const AVG_MODES = ['501pro', '501', '301', '701', '101', 'free'];
const OUT_NAMES = { double: 'Double Out', single: 'Single Out', triple: 'Triple Out' };

// Kennzahlen eines Spielers über eine Liste von Spielen. S(g) liefert das (gecachte) replay.
function stats(games, pid, S, filter = {}) {
  const r = { darts: 0, points: 0, avgDarts: 0, avgPoints: 0, f9d: 0, f9p: 0, chances: 0, outs: 0, highOut: 0, bestLeg: null, bestVisit: 0,
    b60: 0, b100: 0, b140: 0, b180: 0, pos: [[0, 0], [0, 0], [0, 0]], seg: {}, days: {}, busts: 0, visits: 0 };
  for (const g of games) {
    const pi = g.players.indexOf(pid); if (pi < 0) continue;
    const isAvg = g.mode === 'x01' || g.mode === 'free', s = S(g), legD = {}, legV = {};
    for (const v of s.visits) {
      if (v.p !== pi) continue;
      const at = g.start + v.at * 1000;
      // Legs zählen immer alle Darts, auch wenn der Filter einen Teil davon ausblendet.
      if (g.mode === 'x01') { legV[v.leg] = (legV[v.leg] || 0) + 1; legD[v.leg] = (legD[v.leg] || 0) + v.darts.length; }
      if (filter.from && at < filter.from) continue;
      // Mitten in der Aufnahme gewechselt? Dann zählt jeder Dart zu seinem Set.
      const ds = !filter.set || filter.set === 'all' ? v.darts : v.darts.filter(d => (d.set || 'none') === filter.set), whole = ds.length === v.darts.length;
      if (!ds.length) continue;
      const day = dayKey(at), dd = r.days[day] || (r.days[day] = { darts: 0, avgDarts: 0, avgPoints: 0 });
      r.darts += ds.length; dd.darts += ds.length;
      for (const d of ds) { const k = v.darts.indexOf(d), key = d.f[0] + '|' + (d.f[0] ? d.f[1] : 0); r.seg[key] = (r.seg[key] || 0) + 1; r.points += d.pts; if (isAvg) { r.pos[k][0]++; r.pos[k][1] += d.pts; } }
      if (!isAvg) continue;
      const q = whole ? v.scored : v.bust ? 0 : ds.reduce((a, d) => a + d.pts, 0);
      r.visits++;
      r.avgDarts += ds.length; r.avgPoints += q; dd.avgDarts += ds.length; dd.avgPoints += q;
      if (whole) { if (q > r.bestVisit) r.bestVisit = q; if (q === 180) r.b180++; else if (q >= 140) r.b140++; else if (q >= 100) r.b100++; else if (q >= 60) r.b60++; }
      if (g.mode !== 'x01') continue;
      if (v.bust) r.busts++;
      if (legV[v.leg] <= 3) { r.f9d += ds.length; r.f9p += q; }
      for (const d of ds) if (d.chance) r.chances++;
      if (v.out && ds.includes(v.darts.at(-1))) {
        r.outs++; if (v.before > r.highOut) r.highOut = v.before;
        if ((!filter.legStart || g.cfg.start === filter.legStart) && (!r.bestLeg || legD[v.leg] < r.bestLeg)) r.bestLeg = legD[v.leg];
      }
    }
  }
  r.avg = r.avgDarts ? r.avgPoints / r.avgDarts * 3 : null;
  r.first9 = r.f9d ? r.f9p / r.f9d * 3 : null;
  r.outRate = r.chances ? r.outs / r.chances : null;
  return r;
}
const two = n => String(n).padStart(2, '0');
const dayKey = t => { const d = new Date(t); return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); };

if (typeof module !== 'undefined') module.exports = { CHART, val, dartName, parseDart, checkout, setup, replay, hint, stats, modeKey, dayKey, drillTarget, isBust, canFinish, oneDart, CRICKET, AROUND, MODE_NAMES, OUT_NAMES, AVG_MODES };
