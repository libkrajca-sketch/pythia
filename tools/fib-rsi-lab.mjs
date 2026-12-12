// Pythia – laboratoř RSI a Fibonacci (12. 12. 2026). Spouští se na GitHub Actions (větev lab-fib, .github/workflows/lab.yml) – prostředí Claude Binance nevidí.
// A) Edge RSI událostí z analyze (návrat z extrému, divergence) na 1D / 4H / 1W, celá historie + půlky do / od 2023, t-statistika.
// B) Drží fib návraty líp než jiné poměry? První dotyk úrovně návratu posledního pohybu (fibLeg, PAR[tf].fib.bars) → odraz o 1 ATR dřív než průraz o 1 ATR.
//    Kontrolní „ne-fib“ poměry 0,3 / 0,45 / 0,55 / 0,7 / 0,85. Na 1D navíc rozdělení podle shody s úrovní R/S z analyze (+fib).
// C) Reagují fib extenze (1,272 / 1,618) jako cíl líp než jiné? Pohyb zmrazený při návratu na 0,382; první dotyk extenze → otočka o 1 ATR dřív než pokračování o 1 ATR.
// D) Hierarchie: vstup limitem u EMA20 (dnes) vs. limit na fib návratu 4H pohybu vs. EMA20 jen ve fib zóně. Náklady + funding + zpoždění 1 h (jako cost-lab varianta D).
// Spuštění: node tools/fib-rsi-lab.mjs [fund.json]
import { readFileSync, existsSync } from 'node:fs';
import { analyze, aggregate, atrf, fibLeg, mtfBacktest, mtfMerge } from '../js/analysis.js';
import { PAR, DUR, MTF, STRATS } from '../js/config.js';

async function klines(tf, sec) {
  const out = []; let start = Date.UTC(2017, 7, 17);
  for (;;) {
    const r = await fetch('https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=' + tf + '&limit=1000&startTime=' + start);
    const a = await r.json(); if (!a.length) break;
    a.forEach(x => out.push({ time: x[0] / 1000, open: +x[1], high: +x[2], low: +x[3], close: +x[4], volume: +x[5] }));
    start = a[a.length - 1][0] + 1; if (a.length < 1000) break;
  }
  return out.filter(x => x.time + sec <= Date.now() / 1000);
}
const c4 = await klines('4h', 14400), c1h = await klines('1h', 3600), cD = aggregate(c4, 86400), cW = aggregate(c4, 604800);
const fp = process.argv[2], fund = fp && existsSync(fp) ? JSON.parse(readFileSync(fp)) : null;
const day = t => new Date(t * 1000).toISOString().slice(0, 10), cut = Date.UTC(2023, 0, 1) / 1000;
const f = (v, d = 2) => v == null || !isFinite(v) ? '—' : v.toFixed(d), pc = v => v == null || !isFinite(v) ? '—' : (v * 100).toFixed(1) + '%';
const mean = a => a.reduce((x, y) => x + y, 0) / (a.length || 1), sd = a => { const m = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / Math.max(1, a.length - 1)); };
const tst = a => a.length > 2 ? mean(a) / (sd(a) / Math.sqrt(a.length)) : null;
console.log('4H', c4.length, day(c4[0].time), '–', day(c4.at(-1).time), '· 1D', cD.length, '· 1W', cW.length, '· 1H', c1h.length, '· funding', fund ? fund.length : 0);
const TF = { '1d': cD, '4h': c4, '1w': cW };

// ---------------- A) RSI edge ----------------
console.log('\n=== A) RSI události – výnos ve směru signálu minus náhodná svíčka (edge), t = t-statistika edge ===');
for (const tf of ['1d', '4h', '1w']) {
  const c = TF[tf], C = c.map(x => x.close), n = C.length, A = analyze(c, { par: PAR[tf], dur: DUR[tf], ext: [] });
  const base = h => { const r = []; for (let i = 0; i + h < n; i++) r.push(C[i + h] / C[i] - 1); return mean(r); };
  const grp = {}; A.ev.filter(e => e.kind === 'rsi').forEach(e => (grp[e.group] = grp[e.group] || []).push(e));
  console.log('\n-- ' + tf.toUpperCase() + ' (' + n + ' svíček) --');
  console.log('signál                    n   úsp7   Ø7      edge7   t7    | edge30  t30   | edge7 do 2023 (n) / od 2023 (n)');
  for (const [g, es] of Object.entries(grp)) {
    const row = h => { const b = base(h), ex = es.filter(e => e.i + h < n).map(e => (C[e.i + h] / C[e.i] - 1 - b) * e.dir), raw = es.filter(e => e.i + h < n).map(e => (C[e.i + h] / C[e.i] - 1) * e.dir); return { ex, raw }; };
    const r7 = row(7), r30 = row(30), b7 = base(7);
    const half = w => es.filter(e => e.i + 7 < n && (w ? e.t < cut : e.t >= cut)).map(e => (C[e.i + 7] / C[e.i] - 1 - b7) * e.dir);
    const h1 = half(true), h2 = half(false);
    console.log(g.padEnd(24), String(es.length).padStart(3), pc(r7.raw.filter(x => x > 0).length / r7.raw.length).padStart(6), pc(mean(r7.raw)).padStart(7), pc(mean(r7.ex)).padStart(7), f(tst(r7.ex), 1).padStart(5),
      '|', pc(mean(r30.ex)).padStart(7), f(tst(r30.ex), 1).padStart(5), '|', pc(mean(h1)), '(' + h1.length + ') /', pc(mean(h2)), '(' + h2.length + ')');
  }
}

