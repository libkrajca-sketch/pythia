// Pythia – laboratoř strategií (6. 12. 2026): rychlé prototypy z literatury mimo appku. Spuštění: node tools/strategy-lab.mjs btc1h.json btc4h.json
// Prototypy strategií z literatury: A) hodinový návrat po velkém pohybu (mean reversion, De Nicola 2021) ve směru 1D trendu,
// B) Donchian průraz na 4H (trend following, Zarattini et al. 2025) s 1D filtrem
import { readFileSync } from 'node:fs';
import { aggregate, ema, atrf } from '../js/analysis.js';
const fee = 0.0004;
function sim(c, sigFn, o) {   // sigFn(i) → {L, sl, tp, maxBars} vstup na open i+1
  const tr = []; let pos = null, cool = -1;
  for (let i = 300; i < c.length - 1; i++) {
    const b = c[i];
    if (pos) {
      const p = pos; let ex = null, why;
      if (p.L ? b.low <= p.sl : b.high >= p.sl) { ex = p.sl; why = 'SL'; }
      else if (p.L ? b.high >= p.tp : b.low <= p.tp) { ex = p.tp; why = 'TP'; }
      else if (p.trail) { const t = p.trail(i); if (t != null && (p.L ? t > p.sl : t < p.sl)) p.sl = t; }
      if (!ex && i - p.k >= p.maxBars) { ex = b.close; why = 'čas'; }
      if (ex != null) { const d = Math.abs(p.e - p.sl0), R = ((p.L ? ex - p.e : p.e - ex) - fee * (p.e + ex)) / d; tr.push({ t: b.time, R, L: p.L }); pos = null; if (why === 'SL') cool = i + (o.cool || 0); }
      continue;
    }
    if (i < cool) continue;
    const s = sigFn(i); if (!s) continue;
    const e = c[i + 1].open; if (s.L ? e <= s.sl : e >= s.sl) continue;
    pos = { ...s, e, sl0: s.sl, k: i + 1 }; i++;
    const b2 = c[i]; if (pos.L ? b2.low <= pos.sl : b2.high >= pos.sl) { const d = Math.abs(e - pos.sl); tr.push({ t: b2.time, R: (-d - fee * 2 * e) / d, L: pos.L }); pos = null; }
  }
  return tr;
}
const st = (tr, a = 0, b = 9e9) => { const x = tr.filter(t => t.t >= a && t.t < b), g = x.filter(t => t.R > 0).reduce((s, t) => s + t.R, 0), l = -x.filter(t => t.R <= 0).reduce((s, t) => s + t.R, 0);
  return { n: x.length, R: x.reduce((s, t) => s + t.R, 0), pf: l ? g / l : null, win: x.length ? x.filter(t => t.R > 0).length / x.length : 0 }; };
const fmt = (k, tr, c, cut) => { const A = st(tr), B = st(tr, 0, cut), C = st(tr, cut), yrs = (c[c.length - 1].time - c[300].time) / 31557600;
  console.log(k.padEnd(34), (A.n / yrs).toFixed(1).padStart(6), A.R.toFixed(1).padStart(7), (A.pf || 0).toFixed(2).padStart(5), (A.win * 100).toFixed(0).padStart(4) + '%', '|', (B.pf || 0).toFixed(2), '/', (C.pf || 0).toFixed(2), ' L/S', tr.filter(t => t.L).length + '/' + tr.filter(t => !t.L).length); };

