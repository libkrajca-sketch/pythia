// Pythia – plán obchodu (Long/Short). Čisté funkce, ladí se přes PLAN v config.js.
// Blok mezi @n8n-start a @n8n-end vkládá tools/build-n8n.mjs i do paper bota (PLAN dostane z configu).
import { PLAN } from './config.js';
import { nearLevels } from './analysis.js';

// @n8n-start
// bias z Pythia skóre: 1 = Long, -1 = Short, 0 = neutrál (nic preferovaného), null = podle MA200 jako dřív
// bias = preferovaná strana (1 / −1 / 0 = čekat / null = podle MA200), src = odkud bias je ('skóre' | 'hierarchie') – jen pro popisky
export function computePlan(A, candles, cap, riskPct, bias = null, src = 'skóre') {
  const i = candles.length - 1, nl = nearLevels(A, candles[i].close), p = nl.p;
  const atr = A.atr[i - 1] || p * 0.03, risk = riskPct / 100, far = Math.min(PLAN.maxLevelAtr * atr, PLAN.maxLevelPct * p);
  const above = nl.above.filter(l => l.p - p <= far), below = nl.below.filter(l => p - l.p <= far);
  const bull = bias != null ? bias > 0 : A.m200[i] ? p > A.m200[i] : A.m50[i] ? p > A.m50[i] : true;
  const [f1, f2] = PLAN.fallbackAtr;
  const r1 = above[0]?.p ?? p + f1 * atr, r2 = above[1]?.p ?? Math.max(r1, p) + (f2 - f1) * atr;
  const s1 = below[0]?.p ?? p - f1 * atr, s2 = below[1]?.p ?? Math.min(s1, p) - (f2 - f1) * atr;
  const mk = L => {
    const lvl = L ? s1 : r1, inZone = Math.abs(p / lvl - 1) < PLAN.zone;
    const entry = inZone ? p : (L ? lvl * 1.003 : lvl * 0.997), sl = L ? lvl - PLAN.slAtr * atr : lvl + PLAN.slAtr * atr;
    const tp1 = L ? r1 : s1, tp2 = L ? r2 : s2, d = Math.abs(entry - sl), qty = cap * risk / d, notional = qty * entry;
    return { L, entry, sl, tp1, tp2, qty, notional, lev: notional / cap, rr: Math.abs(tp1 - entry) / d, risk: cap * risk, how: inZone ? 'tržně teď' : 'limitní příkaz' };
  };
  const plans = [mk(true), mk(false)];
  const pick = bias === 0 ? null : plans.find(x => x.L === bull && x.rr >= PLAN.minRR) || null;
  plans.forEach(x => x.badge = x === pick ? 'Preferovaný' : x.rr < PLAN.minRR ? 'Slabé R:R – čekat' : bias === 0 ? (src === 'hierarchie' ? 'Hierarchie: čekat' : 'Skóre neutrální') : (src === 'hierarchie' ? 'Proti hierarchii' : 'Proti skóre'));
  return { plans, pick, bull, noLevelAbove: !above.length, noLevelBelow: !below.length };
}

// Kellyho riziko v % kapitálu (po zmenšení u malých vzorků). W = pravděpodobnost výhry, R = poměr zisk/ztráta (R:R). Vrací 0, když edge chybí.
// n = počet výskytů (malý vzorek → W se táhne k 50 % a R k 1)
export function kellyPct(W, R, K, n) {
  if (!(W > 0) || !(R > 0)) return 0;
  if (n != null) { const w = n / (n + K.shrinkN); W = 0.5 + (W - 0.5) * w; R = 1 + (R - 1) * w; }
  const f = W - (1 - W) / R;
  return Math.max(0, Math.min(K.maxPct, f * K.fraction * 100));
}