// ---------------- B) + C) Fibonacci ----------------
// Bariérový test: od dotyku úrovně lv (svíčka j), směr dir = +1 čekáme odraz nahoru (dotyk shora), −1 odraz dolů. Výhra = cena se od úrovně vzdálí o a ve směru dir
// dřív, než projde o a proti (ve stejné svíčce = prohra; na svíčce dotyku se počítá jen průraz). Max hz svíček, jinak „nic“ (nezapočítá se).
function barrier(c, j, lv, dir, a, hz) {
  if (dir > 0 ? c[j].low <= lv - a : c[j].high >= lv + a) return 0;
  for (let k = j + 1; k < Math.min(c.length, j + 1 + hz); k++) {
    const x = c[k], bad = dir > 0 ? x.low <= lv - a : x.high >= lv + a, good = dir > 0 ? x.high >= lv + a : x.low <= lv - a;
    if (bad) return 0; if (good) return 1;
  }
  return null;
}
function fibLab(tf, withLevels) {
  const c = TF[tf], atr = atrf(c, 14), P = PAR[tf].fib, RET = [0.382, 0.5, 0.618, 0.786], CTRL = [0.3, 0.45, 0.55, 0.7, 0.85], EXT = [1.272, 1.618], ECTRL = [1.2, 1.4, 1.5, 1.7, 2];
  const all = { ...P, ret: [...RET, ...CTRL], ext: [] }, seen = new Set(), res = {}, frozen = new Map(), eseen = new Set(), eres = {};
  const put = (m, k, v, sr) => { if (v == null) return; const x = m[k] || (m[k] = { n: 0, w: 0, srn: 0, srw: 0, non: 0, now: 0 }); x.n++; x.w += v; if (sr != null) { if (sr) { x.srn++; x.srw += v; } else { x.non++; x.now += v; } } };
  const lvCache = new Map();
  const srAt = j => { if (!withLevels) return null; if (!lvCache.has(j)) { const s = c.slice(Math.max(0, j - 400), j); lvCache.set(j, analyze(s.concat([s[s.length - 1]]), { par: { ...PAR[tf], rsi: null, fib: null }, dur: DUR[tf], ext: [] }).levels.map(l => l.p)); } return lvCache.get(j); };
  for (let j = 300; j < c.length - 1; j++) {
    const a = atr[j - 1]; if (a == null) continue;
    const F = fibLeg(c, j - 1, P.bars, a, all); if (!F) continue;
    const key = F.i0 + ':' + F.i1, rg = F.hi - F.lo, prev = c[j - 1].close;
    // B) návraty: dotyk úrovně proti směru pohybu (růst → shora, odraz nahoru)
    for (const l of F.lv) {
      const k2 = key + ':' + l.r; if (seen.has(k2)) continue;
      const touch = F.up ? prev > l.p && c[j].low <= l.p : prev < l.p && c[j].high >= l.p;
      if (!touch) continue;
      seen.add(k2);
      const v = barrier(c, j, l.p, F.up ? 1 : -1, a, 30), lvls = srAt(j), sr = lvls ? lvls.some(p => Math.abs(p - l.p) / l.p < PAR[tf].cl * P.tag) : null;
      put(res, l.r, v, sr);
      if (l.r === 0.382 && !frozen.has(key)) frozen.set(key, { up: F.up, hi: F.hi, lo: F.lo, j });
    }
    // C) extenze zmrazených pohybů: dotyk ve směru pohybu → čekáme otočku
    for (const [k, Z] of frozen) {
      const zr = Z.hi - Z.lo, start = Z.up ? Z.lo : Z.hi;
      if (j - Z.j > 120 || (Z.up ? c[j].low < start : c[j].high > start)) { frozen.delete(k); continue; }
      for (const r of [...EXT, ...ECTRL]) {
        const k2 = k + ':' + r; if (eseen.has(k2)) continue;
        const lv = Z.up ? Z.lo + r * zr : Z.hi - r * zr, touch = Z.up ? prev < lv && c[j].high >= lv : prev > lv && c[j].low <= lv;
        if (!touch) continue;
        eseen.add(k2); put(eres, r, barrier(c, j, lv, Z.up ? -1 : 1, a, 30), null);
      }
    }
  }
  const show = (m, fibs, ctrl, lbl) => {
    console.log(lbl);
    console.log('poměr    druh      n    výhra' + (withLevels && m === res ? '   | se shodou R/S (n)  | bez shody (n)' : ''));
    const rows = Object.keys(m).map(Number).sort((x, y) => x - y);
    rows.forEach(r => { const x = m[r]; console.log(String(r).padEnd(8), (fibs.includes(r) ? 'FIB' : 'kontrola').padEnd(8), String(x.n).padStart(5), pc(x.w / x.n).padStart(7),
      withLevels && m === res ? '  | ' + pc(x.srw / x.srn) + ' (' + x.srn + ')  | ' + pc(x.now / x.non) + ' (' + x.non + ')' : ''); });
    const agg = list => { const xs = list.map(r => m[r]).filter(Boolean), n = xs.reduce((s, x) => s + x.n, 0), w = xs.reduce((s, x) => s + x.w, 0); return { n, w: w / n }; };
    const A1 = agg(fibs), B1 = agg(ctrl), p = (A1.w * A1.n + B1.w * B1.n) / (A1.n + B1.n), z = (A1.w - B1.w) / Math.sqrt(p * (1 - p) * (1 / A1.n + 1 / B1.n));
    console.log('→ FIB dohromady ' + pc(A1.w) + ' (n ' + A1.n + ') vs. kontrola ' + pc(B1.w) + ' (n ' + B1.n + '), rozdíl ' + f((A1.w - B1.w) * 100, 1) + ' p. b., z ' + f(z, 2));
    if (withLevels && m === res) {
      const s = (list, key) => { const xs = list.map(r => m[r]).filter(Boolean), n = xs.reduce((q, x) => q + x[key + 'n'], 0), w = xs.reduce((q, x) => q + x[key + 'w'], 0); return pc(w / n) + ' (n ' + n + ')'; };
      console.log('→ shoda s R/S: FIB ' + s(fibs, 'sr') + ' · kontrola ' + s(ctrl, 'sr') + ' | bez shody: FIB ' + s(fibs, 'no') + ' · kontrola ' + s(ctrl, 'no'));
    }
  };
  show(res, RET, CTRL, '\n-- ' + tf.toUpperCase() + ' B) návraty: odraz o 1 ATR dřív než průraz o 1 ATR (náhoda ~50 %) --');
  show(eres, EXT, ECTRL, '-- ' + tf.toUpperCase() + ' C) extenze jako cíl: otočka o 1 ATR dřív než pokračování o 1 ATR --');
}
console.log('\n=== B/C) Fibonacci – drží fib poměry líp než jiné poměry? ===');
fibLab('1d', true);
fibLab('4h', false);

