// Pythia – analýza. Čisté funkce bez DOM a bez importů:
// stejný kód běží v appce i v n8n (tools/build-n8n.mjs ho vloží do Code nodu).
// @n8n-start
const _nf = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 0 });
const usd = v => _nf.format(v) + ' $';
export const dotyk = n => n + (n >= 5 ? ' dotyků' : ' dotyky');

export const sma = (a, n) => a.map((_, i) => { if (i < n - 1) return null; let s = 0; for (let j = i - n + 1; j <= i; j++) s += a[j]; return s / n; });
export function atrf(c, n) {
  const tr = c.map((x, i) => i ? Math.max(x.high - x.low, Math.abs(x.high - c[i - 1].close), Math.abs(x.low - c[i - 1].close)) : x.high - x.low);
  return sma(tr, n);
}
const mx = a => Math.max(...a), mn = a => Math.min(...a);
const avgV = (V, j) => { const a = V.slice(Math.max(0, j - 20), j); return a.reduce((x, y) => x + y, 0) / (a.length || 1); };
function fit(idx, arr) {
  const n = idx.length, mxx = idx.reduce((a, b) => a + b, 0) / n, my = idx.reduce((a, i) => a + arr[i], 0) / n;
  let num = 0, den = 0; idx.forEach(i => { num += (i - mxx) * (arr[i] - my); den += (i - mxx) * (i - mxx); });
  const m = den ? num / den : 0; return { m, at: x => my + m * (x - mxx) };
}

// Sentiment z denních svíček a Fear & Greed (mapa čas -> hodnota)
export function sentEvents(d, fg) {
  const ev = [], ts = d.map(x => x.time);
  for (let i = 8; i < d.length - 1; i++) {
    const v = fg[ts[i]]; if (v == null) continue;
    const p = ts.slice(i - 7, i).map(t => fg[t]).filter(x => x != null); if (p.length < 5) continue;
    if (v <= 15 && p.every(x => x > 15)) ev.push({ t: ts[i], layer: 'sent', dir: 0, imp: 3, short: 'Strach ' + v, title: 'Extrémní strach (F&G ' + v + ')', txt: 'Trh je v panice, sleduj reakci na podporách.' });
    if (v >= 85 && p.every(x => x < 85)) ev.push({ t: ts[i], layer: 'sent', dir: 0, imp: 3, short: 'Chamtivost ' + v, title: 'Extrémní chamtivost (F&G ' + v + ')', txt: 'Trh je přehřátý, roste riziko korekce.' });
    const w = fg[ts[i - 7]];
    if (w != null && Math.abs(v - w) >= 25 && !ev.some(e => Math.abs(e.t - ts[i]) < 86400 * 10)) ev.push({ t: ts[i], layer: 'sent', group: 'Otočka sentimentu ' + (v > w ? '↑' : '↓'), dir: v > w ? 1 : -1, imp: 3, short: 'Otočka', title: 'Otočka sentimentu za 7 dní (' + w + ' → ' + v + ')', txt: 'Nálada trhu se rychle změnila.' });
  }
  return ev;
}

