// Pythia – data. Živě z Binance + alternative.me, jinak ukázková data (náhled na claude.ai blokuje externí API).
import { APP } from './config.js';

const BINANCE = 'https://api.binance.com/api/v3/klines';
const WS = 'wss://stream.binance.com:9443/ws/';

async function getJSON(url, ms) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw new Error(r.status); return await r.json(); }
  finally { clearTimeout(t); }
}
const kl = k => k.map(x => ({ time: x[0] / 1000, open: +x[1], high: +x[2], low: +x[3], close: +x[4], volume: +x[5] }));

export async function fetchKlines(tf, limit = 1000) {
  return kl(await getJSON(`${BINANCE}?symbol=${APP.symbol}&interval=${tf}&limit=${limit}`, 6000));
}
// Delší historie: stránkuje zpět po 1000 svíčkách (Binance vrací max 1000 na dotaz)
export async function fetchKlinesAll(tf, max) {
  let out = [], end = null;
  while (out.length < max) {
    const url = `${BINANCE}?symbol=${APP.symbol}&interval=${tf}&limit=1000` + (end ? `&endTime=${end}` : '');
    const k = kl(await getJSON(url, 8000));
    if (!k.length) break;
    out = k.concat(out.filter(x => x.time > k[k.length - 1].time));
    if (k.length < 1000) break;
    end = k[0].time * 1000 - 1;
  }
  return out.slice(-max);
}

// Deriváty z Binance Futures: historie fundingu (stránkovaně), open interest a poměr long/short účtů (Binance dává jen 30 dní), aktuální funding
const FAPI = 'https://fapi.binance.com';
export async function fetchDeriv(days) {
  // stránkování dopředu přes startTime (s endTime Binance vrací jen 500 záznamů)
  const fund = []; let start = Date.now() - days * 86400000;
  for (let k = 0; k < Math.ceil(days * 3 / 1000) + 2; k++) {
    const a = await getJSON(`${FAPI}/fapi/v1/fundingRate?symbol=${APP.symbol}&limit=1000&startTime=${start}`, 8000);
    if (!a.length) break;
    for (const x of a) fund.push({ t: Math.floor(x.fundingTime / 1000), r: +x.fundingRate });
    if (a.length < 1000) break;
    start = a[a.length - 1].fundingTime + 1;
  }
  const [oi, ls, prem] = await Promise.allSettled([
    getJSON(`${FAPI}/futures/data/openInterestHist?symbol=${APP.symbol}&period=1d&limit=30`, 6000),
    getJSON(`${FAPI}/futures/data/globalLongShortAccountRatio?symbol=${APP.symbol}&period=1d&limit=30`, 6000),
    getJSON(`${FAPI}/fapi/v1/premiumIndex?symbol=${APP.symbol}`, 6000)
  ]);
  return {
    fund,
    oi: oi.status === 'fulfilled' ? oi.value.map(x => ({ t: Math.floor(x.timestamp / 1000), v: +x.sumOpenInterestValue })) : [],
    ls: ls.status === 'fulfilled' ? ls.value.map(x => ({ t: Math.floor(x.timestamp / 1000), r: +x.longShortRatio })) : [],
    now: prem.status === 'fulfilled' ? { rate: +prem.value.lastFundingRate, next: Math.floor(prem.value.nextFundingTime / 1000) } : null
  };
}

export async function fetchFG() {
  const f = await getJSON('https://api.alternative.me/fng/?limit=1000', 4000), m = {};
  f.data.forEach(d => m[+d.timestamp] = +d.value);
  return m;
}

// Živý stream jedné svíčky. Vrací funkci pro zastavení.
export function stream(tf, onBar) {
  let ws, stopped = false;
  const open = () => {
    ws = new WebSocket(WS + APP.symbol.toLowerCase() + '@kline_' + tf);
    ws.onmessage = m => { const k = JSON.parse(m.data).k; onBar({ time: k.t / 1000, open: +k.o, high: +k.h, low: +k.l, close: +k.c, volume: +k.v }); };
    ws.onclose = () => { if (!stopped) setTimeout(open, 5000); };
  };
  open();
  return () => { stopped = true; ws && ws.close(); };
}

/* ---------- ukázková data ---------- */
const tOf = s => Date.parse(s + 'T00:00:00Z') / 1000;
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export function demoDaily() {
  const A = [['2024-03-10', 69000], ['2024-08-05', 54000], ['2024-10-10', 60000], ['2024-12-17', 106000], ['2025-04-08', 77000], ['2025-07-14', 121000], ['2025-10-06', 124000], ['2025-11-21', 85000], ['2026-02-06', 71000], ['2026-06-10', 98000], ['2026-08-20', 91000], ['2026-09-16', 76000], ['2026-11-10', 88000], ['2026-12-31', 84000]].map(([d, p]) => [tOf(d), Math.log(p)]);
  const r = rng(7), now = new Date(), end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) / 1000, out = [];
  let dev = 0, prev = null;
  for (let t = A[0][0]; t <= end; t += 86400) {
    let k = 0; while (k < A.length - 2 && A[k + 1][0] <= t) k++;
    const f = (t - A[k][0]) / (A[k + 1][0] - A[k][0]), base = A[k][1] + (A[k + 1][1] - A[k][1]) * f;
    dev = dev * 0.9 + (r() - 0.5) * 0.05;
    const close = Math.exp(base + dev), open = prev ?? close * (1 + (r() - 0.5) * 0.02);
    const hi = Math.max(open, close) * (1 + r() * 0.018), lo = Math.min(open, close) * (1 - r() * 0.018);
    out.push({ time: t, open, high: hi, low: lo, close, volume: (12000 + r() * 9000) * (1 + Math.abs(close / open - 1) * 25) });
    prev = close;
  }
  return out;
}
export function demo4h(d) {
  const r = rng(11), out = [];
  d.slice(-170).forEach(x => {
    let p = x.open; const span = x.high - x.low;
    for (let k = 1; k <= 6; k++) {
      const target = x.open + (x.close - x.open) * k / 6, c = k === 6 ? x.close : Math.min(x.high, Math.max(x.low, target + (r() - 0.5) * span * 0.6));
      const hi = Math.min(x.high, Math.max(p, c) * (1 + r() * 0.004)), lo = Math.max(x.low, Math.min(p, c) * (1 - r() * 0.004));
      out.push({ time: x.time + (k - 1) * 14400, open: p, high: Math.max(hi, p, c), low: Math.min(lo, p, c), close: c, volume: x.volume / 6 * (0.5 + r()) });
      p = c;
    }
  });
  return out;
}
export function toWeekly(d) {
  const m = new Map();
  d.forEach(x => {
    const wd = (new Date(x.time * 1000).getUTCDay() + 6) % 7, w = x.time - wd * 86400, g = m.get(w);
    if (!g) m.set(w, { time: w, open: x.open, high: x.high, low: x.low, close: x.close, volume: x.volume });
    else { g.high = Math.max(g.high, x.high); g.low = Math.min(g.low, x.low); g.close = x.close; g.volume += x.volume; }
  });
  return [...m.values()];
}
export function demoFG(c) {
  const m = {};
  c.forEach((x, i) => { const ret = x.close / c[Math.max(0, i - 30)].close - 1; m[x.time] = Math.round(Math.max(5, Math.min(95, 50 + ret * 230))); });
  return m;
}