// ---------------- D) Hierarchie: fib vstup ----------------
console.log('\n=== D) Hierarchie 1W → 1D → 4H – vstup limitem (náklady maker/taker + funding + zpoždění 1 h) ===');
console.log('varianta                              obch/r   win     ØR      ΣR     PF  propad | do 2023 n / ØR / PF | od 2023 n / ØR / PF');
const base = mtfMerge(MTF, STRATS[0].over), dl = { bars: c1h, sec: 3600 };
const V = [
  ['limit u EMA20 (dnes)', {}],
  ['fib 0,382 (pohyb 60 sv.)', { h4: { entry: 'fib', fib: { r: 0.382 } } }],
  ['fib 0,5 (60 sv.)', { h4: { entry: 'fib', fib: { r: 0.5 } } }],
  ['fib 0,618 (60 sv.)', { h4: { entry: 'fib', fib: { r: 0.618 } } }],
  ['fib 0,5 (30 sv.)', { h4: { entry: 'fib', fib: { r: 0.5, bars: 30 } } }],
  ['EMA20 jen ve fib zóně 0,382–0,618', { h4: { entry: 'emafib' } }],
  ['EMA20 jen ve fib zóně (30 sv.)', { h4: { entry: 'emafib', fib: { bars: 30 } } }]
];
for (const [nm, ov] of V) {
  const M = mtfMerge(base, ov), o = { fund, delay: dl };
  const X = mtfBacktest(c4, M, o).stats, B = mtfBacktest(c4, M, { ...o, to: cut }).stats, C = mtfBacktest(c4, M, { ...o, from: cut }).stats;
  console.log(nm.padEnd(36), f(X.perYear, 1).padStart(6), pc(X.win).padStart(6), f(X.avgR, 3).padStart(7), f(X.totalR, 1).padStart(7), f(X.pf).padStart(6), pc(X.mdd).padStart(7),
    '|', B.n, '/', f(B.avgR, 3), '/', f(B.pf), '|', C.n, '/', f(C.avgR, 3), '/', f(C.pf));
}
