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
      for (let j = b + 1; j <= Math.min(b + 30, last); j++) {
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
    for (let q = en + 1; q <= Math.min(en + 25, last); q++) {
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

  // Externí události (fundament, sentiment) do svíček timeframe
  (opts.ext || []).forEach(e => {
    if (e.t < c[0].time || e.t > c[n - 1].time + opts.dur) return;
    let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (c[m].time <= e.t) lo = m; else hi = m - 1; }
    ev.push({ ...e, i: lo, t: c[lo].time, ot: e.t });
  });

  const best = {}; ev.forEach(e => { const key = e.i + e.layer; if (!best[key] || best[key].imp < e.imp) best[key] = e; });
  return { ev: Object.values(best).sort((a, b) => a.t - b.t), levels, m50, m200, atr, pats };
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
// @n8n-end
