// Pythia – plán obchodu (Long/Short). Čistá funkce, ladí se přes PLAN v config.js.
import { PLAN } from './config.js';
import { nearLevels } from './analysis.js';

// bias z Pythia skóre: 1 = Long, -1 = Short, 0 = neutrál (nic preferovaného), null = podle MA200 jako dřív
export function computePlan(A, candles, cap, riskPct, bias = null) {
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
  plans.forEach(x => x.badge = x === pick ? 'Preferovaný' : x.rr < PLAN.minRR ? 'Slabé R:R – čekat' : bias === 0 ? 'Skóre neutrální' : 'Proti skóre');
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
