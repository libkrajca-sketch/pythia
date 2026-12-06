// Pythia – walk-forward test hierarchie 1W → 1D → 4H. Pro každý rok vybere variantu podle výsledku předchozích TRAIN let
// a započítá jen její obchody v daném (neviděném) roce. Ukáže, jestli výběr varianty funguje i dopředu, nebo jen zpětně.
// Spuštění: node tools/mtf-walkforward.mjs            (stáhne 4H z Binance)
//           node tools/mtf-walkforward.mjs data.json  (pole svíček {time, open, high, low, close, volume})
import { readFileSync } from 'node:fs';
import { MTF } from '../js/config.js';
import { mtfBacktest } from '../js/analysis.js';

const TRAIN = 2, FIRST = 2020;
const HOSTS = ['https://api.binance.com', 'https://data-api.binance.vision'];
async function load() {
  if (process.argv[2]) return JSON.parse(readFileSync(process.argv[2], 'utf8'));
  for (const h of HOSTS) {
    try {
      let out = [], end = null;
      for (;;) {
        const r = await fetch(h + '/api/v3/klines?symbol=BTCUSDT&interval=4h&limit=1000' + (end ? '&endTime=' + end : ''));
        if (!r.ok) throw new Error(r.status);
        const k = (await r.json()).map(x => ({ time: x[0] / 1000, open: +x[1], high: +x[2], low: +x[3], close: +x[4], volume: +x[5] }));
        if (!k.length) break; out = k.concat(out.filter(x => x.time > k[k.length - 1].time));
        if (k.length < 1000) break; end = k[0].time * 1000 - 1;
      }
      return out;
    } catch (e) { console.log('Binance', h, e.message); }
  }
  throw new Error('Binance nedostupné');
}

const clone = o => ({ ...JSON.parse(JSON.stringify(o)), lvl: { ...o.lvl } });
// Varianty = strukturální volby (ne jemné ladění čísel)
const VARIANTS = {};
for (const entry of ['confirm', 'limit']) for (const lvl of [false, true]) for (const sides of ['both', 'long']) {
  const m = clone(MTF); m.h4.entry = entry; m.lvl.on = lvl; m.sides = sides;
  VARIANTS[(entry === 'limit' ? 'limit' : 'potvrzení') + (lvl ? ' + úrovně' : '') + (sides === 'long' ? ' + jen Long' : '')] = m;
}

const c4 = await load();
const yr = t => new Date(t * 1000).getUTCFullYear(), Y = t => Date.UTC(t, 0, 1) / 1000;
const f = (x, d = 1) => x == null ? '—' : x.toFixed(d);
// celé běhy jednou (rychlejší): obchody každé varianty, pak se krájí po letech
const runs = {};
for (const [k, m] of Object.entries(VARIANTS)) runs[k] = mtfBacktest(c4, m).trades;
const sumR = (tr, a, b) => tr.filter(t => t.in >= a && t.in < b).reduce((x, t) => x + t.R, 0);
const pf = tr => { const g = tr.filter(t => t.R > 0).reduce((x, t) => x + t.R, 0), l = -tr.filter(t => t.R <= 0).reduce((x, t) => x + t.R, 0); return l ? g / l : null; };

console.log('\nCelá historie (zpětně, každá varianta):');
for (const [k, tr] of Object.entries(runs)) console.log('  ' + k.padEnd(28), String(tr.length).padStart(4), 'obch.', f(sumR(tr, 0, 9e9)).padStart(6), 'R  PF', f(pf(tr), 2));

const last = yr(c4[c4.length - 1].time), wf = [], picks = [];
for (let y = FIRST; y <= last; y++) {
  const best = Object.entries(runs).map(([k, tr]) => [k, sumR(tr, Y(y - TRAIN), Y(y))]).sort((a, b) => b[1] - a[1])[0][0];
  const tr = runs[best].filter(t => t.in >= Y(y) && t.in < Y(y + 1));
  wf.push(...tr); picks.push([y, best, sumR(tr, 0, 9e9), sumR(runs[Object.keys(VARIANTS)[0]], Y(y), Y(y + 1))]);
}
console.log('\nWalk-forward (výběr podle předchozích ' + TRAIN + ' let, výsledek v dalším roce):');
picks.forEach(([y, k, r, base]) => console.log('  ' + y, k.padEnd(28), f(r).padStart(6), 'R   (výchozí ' + f(base) + ' R)'));
const base = runs[Object.keys(VARIANTS)[0]].filter(t => t.in >= Y(FIRST));
console.log('\nSoučet ' + FIRST + '–' + last + ': walk-forward ' + f(sumR(wf, 0, 9e9)) + ' R (PF ' + f(pf(wf), 2) + ', ' + wf.length + ' obch.) vs. výchozí varianta ' + f(sumR(base, 0, 9e9)) + ' R (PF ' + f(pf(base), 2) + ')');