// Hlavní analýza svíček jednoho timeframe.
// opts: { par: PAR[tf], dur: DUR[tf], ext: [fundament + sentiment události] }
export function analyze(c, opts) {
  const P = opts.par, n = c.length, H = c.map(x => x.high), L = c.map(x => x.low), C = c.map(x => x.close), V = c.map(x => x.volume), last = n - 2;
  const m50 = sma(C, 50), m200 = sma(C, 200), atr = atrf(c, 14), ev = [], pats = [];
  const add = (i, o) => { if (i >= 0 && i < n) ev.push({ i, t: c[i].time, layer: 'tech', ...o }); };
  const volOk = j => V[j] > avgV(V, j) * 1.3;

  // MA cross
  for (let i = 201; i <= last; i++) {
    if (m200[i - 1] == null) continue;
    const a = m50[i - 1] - m200[i - 1], b = m50[i] - m200[i];
    if (a <= 0 && b > 0) add(i, { kind: 'cross', group: 'Golden cross', dir: 1, imp: 5, short: 'Golden cross', title: 'Golden cross – MA50 protla MA200 nahoru', txt: 'Trend se otáčí nahoru.' });
    if (a >= 0 && b < 0) add(i, { kind: 'cross', group: 'Death cross', dir: -1, imp: 5, short: 'Death cross', title: 'Death cross – MA50 protla MA200 dolů', txt: 'Trend se otáčí dolů.' });
  }
  // Průlom / průraz 60 svíček
  let lu = -99, ld = -99;
  for (let i = 61; i <= last; i++) {
    const hi = mx(H.slice(i - 60, i)), lo = mn(L.slice(i - 60, i));
    if (C[i] > hi && C[i - 1] <= hi && i - lu > 10) { lu = i; add(i, { kind: 'breakout', group: 'Průlom 60 svíček ↑', dir: 1, imp: 4, short: 'Průlom', title: 'Průlom nad maximum 60 svíček', txt: 'Close ' + usd(C[i]) + ' nad ' + usd(hi) + (volOk(i) ? ', s vysokým objemem.' : '.') }); }
    if (C[i] < lo && C[i - 1] >= lo && i - ld > 10) { ld = i; add(i, { kind: 'breakout', group: 'Průraz 60 svíček ↓', dir: -1, imp: 4, short: 'Průraz', title: 'Průraz pod minimum 60 svíček', txt: 'Close ' + usd(C[i]) + ' pod ' + usd(lo) + (volOk(i) ? ', s vysokým objemem.' : '.') }); }
  }
  // Sweep likvidity: knot pod minimum / nad maximum předchozích P.sw svíček a close zpět (vybrané stopky pod / nad úrovní).
  // Ze shluku jen první (10 svíček). Ověřeno 6. 12. 2026 (tools/liq-lab.mjs, 2017–2026): NENÍ to signál otočky – po sweepu minima
  // na 1D cena spíš dál klesala (7 sv. −5,8 % proti průměru, n 34, obě půlky historie). Jen informace a měření v kartě Edge, ne do skóre.
  if (P.sw) {
    let ls = -99, hs = -99;
    for (let i = P.sw + 1; i <= last; i++) {
      const lo = mn(L.slice(i - P.sw, i)), hi = mx(H.slice(i - P.sw, i));
      if (L[i] < lo && C[i] > lo && i - ls > 10) { ls = i; add(i, { kind: 'sweep', group: 'Sweep minima ' + P.sw + ' ↑', dir: 1, imp: 3, short: 'Sweep ↓', title: 'Sweep likvidity pod minimem ' + P.sw + ' svíček', txt: 'Knot na ' + usd(L[i]) + ' pod ' + usd(lo) + ', close zpět na ' + usd(C[i]) + '.' }); }
      if (H[i] > hi && C[i] < hi && i - hs > 10) { hs = i; add(i, { kind: 'sweep', group: 'Sweep maxima ' + P.sw + ' ↓', dir: -1, imp: 3, short: 'Sweep ↑', title: 'Sweep likvidity nad maximem ' + P.sw + ' svíček', txt: 'Knot na ' + usd(H[i]) + ' nad ' + usd(hi) + ', close zpět na ' + usd(C[i]) + '.' }); }
    }
  }
  // Konsolidace -> break
  let lr = -99;
  for (let i = 22; i <= last; i++) {
    if (i - lr < 25) continue;
    const rh = mx(H.slice(i - 20, i)), rl = mn(L.slice(i - 20, i));
    if ((rh - rl) / rl > P.rng) continue;
    const up = C[i] > rh * 1.003, dn = C[i] < rl * 0.997;
    if (!up && !dn) continue;
    lr = i; const strong = volOk(i);
    const txt = 'Pásmo ' + usd(rl) + ' – ' + usd(rh) + ' (20 svíček). Close ' + usd(C[i]) + (up ? ' nad horní' : ' pod dolní') + ' hranou' + (strong ? ', potvrzeno objemem.' : '.');
    add(i, { kind: 'pattern', group: 'Konsolidace ' + (up ? '↑' : '↓'), strong, dir: up ? 1 : -1, imp: strong ? 5 : 4, short: (strong ? '★ ' : '') + (up ? 'Break ↑' : 'Break ↓'), title: 'Konsolidace a následný break ' + (up ? 'nahoru' : 'dolů'), txt });
    pats.push({ kind: 'two', name: 'Konsolidace', strong, dir: up ? 1 : -1, start: i - 20, end: i, up: [i - 20, rh, i, rh], lo: [i - 20, rl, i, rl], brk: { i, p: C[i] }, target: up ? rh + (rh - rl) : rl - (rh - rl) });
  }
  // Pivoty
  const k = 5, ph = [], pl = [];
  for (let i = k; i < n - 1 - k; i++) {
    if (H[i] === mx(H.slice(i - k, i + k + 1))) ph.push(i);
    if (L[i] === mn(L.slice(i - k, i + k + 1))) pl.push(i);
  }
  // Dvojitý vrchol / dno
  const used = new Set();
  const dbl = (Pv, top) => {
    for (let x = 0; x < Pv.length; x++) for (let y = x + 1; y < Pv.length; y++) {
      const a = Pv[x], b = Pv[y]; if (b - a < 8 || b - a > 60 || used.has(a) || used.has(b)) continue;
      const pa = top ? H[a] : L[a], pb = top ? H[b] : L[b]; if (Math.abs(pb - pa) / pa > 0.02) continue;
      const neck = top ? mn(L.slice(a, b + 1)) : mx(H.slice(a, b + 1)), depth = Math.abs(pa - neck) / pa;
      if (depth < P.neck) continue;
      for (let j = b + k; j <= Math.min(b + 30, last); j++) {   // pivot b je potvrzený až po k svíčkách → break dřív by byl pohled do budoucnosti
        if (top ? C[j] < neck : C[j] > neck) {
          used.add(a); used.add(b);
          const nm = top ? 'Dvojitý vrchol' : 'Dvojité dno', strong = volOk(j) || depth > P.neck * 1.6;
          add(a, { kind: 'pivot', dir: 0, imp: 2, short: top ? 'V1' : 'D1', title: nm + ' – první test', txt: 'Úroveň ' + usd(pa) + '.' });
          add(b, { kind: 'pivot', dir: 0, imp: 2, short: top ? 'V2' : 'D2', title: nm + ' – druhý test', txt: 'Úroveň ' + usd(pb) + ', neckline ' + usd(neck) + '.' });
          add(j, { kind: 'pattern', group: nm + (top ? ' ↓' : ' ↑'), strong, dir: top ? -1 : 1, imp: strong ? 5 : 4, short: (strong ? '★ ' : '') + nm, title: nm + ' a následný break', txt: 'Close ' + usd(C[j]) + (top ? ' pod' : ' nad') + ' neckline ' + usd(neck) + '. Cíl podle výšky formace: ' + usd(top ? neck - (pa - neck) : neck + (neck - pa)) + '.' });
          pats.push({ kind: 'double', name: nm, strong, dir: top ? -1 : 1, start: a, end: j, peaks: [[a, pa], [b, pb]], neck: [a, neck, j, neck], brk: { i: j, p: C[j] }, target: top ? neck - (pa - neck) : neck + (neck - pa) });
          break;
        }
      }
    }
  };
  dbl(ph, true); dbl(pl, false);
  // RSI: návrat z extrému a divergence (P.rsi). Divergence = dva po sobě jdoucí potvrzené pivoty: cena udělala vyšší vrchol (nižší dno), RSI ne.
  // Značka až na svíčce potvrzení druhého pivotu (b + k) → bez pohledu do budoucnosti. Jen informace a karta Edge, ne do skóre / hierarchie / bota.
  const rs = rsi(C, P.rsi ? P.rsi.n : 14);
  if (P.rsi) {
    const R = P.rsi, f0r = v => Math.round(v);
    let lo = -99, lh = -99;
    for (let i = R.n + 2; i <= last; i++) {
      if (rs[i - 1] == null) continue;
      if (rs[i - 1] < R.os && rs[i] >= R.os && i - lo > R.gap) { lo = i; add(i, { kind: 'rsi', group: 'RSI z přeprodání ↑', dir: 1, imp: 3, short: 'RSI ↑', title: 'RSI se vrátilo z přeprodání (nad ' + R.os + ')', txt: 'RSI ' + f0r(rs[i - 1]) + ' → ' + f0r(rs[i]) + ', close ' + usd(C[i]) + '.' }); }
      if (rs[i - 1] > R.ob && rs[i] <= R.ob && i - lh > R.gap) { lh = i; add(i, { kind: 'rsi', group: 'RSI z překoupení ↓', dir: -1, imp: 3, short: 'RSI ↓', title: 'RSI se vrátilo z překoupení (pod ' + R.ob + ')', txt: 'RSI ' + f0r(rs[i - 1]) + ' → ' + f0r(rs[i]) + ', close ' + usd(C[i]) + '.' }); }
    }
    const div = (Pv, top) => {
      let lastJ = -99;
      for (let x = 1; x < Pv.length; x++) {
        const a = Pv[x - 1], b = Pv[x], j = b + k;
        if (j > last || b - a < R.div[0] || b - a > R.div[1] || rs[a] == null || rs[b] == null || j - lastJ <= R.gap) continue;
        const pa = top ? H[a] : L[a], pb = top ? H[b] : L[b];
        const ok = top ? pb > pa && rs[b] < rs[a] - R.divMin && rs[a] >= R.ob - R.divZone : pb < pa && rs[b] > rs[a] + R.divMin && rs[a] <= R.os + R.divZone;
        if (!ok) continue;
        lastJ = j;
        add(j, { kind: 'rsi', group: top ? 'RSI divergence ↓' : 'RSI divergence ↑', dir: top ? -1 : 1, imp: 3, short: top ? 'Div ↓' : 'Div ↑',
          title: (top ? 'Medvědí' : 'Býčí') + ' divergence RSI', txt: (top ? 'Vyšší vrchol ' : 'Nižší dno ') + usd(pb) + ' (předtím ' + usd(pa) + '), RSI ' + f0r(rs[b]) + ' (předtím ' + f0r(rs[a]) + ') – impuls slábne.' });
      }
    };
    div(ph, true); div(pl, false);
  }
  // Trojúhelníky a klíny
  let busy = -1;
  for (let h = 2; h < ph.length; h++) {
    const hs = ph.slice(h - 2, h + 1), s = hs[0], e = hs[2];
    if (e - s < 10 || e - s > 90 || s <= busy) continue;
    const ls = pl.filter(i => i >= s - 3 && i <= e + 3).slice(-3);
    if (ls.length < 2) continue;
    const U = fit(hs, H), D = fit(ls, L);
    if (hs.some(i => Math.abs(H[i] - U.at(i)) / H[i] > P.fit) || ls.some(i => Math.abs(L[i] - D.at(i)) / L[i] > P.fit)) continue;
    const st = Math.min(s, ls[0]), en = Math.max(e, ls[ls.length - 1]), w0 = U.at(st) - D.at(st), w1 = U.at(en) - D.at(en);
    if (!(w0 > 0 && w1 > 0 && w1 < w0 * 0.75)) continue;
    const su = U.m / C[en], sd = D.m / C[en], fl = x => Math.abs(x) < P.flat;
    let type, bias;
    if (fl(su) && sd > 0) { type = 'Vzestupný trojúhelník'; bias = 1; }
    else if (su < 0 && fl(sd)) { type = 'Sestupný trojúhelník'; bias = -1; }
    else if (su < 0 && sd > 0) { type = 'Symetrický trojúhelník'; bias = 0; }
    else if (su > 0 && sd > 0) { type = 'Rostoucí klín'; bias = -1; }
    else if (su < 0 && sd < 0) { type = 'Klesající klín'; bias = 1; }
    else continue;
    let j = -1, dir = 0;
    for (let q = en + k; q <= Math.min(en + 25, last); q++) {   // pivoty hran jsou potvrzené až po k svíčkách
      if (U.at(q) <= D.at(q)) break;
      if (C[q] > U.at(q) * 1.003) { j = q; dir = 1; break; }
      if (C[q] < D.at(q) * 0.997) { j = q; dir = -1; break; }
    }
    const touches = hs.length + ls.length;
    if (j < 0) {
      if (en >= last - 15 && U.at(last) > D.at(last)) {
        // protáhnout hrany až k vrcholu (průsečíku), nejvýš 40 svíček do budoucna
        const dm = U.m - D.m, apex = dm < 0 ? Math.min(Math.round(st + (U.at(st) - D.at(st)) / -dm), n - 1 + 40) : n - 1 + 20;
        pats.push({ kind: 'two', name: type, forming: true, strong: true, dir: 0, start: st, end: apex, up: [st, U.at(st), apex, U.at(apex)], lo: [st, D.at(st), apex, D.at(apex)], upper: U.at(n - 1), lower: D.at(n - 1) });
        add(en, { kind: 'forming', dir: 0, imp: 4, short: 'Tvoří se: ' + type, title: type + ' – tvoří se', txt: 'Horní hrana teď ~' + usd(U.at(n - 1)) + ', dolní ~' + usd(D.at(n - 1)) + '. Čekej na close mimo formaci.', upper: U.at(n - 1), lower: D.at(n - 1) });
        busy = en;
      }
      continue;
    }
    const strong = (volOk(j) ? 1 : 0) + (touches >= 5 ? 1 : 0) + (bias === dir ? 1 : 0) >= 2;
    add(j, { kind: 'pattern', group: type + (dir > 0 ? ' ↑' : ' ↓'), strong, dir, imp: strong ? 5 : 4, short: (strong ? '★ ' : '') + type, title: type + ' a break ' + (dir > 0 ? 'nahoru' : 'dolů'), txt: touches + ' dotyků hran' + (volOk(j) ? ', break s vysokým objemem' : '') + (bias && bias !== dir ? ', break proti typickému směru' : '') + '.' });
    const ht = U.at(st) - D.at(st);
    pats.push({ kind: 'two', name: type, strong, dir, start: st, end: j, up: [st, U.at(st), j, U.at(j)], lo: [st, D.at(st), j, D.at(j)], brk: { i: j, p: C[j] }, target: dir > 0 ? U.at(j) + ht : D.at(j) - ht });
    busy = j;
  }

  // Důležité úrovně (shluky pivotů za posledních 365 svíček)
  // hi/lo = kolik dotyků bylo vrcholů / den; last = index posledního dotyku; ath = úroveň u historického maxima
  const from = Math.max(0, n - 365), lv = [], maxH = mx(H);
  const pts = [...ph.map(i => ({ p: H[i], hi: 1, lo: 0, i })), ...pl.map(i => ({ p: L[i], hi: 0, lo: 1, i }))].filter(x => x.i >= from).sort((a, b) => a.p - b.p);
  for (const x of pts) {
    const g = lv[lv.length - 1];
    if (g && Math.abs(x.p - g.p) / g.p < P.cl) { g.s += x.p; g.n++; g.p = g.s / g.n; g.hi += x.hi; g.lo += x.lo; g.last = Math.max(g.last, x.i); }
    else lv.push({ p: x.p, s: x.p, n: 1, hi: x.hi, lo: x.lo, last: x.i });
  }
  const levels = lv.filter(l => l.n >= 2).map(l => ({ p: l.p, n: l.n, hi: l.hi, lo: l.lo, lastT: c[l.last].time, ath: Math.abs(l.p - maxH) / maxH < P.cl }));

  // Swingy pro plán obchodu: potvrzené pivoty za posledních P.swb svíček, které cena od té doby nepřekonala (neprolomený vrchol / dno)
  // a neleží do P.cl od úrovně ani jiného swingu (novější má přednost). Slabší než úrovně → jen plán obchodu a tenká čára v grafu,
  // NE R/S, upozornění, skóre ani hierarchie (ty berou jen levels).
  const swings = [];
  if (P.swb) {
    const near = v => levels.some(l => Math.abs(l.p - v) / v < P.cl) || swings.some(l => Math.abs(l.p - v) / v < P.cl);
    [...ph.filter(i => i >= n - P.swb).map(i => ({ i, p: H[i], hi: 1 })), ...pl.filter(i => i >= n - P.swb).map(i => ({ i, p: L[i], hi: 0 }))]
      .sort((a, b) => b.i - a.i)
      .forEach(x => {
        const after = (x.hi ? H : L).slice(x.i + 1);
        if (x.hi ? mx(after) >= x.p : mn(after) <= x.p) return;
        if (!near(x.p)) swings.push({ p: x.p, n: 1, hi: x.hi, lo: 1 - x.hi, swing: true, lastT: c[x.i].time });
      });
  }

  // Fibonacci posledního pohybu (P.fib) a označení úrovní / swingů, které leží do P.cl × P.fib.tag od fib návratu (l.fib = poměr) – „+fib“ v grafu a v plánu
  const fib = P.fib ? fibLeg(c, n - 1, P.fib.bars, atr[n - 2] ?? atr[n - 1], P.fib) : null;
  if (fib) levels.concat(swings).forEach(l => { const f = fib.lv.filter(x => !x.ext && Math.abs(x.p - l.p) / l.p < P.cl * (P.fib.tag ?? 1)).sort((a, b) => Math.abs(a.p - l.p) - Math.abs(b.p - l.p))[0]; if (f) l.fib = f.r; });

  // Externí události (fundament, sentiment) do svíček timeframe
  (opts.ext || []).forEach(e => {
    if (e.t < c[0].time || e.t > c[n - 1].time + opts.dur) return;
    let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (c[m].time <= e.t) lo = m; else hi = m - 1; }
    ev.push({ ...e, i: lo, t: c[lo].time, ot: e.t });
  });

  const best = {}; ev.forEach(e => { const key = e.i + e.layer; if (!best[key] || best[key].imp < e.imp) best[key] = e; });
  return { ev: Object.values(best).sort((a, b) => a.t - b.t), levels, swings, m50, m200, atr, pats, rsi: rs, fib };
}

