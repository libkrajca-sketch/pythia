// Pythia – plán obchodu (Long/Short). Čisté funkce, ladí se přes PLAN v config.js.
// Blok mezi @n8n-start a @n8n-end vkládá tools/build-n8n.mjs i do paper bota (PLAN dostane z configu).
import { PLAN } from './config.js';
import { nearLevels } from './analysis.js';

// @n8n-start
// Úrovně pro plán = důležité úrovně + neprolomené swingy (A.swings z analyze, PAR[tf].swb)
export const planLevels = A => A.levels.concat(A.swings || []);
// Fibonacciho extenze posledního pohybu pro cíle plánu (A.fib z analyze)
export const planExt = A => A.fib ? A.fib.lv.filter(x => x.ext) : [];

// Dosah úrovní pro plán: běžně min(maxLevelAtr × ATR, maxLevelPct × ceny), ale nikdy méně než náhradní ATR vzdálenost –
// úroveň bližší než náhradní výpočet z ATR se nesmí zahodit (při vysoké volatilitě to dřív dělalo nesmysly).
export function planReach(atr, p) {
  const far = Math.min(PLAN.maxLevelAtr * atr, PLAN.maxLevelPct * p), [f1, f2] = PLAN.fallbackAtr;
  return { entry: Math.max(far, f1 * atr), tp: Math.max(far, f2 * atr) };
}

// SL za strukturu: úroveň mezi vstupem a SL (nebo těsně za SL, do slAtr × ATR) musí mít SL za sebou aspoň o PLAN.zone / 3,
// jinak se SL posune za ni o PLAN.zone / 3 + slAtr × ATR. Opakuje se pro shluk úrovní. Vrací { sl, at } (at = úroveň, za kterou SL je).
// first > 0 (vstup z ATR, ne u úrovně): SL nejdřív za NEJBLIŽŠÍ úroveň / swing za vstupem do vzdálenosti first – stop nesmí viset v prázdnu pod strukturou.
export function slBeyond(levels, L, entry, sl, atr, first = 0) {
  const pad = PLAN.slAtr * atr, z = PLAN.zone / 3, past = v => L ? v * (1 - z) - pad : v * (1 + z) + pad;
  let at = null;
  if (first > 0) {
    const nx = levels.filter(l => L ? l.p < entry && entry - l.p <= first : l.p > entry && l.p - entry <= first).sort((a, b) => L ? b.p - a.p : a.p - b.p)[0];
    if (nx && (L ? past(nx.p) < sl : past(nx.p) > sl)) { sl = past(nx.p); at = nx.p; }
  }
  for (let k = 0; k < 6; k++) {
    const hit = levels.filter(l => L ? l.p < entry && l.p * (1 - z) < sl && l.p >= sl - pad : l.p > entry && l.p * (1 + z) > sl && l.p <= sl + pad);
    if (!hit.length) break;
    const h = L ? Math.max(...hit.map(l => l.p)) : Math.min(...hit.map(l => l.p)); // nejbližší ke vstupu, shluk se projde postupně
    sl = past(h); at = h;
  }
  return { sl, at };
}

// Cíle: úrovně za cenou ref ve směru obchodu do vzdálenosti reach; cíl se dává PŘED úroveň (o PLAN.zone / 3), ne za ni.
// Bez úrovně v dosahu = Fibonacciho extenze (ext = [{ r, p }], PLAN.fibTarget) ve vzdálenosti aspoň ½ náhradního kroku a nejvýš 2 × dosah, jinak ref ± fallbackAtr × ATR;
// nikdy ale za nejbližší úroveň (pak před ni). Vrací { tp1, tp2, a1, a2, f1, f2 } (a = úroveň / extenze nebo null = z ATR, f = poměr extenze nebo null).
export function planTargets(levels, L, ref, entry, atr, reach, ext = []) {
  const [f1, f2] = PLAN.fallbackAtr, sg = L ? 1 : -1, z = PLAN.zone / 3, front = v => v * (1 - sg * z);
  const nx = levels.filter(l => L ? l.p > ref && l.p > entry * (1 + PLAN.zone) : l.p < ref && l.p < entry * (1 - PLAN.zone)).sort((a, b) => sg * (a.p - b.p));
  const ex = PLAN.fibTarget ? (ext || []).filter(x => L ? x.p > ref : x.p < ref).sort((a, b) => sg * (a.p - b.p)) : [];
  const pick = (base, dist, after) => {
    const lv = nx.filter(l => sg * (l.p - after) > 0);
    if (lv[0] && Math.abs(lv[0].p - ref) <= reach) return { tp: front(lv[0].p), a: lv[0].p, f: null };
    const fx = ex.find(x => sg * (x.p - after) > 0 && sg * (x.p - base) >= dist / 2 && Math.abs(x.p - ref) <= 2 * reach);
    const tp = fx ? front(fx.p) : base + sg * dist;
    return lv[0] && sg * (tp - front(lv[0].p)) > 0 ? { tp: front(lv[0].p), a: lv[0].p, f: null } : fx ? { tp, a: fx.p, f: fx.r } : { tp, a: null, f: null };
  };
  const t1 = pick(ref, f1 * atr, ref);
  const t2 = pick(t1.tp, (f2 - f1) * atr, t1.a ?? t1.tp);
  return { tp1: t1.tp, tp2: t2.tp, a1: t1.a, a2: t2.a, f1: t1.f, f2: t2.f };
}