// Odkud vzít pravděpodobnost výhry pro Kellyho: uzavřené obchody (≥ K.minTrades) → edge čerstvého 1D signálu → null (málo dat).
// done = uzavřené obchody s r, groups = skupiny čerstvých 1D signálů ze skóre, rows = řádky edgeStats (1D), x = plán ({ L, rr }),
// minN = min. počet výskytů signálu, H = hlavní horizont edge. Vrací { pct, src } nebo null.
export function kellyFrom(done, groups, rows, x, K, minN, H) {
  const f2 = v => v.toFixed(2).replace('.', ',');
  if (done.length >= K.minTrades) {
    const win = done.filter(t => t.r > 0), loss = done.filter(t => t.r <= 0), W = win.length / done.length;
    const R = win.length && loss.length ? (win.reduce((a, t) => a + t.r, 0) / win.length) / (-loss.reduce((a, t) => a + t.r, 0) / loss.length || 1) : x.rr;
    return { pct: kellyPct(W, R, K, done.length), src: 'obchody ' + done.length + '×, úspěšnost ' + Math.round(W * 100) + ' %, zisk/ztráta ' + f2(R) };
  }
  const ok = (rows || []).filter(r => groups.includes(r.group) && r.n >= minN && r[H]);
  if (!ok.length) return null;
  // stejný směr jako signál → jeho úspěšnost a poměr zisk/ztráta; opačný směr → obrácené
  const r = ok.sort((a, b) => b.n - a.n)[0], m = r[H], same = (r.dir > 0) === x.L;
  const W = same ? m.win : 1 - m.win, R = m.payoff ? (same ? m.payoff : 1 / m.payoff) : 1;
  return { pct: kellyPct(W, R, K, r.n), src: 'edge: ' + r.group + ' (' + r.n + '×), úspěšnost ' + Math.round(W * 100) + ' %, zisk/ztráta ' + f2(R) };
}

// Doplnění úrovní (mění A.levels): když na 4H/1D chybí úrovně (cena mimo rozsah dat), přidají se úrovně z 1W (wLevels)
// a pak kulatá čísla po kroku step, aby byly vždy aspoň 2 úrovně nad i pod cenou.
export function enrichLevels(A, candles, wLevels, p, step) {
  const lo = Math.min(...candles.map(c => c.low)), hi = Math.max(...candles.map(c => c.high));
  if (wLevels && wLevels.length) A.levels.push(...wLevels.filter(l => l.p < lo * 0.99 || l.p > hi * 1.01));
  const { above, below } = nearLevels(A, p), add = r => A.levels.push({ p: r, n: 0, hi: 0, lo: 0, round: true });
  for (let r = Math.floor(p / step) * step, k = below.length; k < 2; r -= step) if (r < p && !A.levels.some(l => Math.abs(l.p - r) / r < 0.01)) { add(r); k++; }
  for (let r = Math.ceil(p / step) * step, k = above.length; k < 2; r += step) if (r > p && !A.levels.some(l => Math.abs(l.p - r) / r < 0.01)) { add(r); k++; }
}
// @n8n-end

// Plán od zvolené úrovně (ťuknutí do grafu): vstup = úroveň, SL za úroveň (zóna + slAtr × ATR),
// cíle = další úrovně ve směru obchodu, jinak násobky ATR. Úroveň u ceny (do PLAN.zone) = vstup tržně.
export function planAt(A, candles, cap, riskPct, lvl, L) {
  const i = candles.length - 1, p = candles[i].close, atr = A.atr[i - 1] || p * 0.03, [f1, f2] = PLAN.fallbackAtr;
  const inZone = Math.abs(p / lvl - 1) < PLAN.zone, entry = inZone ? p : lvl;
  const sl = L ? Math.min(entry, lvl) * (1 - PLAN.zone / 3) - PLAN.slAtr * atr : Math.max(entry, lvl) * (1 + PLAN.zone / 3) + PLAN.slAtr * atr;
  // cíle jen z úrovní v reálné vzdálenosti (stejný limit jako hlavní plán), jinak násobky ATR
  const far = Math.min(PLAN.maxLevelAtr * atr, PLAN.maxLevelPct * entry);
  const nx = A.levels.filter(l => (L ? l.p > entry * (1 + PLAN.zone) : l.p < entry * (1 - PLAN.zone)) && Math.abs(l.p - entry) <= far).sort((a, b) => L ? a.p - b.p : b.p - a.p);
  const tp1 = nx[0]?.p ?? entry + (L ? 1 : -1) * f1 * atr, tp2 = nx[1]?.p ?? tp1 + (L ? 1 : -1) * (f2 - f1) * atr;
  const d = Math.abs(entry - sl), qty = cap * riskPct / 100 / d, notional = qty * entry;
  return { L, entry, sl, tp1, tp2, qty, notional, lev: notional / cap, rr: Math.abs(tp1 - entry) / d, risk: cap * riskPct / 100, how: inZone ? 'tržně teď' : 'limitní příkaz' };
}
