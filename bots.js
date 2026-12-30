// Bots: zielen auf ein Feld und streuen normalverteilt auf einer Scheibe mit echten Maßen (mm).
'use strict';
const BOTS = [
  { id: 'bot-1', name: 'Bot Anfänger', avg: 25 }, { id: 'bot-2', name: 'Bot Hobby', avg: 40 }, { id: 'bot-3', name: 'Bot Fortgeschritten', avg: 55 },
  { id: 'bot-4', name: 'Bot Liga', avg: 70 }, { id: 'bot-5', name: 'Bot Profi', avg: 85 }, { id: 'bot-6', name: 'Bot Weltklasse', avg: 100 },
  { id: 'bot-me', name: 'Bot Angepasst', avg: null },
];
const isBot = id => BOTS.some(b => b.id === id);
const WHEEL = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
// Streuung in mm je 501-Average mit Double Out, per Simulation bestimmt (1.500 Legs je Wert).
const SPREAD = [[9.7, 75], [12.3, 65], [14.7, 56], [17.4, 48], [20.6, 42], [23.1, 37], [26.3, 33], [29.2, 29.5], [32.3, 26.5], [35.3, 24], [38.2, 21.5], [42.7, 19.5], [47.4, 17.5], [52.6, 15.5], [60.3, 13.5], [66.3, 12], [73, 10.5], [82.1, 9], [91.8, 7.5], [103.2, 6]];
function spread(avg) {
  const T = SPREAD; if (avg <= T[0][0]) return T[0][1];
  for (let i = 1; i < T.length; i++) if (avg <= T[i][0]) { const [a, s] = T[i - 1], [b, u] = T[i]; return s + (u - s) * (avg - a) / (b - a); }
  return T.at(-1)[1];
}
const gauss = rnd => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
function land([s, m], mm, rnd = Math.random) {
  const r = s === 25 ? (m === 2 ? 0 : 11) : m === 3 ? 103 : m === 2 ? 166 : 134, a = s === 25 ? 0 : WHEEL.indexOf(s) * Math.PI / 10;
  const x = r * Math.sin(a) + gauss(rnd) * mm, y = r * Math.cos(a) + gauss(rnd) * mm, d = Math.hypot(x, y);
  if (d <= 6.35) return [25, 2]; if (d <= 15.9) return [25, 1]; if (d > 170) return [0, 1];
  const seg = WHEEL[Math.round((Math.atan2(x, y) + 2 * Math.PI) / (Math.PI / 10)) % 20];
  return [seg, d >= 99 && d <= 107 ? 3 : d >= 162 ? 2 : 1];
}
// Worauf zielt der Bot?
function botAim(g, S) {
  const P = S.P[S.turn];
  if (g.mode === 'around') return [AROUND[P.idx], 1];
  if (g.mode === 'bob') return [BOB[P.idx], 2];
  if (g.mode === 'cricket') {
    const open = CRICKET.findIndex((c, k) => P.marks[k] < 3), pts = Math.max(0, ...S.P.filter(q => q !== P).map(q => q.pts));
    const score = CRICKET.findIndex((c, k) => P.marks[k] >= 3 && S.P.some(q => q !== P && q.marks[k] < 3));
    const k = P.pts < pts && score >= 0 ? score : open >= 0 ? open : Math.max(0, score);
    return CRICKET[k] === 25 ? [25, 1] : [CRICKET[k], 3];
  }
  if (g.mode === 'x01' || g.mode === 'drill') {
    const h = hint(g, S); if (h.way) return h.way[0]; if (h.setup) return h.setup.dart;
    if (h.rest <= 60 && g.cfg.out === 'triple') return [h.rest % 3 || 3, 1];
    if (h.rest <= 62) return [1, 1];
  }
  return [20, 3];
}
const botDart = (g, S, avg, rnd) => land(botAim(g, S), spread(avg), rnd);

if (typeof module !== 'undefined') module.exports = { BOTS, isBot, land, botAim, botDart, spread, SPREAD };
