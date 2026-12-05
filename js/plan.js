// Pythia – plán obchodu (Long/Short). Čistá funkce, ladí se přes PLAN v config.js.
import { PLAN } from './config.js';
import { nearLevels } from './analysis.js';

export function computePlan(A, candles, cap, riskPct) {
  const i = candles.length - 1, { p, above, below } = nearLevels(A, candles[i].close);
  const atr = A.atr[i - 1] || p * 0.03, risk = riskPct / 100;
  const bull = A.m200[i] ? p > A.m200[i] : A.m50[i] ? p > A.m50[i] : true;
  const r1 = above[0]?.p ?? p * 1.06, r2 = above[1]?.p ?? r1 * 1.05, s1 = below[0]?.p ?? p * 0.94, s2 = below[1]?.p ?? s1 * 0.95;
  const mk = L => {
    const lvl = L ? s1 : r1, inZone = Math.abs(p / lvl - 1) < PLAN.zone;
    const entry = inZone ? p : (L ? lvl * 1.003 : lvl * 0.997), sl = L ? lvl - PLAN.slAtr * atr : lvl + PLAN.slAtr * atr;
    const tp1 = L ? r1 : s1, tp2 = L ? r2 : s2, d = Math.abs(entry - sl), qty = cap * risk / d, notional = qty * entry;
    return { L, entry, sl, tp1, tp2, qty, notional, lev: notional / cap, rr: Math.abs(tp1 - entry) / d, risk: cap * risk, how: inZone ? 'tržně teď' : 'limitní příkaz' };
  };
  const plans = [mk(true), mk(false)];
  const pick = plans.find(x => x.L === bull && x.rr >= PLAN.minRR) || null;
  plans.forEach(x => x.badge = x === pick ? 'Preferovaný' : x.rr < PLAN.minRR ? 'Slabé R:R – čekat' : 'Proti trendu');
  return { plans, pick, bull };
}