// ---- A) 1H mean reversion ve směru 1D trendu
const c1 = JSON.parse(readFileSync(process.argv[2] || 'btc1h.json')), C1 = c1.map(x => x.close), at1 = atrf(c1, 14), e20 = ema(C1, 20);
const d1 = aggregate(c1, 86400), D1 = d1.map(x => x.close), de50 = ema(D1, 50), dIdx = []; { let j = -1; for (let i = 0; i < c1.length; i++) { while (j + 1 < d1.length && d1[j + 1].time + 86400 <= c1[i].time + 3600) j++; dIdx.push(j); } }
const cut1 = Date.parse('2024-07-01') / 1000;
console.log('strategie'.padEnd(34), 'obch/r', '    ΣR', '   PF', ' win', '| 1./2. půlka PF');
for (const k of [2.5, 3, 4]) for (const look of [3, 6]) for (const flt of [true, false]) {
  const tr = sim(c1, i => {
    const a = at1[i], j = dIdx[i]; if (!a || j < 50 || de50[j] == null) return null;
    const mv = (C1[i] - C1[i - look]) / a, up = D1[j] > de50[j];
    if (mv <= -k && c1[i].close > c1[i].open && (!flt || up)) { const lo = Math.min(...c1.slice(i - look, i + 1).map(x => x.low)); return { L: true, sl: lo - 0.3 * a, tp: e20[i] > C1[i] ? e20[i] : C1[i] + 1.5 * (C1[i] - lo + 0.3 * a), maxBars: 24 }; }
    if (mv >= k && c1[i].close < c1[i].open && (!flt || !up)) { const hi = Math.max(...c1.slice(i - look, i + 1).map(x => x.high)); return { L: false, sl: hi + 0.3 * a, tp: e20[i] < C1[i] ? e20[i] : C1[i] - 1.5 * (hi + 0.3 * a - C1[i]), maxBars: 24 }; }
    return null;
  }, { cool: 6 });
  fmt('A 1H návrat k>' + k + ' ATR/' + look + 'h' + (flt ? ' +1D trend' : ''), tr, c1, cut1);
}
// ---- B) Donchian průraz 4H s 1D filtrem, trailing za opačný kanál
const c4 = JSON.parse(readFileSync(process.argv[3] || 'btc4h.json')), C4 = c4.map(x => x.close), at4 = atrf(c4, 14);
const d4 = aggregate(c4, 86400), D4 = d4.map(x => x.close), d4e = ema(D4, 50), d4i = []; { let j = -1; for (let i = 0; i < c4.length; i++) { while (j + 1 < d4.length && d4[j + 1].time + 86400 <= c4[i].time + 14400) j++; d4i.push(j); } }
const cut4 = Date.parse('2023-01-01') / 1000;
for (const n of [20, 40, 60]) for (const flt of [true, false]) {
  const ex = Math.round(n / 2);
  const tr = sim(c4, i => {
    const a = at4[i], j = d4i[i]; if (!a || j < 50 || d4e[j] == null) return null;
    const hi = Math.max(...c4.slice(i - n, i).map(x => x.high)), lo = Math.min(...c4.slice(i - n, i).map(x => x.low)), up = D4[j] > d4e[j];
    const trail = L => k => { const s = c4.slice(k - ex + 1, k + 1); return L ? Math.min(...s.map(x => x.low)) : Math.max(...s.map(x => x.high)); };
    if (C4[i] > hi && (!flt || up)) return { L: true, sl: C4[i] - 2 * a, tp: 1e12, maxBars: 1e9, trail: trail(true) };
    if (C4[i] < lo && (!flt || !up)) return { L: false, sl: C4[i] + 2 * a, tp: -1, maxBars: 1e9, trail: trail(false) };
    return null;
  }, { cool: 0 });
  fmt('B 4H Donchian ' + n + (flt ? ' +1D trend' : ''), tr, c4, cut4);
}
// ---- detail B: roky, max. propad v R, série ztrát
console.log('\nDetail B (Donchian, 1D filtr): po letech ΣR, max. propad v R, nejdelší série ztrát');
for (const n of [20, 40]) {
  const ex = Math.round(n / 2);
  const tr = sim(c4, i => { const a = at4[i], j = d4i[i]; if (!a || j < 50 || d4e[j] == null) return null;
    const hi = Math.max(...c4.slice(i - n, i).map(x => x.high)), lo = Math.min(...c4.slice(i - n, i).map(x => x.low)), up = D4[j] > d4e[j];
    const trail = L => k => { const s = c4.slice(k - ex + 1, k + 1); return L ? Math.min(...s.map(x => x.low)) : Math.max(...s.map(x => x.high)); };
    if (C4[i] > hi && up) return { L: true, sl: C4[i] - 2 * a, tp: 1e12, maxBars: 1e9, trail: trail(true) };
    if (C4[i] < lo && !up) return { L: false, sl: C4[i] + 2 * a, tp: -1, maxBars: 1e9, trail: trail(false) };
    return null; }, {});
  const by = {}; let cum = 0, pk = 0, dd = 0, s = 0, ms = 0, eq = 1, ep = 1, edd = 0;
  tr.forEach(t => { const y = new Date(t.t * 1000).getUTCFullYear(); by[y] = (by[y] || 0) + t.R; cum += t.R; pk = Math.max(pk, cum); dd = Math.max(dd, pk - cum); s = t.R <= 0 ? s + 1 : 0; ms = Math.max(ms, s); eq *= 1 + 0.01 * t.R; ep = Math.max(ep, eq); edd = Math.max(edd, 1 - eq / ep); });
  const big = tr.slice().sort((a, b) => b.R - a.R).slice(0, 5).map(t => t.R.toFixed(1)).join(', ');
  console.log('N=' + n, Object.entries(by).map(([y, r]) => y + ':' + r.toFixed(0)).join(' '), '| maxDD', dd.toFixed(1) + 'R', '| série', ms, '| 1 % riziko: ×' + eq.toFixed(2), 'DD', (edd * 100).toFixed(0) + '%', '| top R:', big, '| bez top5 ΣR', (cum - tr.slice().sort((a, b) => b.R - a.R).slice(0, 5).reduce((a, t) => a + t.R, 0)).toFixed(0));
}
