// Pythia – laboratoř 8. 12. 2026. Spuštění: node tools/ens-lab.mjs [btc4h.json]
// A) Donchian jako soubor: N = 20 / 40 / 60 (exitN = N/2), každý vlastní pozice s 1/3 rizika → porovnání s jedním N při stejném celkovém riziku 1 %.
// B) Velikost pozice podle volatility: riziko × k, k = medián(vol30 za 365 dní) / vol30 (omezeno 0,5–1,5); vol30 = směrodatná odchylka denních výnosů za 30 dní.
//    Pro kontrolu i opačná varianta (víc rizika při vysoké volatilitě). Aplikováno na obchody Donchianu i hierarchie (váha R podle k v čase vstupu).
// Vše se skluzem 0,05 % (DON.bt / MTF.bt), bez pohledu do budoucnosti (k z dní uzavřených před vstupem). Kapitál bez složeného úročení: eq = 1 + Σ R × riziko.
import { readFileSync } from 'node:fs';
import { aggregate, donBacktest, mtfBacktest, mtfMerge } from '../js/analysis.js';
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
console.log('Data 4H:', c4.length, 'svíček', new Date(c4[0].time * 1000).toISOString().slice(0, 10), '–', new Date(c4[c4.length - 1].time * 1000).toISOString().slice(0, 10));
const cut = Date.UTC(2023, 0, 1) / 1000, t0 = c4[300].time, t1 = c4[c4.length - 1].time, yrs = (t1 - t0) / 31557600;

