// Pythia – laboratoř likvidity (6. 12. 2026). Spuštění: node tools/liq-lab.mjs [btc4h.json]
// A) citlivost backtestů hierarchie a Donchianu na skluz (0 / 0,02 / 0,05 / 0,1 % na tržní vstup a stop, gap přes stop = plnění na open)
// B) „sweep likvidity“ (knot za předchozí minimum/maximum a close zpět) – edge na 1D i 4H a jednoduchá obchodní simulace se skluzem
// Vše bez pohledu do budoucnosti: minimum/maximum se bere jen z předchozích svíček, pivoty až po potvrzení (k svíček).
import { readFileSync } from 'node:fs';
import { aggregate, ema, atrf, mtfBacktest, donBacktest, mtfMerge, slipPx, stopPx } from '../js/analysis.js';
import { MTF, DON, STRATS } from '../js/config.js';

async function fetch4h() {
  if (process.argv[2]) return JSON.parse(readFileSync(process.argv[2]));
  const out = []; let start = Date.UTC(2017, 7, 17);
  for (;;) {
    const r = await fetch('https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=4h&limit=1000&startTime=' + start);
    const a = await r.json(); if (!a.length) break;
    a.forEach(x => out.push({ time: x[0] / 1000, open: +x[1], high: +x[2], low: +x[3], close: +x[4], volume: +x[5] }));
    start = a[a.length - 1][0] + 1; if (a.length < 1000) break;
  }
  return out.filter(x => x.time + 14400 <= Date.now() / 1000);
}
const c4 = await fetch4h(), cD = aggregate(c4, 86400);
const f = (v, d = 2) => v == null ? '—' : v.toFixed(d), pc = v => (v * 100).toFixed(0) + '%';
console.log('Data 4H:', c4.length, 'svíček', new Date(c4[0].time * 1000).toISOString().slice(0, 10), '–', new Date(c4[c4.length - 1].time * 1000).toISOString().slice(0, 10));

// ---------- A) skluz ----------
const cut = Date.UTC(2023, 0, 1) / 1000, M = mtfMerge(MTF, STRATS[0].over);
console.log('\n== A) Skluz (na tržní vstup i na stop, gap přes stop = open) ==');
console.log('strategie            skluz  obch/r   win    ØR     ΣR    PF   propad | do 2023 PF / od 2023 PF');
for (const [nm, fn] of [['Hierarchie 4H', o => mtfBacktest(c4, M, o)], ['Donchian 4H', o => donBacktest(c4, DON, o)]]) {
  for (const s of [0, 0.02, 0.05, 0.1]) {
    const A = fn({ slipPct: s }).stats, B = fn({ slipPct: s, to: cut }).stats, C = fn({ slipPct: s, from: cut }).stats;
    console.log(nm.padEnd(20), (s + '%').padStart(6), f(A.perYear, 1).padStart(6), pc(A.win).padStart(5), f(A.avgR).padStart(6), f(A.totalR, 1).padStart(7), f(A.pf).padStart(5), pc(A.mdd).padStart(6),
      '|', f(B.pf), '/', f(C.pf));
  }
}
// rozptyl R (sdR) pro pásmo „norma“ v kartě Bot
for (const [nm, fn] of [['Hierarchie', o => mtfBacktest(c4, M, o)], ['Donchian', o => donBacktest(c4, DON, o)]]) {
  const t = fn({ slipPct: 0.05 }).trades, m = t.reduce((a, x) => a + x.R, 0) / t.length, sd = Math.sqrt(t.reduce((a, x) => a + (x.R - m) ** 2, 0) / (t.length - 1));
  console.log('sdR', nm, f(sd), '· n', t.length);
}