// bias = preferovaná strana (1 / −1 / 0 = čekat / null = podle MA200), src = odkud bias je ('skóre' | 'hierarchie') – jen pro popisky
// Vstup = nejbližší úroveň v dosahu (Long support pod cenou, Short rezistence nad cenou), jinak cena ∓ fallbackAtr[0] × ATR (x.atrEntry).
// SL = za úroveň vstupu + slAtr × ATR a za každou další úroveň v cestě; u vstupu z ATR za nejbližší strukturu v dosahu (slBeyond). Cíle = planTargets (před úrovní).
export function computePlan(A, candles, cap, riskPct, bias = null, src = 'skóre') {
  const LV = planLevels(A), i = candles.length - 1, nl = nearLevels({ levels: LV }, candles[i].close), p = nl.p;
  const atr = A.atr[i - 1] || p * 0.03, risk = riskPct / 100, R = planReach(atr, p), [f1] = PLAN.fallbackAtr;
  const above = nl.above.filter(l => l.p - p <= R.entry), below = nl.below.filter(l => p - l.p <= R.entry);
  const bull = bias != null ? bias > 0 : A.m200[i] ? p > A.m200[i] : A.m50[i] ? p > A.m50[i] : true;
  const mk = L => {
    const ref = L ? below[0] : above[0], lvl = ref ? ref.p : p + (L ? -1 : 1) * f1 * atr, inZone = Math.abs(p / lvl - 1) < PLAN.zone;
    let entry = inZone ? p : (L ? lvl * 1.003 : lvl * 0.997), rrAdj = false;
    const S = slBeyond(LV, L, entry, L ? lvl - PLAN.slAtr * atr : lvl + PLAN.slAtr * atr, atr, ref ? 0 : PLAN.maxLevelPct * lvl), sl = S.sl;
    const T = planTargets(LV, L, p, entry, atr, R.tp, planExt(A)), tp1 = T.tp1, tp2 = T.tp2, rrOf = e => (L ? tp1 - e : e - tp1) / Math.abs(e - sl);
    // Vstup z ATR a SL za strukturou → R:R bývá slabé. Limit se posune blíž ke struktuře tak, aby R:R k cíli 1 = PLAN.targetRR,
    // nejdál ale k úrovni / swingu, za kterým je SL (0,3 % před ním). Jen zlepšení, nikdy za aktuální cenu.
    if (!ref && S.at != null && rrOf(entry) < PLAN.targetRR) {
      const want = (tp1 + PLAN.targetRR * sl) / (1 + PLAN.targetRR), lim = L ? S.at * 1.003 : S.at * 0.997;
      const e = L ? Math.max(want, lim) : Math.min(want, lim);
      if (L ? e < entry && e < p : e > entry && e > p) { entry = e; rrAdj = true; }
    }
    const d = Math.abs(entry - sl), qty = cap * risk / d, notional = qty * entry;
    return { L, entry, sl, tp1, tp2, qty, notional, lev: notional / cap, rr: rrOf(entry), risk: cap * risk, how: inZone && !rrAdj ? 'tržně teď' : 'limitní příkaz',
      atrEntry: !ref, rrAdj, basis: { entry: ref ? ref.p : null, sl: S.at ?? (ref ? ref.p : null), tp1: T.a1, tp2: T.a2, f1: T.f1, f2: T.f2 } };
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

// Plán od zvolené úrovně (ťuknutí do grafu): vstup = úroveň, SL za úroveň (zóna + slAtr × ATR) a za další úrovně v cestě,
// cíle = další úrovně ve směru obchodu (před úroveň), jinak násobky ATR. Úroveň u ceny (do PLAN.zone) = vstup tržně.
export function planAt(A, candles, cap, riskPct, lvl, L) {
  const i = candles.length - 1, p = candles[i].close, atr = A.atr[i - 1] || p * 0.03;
  const inZone = Math.abs(p / lvl - 1) < PLAN.zone, entry = inZone ? p : lvl;
  const sl0 = L ? Math.min(entry, lvl) * (1 - PLAN.zone / 3) - PLAN.slAtr * atr : Math.max(entry, lvl) * (1 + PLAN.zone / 3) + PLAN.slAtr * atr;
  const LV = planLevels(A), S = slBeyond(LV, L, entry, sl0, atr), sl = S.sl;
  const T = planTargets(LV, L, entry, entry, atr, planReach(atr, entry).tp, planExt(A)), tp1 = T.tp1, tp2 = T.tp2;
  const d = Math.abs(entry - sl), qty = cap * riskPct / 100 / d, notional = qty * entry;
  return { L, entry, sl, tp1, tp2, qty, notional, lev: notional / cap, rr: Math.abs(tp1 - entry) / d, risk: cap * riskPct / 100, how: inZone ? 'tržně teď' : 'limitní příkaz',
    atrEntry: false, basis: { entry: lvl, sl: S.at ?? lvl, tp1: T.a1, tp2: T.a2, f1: T.f1, f2: T.f2 } };
}