// ---- volatilita: vol30 a její medián za 365 dní, na uzavřených dnech
const ret = cD.map((x, i) => i ? Math.log(x.close / cD[i - 1].close) : 0);
const vol = cD.map((_, i) => { if (i < 31) return null; const a = ret.slice(i - 29, i + 1), m = a.reduce((s, v) => s + v, 0) / 30; return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / 29); });
const med = vol.map((v, i) => { if (v == null || i < 395) return null; const a = vol.slice(i - 364, i + 1).filter(x => x != null).sort((x, y) => x - y); return a[a.length >> 1]; });
const dayIdx = t => { let lo = 0, hi = cD.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (cD[m].time + 86400 <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
const kAt = (t, inv) => { const i = dayIdx(t); if (i < 0 || vol[i] == null || med[i] == null) return 1; const k = inv ? vol[i] / med[i] : med[i] / vol[i]; return Math.max(0.5, Math.min(1.5, k)); };

// ---- vyhodnocení: trades = [{ in, out, R, w }] (w = násobek rizika, riskPct = riziko při w 1)
function report(name, trades, riskPct) {
  const tr = trades.slice().sort((a, b) => a.out - b.out), part = (a, b) => tr.filter(t => t.in >= a && t.in < b);
  const pf = x => { const g = x.filter(t => t.R > 0).reduce((s, t) => s + t.R * t.w, 0), l = -x.filter(t => t.R <= 0).reduce((s, t) => s + t.R * t.w, 0); return l ? g / l : null; };
  let eq = 1, pk = 1, mdd = 0; const years = {};
  for (const t of tr) { const d = t.R * t.w * riskPct / 100; eq += d; pk = Math.max(pk, eq); mdd = Math.max(mdd, (pk - eq) / pk); const y = new Date(t.out * 1000).getUTCFullYear(); years[y] = (years[y] || 0) + d; }
  const ann = (eq - 1) / yrs, worst = Math.min(...Object.values(years)), pos = Object.values(years).filter(v => v > 0).length;
  const A = part(0, 9e9), B = part(0, cut), C = part(cut, 9e9), f = v => v == null ? '  —  ' : v.toFixed(2);
  console.log(name.padEnd(40), (A.length / yrs).toFixed(1).padStart(5), (ann * 100).toFixed(1).padStart(6) + '%', (mdd * 100).toFixed(1).padStart(5) + '%', (ann / (mdd || 1)).toFixed(2).padStart(5),
    f(pf(A)).padStart(5), '|', f(pf(B)), '/', f(pf(C)), ' nejhorší rok', (worst * 100).toFixed(1) + '%', ' kladných let', pos + '/' + Object.keys(years).length);
  return { ann, mdd, mar: ann / (mdd || 1), pfB: pf(B), pfC: pf(C) };
}
const head = t => { console.log('\n=== ' + t + ' ==='); console.log('strategie'.padEnd(40), 'ob/r', ' výnos/r', ' propad', '  MAR', '   PF', '| PF do 2023 / od 2023'); };
const don = n => donBacktest(c4, { ...DON, n, exitN: Math.round(n / 2) }).trades.map(t => ({ in: t.in, out: t.out, R: t.R, w: 1 }));

// ---------- A) Donchian soubor ----------
head('A) Donchian 4H – jeden kanál vs. soubor (celkové riziko 1 %)');
const d20 = don(20), d40 = don(40), d60 = don(60);
report('N 20 (dnes v papíru), riziko 1 %', d20, 1);
report('N 40, riziko 1 %', d40, 1);
report('N 60, riziko 1 %', d60, 1);
const ens = [...d20, ...d40, ...d60];
report('Soubor 20+40+60, každý 1/3 %', ens, 1 / 3);
report('Soubor 20+40+60, každý 1/2 % (víc rizika)', ens, 0.5);
// souběh: kolik času jsou otevřené 2–3 pozice najednou (riziko se sčítá)
{ const ev = []; ens.forEach(t => { ev.push([t.in, 1]); ev.push([t.out, -1]); }); ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let k = 0, last = ev[0][0]; const tm = [0, 0, 0, 0]; for (const [t, d] of ev) { tm[k] += t - last; last = t; k += d; }
  const all = tm.reduce((s, v) => s + v, 0); console.log('Souběh pozic souboru (podíl času): 0 =', (tm[0] / all * 100).toFixed(0) + '%, 1 =', (tm[1] / all * 100).toFixed(0) + '%, 2 =', (tm[2] / all * 100).toFixed(0) + '%, 3 =', (tm[3] / all * 100).toFixed(0) + '%'); }

// ---------- B) velikost podle volatility ----------
const w = (tr, inv) => tr.map(t => ({ ...t, w: kAt(t.in, inv) }));
head('B) Velikost pozice podle volatility – Donchian N 20');
report('N 20 pevné riziko 1 %', d20, 1);
report('N 20 vol. target (míň při vysoké vol.)', w(d20, false), 1);
report('N 20 opačně (víc při vysoké vol.)', w(d20, true), 1);
head('B) Velikost podle volatility – soubor 20+40+60 (1/3 %)');
report('soubor pevně', ens, 1 / 3);
report('soubor vol. target', w(ens, false), 1 / 3);
report('soubor opačně', w(ens, true), 1 / 3);
head('B) Velikost podle volatility – hierarchie 1W → 1D → 4H');
const M = mtfMerge(MTF, STRATS[0].over), hi = mtfBacktest(c4, M).trades.map(t => ({ in: t.in, out: t.out, R: t.R * t.risk, w: 1 }));
report('hierarchie pevně 1 %', hi, 1);
report('hierarchie vol. target', w(hi, false), 1);
report('hierarchie opačně', w(hi, true), 1);
const kk = [...d20].map(t => kAt(t.in, false)); console.log('\nk (vol. target) u obchodů N 20: min', Math.min(...kk).toFixed(2), 'Ø', (kk.reduce((s, v) => s + v, 0) / kk.length).toFixed(2), 'max', Math.max(...kk).toFixed(2));

// ---------- C) portfolio: hierarchie + Donchian ----------
head('C) Portfolio – hierarchie 1 % + Donchian (stejný kapitál)');
report('hierarchie + N 20', [...hi, ...d20], 1);
report('hierarchie + soubor (každý 1/3 %)', [...hi, ...ens.map(t => ({ ...t, w: 1 / 3 }))], 1);

// ---------- D) kontrola implementace ensBacktest (analysis.js) + čísla pro STRATS.expect ----------
{
  const { ensBacktest } = await import('../js/analysis.js');
  const S = STRATS.find(x => x.over && x.over.ens), P = mtfMerge(DON, S.over), B = ensBacktest(c4, P), st = B.stats, R = B.trades.map(t => t.R);
  const m = R.reduce((a, v) => a + v, 0) / R.length, sd = Math.sqrt(R.reduce((a, v) => a + (v - m) ** 2, 0) / (R.length - 1));
  const g = R.filter(v => v > 0).reduce((a, v) => a + v, 0), l = -R.filter(v => v <= 0).reduce((a, v) => a + v, 0);
  const a = ensBacktest(c4, P, { to: cut }).stats, b = ensBacktest(c4, P, { from: cut }).stats;
  console.log('\n=== D) ensBacktest (' + S.id + ') ===');
  console.log('obchodů', st.n, '·', st.perYear.toFixed(1), '/rok · úspěšnost', (st.win * 100).toFixed(1) + '% · Ø R', m.toFixed(3), '· sdR', sd.toFixed(2), '· PF (R)', (g / l).toFixed(2),
    '· výnos/rok', (st.ret / ((B.to - B.from) / 31557600) * 100).toFixed(1) + '% · propad', (st.mdd * 100).toFixed(1) + '% · do 2023 PF', (a.pf || 0).toFixed(2), '· od 2023 PF', (b.pf || 0).toFixed(2));
}