// Fibonacci posledního pohybu: maximum a minimum za posledních bars svíček do indexu i (včetně). Pohyb nahoru = minimum je dřív než maximum.
// Úrovně návratu jdou od konce pohybu zpět (nahoru: max − r × rozsah), extenze za konec pohybu (nahoru: min + e × rozsah).
// Pohyb menší než minLegAtr × atr → null. Vrací { up, hi, lo, i0 (začátek), i1 (konec), lv: [{ r, p, ext }] }.
export function fibLeg(c, i, bars, atr, F) {
  const a = Math.max(0, i - bars + 1); let hi = -Infinity, lo = Infinity, hiI = -1, loI = -1;
  for (let j = a; j <= i; j++) { if (c[j].high > hi) { hi = c[j].high; hiI = j; } if (c[j].low < lo) { lo = c[j].low; loI = j; } }
  const rng = hi - lo;
  if (!(rng > 0) || hiI === loI || (atr && F.minLegAtr && rng < F.minLegAtr * atr)) return null;
  const up = loI < hiI;
  const lv = [...(F.ret || []).map(r => ({ r, p: up ? hi - r * rng : lo + r * rng, ext: false })), ...(F.ext || []).map(r => ({ r, p: up ? lo + r * rng : hi - r * rng, ext: true }))];
  return { up, hi, lo, i0: up ? loI : hiI, i1: up ? hiI : loI, lv };
}

// Události z derivátů (vrstva 'der'). d = { fund: [{t, r}], oi: [{t, v}], ls: [{t, r}] }, D = DERIV z configu.
// Funding se zprůměruje po dnech (UTC). Edge 2022–2026: vysoký funding = pokračování býčího trendu (↑), záporný = kontra short squeeze (↑).
export function derivEvents(d, D) {
  const ev = [], day = t => Math.floor(t / 86400) * 86400, pctf = r => (r * 100).toFixed(3).replace('.', ',') + ' %';
  const byDay = new Map();
  (d.fund || []).forEach(x => { const k = day(x.t), g = byDay.get(k) || { s: 0, n: 0 }; g.s += x.r; g.n++; byDay.set(k, g); });
  let st = 0;
  [...byDay.entries()].sort((a, b) => a[0] - b[0]).forEach(([t, g]) => {
    const a = g.s / g.n, now = a >= D.fundHigh ? 1 : a <= D.fundLow ? -1 : 0;
    if (now && now !== st) ev.push(now > 0
      ? { t, layer: 'der', group: 'Vysoký funding ↑', dir: 1, imp: 3, short: 'Funding +', title: 'Vysoký funding (Ø ' + pctf(a) + ' / 8 h)', txt: 'Longy platí shortům – silná poptávka po páce. Historicky u BTC spíš pokračování růstu, ale roste riziko prudkého výplachu.' }
      : { t, layer: 'der', group: 'Záporný funding ↑', dir: 1, imp: 3, short: 'Funding −', title: 'Záporný funding (Ø ' + pctf(a) + ' / 8 h)', txt: 'Shorty platí longům – přeplněné shorty, roste riziko short squeeze.' });
    st = now;
  });
  const oi = (d.oi || []).slice().sort((a, b) => a.t - b.t);
  for (let i = 1; i < oi.length; i++) {
    const ch = oi[i].v / oi[i - 1].v - 1;
    if (ch >= D.oiJump) ev.push({ t: day(oi[i].t), layer: 'der', dir: 0, imp: 3, short: 'OI +' + Math.round(ch * 100) + ' %', title: 'Skok open interest (+' + Math.round(ch * 100) + ' % za den)', txt: 'Do trhu přitekla nová páka – pohyb může zesílit oběma směry.' });
    if (ch <= -D.oiJump) ev.push({ t: day(oi[i].t), layer: 'der', dir: 0, imp: 3, short: 'OI ' + Math.round(ch * 100) + ' %', title: 'Propad open interest (' + Math.round(ch * 100) + ' % za den)', txt: 'Pozice se zavíraly nebo likvidovaly – páka z trhu odešla.' });
  }
  let ls0 = 0;
  (d.ls || []).slice().sort((a, b) => a.t - b.t).forEach(x => {
    const now = x.r >= D.lsHigh ? 1 : x.r <= D.lsLow ? -1 : 0;
    if (now && now !== ls0) ev.push(now > 0
      ? { t: day(x.t), layer: 'der', group: 'Přeplněné longy (L/S)', dir: -1, imp: 3, short: 'L/S ' + x.r.toFixed(2).replace('.', ','), title: 'Přeplněné longy – poměr long/short účtů ' + x.r.toFixed(2).replace('.', ','), txt: 'Většina účtů je long – kontra signál dolů.' }
      : { t: day(x.t), layer: 'der', group: 'Přeplněné shorty (L/S)', dir: 1, imp: 3, short: 'L/S ' + x.r.toFixed(2).replace('.', ','), title: 'Přeplněné shorty – poměr long/short účtů ' + x.r.toFixed(2).replace('.', ','), txt: 'Většina účtů je short – kontra signál nahoru.' });
    ls0 = now;
  });
  return ev;
}

// Události z ETF toků (vrstva 'fund'). days = [{ d: 'YYYY-MM-DD', f: čistý tok v USD }] (rostoucí), E = ETF z configu.
// Čas události = den po obchodním dni (data jsou známá až po zavření US trhu).
export function etfEvents(days, E) {
  const ev = [], bn = v => (v >= 0 ? '+' : '−') + (Math.abs(v) / 1e9).toFixed(2).replace('.', ',') + ' mld. $';
  let lastWeek = -99, lastBig = { 1: -99, '-1': -99 };
  days.forEach((x, k) => {
    const t = Date.parse(x.d + 'T00:00:00Z') / 1000 + 86400, sd = x.f > 0 ? 1 : -1;
    if (Math.abs(x.f) >= E.bigDay && k - lastBig[sd] >= E.gap && (lastBig[sd] = k, true)) ev.push({ t, layer: 'fund', group: x.f > 0 ? 'ETF velký příliv ↑' : 'ETF velký odliv ↓', dir: x.f > 0 ? 1 : -1, imp: 3,
      short: 'ETF ' + bn(x.f), title: (x.f > 0 ? 'Velký příliv do' : 'Velký odliv z') + ' BTC ETF (' + bn(x.f) + ' za ' + x.d.split('-').reverse().join('. ').replace(/^0/, '') + ')',
      txt: 'Čistý tok všech US spot Bitcoin ETF za jeden obchodní den.' });
    if (k >= E.weekDays - 1 && k - lastWeek >= E.weekDays) {
      const w = days.slice(k - E.weekDays + 1, k + 1).reduce((a, y) => a + y.f, 0);
      if (Math.abs(w) >= E.week) { lastWeek = k; ev.push({ t, layer: 'fund', group: w > 0 ? 'ETF týdenní příliv ↑' : 'ETF týdenní odliv ↓', dir: w > 0 ? 1 : -1, imp: 4,
        short: 'ETF ' + E.weekDays + 'd ' + bn(w), title: 'ETF za ' + E.weekDays + ' obchodních dní ' + bn(w), txt: (w > 0 ? 'Silná poptávka institucí přes ETF.' : 'Instituce přes ETF prodávají.') }); }
    }
  });
  return ev;
}