// ---------- B) sweep likvidity ----------
// typ 'n': low < min(low předchozích N svíček) a close > to minimum (Long), zrcadlově Short
// typ 'piv': za posledním potvrzeným pivotem (k = 5), který ještě nebyl prolomen, a close zpět
function sweeps(c, o) {
  const n = c.length, at = atrf(c, 14), ev = [];
  const k = 5, pl = [], ph = [];
  for (let i = o.N + 1; i < n - 1; i++) {
    const a = at[i]; if (!a) continue;
    let lo, hi;
    if (o.type === 'n') {
      lo = Infinity; hi = -Infinity; for (let j = i - o.N; j < i; j++) { lo = Math.min(lo, c[j].low); hi = Math.max(hi, c[j].high); }
    } else {
      const p = i - 1 - k; // pivot na p je potvrzen svíčkou i-1
      if (p >= k) { let isL = true, isH = true; for (let j = p - k; j <= p + k; j++) { if (c[j].low < c[p].low) isL = false; if (c[j].high > c[p].high) isH = false; } if (isL) pl.push(p); if (isH) ph.push(p); }
      // nejbližší neprolomený pivot (od pivotu do i-1 cena pod něj nezavřela / nešla)
      const pick = (arr, L) => { for (let q = arr.length - 1; q >= 0 && i - arr[q] <= o.N; q--) { const lv = L ? c[arr[q]].low : c[arr[q]].high; let ok = true; for (let j = arr[q] + 1; j < i; j++) if (L ? c[j].low < lv : c[j].high > lv) { ok = false; break; } if (ok) return lv; } return null; };
      lo = pick(pl, true); hi = pick(ph, false);
    }
    const x = c[i], wl = lo != null ? lo - x.low : 0, wh = hi != null ? x.high - hi : 0;
    if (lo != null && x.low < lo && x.close > lo && wl >= o.w * a && (!o.body || x.close > x.open)) ev.push({ i, dir: 1, ext: x.low, lvl: lo });
    if (hi != null && x.high > hi && x.close < hi && wh >= o.w * a && (!o.body || x.close < x.open)) ev.push({ i, dir: -1, ext: x.high, lvl: hi });
  }
  return ev;
}
const C = a => a.map(x => x.close);
function edge(c, ev, hz) {
  const cl = C(c), n = cl.length, out = {};
  for (const h of hz) {
    let bs = 0, bk = 0; for (let i = 0; i + h < n; i++) { bs += cl[i + h] / cl[i] - 1; bk++; }
    const base = bs / bk;
    const r = ev.filter(e => e.i + h < n).map(e => (cl[e.i + h] / cl[e.i] - 1) * e.dir);
    const dirBase = ev.filter(e => e.i + h < n).reduce((a, e) => a + base * e.dir, 0) / (r.length || 1);
    const m = r.reduce((a, x) => a + x, 0) / (r.length || 1), sd = Math.sqrt(r.reduce((a, x) => a + (x - m) ** 2, 0) / Math.max(1, r.length - 1));
    out[h] = { n: r.length, win: r.filter(x => x > 0).length / (r.length || 1), avg: m, edge: m - dirBase, t: (m - dirBase) / (sd / Math.sqrt(r.length || 1)) };
  }
  return out;
}
// obchod: vstup open další svíčky (+skluz), SL = extrém knotu ∓ 0,1 ATR (stop + skluz), cíl tpR (limit), max 30 svíček, poplatek 0,04 %/strana
function trade(c, ev, o, filt) {
  const at = atrf(c, 14), fee = 0.0004, tr = []; let busy = -1;
  for (const e of ev) {
    if (e.i <= busy || e.i + 1 >= c.length || (filt && !filt(e))) continue;
    const L = e.dir > 0, en = slipPx(c[e.i + 1].open, L, o.slip), sl = L ? e.ext - 0.1 * at[e.i] : e.ext + 0.1 * at[e.i], d = Math.abs(en - sl);
    if (L ? en <= sl : en >= sl) continue;
    const tp = L ? en + o.tpR * d : en - o.tpR * d; let ex = null, k = e.i + 1;
    for (; k < c.length && k <= e.i + 30; k++) {
      const b = c[k];
      if (L ? b.low <= sl : b.high >= sl) { ex = k === e.i + 1 ? slipPx(sl, !L, o.slip) : stopPx(b, sl, L, o.slip); break; }
      if (L ? b.high >= tp : b.low <= tp) { ex = tp; break; }
    }
    if (ex == null) { k = Math.min(k, c.length - 1); ex = slipPx(c[k].close, !L, o.slip); }
    busy = k; tr.push({ t: c[e.i].time, L, R: ((L ? ex - en : en - ex) - fee * (en + ex)) / d });
  }
  const g = tr.filter(t => t.R > 0).reduce((a, t) => a + t.R, 0), l = -tr.filter(t => t.R <= 0).reduce((a, t) => a + t.R, 0);
  const half = tr.filter(t => t.t < cut), h2 = tr.filter(t => t.t >= cut), pf = a => { const G = a.filter(t => t.R > 0).reduce((s, t) => s + t.R, 0), Lq = -a.filter(t => t.R <= 0).reduce((s, t) => s + t.R, 0); return Lq ? G / Lq : null; };
  return { n: tr.length, win: tr.filter(t => t.R > 0).length / (tr.length || 1), R: tr.reduce((a, t) => a + t.R, 0), pf: l ? g / l : null, pf1: pf(half), pf2: pf(h2) };
}
const dE = ema(C(cD), 50);
const trendAt4 = (c, i) => { const t = c[i].time; let j = cD.findIndex(x => x.time + 86400 > t) - 1; return j >= 50 && dE[j] != null ? (cD[j].close > dE[j] ? 1 : -1) : 0; };
console.log('\n== B) Sweep likvidity – edge (výnos ve směru signálu minus průměrná svíčka; t = t-statistika) ==');
const V = [{ type: 'n', N: 20, w: 0 }, { type: 'n', N: 20, w: 0.3 }, { type: 'n', N: 60, w: 0 }, { type: 'n', N: 60, w: 0.3 }, { type: 'piv', N: 100, w: 0 }, { type: 'piv', N: 100, w: 0.3 }, { type: 'piv', N: 100, w: 0.3, body: true }];
for (const [tfn, c, hz] of [['1D', cD, [1, 3, 7, 30]], ['4H', c4, [1, 6, 18, 42]]]) {
  for (const o of V) {
    const ev = sweeps(c, o);
    for (const d of [1, -1]) {
      const e = ev.filter(x => x.dir === d), E = edge(c, e, hz), tr = trade(c, e, { slip: 0.05, tpR: 2 });
      const trF = tfn === '4H' ? trade(c, e, { slip: 0.05, tpR: 2 }, x => trendAt4(c, x.i) === x.dir) : null;
      console.log(tfn, (o.type + ' N' + o.N + ' w' + o.w + (o.body ? ' tělo' : '')).padEnd(20), d > 0 ? 'Long ' : 'Short', 'n', String(e.length).padStart(4), '|',
        hz.map(h => h + 'sv ' + (E[h].edge * 100).toFixed(2) + '% (t ' + f(E[h].t, 1) + ', ' + pc(E[h].win) + ')').join('  '),
        '| obchod 2R: n', tr.n, 'win', pc(tr.win), 'ΣR', f(tr.R, 1), 'PF', f(tr.pf), '(' + f(tr.pf1) + '/' + f(tr.pf2) + ')',
        trF ? '| s 1D trendem: n ' + trF.n + ' ΣR ' + f(trF.R, 1) + ' PF ' + f(trF.pf) + ' (' + f(trF.pf1) + '/' + f(trF.pf2) + ')' : '');
    }
  }
}

