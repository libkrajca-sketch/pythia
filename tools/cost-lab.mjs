// Pythia – laboratoř nákladů a zpoždění (9. 12. 2026, audit). Spouští se na GitHub Actions (větev lab-cost, .github/workflows/lab.yml).
// Porovná backtesty strategií: A) dřívější model (0,04 %/strana, bez fundingu) → B) maker/taker (COST) → C) + funding (historie Binance, dřív COST.fundDefault)
// → D) + vstup o 1 h později (GitHub cron spouští bota zhruba à 1 h). Z D) od 2023 navrhne nové hodnoty expect (karta Bot → Backtest vs. realita).
// Spuštění: node tools/cost-lab.mjs [fund.json]   (fund.json = [{ t, r }], jinak bez historie fundingu)
import { readFileSync, existsSync } from 'node:fs';
import { mtfBacktest, donBacktest, ensBacktest, mtfMerge } from '../js/analysis.js';
import { MTF, DON, STRATS } from '../js/config.js';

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
const c4 = await klines('4h', 14400), c1h = await klines('1h', 3600);
const fp = process.argv[2], fund = fp && existsSync(fp) ? JSON.parse(readFileSync(fp)) : null;
const day = t => new Date(t * 1000).toISOString().slice(0, 10);
console.log('4H', c4.length, day(c4[0].time), '–', day(c4.at(-1).time), '· 1H', c1h.length, '· funding', fund ? fund.length + ' sazeb od ' + day(fund[0].t) + ', Ø ' + (fund.reduce((a, x) => a + x.r, 0) / fund.length * 100).toFixed(4) + ' % / 8 h' : 'žádný');

const cut = Date.UTC(2023, 0, 1) / 1000, OLD = { maker: 0.04, taker: 0.04, fund: false };
const withCost = (P, cost) => ({ ...P, bt: { ...P.bt, cost: cost ?? P.bt.cost } });
const noFund = P => withCost(P, { ...P.bt.cost, fund: false });
const S = [
  ['Hierarchie 4H', mtfMerge(MTF, STRATS[0].over), mtfBacktest],
  ['Donchian 4H', mtfMerge(DON, STRATS[1].over), donBacktest],
  ['Donchian soubor', mtfMerge(DON, STRATS[2].over), ensBacktest]
];
const f = (v, d = 2) => v == null ? '—' : v.toFixed(d), pc = v => (v * 100).toFixed(1) + '%';
const sdR = tr => { const m = tr.reduce((a, x) => a + x.R, 0) / tr.length; return Math.sqrt(tr.reduce((a, x) => a + (x.R - m) ** 2, 0) / (tr.length - 1)); };
for (const [nm, P, bt] of S) {
  console.log('\n== ' + nm + ' ==');
  console.log('varianta                         obch/r   win     ØR      ΣR     PF  propad | do 2023 ØR / PF | od 2023 ØR / PF');
  const dl = { bars: c1h, sec: 3600 };
  const V = [
    ['A dřív (0,04 %, bez fundingu)', withCost(P, OLD), {}],
    ['B maker/taker', noFund(P), {}],
    ['C + funding', P, { fund }],
    ['D + zpoždění vstupu 1 h', P, { fund, delay: dl }]
  ];
  let last = null;
  for (const [vn, PP, o] of V) {
    const A = bt(c4, PP, o).stats, B = bt(c4, PP, { ...o, to: cut }).stats, C = bt(c4, PP, { ...o, from: cut });
    console.log(vn.padEnd(32), f(A.perYear, 1).padStart(6), pc(A.win).padStart(6), f(A.avgR, 3).padStart(7), f(A.totalR, 1).padStart(7), f(A.pf).padStart(6), pc(A.mdd).padStart(7),
      '|', f(B.avgR, 3), '/', f(B.pf), '|', f(C.stats.avgR, 3), '/', f(C.stats.pf));
    last = C;
  }
  const X = last.stats, fundR = last.trades.reduce((a, t) => a + (t.fund || 0) / t.riskAmt, 0) / last.trades.length;
  console.log('→ expect (D, od 2023): { win: ' + f(X.win) + ', avgR: ' + f(X.avgR) + ', pf: ' + f(X.pf) + ', perYear: ' + f(X.perYear, 1) + ', mdd: ' + f(X.mdd, 3) + ', sdR: ' + f(sdR(last.trades)) + ' } · n ' + X.n + ' · funding Ø ' + f(fundR, 3) + ' R/obchod');
}