// Události ze zpráv (vrstva 'fund'). days = [{ d: 'YYYY-MM-DD', score, summary }] – Claude skóre titulků za předchozích 24 h,
// hodnoceno ráno dne d → značka na svíčce dne d (známo před jejím zavřením).
export function newsEvents(days, N) {
  return (days || []).filter(x => x && typeof x.score === 'number' && Math.abs(x.score) >= N.minAbs).map(x => ({
    t: Date.parse(x.d + 'T00:00:00Z') / 1000, layer: 'fund', group: x.score > 0 ? 'Zprávy pozitivní ↑' : 'Zprávy negativní ↓', dir: x.score > 0 ? 1 : -1,
    imp: Math.abs(x.score) >= 1.5 ? 4 : 3, short: 'Zprávy ' + (x.score > 0 ? '+' : '') + x.score.toFixed(1).replace('.', ','),
    title: 'Zprávy dne: ' + (x.score > 0 ? 'pozitivní' : 'negativní') + ' (Claude ' + (x.score > 0 ? '+' : '') + x.score.toFixed(1).replace('.', ',') + ')', txt: x.summary || '' }));
}

// Vyhodnocení edge: pro každou skupinu signálů výnos ve směru signálu po H svíčkách (od close signální svíčky),
// úspěšnost (výnos > 0) a srovnání s náhodnou svíčkou (průměrný výnos všech svíček ve stejném směru).
// hz = horizonty v počtu svíček, např. [1, 3, 7, 30]
export function edgeStats(c, ev, hz) {
  const C = c.map(x => x.close), n = C.length, ret = (i, h) => i + h < n ? C[i + h] / C[i] - 1 : null;
  const base = {};
  hz.forEach(h => { let s = 0, k = 0, up = 0; for (let i = 0; i + h < n; i++) { const r = ret(i, h); s += r; k++; if (r > 0) up++; } base[h] = { avg: k ? s / k : 0, upRate: k ? up / k : 0 }; });
  const groups = {};
  ev.filter(e => e.group && e.dir && e.i != null).forEach(e => {
    const g = groups[e.group] || (groups[e.group] = { group: e.group, dir: e.dir, layer: e.layer, n: 0, h: {} });
    g.n++;
    hz.forEach(h => {
      const r = ret(e.i, h); if (r == null) return;
      const x = g.h[h] || (g.h[h] = { k: 0, sum: 0, win: 0, gain: 0, loss: 0 });
      const d = r * e.dir; x.k++; x.sum += d; if (d > 0) { x.win++; x.gain += d; } else x.loss -= d;
    });
  });
  const rows = Object.values(groups).map(g => {
    const out = { group: g.group, dir: g.dir, layer: g.layer, n: g.n };
    hz.forEach(h => {
      const x = g.h[h]; const b = base[h];
      // payoff = průměrný zisk / průměrná ztráta (pro Kellyho)
      out[h] = x && x.k ? { k: x.k, avg: x.sum / x.k, win: x.win / x.k, edge: x.sum / x.k - b.avg * g.dir, baseWin: g.dir > 0 ? b.upRate : 1 - b.upRate,
        payoff: x.win && x.k - x.win ? (x.gain / x.win) / (x.loss / (x.k - x.win)) : null } : null;
    });
    return out;
  });
  return { rows, base };
}

// Pythia skóre. data = { '4h': {A, c}, '1d': {A, c}, '1w': {A, c} } (chybějící TF se přeskočí), fg = aktuální Fear & Greed, S = SCORE z configu.
// Vrací { score 0–100, bias 1/-1/0, label, tf: {tf: {score, dir}}, parts: [{text, pts}] }.
export function pythiaScore(data, fg, S) {
  const parts = [], tf = {}, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  let trend = 0, wsum = 0, sig = 0;
  for (const k of ['4h', '1d', '1w']) {
    const d = data[k]; if (!d) continue;
    const { A, c } = d, i = c.length - 1, p = c[i].close, m50 = A.m50[i], m200 = A.m200[i];
    let t = 0;
    if (m200) { t += p > m200 ? 1 : -1; if (m50) t += m50 > m200 ? 1 : -1; }
    if (m50) t += p > m50 ? 0.5 : -0.5;
    const max = m200 ? 2.5 : 0.5;
    tf[k] = { score: t / max, dir: t / max > 0.2 ? 1 : t / max < -0.2 ? -1 : 0 };
    trend += S.tfWeight[k] * (t / max); wsum += S.tfWeight[k];
    // čerstvé signály vážené podle edge
    if (k !== '1w') {
      const since = c[Math.max(0, i - S.recentBars[k])].time, f = k === '1d' ? 1 : 0.5;
      A.ev.filter(e => e.t >= since && e.group && S.signals[e.group] != null).forEach(e => {
        const pts = S.signals[e.group] * f; sig += pts;
        parts.push({ text: e.group + ' (' + k.toUpperCase() + ')', pts });
      });
    }
  }
  trend = wsum ? trend / wsum : 0;
  const sigMix = clamp(sig / 3, -1, 1);
  const fgMix = fg == null ? 0 : fg <= S.fgLow ? 1 : fg >= S.fgHigh ? -1 : 0;
  parts.unshift({ text: 'Trend 4H/1D/1W (MA50, MA200)', pts: trend * S.mix.trend * 50 });
  if (fgMix) parts.push({ text: 'Fear & Greed ' + fg + (fgMix > 0 ? ' – extrémní strach (kontra)' : ' – extrémní chamtivost (kontra)'), pts: fgMix * S.mix.fg * 50 });
  const raw = S.mix.trend * trend + S.mix.signals * sigMix + S.mix.fg * fgMix;
  const score = Math.round(50 + 50 * clamp(raw, -1, 1));
  const bias = score >= S.long ? 1 : score <= S.short ? -1 : 0;
  const dirs = Object.values(tf).map(x => x.dir), agree = dirs.length > 1 && dirs.every(x => x !== 0 && x === dirs[0]);
  return { score, bias, label: bias > 0 ? 'Long' : bias < 0 ? 'Short' : 'Neutrál', tf, agree, parts };
}

// Role úrovně vůči aktuální ceně: nad cenou rezistence / prolomená podpora, pod cenou podpora / prolomená rezistence
export function levelRole(l, above) {
  if (l.round) return 'psychologická úroveň';
  if (l.ath) return 'ATH zóna';
  if (above) return l.lo > l.hi ? 'prolomená podpora' : 'rezistence';
  return l.hi > l.lo ? 'prolomená rezistence' : 'podpora';
}

// Nejbližší úrovně nad a pod cenou
export function nearLevels(A, p) {
  return {
    p,
    above: A.levels.filter(l => l.p > p).sort((a, b) => a.p - b.p),
    below: A.levels.filter(l => l.p < p).sort((a, b) => b.p - a.p)
  };
}

// ======================= Hierarchie timeframů 1W → 1D → 4H =======================
// 1W určí povolený směr (režim), 1D vybere strategii (trend / boční trh / čekat), 4H dá vstupní signál.
// Každá nižší úroveň respektuje vyšší. Prahy v MTF (config.js). Používá jen UZAVŘENÉ svíčky.

