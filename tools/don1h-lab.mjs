// Pythia – laboratoř 8. 12. 2026: Donchian průraz na 1H vs. 4H. Spuštění: node tools/don1h-lab.mjs
// Stejná pravidla jako DON (close nad max. / pod min. N svíček, 1D close vs. EMA50, SL 2 ATR, trailing za kanál N/2), poplatek 0,04 %/strana,
// skluz 0,05 % (a 0,1 %) na tržní vstup a stop, gap přes stop = open. Zpoždění = vstup o d svíček později (bot běží ~1× za hodinu).
// 1D filtr jen z dní uzavřených před koncem signální svíčky. Výnos bez složeného úročení: eq = 1 + Σ R × riziko.
import { aggregate, ema, atrf, slipPx, stopPx } from '../js/analysis.js';

async function fetchTF(tf) {
  const out = []; let start = Date.UTC(2017, 7, 17);
  for (;;) {
    const r = await fetch('https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=' + tf + '&limit=1000&startTime=' + start);
    const a = await r.json(); if (!a.length) break;
    a.forEach(x => out.push({ time: x[0] / 1000, open: +x[1], high: +x[2], low: +x[3], close: +x[4], volume: +x[5] }));
    start = a[a.length - 1][0] + 1; if (a.length < 1000) break;
  }
  const dur = tf === '1h' ? 3600 : 14400;
  return out.filter(x => x.time + dur <= Date.now() / 1000);
}
const fee = 0.0004, cut = Date.UTC(2023, 0, 1) / 1000;

function prep(c, dur) {
  const cD = aggregate(c, 86400), de = ema(cD.map(x => x.close), 50), atr = atrf(c, 14), di = [];
  let j = -1; for (const x of c) { while (j + 1 < cD.length && cD[j + 1].time + 86400 <= x.time + dur) j++; di.push(j); }
  return { c, dur, de, atr, di, cD };
}
function sim(X, n, o = {}) {
  const { c, de, atr, di } = X, exitN = o.exitN || Math.round(n / 2), slip = o.slip ?? 0.05, d = o.delay || 0, slAtr = o.slAtr || 2, tr = [];
  let pos = null;
  const close = (px, k, why) => { const p = pos, R = ((p.L ? px - p.e : p.e - px) - fee * (p.e + px)) / Math.abs(p.e - p.sl0); tr.push({ in: p.in, out: c[k].time, R, L: p.L, why }); pos = null; };
  for (let i = Math.max(n + 2, 300); i < c.length - 1 - d; i++) {
    const b = c[i];
    if (pos) {
      if (pos.L ? b.low <= pos.sl : b.high >= pos.sl) { close(stopPx(b, pos.sl, pos.L, slip), i, pos.sl === pos.sl0 ? 'SL' : 'trail'); continue; }
      const s = c.slice(i - exitN + 1, i + 1), tl = pos.L ? Math.min(...s.map(x => x.low)) : Math.max(...s.map(x => x.high));
      if (pos.L ? tl > pos.sl : tl < pos.sl) pos.sl = tl;
      continue;
    }
    const k = di[i]; if (k < 0 || de[k] == null || atr[i] == null) continue;
    const dir = X.cD[k].close > de[k] ? 1 : -1;
    let hi = -Infinity, lo = Infinity; for (let q = i - n; q < i; q++) { if (c[q].high > hi) hi = c[q].high; if (c[q].low < lo) lo = c[q].low; }
    const L = b.close > hi && dir > 0, S = b.close < lo && dir < 0; if (!L && !S) continue;
    const sl = L ? b.close - slAtr * atr[i] : b.close + slAtr * atr[i];
    // zpoždění: mezi signálem a vstupem cena nesmí projít stopem
    let bad = false; for (let q = i + 1; q < i + 1 + d; q++) if (L ? c[q].low <= sl : c[q].high >= sl) bad = true; if (bad) continue;
    const ei = i + 1 + d, e = slipPx(c[ei].open, L, slip); if (L ? e <= sl : e >= sl) continue;
    pos = { in: c[ei].time, L, e, sl, sl0: sl }; i = ei;
    const b2 = c[i]; if (L ? b2.low <= sl : b2.high >= sl) close(stopPx(b2, sl, L, slip), i, 'SL');
  }
  return tr;
}
function report(name, trades, t0, t1, riskPct = 1) {
  const tr = trades.slice().sort((a, b) => a.out - b.out), yrs = (t1 - t0) / 31557600, part = (a, b) => tr.filter(t => t.in >= a && t.in < b);
  const pf = x => { const g = x.filter(t => t.R > 0).reduce((s, t) => s + t.R * (t.w || 1), 0), l = -x.filter(t => t.R <= 0).reduce((s, t) => s + t.R * (t.w || 1), 0); return l ? g / l : null; };
  let eq = 1, pk = 1, mdd = 0, streak = 0, maxS = 0; const years = {};
  for (const t of tr) { const dd = t.R * (t.w || 1) * riskPct / 100; eq += dd; pk = Math.max(pk, eq); mdd = Math.max(mdd, (pk - eq) / pk); const y = new Date(t.out * 1000).getUTCFullYear(); years[y] = (years[y] || 0) + dd; streak = t.R <= 0 ? streak + 1 : 0; maxS = Math.max(maxS, streak); }
  const ann = (eq - 1) / yrs, A = part(0, 9e9), B = part(0, cut), C = part(cut, 9e9), f = v => v == null ? '  —  ' : v.toFixed(2);
  const avgR = A.length ? A.reduce((s, t) => s + t.R, 0) / A.length : 0, win = A.length ? A.filter(t => t.R > 0).length / A.length : 0;
  console.log(name.padEnd(36), (A.length / yrs).toFixed(1).padStart(6), (ann * 100).toFixed(1).padStart(6) + '%', (mdd * 100).toFixed(1).padStart(5) + '%', f(pf(A)).padStart(5), '|', f(pf(B)), '/', f(pf(C)),
    ' Ø R', avgR.toFixed(2), ' úsp.', (win * 100).toFixed(0) + '%', ' série', maxS, ' záporných let', Object.values(years).filter(v => v < 0).length + '/' + Object.keys(years).length);
}
const head = t => { console.log('\n=== ' + t + ' ==='); console.log('varianta'.padEnd(36), 'ob/rok', 'výnos/r', 'propad', '   PF', '| PF do 2023 / od 2023'); };