// ---------- C) kontrola 1D výsledku: půlky, jen 1. událost ze shluku (10 svíček), obrácený obchod (post-hoc, jen orientačně) ----------
console.log('\n== C) 1D sweep – robustnost (jen první událost ve shluku 10 svíček) ==');
const decl = ev => { let last = -99; return ev.filter(e => { const ok = e.i - last > 10; if (ok) last = e.i; return ok; }); };
for (const o of [{ type: 'n', N: 20, w: 0 }, { type: 'n', N: 60, w: 0 }, { type: 'n', N: 20, w: 0.3 }]) for (const d of [1, -1]) {
  const all = decl(sweeps(cD, o).filter(x => x.dir === d)), a = all.filter(e => cD[e.i].time < cut), b = all.filter(e => cD[e.i].time >= cut);
  const E = edge(cD, all, [7, 30]), A = edge(cD, a, [7, 30]), B = edge(cD, b, [7, 30]);
  const inv = trade(cD, all.map(e => ({ ...e, dir: -e.dir, ext: e.dir > 0 ? cD[e.i].high : cD[e.i].low })), { slip: 0.05, tpR: 2 });
  console.log(('N' + o.N + ' w' + o.w).padEnd(9), d > 0 ? 'sweep minima' : 'sweep maxima', 'n', all.length, '| 7sv', (E[7].edge * 100).toFixed(2) + '% t', f(E[7].t, 1), '| 30sv', (E[30].edge * 100).toFixed(2) + '% t', f(E[30].t, 1),
    '| do 2023 7sv', (A[7].edge * 100).toFixed(2) + '% (n ' + A[7].n + ')', 'od 2023', (B[7].edge * 100).toFixed(2) + '% (n ' + B[7].n + ')',
    '| obrácený obchod 2R: n', inv.n, 'ΣR', f(inv.R, 1), 'PF', f(inv.pf), '(' + f(inv.pf1) + '/' + f(inv.pf2) + ')');
}