export const ema = (a, n) => {
  const k = 2 / (n + 1), out = new Array(a.length).fill(null); let e = null, s = 0;
  for (let i = 0; i < a.length; i++) {
    if (i < n - 1) { s += a[i]; continue; }
    e = i === n - 1 ? (s + a[i]) / n : a[i] * k + e * (1 - k); out[i] = e;
  }
  return out;
};
// RSI (Wilder)
export function rsi(C, n = 14) {
  const out = new Array(C.length).fill(null); let g = 0, l = 0;
  for (let i = 1; i < C.length; i++) {
    const d = C[i] - C[i - 1], up = Math.max(d, 0), dn = Math.max(-d, 0);
    if (i <= n) { g += up / n; l += dn / n; if (i < n) continue; }
    else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; }
    out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
  }
  return out;
}
// ADX (Wilder) – síla trendu bez ohledu na směr
export function adx(c, n = 14) {
  const N = c.length, out = new Array(N).fill(null); let tr = 0, pd = 0, md = 0, ax = null, dxs = [];
  for (let i = 1; i < N; i++) {
    const h = c[i].high, l = c[i].low, pc = c[i - 1].close, upM = h - c[i - 1].high, dnM = c[i - 1].low - l;
    const t = Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc)), p = upM > dnM && upM > 0 ? upM : 0, m = dnM > upM && dnM > 0 ? dnM : 0;
    if (i <= n) { tr += t; pd += p; md += m; if (i < n) continue; }
    else { tr = tr - tr / n + t; pd = pd - pd / n + p; md = md - md / n + m; }
    const pdi = tr ? 100 * pd / tr : 0, mdi = tr ? 100 * md / tr : 0, dx = pdi + mdi ? 100 * Math.abs(pdi - mdi) / (pdi + mdi) : 0;
    if (ax == null) { dxs.push(dx); if (dxs.length === n) ax = dxs.reduce((a, b) => a + b, 0) / n; }
    else ax = (ax * (n - 1) + dx) / n;
    out[i] = ax;
  }
  return out;
}
// Bollingerova pásma
export function bands(C, n = 20, k = 2) {
  const mid = sma(C, n), up = [], lo = [];
  C.forEach((_, i) => { if (mid[i] == null) { up.push(null); lo.push(null); return; }
    let v = 0; for (let j = i - n + 1; j <= i; j++) v += (C[j] - mid[i]) ** 2; const sd = Math.sqrt(v / n); up.push(mid[i] + k * sd); lo.push(mid[i] - k * sd); });
  return { mid, up, lo };
}
// Složení 4H svíček do 1D / 1W (Binance: den od 00:00 UTC, týden od pondělí 00:00 UTC)
export function aggregate(c, sec) {
  const off = sec === 604800 ? 345600 : 0, out = [];   // týden od pondělí, ostatní od 00:00 UTC
  for (const x of c) {
    const t = Math.floor((x.time - off) / sec) * sec + off, g = out[out.length - 1];
    if (g && g.time === t) { g.high = Math.max(g.high, x.high); g.low = Math.min(g.low, x.low); g.close = x.close; g.volume += x.volume; }
    else out.push({ time: t, open: x.open, high: x.high, low: x.low, close: x.close, volume: x.volume });
  }
  return out;
}

// Sloučení parametrů strategie: kopie základu (MTF) + změny (over), hloubkově pro objekty, pole a ostatní se přepíší
export function mtfMerge(base, over) {
  const out = Array.isArray(base) ? base.slice() : { ...base };
  for (const k in over || {}) out[k] = over[k] && typeof over[k] === 'object' && !Array.isArray(over[k]) && base[k] && typeof base[k] === 'object' ? mtfMerge(base[k], over[k]) : over[k];
  return out;
}
// Timeframy strategie: hi = směr, mid = strategie, lo = vstup (výchozí 1W → 1D → 4H). Hodnoty v sekundách / popisky.
export const mtfDur = M => M.dur || { hi: 604800, mid: 86400, lo: 14400 };
export const mtfLbl = M => M.lbl || { hi: '1W', mid: '1D', lo: '4H' };

// Předpočítané indikátory pro všechny tři timeframy (c4 / cD / cW = svíčky 4H / 1D / 1W, rostoucí čas)
export function mtfPrepare(c4, cD, cW, M, fund = null) {
  const cl = c => c.map(x => x.close), C4 = cl(c4), CD = cl(cD), CW = cl(cW);
  const atrD = atrf(cD, 14), rel = atrD.map((a, i) => a == null ? null : a / CD[i]);
  return {
    c4, cD, cW,
    h4: { ef: ema(C4, M.h4.ema[0]), es: ema(C4, M.h4.ema[1]), rsi: rsi(C4, 14), atr: atrf(c4, 14), bb: bands(C4, M.range.bb, M.range.bbK) },
    d: { ef: ema(CD, M.d.ema[0]), es: ema(CD, M.d.ema[1]), adx: adx(cD, 14), rel },
    w: { ef: ema(CW, M.w.ema[0]), es: ema(CW, M.w.ema[1]), rsi: rsi(CW, 14) },
    fund: fund && fund.length ? fund.slice().sort((a, b) => a.t - b.t) : null,  // funding [{t, r}] (8h sazby) – pro filtr MTF.fund
    lv: {}  // denní úrovně podle indexu uzavřeného dne (počítá se líně, jen když je zapnutý filtr úrovní)
  };
}
// Denní úrovně (shluky pivotů z analyze) k uzavřenému dni di – posledních lvl.bars dní
function mtfLevels(X, di, M) {
  if (X.lv[di]) return X.lv[di];
  const sl = X.cD.slice(Math.max(0, di - M.lvl.bars + 1), di + 1);
  return X.lv[di] = analyze(sl.concat([sl[sl.length - 1]]), { par: M.lvl.par, dur: mtfDur(M).mid, ext: [] }).levels.map(l => l.p);
}
// index poslední svíčky, která je k času t uzavřená
function lastClosed(c, dur, t) {
  let lo = 0, hi = c.length - 1, r = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (c[m].time + dur <= t) { r = m; lo = m + 1; } else hi = m - 1; }
  return r;
}

