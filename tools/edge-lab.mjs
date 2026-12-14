// Pythia – přepočet edge signálů po opravě detekce (9. 12. 2026: dvojitý vrchol/dno a trojúhelníky/klíny až po potvrzení pivotu).
// Stejný výpočet jako karta Edge v appce (analyze + edgeStats, EDGE.hz, EDGE.bars), navíc t-statistika a půlky do / od 2023.
// Spouští se na GitHub Actions (větev lab-edge) – prostředí Claude Binance nevidí.
// Spuštění: node tools/edge-lab.mjs [fund.json]
import { readFileSync, existsSync } from 'node:fs';
import { analyze, edgeStats, sentEvents, derivEvents } from '../js/analysis.js';
import { PAR, DUR, EDGE, DERIV, SCORE } from '../js/config.js';

const SEC = { '4h': 14400, '1d': 86400, '1w': 604800 };
async function klines(tf, max) {
  const out = []; let start = Date.UTC(2017, 7, 17);
  for (;;) {
    const r = await fetch('https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=' + tf + '&limit=1000&startTime=' + start);
    const a = await r.json(); if (!a.length) break;
    a.forEach(x => out.push({ time: x[0] / 1000, open: +x[1], high: +x[2], low: +x[3], close: +x[4], volume: +x[5] }));
    start = a[a.length - 1][0] + 1; if (a.length < 1000) break;
  }
  return out.filter(x => x.time + SEC[tf] <= Date.now() / 1000).slice(-max);   // jen uzavřené svíčky, posledních max (jako appka)
}
const fgj = await (await fetch('https://api.alternative.me/fng/?limit=0')).json(), fg = {};
fgj.data.forEach(d => fg[+d.timestamp] = +d.value);
const fp = process.argv[2], fAll = fp && existsSync(fp) ? JSON.parse(readFileSync(fp)) : [];
const fund = fAll.filter(x => x.t >= Date.now() / 1000 - DERIV.fundDays * 86400);   // stejné okno jako appka (fetchDeriv)
const day = t => new Date(t * 1000).toISOString().slice(0, 10), cut = Date.UTC(2023, 0, 1) / 1000, H = EDGE.mainH;
const pc = v => v == null || !isFinite(v) ? '—' : (v >= 0 ? '+' : '') + (v * 100).toFixed(2) + '%';
const mean = a => a.reduce((x, y) => x + y, 0) / (a.length || 1), sd = a => { const m = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / Math.max(1, a.length - 1)); };
console.log('Fear & Greed', Object.keys(fg).length, 'dní · funding', fund.length, 'sazeb (okno', DERIV.fundDays, 'dní, celkem', fAll.length + ')');
console.log('Horizont edge =', H, 'svíček. Edge = Ø výnos ve směru signálu − Ø náhodná svíčka; t = t-statistika edge (|t| ≥ 2 ≈ významné).');

for (const tf of ['1d', '4h', '1w']) {
  const c = await klines(tf, EDGE.bars[tf]), C = c.map(x => x.close), n = C.length;
  const ext = tf === '1d' ? [...sentEvents(c, fg), ...derivEvents({ fund }, DERIV)] : [];
  const A = analyze(c, { par: PAR[tf], dur: DUR[tf], ext }), E = edgeStats(c, A.ev, EDGE.hz), b = E.base[H];
  console.log('\n=== ' + tf.toUpperCase() + ' · ' + n + ' svíček ' + day(c[0].time) + ' – ' + day(c[n - 1].time) + ' · náhodná svíčka Ø ' + pc(b.avg) + ', růst v ' + (b.upRate * 100).toFixed(0) + ' % ===');
  console.log('signál                         n   úsp' + H + '   Ø' + H + '      edge' + H + '    t     payoff | do 2023: n edge | od 2023: n edge | skóre dnes');
  const ev = A.ev.filter(e => e.group && e.dir && e.i != null);
  const rows = E.rows.slice().sort((x, y) => y.n - x.n);
  for (const r of rows) {
    const x = r[H]; if (!x) continue;
    const es = ev.filter(e => e.group === r.group && e.i + H < n), ex = es.map(e => (C[e.i + H] / C[e.i] - 1) * e.dir - b.avg * e.dir);
    const t = ex.length > 2 ? mean(ex) / (sd(ex) / Math.sqrt(ex.length)) : null;
    const half = f => { const a = es.filter(f).map(e => (C[e.i + H] / C[e.i] - 1) * e.dir - b.avg * e.dir); return String(a.length).padStart(3) + ' ' + pc(a.length ? mean(a) : null).padStart(7); };
    const w = SCORE.signals[r.group];
    console.log(r.group.padEnd(28) + String(r.n).padStart(5) + (Math.round(x.win * 100) + '%').padStart(6) + pc(x.avg).padStart(9) + pc(x.edge).padStart(9) +
      (t == null ? '—' : t.toFixed(2)).padStart(7) + (x.payoff == null ? '—' : x.payoff.toFixed(2)).padStart(8) + ' | ' + half(e => c[e.i].time < cut) + ' | ' + half(e => c[e.i].time >= cut) +
      ' | ' + (w == null ? '' : (tf === '1d' ? w : tf === '4h' ? w / 2 + ' (½)' : '— (1W)')));
  }
}