const c4 = await fetchTF('4h'), c1 = await fetchTF('1h');
console.log('Data 4H:', c4.length, '· 1H:', c1.length, 'svíček', new Date(c1[0].time * 1000).toISOString().slice(0, 10), '–', new Date(c1[c1.length - 1].time * 1000).toISOString().slice(0, 10));
const X4 = prep(c4, 14400), X1 = prep(c1, 3600);
// společné období (od 300. svíčky 1H)
const t0 = c1[300].time, t1 = c1[c1.length - 1].time, from = a => a.filter(t => t.in >= t0);

head('Kontrola: 4H (stejné období)');
report('4H N 20 (= papír Don)', from(sim(X4, 20)), t0, t1);
report('4H N 20, zpoždění 1 svíčka 4H', from(sim(X4, 20, { delay: 1 })), t0, t1);

head('1H Donchian – délka kanálu (skluz 0,05 %)');
for (const n of [20, 40, 80, 120, 240]) report('1H N ' + n, sim(X1, n), t0, t1);

head('1H – realita bota (vstup o 1 h později = GitHub ~1× za hodinu)');
for (const n of [20, 40, 80, 120, 240]) report('1H N ' + n + ', zpoždění 1 h', sim(X1, n, { delay: 1 }), t0, t1);

head('1H – vyšší skluz 0,1 % (menší stopy = skluz bolí víc)');
for (const n of [40, 80, 120]) report('1H N ' + n + ', skluz 0,1 %', sim(X1, n, { slip: 0.1 }), t0, t1);

head('1H – širší stop 3 ATR');
for (const n of [40, 80, 120]) report('1H N ' + n + ', SL 3 ATR', sim(X1, n, { slAtr: 3 }), t0, t1);

head('1H soubor 80/160/240 (≈ 4H 20/40/60), každý 1/3 rizika');
const e1 = [...sim(X1, 80), ...sim(X1, 160), ...sim(X1, 240)], e4 = from([...sim(X4, 20), ...sim(X4, 40), ...sim(X4, 60)]);
report('1H soubor 80/160/240', e1, t0, t1, 1 / 3);
report('4H soubor 20/40/60 (pro srovnání)', e4, t0, t1, 1 / 3);

head('Portfolio: 4H N 20 + 1H N 80 (přínos k dnešku?)');
report('4H N 20 samotný', from(sim(X4, 20)), t0, t1);
report('4H N 20 + 1H N 80 (každý 1 %)', [...from(sim(X4, 20)), ...sim(X1, 80)], t0, t1);
// korelace měsíčních výsledků 4H N 20 vs. 1H N 80
{ const m = tr => { const o = {}; tr.forEach(t => { const k = new Date(t.out * 1000).toISOString().slice(0, 7); o[k] = (o[k] || 0) + t.R; }); return o; };
  const a = m(from(sim(X4, 20))), b = m(sim(X1, 80)), ks = [...new Set([...Object.keys(a), ...Object.keys(b)])], x = ks.map(k => a[k] || 0), y = ks.map(k => b[k] || 0);
  const mx = x.reduce((s, v) => s + v, 0) / x.length, my = y.reduce((s, v) => s + v, 0) / y.length;
  const cv = x.reduce((s, v, i) => s + (v - mx) * (y[i] - my), 0), sx = Math.sqrt(x.reduce((s, v) => s + (v - mx) ** 2, 0)), sy = Math.sqrt(y.reduce((s, v) => s + (v - my) ** 2, 0));
  console.log('Korelace měsíčních R (4H N 20 vs. 1H N 80):', (cv / sx / sy).toFixed(2)); }