// Rozhodnutí v čase uzavření 4H svíčky i. Vrací kroky W/D/4H (pro kartu), povolený směr, násobek rizika a případný signál.
export function mtfAt(X, i, M) {
  const { c4, cD, cW, h4, d, w } = X, D = mtfDur(M), Lb = mtfLbl(M), now = c4[i].time + D.lo, f0 = v => _nf.format(Math.round(v));
  const out = { t: c4[i].time, w: null, d: null, h4: null, side: 0, risk: 0, sides: [], signal: null };
  // --- 1W: režim ---
  const wi = lastClosed(cW, D.hi, now);
  if (wi < 0 || w.es[wi] == null) { out.w = { dir: 0, label: 'málo dat', why: 'chybí 50 týdnů historie' }; return out; }
  const wc = cW[wi].close, wf = w.ef[wi], ws = w.es[wi];
  const wDir = wc > wf && wf > ws ? 1 : wc < wf && wf < ws ? -1 : 0;
  out.w = { dir: wDir, label: wDir > 0 ? 'Býčí' : wDir < 0 ? 'Medvědí' : 'Neutrální', rsi: w.rsi[wi],
    why: 'close ' + f0(wc) + (wc > wf ? ' nad' : ' pod') + ' EMA' + M.w.ema[0] + ' (' + f0(wf) + '), EMA' + M.w.ema[0] + (wf > ws ? ' nad' : ' pod') + ' EMA' + M.w.ema[1] + ' (' + f0(ws) + ')' };
  // --- 1D: strategie ---
  const di = lastClosed(cD, D.mid, now);
  if (di < M.d.volLook || d.adx[di] == null || d.es[di] == null) { out.d = { strat: 'none', label: 'málo dat', why: '' }; return out; }
  const dc = cD[di].close, df = d.ef[di], ds = d.es[di], ax = d.adx[di];
  const dDir = dc > ds && df > ds ? 1 : dc < ds && df < ds ? -1 : 0;
  const win = d.rel.slice(di - M.d.volLook + 1, di + 1).filter(x => x != null), rank = win.filter(x => x <= d.rel[di]).length / win.length;
  const strat = rank >= M.d.volExtreme ? 'extreme' : ax >= M.d.adxTrend ? 'trend' : ax <= M.d.adxRange ? 'range' : 'weak';
  out.d = { strat, dir: dDir, adx: ax, volRank: rank,
    label: { extreme: 'Extrémní volatilita', trend: 'Trend', range: 'Boční trh', weak: 'Slabý trend' }[strat],
    why: 'ADX ' + ax.toFixed(0) + ', směr ' + (dDir > 0 ? '↑' : dDir < 0 ? '↓' : '—') + ' (EMA' + M.d.ema[0] + '/' + M.d.ema[1] + '), volatilita ' + Math.round(rank * 100) + '. percentil' };
  // --- povolený směr a riziko ---
  let side = 0, risk = 0, rule;
  if (strat === 'extreme') rule = 'extrémní volatilita – neobchodovat';
  else if (strat === 'range') {
    out.sides = wDir ? [wDir] : [1, -1]; risk = M.risk.range;
    rule = 'boční trh – návrat od hran pásma' + (wDir ? ', jen ' + (wDir > 0 ? 'Long' : 'Short') + ' (' + Lb.hi + ')' : ', oba směry');
  } else {
    if (wDir && dDir === wDir) { side = wDir; risk = strat === 'trend' ? M.risk.full : M.risk.half; rule = Lb.hi + ' i ' + Lb.mid + ' souhlasí'; }
    else if (wDir && dDir === -wDir) rule = 'rozpor ' + Lb.hi + ' × ' + Lb.mid + ' – čekat';
    else if (wDir) { side = wDir; risk = M.risk.half; rule = Lb.mid + ' bez směru – poloviční riziko'; }
    else if (dDir) { side = dDir; risk = M.risk.half; rule = Lb.hi + ' neutrální – poloviční riziko'; }
    else rule = 'bez směru';
    if (side) out.sides = [side];
  }
  // filtr fundingu: průměr za posledních fund.days dní; Short se blokuje při záporném fundingu (přeplněné shorty → riziko squeeze),
  // Long při extrémně vysokém (maxLong, null = neblokovat). Bez dat v okně se filtr neuplatní.
  if (M.fund && M.fund.on && X.fund) {
    const a = X.fund.filter(f => f.t <= now && f.t > now - M.fund.days * 86400);
    if (a.length) {
      const avg = a.reduce((x, f) => x + f.r, 0) / a.length, pf = v => (v * 100).toFixed(4).replace('.', ',') + ' %';
      out.fund = avg;
      if (out.sides.includes(-1) && avg < M.fund.minShort) { out.sides = out.sides.filter(x => x > 0); rule += ' – Short blokován: funding Ø ' + pf(avg); }
      if (M.fund.maxLong != null && out.sides.includes(1) && avg > M.fund.maxLong) { out.sides = out.sides.filter(x => x < 0); rule += ' – Long blokován: funding Ø ' + pf(avg); }
      if (!out.sides.length) side = 0;
    }
  }
  if (M.sides === 'long' && out.sides.includes(-1)) { out.sides = out.sides.filter(x => x > 0); if (!out.sides.length) { side = 0; rule += ' – Short vypnutý (MTF.sides)'; } }
  if (!(risk > 0) && out.sides.length) { out.sides = []; side = 0; rule = strat === 'range' ? 'boční trh – čekat (návraty od hran vypnuté)' : rule.replace(' – poloviční riziko', '') + ' – čekat na shodu ' + Lb.hi + ' a ' + Lb.mid + ' v silném trendu'; }
  out.side = side; out.risk = out.sides.length ? risk : 0; out.rule = rule;
  // --- 4H: vstup ---
  const atr = h4.atr[i], x = c4[i];
  if (!out.sides.length || atr == null || h4.es[i] == null || h4.bb.lo[i] == null) { out.h4 = { why: out.sides.length ? 'málo dat' : 'nic – vyšší timeframe nepovolil obchod' }; return out; }
  const mk = (L, sl, tp1, tp2, kind, lim) => {
    const entry = lim ?? x.close, dist = Math.abs(entry - sl);
    if (dist < M.h4.minSlAtr * atr) sl = L ? entry - M.h4.minSlAtr * atr : entry + M.h4.minSlAtr * atr;
    const dd = Math.abs(entry - sl);
    if (dd > M.h4.maxSlAtr * atr) return { why: 'stop-loss by byl moc daleko (' + (dd / atr).toFixed(1) + ' ATR)' };
    const t1 = tp1 ?? (L ? entry + M.h4.tpR[0] * dd : entry - M.h4.tpR[0] * dd), t2 = tp2 ?? (L ? entry + M.h4.tpR[1] * dd : entry - M.h4.tpR[1] * dd);
    const rr = Math.abs(t1 - entry) / dd;
    if (rr < M.h4.minRR) return { why: 'cíl 1 jen ' + rr.toFixed(2).replace('.', ',') + ' R' };
    const trail = M.exit && M.exit.trailAtr > 0 && strat !== 'range';
    return { sig: { L, entry, sl, tp1: t1, tp2: trail && !M.exit.tp2 ? null : t2, trail, rr, kind, strat, risk: out.risk, how: lim != null ? 'limit' : 'market' } };
  };
  const notes = [];
  // časové okno vstupu (UTC hodiny [od, do) zavřené vstupní svíčky), např. jen hlavní seance EU/US
  if (M.h4.hours) { const hr = new Date(now * 1000).getUTCHours(), [h0, h1] = M.h4.hours; if (!(h0 <= h1 ? hr >= h0 && hr < h1 : hr >= h0 || hr < h1)) { out.h4 = { why: 'mimo obchodní hodiny (' + h0 + '–' + h1 + ' UTC)' }; return out; } }
  for (const s of out.sides) {
    const L = s > 0, from = Math.max(0, i - M.h4.pullBars + 1), seg = c4.slice(from, i + 1);
    let r;
    if (strat === 'range') {
      const prevOut = L ? c4[i - 1].close < h4.bb.lo[i - 1] : c4[i - 1].close > h4.bb.up[i - 1];
      const back = L ? x.close > h4.bb.lo[i] && x.close > x.open : x.close < h4.bb.up[i] && x.close < x.open;
      const rs = h4.rsi[i], rsOk = L ? rs <= M.range.rsiLong : rs >= M.range.rsiShort;
      if (!(prevOut && back && rsOk)) { notes.push((L ? 'Long' : 'Short') + ': čeká na návrat do Bollingerova pásma od ' + (L ? 'spodní' : 'horní') + ' hrany'); continue; }
      const ext = L ? Math.min(...seg.slice(-3).map(b => b.low)) : Math.max(...seg.slice(-3).map(b => b.high));
      r = mk(L, L ? ext - M.h4.slAtr * atr : ext + M.h4.slAtr * atr, h4.bb.mid[i], L ? h4.bb.up[i] : h4.bb.lo[i], 'Návrat od hrany pásma');
    } else {
      const ef = h4.ef[i], es = h4.es[i], rs = h4.rsi[i], side = L ? 'Long' : 'Short';
      const align = !M.h4.align || (L ? ef > es : ef < es);
      const rsOk = L ? rs >= M.h4.rsiLong[0] && rs <= M.h4.rsiLong[1] : rs >= M.h4.rsiShort[0] && rs <= M.h4.rsiShort[1];
      if (M.h4.entry === 'limit' || M.h4.entry === 'fib' || M.h4.entry === 'emafib') {
        // limitní příkaz u EMA20: cena je nad (Long) / pod (Short) EMA20, příkaz čeká na návrat; platí do další 4H svíčky
        // 'fib' = limit na fib návratu posledního 4H pohybu ve směru obchodu; 'emafib' = limit u EMA20 jen ve fib zóně (laboratoř)
        let lim = L ? ef * (1 + M.h4.touch) : ef * (1 - M.h4.touch), kind = 'Limit u EMA' + M.h4.ema[0] + ' v trendu';
        if (M.h4.entry !== 'limit') {
          const FB = M.h4.fib, F = fibLeg(c4, i, FB.bars, atr, FB);
          if (!F || F.up !== L) { notes.push(side + ': poslední 4H pohyb není ' + (L ? 'růst' : 'pokles') + ' (Fibonacci)'); continue; }
          const rg = F.hi - F.lo, fr = q => L ? F.hi - q * rg : F.lo + q * rg;
          if (M.h4.entry === 'fib') { lim = fr(FB.r); kind = 'Limit na fib ' + String(FB.r).replace('.', ',') + ' v trendu'; }
          else {
            const z1 = Math.min(fr(FB.zone[0]), fr(FB.zone[1])), z2 = Math.max(fr(FB.zone[0]), fr(FB.zone[1]));
            if (!(lim >= z1 * (1 - FB.tol) && lim <= z2 * (1 + FB.tol))) { notes.push(side + ': EMA' + M.h4.ema[0] + ' mimo fib zónu ' + f0(z1) + ' – ' + f0(z2)); continue; }
            kind = 'Limit u EMA' + M.h4.ema[0] + ' ve fib zóně';
          }
        }
        const above = L ? x.close > lim : x.close < lim;
        if (!(align && rsOk && above)) { notes.push(side + ': ' + (!align ? '4H EMA' + M.h4.ema[0] + ' je ' + (L ? 'pod' : 'nad') + ' EMA' + M.h4.ema[1] : !rsOk ? 'RSI ' + rs.toFixed(0) + ' mimo pásmo' : 'cena je u limitu ' + f0(lim) + ' – čeká na odraz')); continue; }
        const ext = L ? Math.min(lim, ...seg.map(b => b.low)) : Math.max(lim, ...seg.map(b => b.high));
        r = mk(L, L ? ext - M.h4.slAtr * atr : ext + M.h4.slAtr * atr, null, null, kind, lim);
      } else {
        let touched = false; for (let j = from; j <= i; j++) if (h4.ef[j] != null && (L ? c4[j].low <= h4.ef[j] * (1 + M.h4.touch) : c4[j].high >= h4.ef[j] * (1 - M.h4.touch))) touched = true;
        const conf = L ? x.close > ef && x.close > x.open : x.close < ef && x.close < x.open;
        if (!(touched && conf && align && rsOk)) {
          notes.push(side + ': ' + (!align ? '4H EMA' + M.h4.ema[0] + ' je ' + (L ? 'pod' : 'nad') + ' EMA' + M.h4.ema[1] : !touched ? 'čeká na návrat k EMA' + M.h4.ema[0] + ' (' + f0(ef) + ')' : !conf ? 'čeká na potvrzující svíčku ' + (L ? 'nad' : 'pod') + ' EMA' + M.h4.ema[0] : 'RSI ' + rs.toFixed(0) + ' mimo pásmo'));
          continue;
        }
        const ext = L ? Math.min(...seg.map(b => b.low)) : Math.max(...seg.map(b => b.high));
        r = mk(L, L ? ext - M.h4.slAtr * atr : ext + M.h4.slAtr * atr, null, null, 'Návrat k EMA' + M.h4.ema[0] + ' v trendu');
      }
      // filtr úrovní: denní rezistence (Long) / podpora (Short) mezi vstupem a cílem 1 → nevstupovat
      if (r.sig && M.lvl && M.lvl.on) {
        const g = r.sig, wall = mtfLevels(X, di, M).filter(p => L ? p > g.entry && p < g.tp1 : p < g.entry && p > g.tp1).sort((a, b) => L ? a - b : b - a)[0];
        if (wall != null) r = { why: (L ? 'rezistence ' : 'podpora ') + f0(wall) + ' před cílem 1 (' + f0(g.tp1) + ')' };
      }
    }
    if (r.sig) { out.signal = r.sig; break; }
    notes.push((L ? 'Long' : 'Short') + ': ' + r.why);
  }
  out.h4 = { why: out.signal ? (out.signal.L ? 'Long' : 'Short') + ' – ' + out.signal.kind : notes.join(' · ') };
  return out;
}

// Skluz (likvidita): tržní vstup a výstup stopem (stop-market) se plní o slipPct % hůř. Když svíčka otevře už za stopem (gap /
// kaskáda likvidací), plní se na open, ne na úrovni stopu. Limitní vstup a cíle (limitní příkazy) jsou bez skluzu.
export const slipPx = (px, buy, pct) => px * (1 + (buy ? 1 : -1) * (pct || 0) / 100);
export const stopPx = (b, sl, L, pct) => slipPx(L ? Math.min(sl, b.open) : Math.max(sl, b.open), !L, pct);

// Náklady (COST v config.js): poplatek jako zlomek – maker = limitní příkaz (vstup limitem, cíl), taker = tržní vstup, stop, výstup časem.
// Bez C (starší volání) 0,04 % obě strany.
export const feeOf = (C, maker) => (C ? (maker ? C.maker : C.taker) : 0.04) / 100;
// Funding: index 8h sazeb podle vypořádání (à 8 h od 0:00 UTC). F = [{ t, r }] (Binance / OKX).
export function fundIdx(F) { const m = new Map(); (F || []).forEach(x => m.set(Math.round(x.t / 28800), x.r)); return m; }
// Funding zaplacený za držení pozice od t0 do t1 (s): Σ sazba × hodnota pozice ve vypořádáních v (t0, t1]; Long platí kladnou sazbu, Short ji dostává.
// Kladný výsledek = náklad. Chybějící sazba = C.fundDefault. FM = fundIdx(…).
export function fundCost(FM, t0, t1, L, notional, C) {
  if (!C || !C.fund || !(t1 > t0)) return 0;
  let s = 0;
  for (let k = Math.floor(t0 / 28800) + 1; k * 28800 <= t1; k++) s += FM && FM.has(k) ? FM.get(k) : C.fundDefault;
  return (L ? 1 : -1) * s * notional;
}
// Zpoždění vstupu (opts.delay = { bars: svíčky nižšího TF, sec }): část svíčky od t0 + sec do t1 složená z nižších svíček.
// Simuluje bota, který se dozví o signálu až se zpožděním (GitHub cron ~1 h). null = v okně nic není.
function subBar(D, t0, t1) {
  const B = D.bars; let lo = 0, hi = B.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (B[m].time < t0 + D.sec) lo = m + 1; else hi = m; }
  let o = null;
  for (let j = lo; j < B.length && B[j].time < t1; j++) { const x = B[j]; if (!o) o = { time: x.time, open: x.open, high: x.high, low: x.low, close: x.close }; else { o.high = Math.max(o.high, x.high); o.low = Math.min(o.low, x.low); o.close = x.close; } }
  return o;
}

// Trailing stop po cíli 1: 4H EMA[0] ∓ trailAtr × ATR na uzavřené svíčce i (null = vypnuto / málo dat)
export function mtfTrail(X, i, L, M) {
  const k = M.exit && M.exit.trailAtr, e = X.h4.ef[i], a = X.h4.atr[i];
  if (!(k > 0) || e == null || a == null) return null;
  return L ? e - k * a : e + k * a;
}

// Backtest hierarchie na historii 4H (1D a 1W se složí ze 4H). Vstup na open další 4H svíčky, max 1 pozice,
// riziko = MTF.bt.riskPct × násobek, část na cíli 1 + SL na vstup, zbytek trailingem za EMA20 (MTF.exit) nebo na cíli 2 / časový limit.
// Při zásahu SL i cíle v jedné svíčce se počítá SL. Náklady: maker/taker podle typu příkazu + funding (M.bt.cost, opts.fund = historie fundingu).
// opts.delay = { bars, sec } – vstup až se zpožděním (viz subBar). Vrací obchody a statistiky (v R i v kapitálu).
export function mtfBacktest(c4, M, opts = {}) {
  const D = mtfDur(M), X = mtfPrepare(c4, aggregate(c4, D.mid), aggregate(c4, D.hi), M, opts.fund), T = M.bt, trades = [];
  let eq = 1, peak = 1, mdd = 0, pos = null, cool = -1;
  const C = T.cost, FM = fundIdx(opts.fund), slip = opts.slipPct ?? T.slipPct ?? 0, start = Math.max(300, opts.from ? c4.findIndex(x => x.time >= opts.from) : 0);
  const end = opts.to ? c4.findIndex(x => x.time >= opts.to) : -1, last = end > 0 ? end : c4.length - 1, dLo = mtfDur(M).lo;
  const closeAt = (price, k, why) => {
    const p = pos, part = (p.parts || 0), rest = 1 - part, q = p.qty * rest, out = c4[k].time + dLo / 2;   // výstup ~ uprostřed svíčky
    const fund = fundCost(FM, p.in, out, p.L, q * p.entry, C);
    let pnl = (p.L ? price - p.entry : p.entry - price) * q - (p.entry * p.fin + price * feeOf(C, why === 'TP2')) * q - fund + (p.pp || 0);
    p.fund = (p.fund || 0) + fund; p.exit = price; p.out = c4[k].time; p.why = why; p.pnl = pnl; p.R = pnl / p.riskAmt; p.bars = k - p.k;
    eq += pnl; peak = Math.max(peak, eq); mdd = Math.max(mdd, 1 - eq / peak); trades.push(p); pos = null;
    if (why === 'SL') cool = k + T.coolBars;
  };
  for (let i = start; i < last; i++) {
    const b = c4[i];
    if (pos) {
      const p = pos;
      if (p.L ? b.low <= p.sl : b.high >= p.sl) { closeAt(stopPx(b, p.sl, p.L, slip), i, !p.parts ? 'SL' : p.sl === p.entry ? 'BE' : 'trailing'); continue; }
      else {
        if (!p.parts && (p.L ? b.high >= p.tp1 : b.low <= p.tp1)) {
          const q = p.qty * T.partial, f1 = fundCost(FM, p.in, b.time + dLo / 2, p.L, q * p.entry, C);
          p.pp = (p.L ? p.tp1 - p.entry : p.entry - p.tp1) * q - (p.entry * p.fin + p.tp1 * feeOf(C, true)) * q - f1; p.fund = f1; p.parts = T.partial; p.sl = p.entry;
        }
        const tl = p.parts ? mtfTrail(X, i, p.L, M) : null;
        if (tl != null && (p.L ? tl > p.sl : tl < p.sl)) p.sl = tl;               // po uzavření svíčky – platí od další
        const mb = T.maxBars[p.strat === 'range' ? 'range' : 'trend'];
        if (p.parts && p.tp2 != null && (p.L ? b.high >= p.tp2 : b.low <= p.tp2)) closeAt(p.tp2, i, 'TP2');
        else if (mb && i - p.k >= mb) closeAt(slipPx(b.close, !p.L, slip), i, 'čas');
      }
    }
    if (pos || i < cool) continue;
    const r = mtfAt(X, i, M), s = r.signal;
    if (!s) continue;
    const nx0 = c4[i + 1], nx = opts.delay ? subBar(opts.delay, nx0.time, nx0.time + dLo) : nx0;   // se zpožděním jen zbytek svíčky
    if (!nx) continue;
    if (s.how === 'limit' && !(s.L ? nx.low <= s.entry : nx.high >= s.entry)) continue;   // limit se nenaplnil
    const entry = s.how === 'limit' ? (s.L ? Math.min(nx.open, s.entry) : Math.max(nx.open, s.entry)) : slipPx(nx.open, s.L, slip), dd = Math.abs(entry - s.sl);
    if (s.L ? entry <= s.sl : entry >= s.sl) continue;
    const riskAmt = eq * T.riskPct / 100 * s.risk, qty = Math.min(riskAmt / dd, eq * T.maxLev / entry);
    const shift = s.how === 'limit' || s.kind.startsWith('Návrat od') ? 0 : entry - s.entry;
    pos = { k: i + 1, in: nx.time, L: s.L, strat: s.strat, kind: s.kind, wDir: r.w.dir, risk: s.risk, entry, sl: s.sl, tp1: s.tp1 + shift, tp2: s.tp2 == null ? null : s.tp2 + shift, qty, riskAmt: qty * dd,
      fin: feeOf(C, s.how === 'limit') };
    if (s.L ? pos.tp1 <= entry : pos.tp1 >= entry) { pos = null; continue; }
    i++; // vstup na open i+1 → tuto svíčku vyhodnotit hned (se zpožděním jen její zbytek)
    const b2 = nx, p = pos;
    if (p.L ? b2.low <= p.sl : b2.high >= p.sl) closeAt(stopPx(b2, p.sl, p.L, slip), i, 'SL');
  }
  if (pos) closeAt(c4[last].close, last, 'konec');
  return { trades, stats: btStats(trades, eq, mdd, c4[start].time, c4[last].time), from: c4[start].time, to: c4[last].time };
}
// Statistiky obchodů (R a kapitál). eq = konečný kapitál (start 1), mdd = max. propad (0–1)
export function btStats(tr, eq, mdd, from, to) {
  const s = a => a.reduce((x, y) => x + y, 0), win = tr.filter(t => t.pnl > 0), loss = tr.filter(t => t.pnl <= 0);
  const g = s(win.map(t => t.R)), l = -s(loss.map(t => t.R)), yrs = (to - from) / 31557600;
  const grp = key => { const m = {}; tr.forEach(t => { const k = key(t); (m[k] = m[k] || []).push(t); });
    return Object.entries(m).map(([k, a]) => ({ k, n: a.length, win: a.filter(t => t.pnl > 0).length / a.length, R: s(a.map(t => t.R)), avgR: s(a.map(t => t.R)) / a.length })); };
  return { n: tr.length, win: tr.length ? win.length / tr.length : 0, avgR: tr.length ? s(tr.map(t => t.R)) / tr.length : 0, totalR: s(tr.map(t => t.R)),
    pf: l ? g / l : null, eq, ret: eq - 1, cagr: yrs > 0 && eq > 0 ? eq ** (1 / yrs) - 1 : 0, mdd, perYear: tr.length / (yrs || 1),
    bySide: grp(t => t.L ? 'Long' : 'Short'), byStrat: grp(t => t.strat), byYear: grp(t => new Date(t.in * 1000).getUTCFullYear()) };
}

// ======================= Donchian průraz 4H (trend following) =======================
// Long: close 4H nad maximem předchozích n svíček a 1D close nad EMA(dEma); Short zrcadlově. SL = close ∓ slAtr × ATR,
// bez pevného cíle – trailing za opačnou hranu kanálu exitN svíček (posouvá se jen ve směru zisku). Prahy v DON (config.js).
export function donPrepare(c4, cD, P) {
  const CD = cD.map(x => x.close);
  return { c4, cD, atr: atrf(c4, 14), de: ema(CD, P.dEma) };
}
export function donAt(X, i, P) {
  const { c4, cD, atr, de } = X, now = c4[i].time + 14400, f0 = v => _nf.format(Math.round(v));
  const di = lastClosed(cD, 86400, now), out = { t: c4[i].time, trend: null, ch: null, signal: null, why: '' };
  if (di < 0 || de[di] == null || i < P.n + 1 || atr[i] == null) { out.why = 'málo dat'; return out; }
  const dir = cD[di].close > de[di] ? 1 : -1, seg = c4.slice(i - P.n, i), hi = Math.max(...seg.map(x => x.high)), lo = Math.min(...seg.map(x => x.low)), x = c4[i];
  out.trend = { dir, label: dir > 0 ? 'Býčí' : 'Medvědí', why: '1D close ' + f0(cD[di].close) + (dir > 0 ? ' nad' : ' pod') + ' EMA' + P.dEma + ' (' + f0(de[di]) + ')' };
  out.ch = { hi, lo, why: 'kanál ' + P.n + ' svíček: ' + f0(lo) + ' – ' + f0(hi) + ', close ' + f0(x.close) };
  const up = x.close > hi, dn = x.close < lo;
  if (up && dir > 0) out.signal = { L: true, entry: x.close, sl: x.close - P.slAtr * atr[i], tp1: null, tp2: null, kind: 'Průraz nad max. ' + P.n + ' svíček', risk: 1, how: 'market', trail: true };
  else if (dn && dir < 0) out.signal = { L: false, entry: x.close, sl: x.close + P.slAtr * atr[i], tp1: null, tp2: null, kind: 'Průraz pod min. ' + P.n + ' svíček', risk: 1, how: 'market', trail: true };
  out.why = out.signal ? (out.signal.L ? 'Long – ' : 'Short – ') + out.signal.kind
    : up || dn ? 'průraz ' + (up ? 'nahoru' : 'dolů') + ' proti 1D trendu – ignorovat' : 'čeká na close ' + (dir > 0 ? 'nad ' + f0(hi) : 'pod ' + f0(lo));
  return out;
}
// trailing: Long = minimum low posledních exitN uzavřených svíček, Short = maximum high
export function donTrail(X, i, L, P) {
  const s = X.c4.slice(i - P.exitN + 1, i + 1); if (s.length < P.exitN) return null;
  return L ? Math.min(...s.map(x => x.low)) : Math.max(...s.map(x => x.high));
}
// Backtest Donchian na 4H historii (1D se složí ze 4H). Vstup na open další svíčky, SL má přednost, riziko P.bt.riskPct z kapitálu.
// Vstup i výstup tržně (taker) + funding (P.bt.cost, opts.fund). opts.delay = vstup se zpožděním (viz subBar).
export function donBacktest(c4, P, opts = {}) {
  const X = donPrepare(c4, aggregate(c4, 86400), P), T = P.bt, C = T.cost, FM = fundIdx(opts.fund), tk = feeOf(C, false), slip = opts.slipPct ?? T.slipPct ?? 0, trades = [];
  let eq = 1, peak = 1, mdd = 0, pos = null;
  const start = Math.max(P.n + 2, opts.from ? c4.findIndex(x => x.time >= opts.from) : 0), end = opts.to ? c4.findIndex(x => x.time >= opts.to) : -1, last = end > 0 ? end : c4.length - 1;
  const closeAt = (price, k, why) => { const p = pos, fund = fundCost(FM, p.in, c4[k].time + 7200, p.L, p.qty * p.entry, C),
      pnl = (p.L ? price - p.entry : p.entry - price) * p.qty - tk * (p.entry + price) * p.qty - fund;
    Object.assign(p, { exit: price, out: c4[k].time, why, pnl, fund, R: pnl / p.riskAmt }); eq += pnl; peak = Math.max(peak, eq); mdd = Math.max(mdd, 1 - eq / peak); trades.push(p); pos = null; };
  for (let i = start; i < last; i++) {
    const b = c4[i];
    if (pos) {
      if (pos.L ? b.low <= pos.sl : b.high >= pos.sl) { closeAt(stopPx(b, pos.sl, pos.L, slip), i, pos.sl === pos.sl0 ? 'SL' : 'trailing'); continue; }
      const tl = donTrail(X, i, pos.L, P); if (tl != null && (pos.L ? tl > pos.sl : tl < pos.sl)) pos.sl = tl;
      continue;
    }
    const s = donAt(X, i, P).signal; if (!s) continue;
    const nx = opts.delay ? subBar(opts.delay, c4[i + 1].time, c4[i + 1].time + 14400) : c4[i + 1]; if (!nx) continue;
    const e = slipPx(nx.open, s.L, slip), dd = Math.abs(e - s.sl); if (s.L ? e <= s.sl : e >= s.sl) continue;
    const riskAmt = eq * T.riskPct / 100, qty = Math.min(riskAmt / dd, eq * T.maxLev / e);
    pos = { k: i + 1, in: nx.time, L: s.L, strat: 'donchian', kind: s.kind, entry: e, sl: s.sl, sl0: s.sl, qty, riskAmt: qty * dd }; i++;
    const b2 = nx; if (pos.L ? b2.low <= pos.sl : b2.high >= pos.sl) closeAt(stopPx(b2, pos.sl, pos.L, slip), i, 'SL');
  }
  if (pos) closeAt(c4[last].close, last, 'konec');
  return { trades, stats: btStats(trades, eq, mdd, c4[start].time, c4[last].time), from: c4[start].time, to: c4[last].time };
}

// ======================= Donchian soubor + velikost podle volatility (8. 12. 2026) =======================
// Soubor = několik Donchianů (P.ens = délky kanálu, exitN = N/2), každý vlastní pozice s 1/počet rizika.
// Velikost podle volatility (P.vol): riziko × k, k = medián(vol za medDays dní) / vol za look dní, omezeno min–max;
// vol = směrodatná odchylka denních log. výnosů. Jen uzavřené dny před vstupem. Lab tools/ens-lab.mjs: PF i výnos lepší v obou půlkách historie.
export const donSubs = P => (P.ens || [P.n]).map(n => ({ ...P, n, exitN: P.ens ? Math.round(n / 2) : P.exitN }));
export function volPrep(cD, V) {
  const r = cD.map((x, i) => i ? Math.log(x.close / cD[i - 1].close) : 0), L = V.look;
  const vol = cD.map((_, i) => { if (i < L + 1) return null; const a = r.slice(i - L + 1, i + 1), m = a.reduce((s, v) => s + v, 0) / L; return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (L - 1)); });
  const med = vol.map((v, i) => { if (v == null || i < V.medDays + L) return null; const a = vol.slice(i - V.medDays + 1, i + 1).filter(x => x != null).sort((x, y) => x - y); return a[a.length >> 1]; });
  return { cD, vol, med };
}
// k v čase t (poslední den uzavřený k t); bez dat 1
export function volK(VP, t, V) {
  const i = lastClosed(VP.cD, 86400, t);
  if (i < 0 || VP.vol[i] == null || VP.med[i] == null) return 1;
  return Math.max(V.min, Math.min(V.max, VP.med[i] / VP.vol[i]));
}
// Backtest souboru: každý kanál zvlášť (donBacktest), riziko obchodu = riskPct / počet × k. Kapitál bez složeného úročení (eq = 1 + Σ R × riziko).
export function ensBacktest(c4, P, opts = {}) {
  const subs = donSubs(P), VP = P.vol ? volPrep(aggregate(c4, 86400), P.vol) : null, r = P.bt.riskPct / 100 / subs.length, trades = [];
  let from = null, to = null;
  for (const S of subs) { const b = donBacktest(c4, S, opts); from = from == null ? b.from : Math.min(from, b.from); to = to == null ? b.to : Math.max(to, b.to);
    b.trades.forEach(t => { const k = VP ? volK(VP, t.in, P.vol) : 1; trades.push({ ...t, sub: S.n, k, pnl: t.R * k * r, kind: 'N ' + S.n + ' · ' + t.kind }); }); }
  trades.sort((a, b) => a.out - b.out);
  let eq = 1, pk = 1, mdd = 0; trades.forEach(t => { eq += t.pnl; pk = Math.max(pk, eq); mdd = Math.max(mdd, (pk - eq) / pk); });
  return { trades, stats: btStats(trades, eq, mdd, from, to), from, to };
}
// @n8n-end
