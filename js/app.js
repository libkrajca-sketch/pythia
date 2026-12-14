// Pythia – propojení UI
import { DUR, LBL, PAR, PLAN, COL, FUND, NEXT, UI, LEVELS, EDGE, SCORE, KELLY, DERIV, CHART, TRADES, BOT, SYNC, MTF, ETF, NEWS, STRATS, DON, COST } from './config.js';
import { analyze, sentEvents, nearLevels, levelRole, edgeStats, pythiaScore, derivEvents, mtfPrepare, mtfAt, mtfBacktest, etfEvents, newsEvents, mtfMerge, mtfDur, mtfLbl, donPrepare, donAt, donBacktest, donSubs, ensBacktest, volPrep, volK } from './analysis.js';
import { fetchKlines, fetchKlinesAll, fetchFG, fetchDeriv, stream, demoDaily, demo4h, toWeekly, demoFG } from './data.js';
import { computePlan, kellyFrom, planAt, enrichLevels as enrichLv } from './plan.js';
import { createChartView } from './chart.js';
import { createAlerts } from './alerts.js';
import { createJournal, pnlOf, realized, statsOf } from './trades.js';
import { createSync } from './sync.js';

const $ = id => document.getElementById(id);
const nf = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 0 });
const usd = v => nf.format(Math.round(v) || 0) + ' $';
const pct = v => (v >= 0 ? '+' : '') + v.toFixed(2).replace('.', ',') + ' %';
const dstr = t => { const d = new Date(t * 1000); return d.getUTCDate() + '. ' + (d.getUTCMonth() + 1) + '. ' + d.getUTCFullYear(); };
const tstr = t => tf === '4h' ? new Date(t * 1000).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : dstr(t);
// odkaz jen http(s) – URL z RSS / dat by jinak mohla být javascript:… a v appce je uložený klíč k GitHubu
const safeUrl = u => /^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '#';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dot = n => n + (n >= 5 ? ' dotyků' : ' dotyky');
const kLbl = 'Kelly ' + (KELLY.fraction === 0.5 ? '½' : KELLY.fraction === 0.25 ? '¼' : '×' + KELLY.fraction);
const lc1 = s => s.charAt(0).toLowerCase() + s.slice(1); // malé jen první písmeno (MA50 zůstane MA50)
const store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };

let tf = '1d', live = false, daily = [], candles = [], fg = {}, sentEv = [], A = null, cache = {}, stopStream = null, plans = [];
const show = { tech: true, fund: true, sent: true, der: true, lvl: true, pat: true, trd: true, vp: true, rsi: true, fib: true };
const view = createChartView($('chart'));
const alerts = createAlerts(toast);
const journal = createJournal(() => sync && sync.changed());
const sync = createSync(journal, syncStatus);
let evLimit = UI.eventsShown, draft = null, wLevels = [], PS = null, derEv = [], DV = null, MT = null, mtfSig = null, ETFD = null, etfEv = [], NEWSD = null, newsEv = [];

/* ---------- Porovnání strategií (každá má vlastní papírový účet) ---------- */
function stratCompare() {
  const f2 = v => v == null ? '—' : v.toFixed(2).replace('.', ','), pc = v => v == null ? '—' : Math.round(v * 100) + ' %';
  const rows = STRATS.map(x => {
    const st = BSall[x.id], tr = (st && st.trades) || [], s = statsOf(tr), E = SM(x).expect, act = tr.some(t => t.status === 'open' || t.status === 'pending');
    const eq = st ? st.cap0 + s.pnl : null;
    return '<tr' + (x.id === selStrat ? ' class="sel"' : '') + '><td>' + esc(x.short) + (act ? ' <span class="up">●</span>' : '') + '</td><td>' + s.count + '</td><td>' + pc(s.winRate) + '</td><td>' +
      (s.avgR == null ? '—' : '<span class="' + (s.avgR >= 0 ? 'up' : 'dn') + '">' + f2(s.avgR) + '</span>') + '<div class="note">BT ' + f2(E.avgR) + '</div></td><td>' +
      (eq == null ? '<span class="note">zatím nic</span>' : '<span class="' + (s.pnl >= 0 ? 'up' : 'dn') + '">' + usd(eq) + '</span>') + '</td></tr>';
  }).join('');
  return '<h3 class="sub" style="margin-top:0">Porovnání strategií</h3><table class="ttab bvs"><thead><tr><th>Strat.</th><th>Obch.</th><th>Úsp.</th><th>Ø R</th><th>Kapitál</th></tr></thead><tbody>' + rows + '</tbody></table>' +
    '<p class="note" style="margin:6px 0 10px">BT = očekávání z backtestu. ● = otevřená pozice nebo čekající příkaz. Detail strategie vyber níže.</p>';
}

/* ---------- Backtest vs. realita (paper bot v režimu hierarchie) ---------- */
function botVsBacktest(tr) {
  const E = SM().expect, since = Date.parse(E.since + 'T00:00:00Z') / 1000;
  const done = tr.filter(t => t.status === 'closed' && t.r != null && (t.closedAt || t.createdAt) >= since), n = done.length;
  const days = Math.max(1, (Date.now() / 1000 - since) / 86400), expN = E.perYear * days / 365;
  const win = n ? done.filter(t => t.pnl > 0).length / n : null, avgR = n ? done.reduce((a, t) => a + t.r, 0) / n : null;
  const gw = done.filter(t => t.r > 0).reduce((a, t) => a + t.r, 0), gl = -done.filter(t => t.r <= 0).reduce((a, t) => a + t.r, 0);
  const f2 = v => v == null ? '—' : v.toFixed(2).replace('.', ','), pc = v => v == null ? '—' : Math.round(v * 100) + ' %';
  const bandR = n ? 2 * E.sdR / Math.sqrt(n) : null, bandW = n ? 2 * Math.sqrt(E.win * (1 - E.win) / n) : null;
  const judge = (v, exp, band) => v == null || n < E.minN ? '<span class="note">málo dat</span>' : v < exp - band ? '<span class="dn">pod normou</span>' : v > exp + band ? '<span class="up">nad normou</span>' : '<span class="up">v normě</span>';
  const cell = (v, verdict) => v + (verdict ? '<div class="note" style="white-space:normal">' + verdict + '</div>' : '');
  const rows = [
    ['Obchodů', cell(String(n), 'čekáno ~' + expN.toFixed(1)), '~' + E.perYear.toFixed(0) + ' / rok'],
    ['Úspěšnost', cell(pc(win), judge(win, E.win, bandW) + (n ? ' · norma ' + pc(Math.max(0, E.win - bandW)) + '–' + pc(Math.min(1, E.win + bandW)) : '')), pc(E.win)],
    ['Ø R', cell(f2(avgR), judge(avgR, E.avgR, bandR) + (n ? ' · norma ' + f2(E.avgR - bandR) + ' až ' + f2(E.avgR + bandR) : '')), f2(E.avgR)],
    ['Profit factor', gl ? f2(gw / gl) : '—', f2(E.pf)]
  ];
  return '<h3 class="sub">Backtest vs. realita <span class="note">(od ' + dstr(since) + ')</span></h3><table class="ttab bvs"><thead><tr><th>Metrika</th><th>Bot</th><th>Backtest</th></tr></thead><tbody>' +
    rows.map(r => '<tr>' + r.map(c => '<td>' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table>' +
    '<p class="note" style="margin:6px 0 10px">Norma = pásmo, kam se výsledek vejde i při smůle / štěstí (±2 směrodatné chyby). Do ' + E.minN + ' obchodů se nehodnotí. Jeden obchod má rozptyl ~' + f2(E.sdR) + ' R, takže spolehlivý závěr dá až 30+ obchodů.</p>';
}

/* ---------- pravítko: cena v místě ťuknutí vs. aktuální cena a předchozí ťuknutí ---------- */
let lastTap = null;
function rulerLine(px) {
  if (!(px > 0) || !candles.length) return '';
  const p = candles[candles.length - 1].close, d1 = (px / p - 1) * 100, prev = lastTap; lastTap = px;
  return '<p class="note ruler">📏 ' + usd(px) + ' · od ceny <b class="' + (d1 >= 0 ? 'up' : 'dn') + '">' + pct(d1) + '</b>' +
    (prev ? ' · od předchozího ťuknutí (' + usd(prev) + ') <b class="' + (px >= prev ? 'up' : 'dn') + '">' + pct((px / prev - 1) * 100) + '</b>' : '') + '</p>';
}
/* ---------- ovládání grafu: zoom, výřez, celá obrazovka ---------- */
document.querySelector('.ctools').onclick = e => {
  const b = e.target.closest('[data-z]'); if (!b || !view) return;
  const z = b.dataset.z, fig = document.querySelector('.fig');
  if (z === 'in') view.zoom(CHART.zoomStep); else if (z === 'out') view.zoom(1 / CHART.zoomStep);
  else if (z === 'home') view.home(); else if (z === 'all') view.all();
  else if (z === 'full') {
    const on = !fig.classList.contains('full'); fig.classList.toggle('full', on); document.body.classList.toggle('nofull-scroll', on);
    b.textContent = on ? '×' : '⤢'; b.setAttribute('aria-label', on ? 'Zavřít celou obrazovku' : 'Celá obrazovka');
    view.touchPan(on); setTimeout(() => view.home(), 60);
  }
};

/* ---------- strategie (STRATS v configu) ---------- */
let selStrat = STRATS.some(x => x.id === store.get('pythia.strat')) ? store.get('pythia.strat') : STRATS[0].id;
const curS = () => STRATS.find(x => x.id === selStrat) || STRATS[0];
const isDon = (S = curS()) => S.type === 'donchian';
const SM = (S = curS()) => mtfMerge(isDon(S) ? DON : MTF, S.over);
function stratChips(id) {
  $(id).innerHTML = STRATS.length < 2 ? '' : STRATS.map(x => '<button type="button" data-strat="' + x.id + '" aria-pressed="' + (x.id === selStrat) + '">' + esc(x.name) + '</button>').join('');
}
function setStrat(id) { selStrat = id; store.set('pythia.strat', id); stratChips('mtf-strats'); stratChips('bot-strats'); computeMtf(); renderBot(); }
document.addEventListener('click', e => { const b = e.target.closest('[data-strat]'); if (b) setStrat(b.dataset.strat); });

/* ---------- záložky a sbalitelné karty ---------- */
function goTab(t) {
  if (!UI.tabs.includes(t)) t = UI.tabs[0];
  document.querySelectorAll('[data-tab]').forEach(el => { el.hidden = !el.dataset.tab.split(' ').includes(t); });
  document.querySelectorAll('#tabbar [data-go]').forEach(b => b.setAttribute('aria-current', b.dataset.go === t ? 'page' : 'false'));
  document.body.dataset.view = t; store.set('pythia.tab', t);
}
document.querySelectorAll('#tabbar [data-go]').forEach(b => b.onclick = () => { goTab(b.dataset.go); window.scrollTo({ top: 0 }); });
// Karta se sbalí / rozbalí ťuknutím na nadpis; stav se pamatuje (klíč = text nadpisu bez čísel)
const collKey = h => h.textContent.replace(/[\d.,:]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
let closedSet = {}; try { closedSet = JSON.parse(store.get('pythia.closed') || 'null') || Object.fromEntries(UI.closedByDefault.map(k => [k, 1])); } catch (e) {}
document.querySelectorAll('.card > h2').forEach(h => {
  const card = h.parentElement, k = collKey(h);
  h.setAttribute('role', 'button'); h.tabIndex = 0; card.classList.add('coll');
  const set = c => { card.classList.toggle('closed', c); h.setAttribute('aria-expanded', !c); };
  set(!!closedSet[k] || UI.closedByDefault.some(x => k.startsWith(x)) && closedSet[k] === undefined);
  const tog = () => { const c = !card.classList.contains('closed'); set(c); closedSet[k] = c ? 1 : 0; store.set('pythia.closed', JSON.stringify(closedSet)); };
  h.onclick = e => { if (e.target.closest('button,a,input,select')) return; tog(); };
  h.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tog(); } };
});
goTab(store.get('pythia.tab') || UI.tabs[0]);

/* ---------- render ---------- */
function header() {
  const p = candles[candles.length - 1].close, ch = (p / daily[daily.length - 2].close - 1) * 100;
  $('price').textContent = usd(p);
  $('price').className = 'price' + (UI.priceColor === 'change' ? (ch >= 0 ? ' up' : ' dn') : UI.priceColor === 'orange' ? ' btc' : '');
  $('chg').innerHTML = '<span class="' + (ch >= 0 ? 'up' : 'dn') + '">' + pct(ch) + '</span> <span class="note">dnes</span>';
  const v = fg[daily[daily.length - 1].time] ?? fg[daily[daily.length - 2].time];
  $('fg').textContent = v == null ? '—' : v;
}
function say() {
  const i = candles.length - 1, { p, above, below } = nearLevels(A, candles[i].close), m200 = A.m200[i], m50 = A.m50[i], out = [];
  if (m200) out.push(p > m200 ? 'Cena je nad MA200 (' + usd(m200) + ') – trend na ' + LBL[tf] + ' je býčí.' : 'Cena je pod MA200 (' + usd(m200) + ') – trend na ' + LBL[tf] + ' je medvědí.');
  if (m50) out.push(p > m50 ? 'Nad MA50 – krátkodobě drží kupci.' : 'Pod MA50 – krátkodobě tlačí prodejci.');
  // R1/R2 a S1/S2: role, síla, poslední dotyk, vzdálenost
  const lvl = (l, code, up) => code + ' ' + usd(l.p) + ' – ' + levelRole(l, up) + (l.src ? ' z týdenního grafu' : '') + (l.round ? '' : ', ' + dot(l.n) + ', naposledy ' + dstr(l.lastT)) +
    ' (' + (up ? '+' : '−') + Math.abs((l.p / p - 1) * 100).toFixed(1).replace('.', ',') + ' %).';
  above.slice(0, 2).forEach((l, k) => out.push(lvl(l, 'R' + (k + 1), true)));
  if (above[0]?.round || above[0]?.src) out.push('Nad cenou není úroveň z ' + LBL[tf] + ' dat – doplněno z týdenního grafu / kulatých čísel.');
  below.slice(0, 2).forEach((l, k) => out.push(lvl(l, 'S' + (k + 1), false)));
  if (below[0]?.round || below[0]?.src) out.push('Cena je pod rozsahem ' + LBL[tf] + ' dat (nové minimum) – úrovně pod ní jsou z týdenního grafu / kulatých čísel.');
  // RSI a Fibonacci posledního pohybu
  const R = PAR[tf].rsi, rv = A.rsi && A.rsi[i];
  if (R && rv != null) out.push('RSI ' + R.n + ': ' + Math.round(rv) + (rv >= R.ob ? ' – překoupení (v silném trendu může vydržet dlouho).' : rv <= R.os ? ' – přeprodání (v silném trendu může vydržet dlouho).' : rv >= 50 ? ' – mírně v rukou kupců.' : ' – mírně v rukou prodejců.'));
  const F = A.fib;
  if (F) {
    const f2 = v => String(v).replace('.', ','), ret = F.lv.filter(x => !x.ext).sort((a, b) => a.r - b.r), pts = [{ r: 0, p: F.up ? F.hi : F.lo }, ...ret, { r: 1, p: F.up ? F.lo : F.hi }];
    let where = '';
    for (let k = 0; k < pts.length - 1; k++) { const a = pts[k], b = pts[k + 1]; if (p <= Math.max(a.p, b.p) && p >= Math.min(a.p, b.p)) { where = 'cena mezi ' + f2(a.r) + ' (' + usd(a.p) + ') a ' + f2(b.r) + ' (' + usd(b.p) + ')'; break; } }
    if (!where) where = F.up ? (p > F.hi ? 'cena nad koncem pohybu' : 'cena pod začátkem pohybu – pohyb zcela smazán') : (p < F.lo ? 'cena pod koncem pohybu' : 'cena nad začátkem pohybu – pohyb zcela smazán');
    const fl = A.levels.concat(A.swings || []).filter(l => l.fib).sort((a, b) => Math.abs(a.p - p) - Math.abs(b.p - p))[0];
    out.push('Fibonacci posledního ' + (F.up ? 'růstu' : 'poklesu') + ' ' + usd(F.up ? F.lo : F.hi) + ' → ' + usd(F.up ? F.hi : F.lo) + ' (' + tstr(candles[F.i0].time) + ' – ' + tstr(candles[F.i1].time) + '): ' + where + '.' +
      (fl ? ' Shoda s úrovní: ' + usd(fl.p) + ' ≈ fib ' + f2(fl.fib) + '.' : ''));
  }
  const fm = A.ev.filter(e => e.kind === 'forming').pop();
  if (fm) out.push('Právě se tvoří: ' + lc1(fm.title.replace(' – tvoří se', '')) + '. ' + fm.txt);
  const lt = A.ev.filter(e => e.layer === 'tech' && e.imp >= 4 && e.kind !== 'forming').pop();
  if (lt) out.push('Poslední technický signál: ' + lc1(lt.title) + ' (' + tstr(lt.t) + ').');
  const lf = A.ev.filter(e => e.layer === 'fund').pop();
  if (lf) out.push('Poslední fundament: ' + lf.title + ' (' + dstr(lf.ot) + ').');
  $('say').innerHTML = out.map(s => '<li>' + esc(s) + '</li>').join('');
}
function events() {
  const all = A.ev.filter(e => show[e.layer] && e.imp >= 3).slice().reverse(), list = all.slice(0, evLimit);
  $('evs-more').hidden = all.length <= evLimit; $('evs-more').textContent = 'Zobrazit starší (' + (all.length - evLimit) + ')';
  $('evs').innerHTML = list.length ? list.map(e => '<li><button class="ev" data-t="' + e.t + '"><time>' + (e.ot ? dstr(e.ot) : tstr(e.t)) + '</time><strong><span class="tag" style="background:' + COL[e.layer] + '"></span>' + esc(e.title) + '</strong><p>' + esc(e.txt || '') + (e.url ? ' <a href="' + esc(safeUrl(e.url)) + '" target="_blank" rel="noopener">zdroj</a>' : '') + '</p></button></li>').join('') : '<li class="note">Žádné události ve vybraných vrstvách.</li>';
}
// Odkud vzít pravděpodobnost výhry pro Kellyho: deník (≥ KELLY.minTrades uzavřených) → edge čerstvého signálu na 1D → nic
function kellyFor(x) {
  const done = journal.all().filter(t => t.status === 'closed' && t.r != null), E = edgeCache['1d'];
  const groups = PS ? PS.parts.filter(p => p.text.endsWith('(1D)')).map(p => p.text.slice(0, -5)) : [];
  const k = kellyFrom(done, groups, E && PS ? E.rows : null, x, KELLY, EDGE.minN, EDGE.mainH);
  if (k && done.length >= KELLY.minTrades) k.src = k.src.replace(/^obchody/, 'deník');
  return k;
}
// Kapitál pro velikost pozice (PLAN.capMode): 'fixed' = číslo z pole; 'equity' = počáteční kapitál + uzavřený P&L deníku
// + už vybrané části otevřených obchodů − (PLAN.capOpenRisk) riziko otevřených a čekajících obchodů (vstup → aktuální SL; SL na vstupu = 0).
function capNow() {
  const start = +$('cap').value || 0;
  if (PLAN.capMode !== 'equity') return { cap: start, start, pnl: 0, openRisk: 0 };
  const all = journal.all(), act = all.filter(t => t.status === 'open' || t.status === 'pending');
  const pnl = all.filter(t => t.status === 'closed' && t.pnl != null).reduce((a, t) => a + t.pnl, 0) + act.reduce((a, t) => a + realized(t), 0);
  const openRisk = PLAN.capOpenRisk ? act.reduce((a, t) => a + Math.max(0, (t.L ? t.entry - t.sl : t.sl - t.entry) * t.qty), 0) : 0;
  return { cap: Math.max(0, start + pnl - openRisk), start, pnl, openRisk };
}
function plan() {
  const C = capNow(), cap = C.cap, useKelly = $('risk').value === 'kelly', r = useKelly ? 1 : +$('risk').value;
  const hb = PLAN.biasFrom === 'mtf' && MT && MT.w && MT.d ? (MT.sides.length === 1 ? MT.sides[0] : 0) : null;
  plans = (hb != null ? computePlan(A, candles, cap, r, hb, 'hierarchie') : computePlan(A, candles, cap, r, PS ? PS.bias : null)).plans;
  plans.forEach(x => {
    x.kelly = kellyFor(x);
    if (useKelly) { const f = x.kelly ? x.kelly.pct / r : 0; x.qty *= f; x.notional *= f; x.lev *= f; x.risk *= f; }
  });
  $('tfp').textContent = LBL[tf];
  const sg = v => (v >= 0 ? '+' : '−') + usd(Math.abs(v));
  $('capnow').textContent = PLAN.capMode === 'equity' ? 'Velikost pozice z ' + usd(cap) + ' = start ' + usd(C.start) + ' ' + sg(C.pnl) + ' P&L deníku' + (C.openRisk ? ' − ' + usd(C.openRisk) + ' riziko otevřených' : '') : '';
  const stop = hb === 0 ? '<p class="note warn">Hierarchie teď neobchoduje' + (MT.rule ? ' (' + esc(MT.rule) + ')' : '') + ' – plány jsou jen orientační.</p>' : '';
  $('plans').innerHTML = stop + plans.map((x, k) => '<div class="plan' + (x.badge === 'Preferovaný' ? ' best' : '') + '"><h3><span class="' + (x.L ? 'up' : 'dn') + '">' + (x.L ? 'Long' : 'Short') + '</span><span class="badge">' + x.badge + '</span></h3><dl class="kv">' +
    [['Vstup (' + x.how + ')', usd(x.entry)], ['Stop-loss', usd(x.sl)], ['Cíl 1', usd(x.tp1)], ['Cíl 2', usd(x.tp2)], ['Velikost', x.qty.toFixed(4).replace('.', ',') + ' BTC'], ['Hodnota pozice', usd(x.notional)], ['Potřebná páka', x.lev < 1 ? 'bez páky' : x.lev.toFixed(1).replace('.', ',') + '×'], ['Riziko', usd(x.risk)], ['R:R k cíli 1', x.rr.toFixed(2).replace('.', ',')],
      [kLbl, x.kelly ? (x.kelly.pct ? x.kelly.pct.toFixed(1).replace('.', ',') + ' % kapitálu' : 'bez edge – nevstupovat') : 'málo dat']]
      .map(([a, b]) => '<dt>' + a + '</dt><dd>' + b + '</dd>').join('') + '</dl>' + basisNote(x) + (x.kelly ? '<p class="note" style="margin:6px 0 0">Kelly z: ' + esc(x.kelly.src) + '</p>' : '') + '<div class="row2"><button class="btn" type="button" data-plan="' + k + '">Ukázat v grafu</button><button class="btn primary" type="button" data-trade="' + k + '">Realizovat obchod</button></div></div>').join('');
  store.set('pythia.cap', $('cap').value); store.set('pythia.risk', $('risk').value);
}
// Z čeho plán vychází: úroveň (cena) nebo náhradní výpočet z ATR. Vstup z ATR = žlutě (bez opory v grafu).
function basisNote(x) {
  const b = x.basis; if (!b) return '';
  const f2 = v => String(v).replace('.', ',');
  const sw = v => { const l = A.levels.concat(A.swings || []).find(x => x.p === v); return (l && l.swing ? ' (swing)' : '') + (l && l.fib ? ' +fib ' + f2(l.fib) : ''); };
  const part = (lbl, v, pre, f) => lbl + ' ' + (v != null ? pre + (f ? ' fib ext ' + f2(f) + ' ' : ' ') + usd(v) + (f ? '' : sw(v)) : 'z ATR');
  return '<p class="note' + (x.atrEntry && !x.rrAdj ? ' warn' : '') + '" style="margin:6px 0 0">' + (x.rrAdj ? 'Vstup posunut ke struktuře pro R:R ' + String(PLAN.targetRR).replace('.', ',') : x.atrEntry ? 'Vstup z ATR – v dosahu není úroveň' : part('Vstup', b.entry, 'u')) +
    ' · ' + part('SL', b.sl, 'za') + ' · ' + part('Cíl 1', b.tp1, 'před', b.f1) + ' · ' + part('Cíl 2', b.tp2, 'před', b.f2) + '</p>';
}
function alertsUI() {
  const P = alerts.prefs();
  [['level', 'Cena prorazí důležitou úroveň'], ['strong', 'Silný technický signál'], ['forming', 'Tvoří se pattern'], ['fund', 'Fundament / nový zákon']]
    .forEach(([k]) => { const el = $('al-' + k); if (el) el.checked = !!P[k]; });
  const h = alerts.history();
  $('al-hist').innerHTML = h.length ? h.slice(0, 8).map(x => '<li><time>' + new Date(x.at).toLocaleString('cs-CZ') + '</time>' + esc(x.title) + '</li>').join('') : '<li class="note">Zatím žádné upozornění.</li>';
}
function toast(item) {
  const d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role', 'status');
  d.innerHTML = '<b>' + esc(item.title) + '</b>' + esc(item.body);
  $('toasts').appendChild(d); setTimeout(() => d.remove(), 7000); alertsUI();
}
/* ---------- detail značky (ťuknutí do grafu nebo na událost) ---------- */
const LAYER = { tech: 'Technika', fund: 'Fundament', sent: 'Sentiment', der: 'Deriváty' };
// Obecný výklad podle typu značky (konkrétní čísla jsou v txt události)
const MEANING = {
  cross: 'Křížení klouzavých průměrů ukazuje změnu střednědobého trendu. Je pomalé – často přijde až po velké části pohybu.',
  rsi: 'RSI (14) měří sílu posledních pohybů na stupnici 0–100. Návrat z extrému = RSI opustilo pásmo pod 30 / nad 70. Divergence = cena udělala nový vrchol / dno, ale RSI ne – impuls slábne. V silném trendu BTC zůstává RSI v extrému dlouho, proto samo o sobě není vstupní signál; edge viz karta Edge.',
  sweep: 'Knot za minimum / maximum posledních svíček a close zpět – trh „vybral“ stopky (likviditu) za úrovní. Na historii BTC to otočku nepotvrzuje (po sweepu minima cena spíš dál klesala); edge viz karta Edge.',
  breakout: 'Close mimo rozsah posledních 60 svíček. Trh opustil dosavadní pásmo; důležité je, jestli se cena nad/pod úrovní udrží (retest).',
  pattern: 'Formace se uzavřela průrazem. Cíl se odhaduje podle výšky formace; neplatnost = návrat zpět do formace.',
  forming: 'Formace se teprve tvoří – směr rozhodne až close mimo její hrany. Do té doby jen sledovat.',
  fund: 'Fundamentální zpráva (regulace, makro, nabídka BTC). Dopad na cenu bývá delší než u technických signálů.',
  sent: 'Extrém nálady trhu (Fear & Greed). Extrémy často fungují kontra – strach bývá blízko dna, chamtivost blízko vrcholu.',
  der: 'Signál z derivátů (funding, open interest, poměr long/short) – ukazuje, kolik páky je v trhu a na které straně.'
};
function edgeLine(g) {
  const E = edgeCache[tf];
  if (!g) return 'U tohoto typu značky se edge neměří (nemá směr).';
  if (!E) return 'Edge na ' + LBL[tf] + ' ještě není spočítaný – spusť ho v kartě „Edge signálů“.';
  const r = E.rows.find(x => x.group === g), m = r && r[EDGE.mainH];
  if (!m) return 'V historii ' + LBL[tf] + ' se tenhle signál nevyskytl.';
  const sg = v => (v >= 0 ? '+' : '') + (v * 100).toFixed(1).replace('.', ',') + ' %';
  return r.n + '× v historii · úspěšnost ' + Math.round(m.win * 100) + ' % · Ø za ' + EDGE.mainH + ' sv. ' + sg(m.avg) + ' ve směru signálu · edge ' + sg(m.edge) + (r.n < EDGE.minN ? ' (málo dat)' : '');
}
function showDetail({ t, price: px }) {
  if (!A) return;
  const ruler = rulerLine(px);
  const d = DUR[tf] * CHART.clickBars;
  const evs = A.ev.filter(e => show[e.layer] && e.kind !== 'pivot' && Math.abs(e.t - t) <= d).sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t) || b.imp - a.imp).slice(0, 3);
  const c = candles.find(x => x.time === t), p = price();
  let h = '';
  if (evs.length) h = evs.map(e => {
    const ci = candles[e.i], since = ci ? (p / ci.close - 1) * 100 : null;
    return '<div class="' + (h ? 'sep' : '') + '"><div class="mh"><h3><span class="tag" style="background:' + COL[e.layer] + '"></span>' + esc(e.title) + '</h3></div>' +
      '<p class="note">' + LAYER[e.layer] + ' · ' + (e.ot ? dstr(e.ot) : tstr(e.t)) + (e.dir ? ' · směr ' + (e.dir > 0 ? '↑' : '↓') : '') + '</p>' +
      (e.txt ? '<p>' + esc(e.txt) + (e.url ? ' <a href="' + esc(safeUrl(e.url)) + '" target="_blank" rel="noopener">zdroj</a>' : '') + '</p>' : '') +
      '<p class="note">' + esc(MEANING[e.layer === 'tech' ? e.kind : e.layer] || '') + '</p>' +
      '<dl class="kv2"><dt>Edge</dt><dd>' + esc(edgeLine(e.group)) + '</dd>' +
      (since != null ? '<dt>Od signálu</dt><dd class="' + (since * (e.dir || 1) >= 0 ? 'up' : 'dn') + '">' + pct(since) + ' (close ' + usd(ci.close) + ' → ' + usd(p) + ')</dd>' : '') + '</dl></div>';
  }).join('');
  else if (c) h = '<div><h3>Svíčka ' + tstr(t) + '</h3><dl class="kv2"><dt>Open</dt><dd>' + usd(c.open) + '</dd><dt>High / Low</dt><dd>' + usd(c.high) + ' / ' + usd(c.low) + '</dd><dt>Close</dt><dd>' + usd(c.close) + ' (' + pct((c.close / c.open - 1) * 100) + ')</dd>' + (A.rsi && A.rsi[candles.indexOf(c)] != null ? '<dt>RSI</dt><dd>' + Math.round(A.rsi[candles.indexOf(c)]) + '</dd>' : '') + '</dl><p class="note">Na této svíčce není žádná značka.</p></div>';
  const ap = px && px > 0 ? Math.round(px / 10) * 10 : null;
  // vstup z grafu: přichytit k nejbližší úrovni (do PLAN.clickSnap), jinak cena ťuknutí
  let trade = '';
  if (ap) {
    const lv = A.levels.concat(A.swings || []).sort((a, b) => Math.abs(a.p - px) - Math.abs(b.p - px))[0], snap = lv && Math.abs(lv.p / px - 1) <= PLAN.clickSnap ? lv : null;
    const at = snap ? snap.p : ap, up = at > p, info = snap ? (snap.round ? 'psychologická úroveň' : levelRole(snap, up) + (snap.n ? ', ' + dot(snap.n) : '')) + (snap.src ? ' · 1W' : '') : 'bez úrovně – cena ťuknutí';
    const bL = '<button class="btn' + (up ? '' : ' primary') + '" type="button" data-at="' + at + '" data-side="L">Long od ' + usd(at) + '</button>';
    const bS = '<button class="btn' + (up ? ' primary' : '') + '" type="button" data-at="' + at + '" data-side="S">Short od ' + usd(at) + '</button>';
    trade = '<div class="sep"><p class="note">Obchod od ' + usd(at) + ' (' + esc(info) + ')</p><div class="row2">' + (up ? bS + bL : bL + bS) + '</div></div>';
  }
  $('mdet').innerHTML = ruler + '<div class="mh"><span class="note">Detail · ' + LBL[tf] + '</span><button class="x" type="button" data-mclose aria-label="Zavřít">×</button></div>' + h + trade +
    (ap ? '<div class="row2"><button class="btn" type="button" data-alarm="' + ap + '">⏰ Alarm na ' + usd(ap) + '</button></div>' : '');
  $('mdet').hidden = false;
}

/* ---------- cenové alarmy ---------- */
function renderAlarms() {
  const L = alerts.prices();
  $('pa-list').innerHTML = L.length ? L.map(a => '<li><span>⏰ ' + usd(a.p) + ' <span class="note">' + (a.up ? 'až vystoupá' : 'až klesne') + '</span></span><button class="mini" type="button" data-pa-del="' + a.id + '">Smazat</button></li>').join('') : '<li class="note">Žádný cenový alarm. Zadej cenu, nebo ťukni do grafu a zvol „Alarm na …“.</li>';
  view && view.setAlarms(L);
}
function addAlarm(p) {
  const a = alerts.addPrice(p, price());
  if (a) toast({ title: 'Alarm nastaven', body: 'Ozvu se, až BTC ' + (a.up ? 'vystoupá' : 'klesne') + ' na ' + usd(a.p) + '.' });
  else toast({ title: 'Alarm nenastaven', body: 'Cena musí být kladná a jiná než aktuální.' });
  renderAlarms();
}

/* ---------- obchody ---------- */
const price = () => candles[candles.length - 1].close;
function openForm(x) {
  draft = x;
  $('tf-title').textContent = 'Realizovat ' + (x.L ? 'Long' : 'Short') + ' · ' + LBL[tf];
  $('tf-entry').value = x.entry.toFixed(0); $('tf-sl').value = x.sl.toFixed(0); $('tf-tp1').value = x.tp1.toFixed(0); $('tf-tp2').value = x.tp2.toFixed(0);
  $('tf-qty').value = x.qty > 0 ? x.qty.toFixed(5) : ''; $('tf-note').value = ''; $('tf-market').checked = x.how === 'tržně teď';
  resize(); $('tform').hidden = false; goTab('obchod'); $('tform').scrollIntoView({ behavior: 'smooth', block: 'center' });
  // Kelly bez edge → velikost 0: formulář se otevře, ale velikost je nutné zadat ručně
  if (!(x.qty > 0)) toast({ title: 'Velikost 0 BTC', body: 'Kelly: bez edge – plán doporučuje nevstupovat. Pokud přesto chceš, zadej velikost ručně nebo přepni riziko na %.' });
}
// Chyba ve formuláři: toast je vidět vždy (nadpis formuláře bývá mimo obrazovku)
function formError(msg) {
  $('tf-title').textContent = 'Zkontroluj čísla: ' + msg;
  toast({ title: 'Obchod nezadán', body: msg });
}
function renderTrades() {
  const st = journal.stats(), p = price(), act = journal.active(), hist = journal.all().filter(t => t.status === 'closed' || t.status === 'cancelled');
  const open = act.filter(t => t.status === 'open').reduce((a, t) => a + pnlOf(t, p) + realized(t), 0);
  $('tstats').innerHTML = [
    ['Uzavřené obchody', st.count], ['Úspěšnost', st.winRate == null ? '—' : Math.round(st.winRate * 100) + ' %'],
    ['Realizovaný P&L', '<span class="' + (st.pnl >= 0 ? 'up' : 'dn') + '">' + (st.pnl >= 0 ? '+' : '') + usd(st.pnl) + '</span>'],
    ['Průměr R', st.avgR == null ? '—' : st.avgR.toFixed(2).replace('.', ',')],
    ['Otevřený P&L', '<span class="' + (open >= 0 ? 'up' : 'dn') + '">' + (open >= 0 ? '+' : '') + usd(open) + '</span>'],
    ['Profit factor', st.pf == null ? '—' : st.pf.toFixed(2).replace('.', ',')],
    ['Ø zisk / Ø ztráta', (st.avgWin == null ? '—' : usd(st.avgWin)) + ' / ' + (st.avgLoss == null ? '—' : usd(st.avgLoss))],
    ['Max. propad', st.count ? '<span class="dn">' + usd(-st.maxDD) + '</span>' : '—'],
    ['Nejdelší série ztrát', st.count ? st.maxStreak : '—']
  ].map(([a, b]) => '<div><span>' + a + '</span><b>' + b + '</b></div>').join('');
  $('teq').innerHTML = equity(st);
  $('tactive').innerHTML = act.length ? act.map(t => {
    const live = t.status === 'open' ? pnlOf(t, p) + realized(t) : null;
    const on = tOpen.has(t.id);
    return '<div class="tcard' + (on ? ' on' : '') + '"><div class="top2" role="button" tabindex="0" aria-expanded="' + on + '" data-tog="' + t.id + '"><span class="' + (t.L ? 'up' : 'dn') + '">' + (t.L ? 'Long' : 'Short') + ' · ' + LBL[t.tf] + (t.status === 'pending' ? ' · čeká na vstup' : ' · otevřený') + '</span>' +
      '<span class="tr">' + (live == null ? '' : '<span class="' + (live >= 0 ? 'up' : 'dn') + '">' + (live >= 0 ? '+' : '') + usd(live) + '</span>') + '<span class="chev" aria-hidden="true">▾</span></span></div>' +
      '<div class="meta">Vstup ' + usd(t.entry) + ' · SL ' + usd(t.sl) + (t.sl === t.entry ? ' (breakeven)' : '') + ' · cíl ' + usd(t.target === 'tp2' ? t.tp2 : t.tp1) + ' · ' + t.qty.toFixed(4).replace('.', ',') + ' BTC' + (t.note ? ' · ' + esc(t.note) : '') + '</div>' +
      (t.parts && t.parts.length ? '<div class="meta">Už vybráno: ' + t.parts.map(x => x.qty.toFixed(4).replace('.', ',') + ' BTC za ' + usd(x.price)).join(', ') + ' · realizováno ' + (realized(t) >= 0 ? '+' : '') + usd(realized(t)) + '</div>' : '') +
      (on ? tDetail(t, p) : '') +
      (t.status === 'open' ? '<div class="row2">' +
        ((t.L ? t.sl < t.entry : t.sl > t.entry) && (t.L ? p > t.entry : p < t.entry) ? '<button class="btn" type="button" data-be="' + t.id + '">SL na vstup</button>' : '') +
        '<button class="btn" type="button" data-part="' + t.id + '">Zavřít ' + TRADES.partialPct + ' % za ' + usd(p) + '</button></div>' : '') +
      '<div class="row2"><button class="btn" type="button" data-close="' + t.id + '">' + (t.status === 'pending' ? 'Zrušit příkaz' : 'Zavřít vše za ' + usd(p)) + '</button>' +
      '<button class="btn" type="button" data-hide="' + t.id + '">' + (t.hidden ? 'Zobrazit v grafu' : 'Skrýt v grafu') + '</button></div></div>';
  }).join('') : '<p class="note">Žádný otevřený obchod. Realizuj ho z plánu obchodu.</p>';
  const L = ['Datum', 'Obchod', 'Vstup', 'Výstup', 'Důvod', 'P&L', 'R', 'Graf'];
  $('thist').innerHTML = hist.length ? '<thead><tr>' + L.map(x => '<th>' + x + '</th>').join('') + '</tr></thead><tbody>' + hist.map(t => {
    const c = [dstr(t.closedAt || t.createdAt), (t.L ? 'Long' : 'Short') + ' ' + LBL[t.tf], usd(t.entry), t.exit == null ? '—' : usd(t.exit), t.reason || '',
      t.pnl == null ? '—' : '<span class="' + (t.pnl >= 0 ? 'up' : 'dn') + '">' + (t.pnl >= 0 ? '+' : '') + usd(t.pnl) + '</span>', t.r == null ? '—' : t.r.toFixed(2).replace('.', ','),
      '<button class="mini" type="button" data-hide="' + t.id + '" aria-pressed="' + !t.hidden + '">' + (t.hidden ? 'Zobrazit' : 'Skrýt') + '</button>'];
    return '<tr>' + c.map((v, i) => '<td data-l="' + L[i] + '">' + v + '</td>').join('') + '</tr>';
  }).join('') + '</tbody>' : '<tbody><tr><td class="note">Zatím žádný uzavřený obchod.</td></tr></tbody>';
  view && view.setTrades(journal.all());
}
// Rozbalený detail obchodu: % od aktuální ceny ke vstupu / cíli / SL, poloha ceny mezi SL a cílem, riziko a zisk v $.
// Které karty jsou rozbalené, si appka pamatuje v zařízení.
const TOPEN = 'pythia.topen';
const tOpen = new Set((() => { try { return JSON.parse(localStorage.getItem(TOPEN)) || []; } catch (e) { return []; } })());
const saveTOpen = () => { try { localStorage.setItem(TOPEN, JSON.stringify([...tOpen])); } catch (e) {} };
function tDetail(t, p) {
  const tgt = t.target === 'tp2' && t.tp2 ? t.tp2 : t.tp1, fav = x => t.L ? x - p : p - x;        // fav > 0 = cena tam ještě musí dojít ve směru obchodu
  const mv = x => (x - p) / p * 100, base = t.status === 'open' ? p : t.entry;
  const rowP = (lbl, x, cls) => x ? '<div><span>' + lbl + '</span><b class="' + cls + '">' + usd(x) + '</b><i>' + pct(mv(x)) + ' · ' + usd(Math.abs(x - p)) + '</i></div>' : '';
  const atSL = pnlOf(t, t.sl) + realized(t), atTP = pnlOf(t, tgt) + realized(t);
  // poloha ceny na cestě SL → cíl (0 % = SL, 100 % = cíl)
  const span = Math.abs(tgt - t.sl), prog = span ? Math.max(0, Math.min(100, (t.L ? p - t.sl : t.sl - p) / span * 100)) : 0;
  const eProg = span ? (t.L ? t.entry - t.sl : t.sl - t.entry) / span * 100 : 0;
  const rNow = t.status === 'open' && t.risk ? (pnlOf(t, p) + realized(t)) / t.risk : null;
  const rr = Math.abs(t.entry - t.sl) ? Math.abs(tgt - t.entry) / Math.abs(t.entry - t.sl) : null;
  const toE = (x) => pct((x - t.entry) / t.entry * 100);
  return '<div class="tdet">' +
    '<div class="tdg">' +
      '<div><span>Cena teď</span><b>' + usd(p) + '</b><i>' + (rNow == null ? '&nbsp;' : 'aktuálně ' + (rNow >= 0 ? '+' : '') + rNow.toFixed(2).replace('.', ',') + ' R') + '</i></div>' +
      (t.status === 'pending' ? rowP('Do vstupu', t.entry, '') : '') +
      rowP('Do cíle' + (t.tp2 && tgt === t.tp1 ? ' 1' : ''), tgt, 'up') +
      (t.tp2 && tgt === t.tp1 ? rowP('Do cíle 2', t.tp2, 'up') : '') +
      rowP('Do SL' + (t.sl === t.entry ? ' (breakeven)' : ''), t.sl, 'dn') +
    '</div>' +
    '<div class="tbar" aria-label="Poloha ceny mezi SL a cílem"><div class="fill" style="width:' + prog.toFixed(1) + '%"></div>' +
      '<div class="ent" style="left:' + Math.max(0, Math.min(100, eProg)).toFixed(1) + '%"></div><div class="now" style="left:' + prog.toFixed(1) + '%"></div></div>' +
    '<div class="tbl"><span>SL</span><span>cesta k cíli ' + Math.round(prog) + ' %</span><span>cíl</span></div>' +
    '<div class="meta">Od vstupu: cíl ' + toE(tgt) + ' · SL ' + toE(t.sl) + (rr ? ' · R:R ' + rr.toFixed(2).replace('.', ',') : '') + '</div>' +
    '<div class="meta">Na SL <span class="' + (atSL >= 0 ? 'up' : 'dn') + '">' + (atSL >= 0 ? '+' : '') + usd(atSL) + '</span> · na cíli <span class="up">' + (atTP >= 0 ? '+' : '') + usd(atTP) + '</span> (po poplatcích)' +
      (t.status === 'open' && t.openedAt ? ' · otevřeno ' + dstr(t.openedAt) : ' · zadáno ' + dstr(t.createdAt)) + '</div>' +
    (fav(t.sl) > 0 && t.status === 'open' ? '<div class="meta dn">Cena je už za stop-lossem – vyhodnotí se na příští svíčce.</div>' : '') +
  '</div>';
}
// Křivka kapitálu: start = kapitál z plánu, body = uzavřené obchody
function equity(st, cap = +$('cap').value || 0) {
  if (st.curve.length < 2) return '<p class="note">Křivka kapitálu se ukáže od 2 uzavřených obchodů.</p>';
  const pts = [{ v: 0 }, ...st.curve], W = 600, Hh = 120, pad = 8;
  const vs = pts.map(x => cap + x.v), lo = Math.min(...vs), hi = Math.max(...vs), rng = hi - lo || 1;
  const X = i => pad + i * (W - 2 * pad) / (pts.length - 1), Y = v => Hh - pad - (v - lo) * (Hh - 2 * pad) / rng;
  const d = vs.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).join(' '), end = vs[vs.length - 1], col = end >= cap ? '#22c55e' : '#ef4444';
  return '<svg viewBox="0 0 ' + W + ' ' + Hh + '" preserveAspectRatio="none" role="img" aria-label="Křivka kapitálu">' +
    '<line x1="' + pad + '" x2="' + (W - pad) + '" y1="' + Y(cap).toFixed(1) + '" y2="' + Y(cap).toFixed(1) + '" stroke="#232c3d" stroke-dasharray="4 4"/>' +
    '<path d="' + d + ' L' + X(pts.length - 1).toFixed(1) + ' ' + (Hh - pad) + ' L' + pad + ' ' + (Hh - pad) + 'Z" fill="' + col + '" opacity=".08"/>' +
    '<path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>' +
    '<p class="note">Kapitál ' + usd(cap) + ' → ' + usd(end) + ' (' + pct((end / (cap || 1) - 1) * 100) + ') po ' + st.count + ' obchodech.</p>';
}
// Deník se vyhodnocuje na 15min svíčkách (fine) nezávisle na zobrazeném timeframu – na 1D / 1W by se jinak zásah SL / cíle
// z doby, kdy byla appka zavřená, nezachytil (svíčka začala před vytvořením obchodu). Starší úsek doplní 4H. Bez živých dat = zobrazené svíčky.
let fine = [];
async function loadFine() { if (!live) return; try { fine = await fetchKlines('15m', 1000); } catch (e) {} }
function evalBars() {
  if (!fine.length) return candles;
  const c4 = (tf === '4h' ? candles : cache['4h']) || [];
  return [...c4.filter(c => c.time + 14400 <= fine[0].time), ...fine];
}
function checkTrades() {
  journal.evaluate(evalBars(), price()).forEach(({ t, what }) => {
    const side = (t.L ? 'Long' : 'Short') + ' ' + usd(t.entry);
    if (what === 'filled') toast({ title: 'Obchod otevřen', body: side + ' – limitní příkaz se naplnil.' });
    if (what === 'tp') toast({ title: 'Cíl zasažen', body: side + ' → ' + usd(t.exit) + ', ' + (t.pnl >= 0 ? '+' : '') + usd(t.pnl) + '.' });
    if (what === 'sl') toast({ title: 'Stop-loss', body: side + ' → ' + usd(t.exit) + ', ' + usd(t.pnl) + '.' });
  });
  renderTrades();
}

/* ---------- Pythia skóre ---------- */
function computeScore() {
  const data = {};
  for (const k of ['4h', '1d', '1w']) {
    const c = k === tf ? candles : cache[k]; if (!c || !c.length) continue;
    data[k] = { c, A: k === tf ? A : analyze(c, { par: PAR[k], dur: DUR[k], ext: [] }) };
  }
  PS = pythiaScore(data, fg[daily[daily.length - 1].time] ?? fg[daily[daily.length - 2].time], SCORE);
  renderScore(); computeMtf();
}

/* ---------- hierarchie 1W → 1D → 4H ---------- */
function computeMtf() {
  stratChips('mtf-strats');
  const S = curS(); $('mtf-h').textContent = '· ' + S.name;
  const M = SM(S), D = mtfDur(M), cW = tf === '1w' ? candles : cache['1w'];
  if (isDon(S)) {
    const c4 = tf === '4h' ? candles : cache['4h'];
    if (!c4 || !daily.length) { MT = null; renderMtf(); return; }
    const i = c4[c4.length - 1].time + 14400 <= Date.now() / 1000 ? c4.length - 1 : c4.length - 2;
    const all = donSubs(M).map(Q => ({ n: Q.n, exitN: Q.exitN, r: donAt(donPrepare(c4, daily, Q), i, Q) })), hit = all.find(x => x.r.signal) || all[0];
    MT = { ...hit.r, don: true, n: hit.n, exitN: hit.exitN, subs: M.ens ? all : null, k: M.vol ? volK(volPrep(daily, M.vol), Date.now() / 1000, M.vol) : null }; renderMtf(); if (A && PLAN.biasFrom === 'mtf') plan(); return;
  }
  const cLo = S.lo === '4h' ? (tf === '4h' ? candles : cache['4h']) : stratCache[S.lo];
  if (S.lo !== '4h' && !cLo) { MT = null; renderMtf(); loadStratTF(S.lo); return; }
  if (!cLo || !cW || !daily.length) { MT = null; renderMtf(); return; }
  const now = Date.now() / 1000, i = cLo[cLo.length - 1].time + D.lo <= now ? cLo.length - 1 : cLo.length - 2;
  MT = mtfAt(mtfPrepare(cLo, daily, cW, M, DV && DV.fund), i, M); MT.lb = mtfLbl(M);
  renderMtf(); if (A && PLAN.biasFrom === 'mtf') plan();
}
// svíčky vstupního TF dalších strategií (např. 1H) – načtou se jednou, pak se počítá znovu
const stratCache = {}, stratLoading = {};
async function loadStratTF(t) {
  if (stratLoading[t] || !live) return; stratLoading[t] = true;
  try { stratCache[t] = await fetchKlines(t); computeMtf(); } catch (e) {} stratLoading[t] = false;
}
function renderMtf() {
  const dirCls = d => d > 0 ? 'up' : d < 0 ? 'dn' : '', arrow = d => d > 0 ? '▲' : d < 0 ? '▼' : '■';
  if (!MT) { $('mtf-steps').innerHTML = '<li class="note">' + (live ? 'Načítám data strategie…' : 'Strategie s jiným vstupním TF potřebuje živá data.') + '</li>'; $('mtf-tf').innerHTML = ''; $('mtf-sig').innerHTML = ''; return; }
  if (MT.don) return renderDon();
  const Lb = MT.lb || mtfLbl(MTF), W = MT.w, D = MT.d || {}, H = MT.h4 || {}, sideTxt = MT.sides.length ? MT.sides.map(s => s > 0 ? 'Long' : 'Short').join(' i ') : 'nic';
  $('mtf-tf').innerHTML = '<span class="light ' + dirCls(W.dir) + '">' + Lb.hi + ' ' + arrow(W.dir) + '</span><span class="light ' + dirCls(D.dir) + '">' + Lb.mid + ' ' + (D.label || '…') + '</span>' +
    '<span class="light ' + (MT.signal ? dirCls(MT.signal.L ? 1 : -1) : '') + '">' + Lb.lo + ' ' + (MT.signal ? (MT.signal.L ? 'vstup ▲' : 'vstup ▼') : 'čeká') + '</span>';
  const li = (k, a, b, cls, why) => '<li><span><b>' + k + '</b>' + esc(a) + (why ? '<span class="why">' + esc(why) + '</span>' : '') + '</span><b class="' + cls + '">' + esc(b) + '</b></li>';
  $('mtf-steps').innerHTML =
    li(Lb.hi, 'Režim – povolený směr', W.label, dirCls(W.dir), W.why) +
    li(Lb.mid, 'Strategie', D.label || '—', D.strat === 'extreme' ? 'dn' : dirCls(D.dir), D.why) +
    li('→', 'Pravidlo: ' + (MT.rule || '—'), sideTxt + (MT.risk ? ' · riziko ×' + String(MT.risk).replace('.', ',') : ''), MT.sides.length === 1 ? dirCls(MT.sides[0]) : '', '') +
    li(Lb.lo, 'Vstup', MT.signal ? 'signál' : 'čekat', MT.signal ? dirCls(MT.signal.L ? 1 : -1) : '', H.why);
  const s = MT.signal; mtfSig = null;
  if (!s) { $('mtf-sig').innerHTML = ''; return; }
  const cap = capNow().cap, riskPct = BOT.maxRiskPct * s.risk, d = Math.abs(s.entry - s.sl), qty = cap * riskPct / 100 / d;
  const ref2 = s.tp2 ?? (s.L ? s.entry + MTF.h4.tpR[1] * d : s.entry - MTF.h4.tpR[1] * d);
  mtfSig = { L: s.L, entry: s.entry, sl: s.sl, tp1: s.tp1, tp2: ref2, qty, notional: qty * s.entry, lev: qty * s.entry / (cap || 1), rr: s.rr, risk: cap * riskPct / 100, how: s.how === 'limit' && (s.L ? price() > s.entry : price() < s.entry) ? 'limitní příkaz' : 'tržně teď' };
  $('mtf-sig').innerHTML = '<div class="mtfsig on"><b class="' + (s.L ? 'up' : 'dn') + '">' + (s.L ? 'Long' : 'Short') + '</b> · ' + esc(s.kind) +
    '<div class="note">' + (s.how === 'limit' ? 'Limitní příkaz ' + usd(s.entry) + ' (platí do další ' + Lb.lo + ' svíčky)' : 'Vstup ~' + usd(s.entry)) + ' · SL ' + usd(s.sl) + ' · cíl 1 ' + usd(s.tp1) + (s.tp2 == null ? ' (' + Math.round(MTF.bt.partial * 100) + ' %), pak SL na vstup a trailing za ' + Lb.lo + ' EMA' + MTF.h4.ema[0] + ' − ' + String(MTF.exit.trailAtr).replace('.', ',') + ' ATR' : ' · cíl 2 ' + usd(s.tp2)) + ' · R:R ' + s.rr.toFixed(2).replace('.', ',') + ' · riziko ' + String(riskPct).replace('.', ',') + ' % kapitálu</div>' +
    '<div class="row2" style="margin-top:8px"><button class="btn primary" type="button" id="mtf-trade">Realizovat obchod</button></div></div>';
}
// Donchian průraz 4H: 1D filtr trendu → kanál → signál (bez cíle, trailing za kanál)
function renderDon() {
  const P = SM(), T = MT.trend || {}, C = MT.ch, s = MT.signal, dc = d => d > 0 ? 'up' : d < 0 ? 'dn' : '';
  const li = (k, a, b, cls, why) => '<li><span><b>' + k + '</b>' + esc(a) + (why ? '<span class="why">' + esc(why) + '</span>' : '') + '</span><b class="' + cls + '">' + esc(b) + '</b></li>';
  $('mtf-tf').innerHTML = '<span class="light ' + dc(T.dir) + '">1D ' + (T.dir > 0 ? '▲' : T.dir < 0 ? '▼' : '■') + '</span><span class="light ' + (s ? dc(s.L ? 1 : -1) : '') + '">4H ' + (s ? (s.L ? 'průraz ▲' : 'průraz ▼') : 'čeká') + '</span>';
  $('mtf-steps').innerHTML = li('1D', 'Filtr trendu – povolený směr', T.label ? T.label + (T.dir > 0 ? ' · jen Long' : ' · jen Short') : '—', dc(T.dir), T.why) +
    (MT.subs ? MT.subs.map(x => li('4H', 'Kanál ' + x.n + ' svíček', x.r.ch ? usd(x.r.ch.lo) + ' – ' + usd(x.r.ch.hi) : '—', x.r.signal ? dc(x.r.signal.L ? 1 : -1) : '', x.r.why)).join('') +
      (MT.k != null ? li('Vol.', 'Velikost podle volatility', 'riziko × ' + MT.k.toFixed(2).replace('.', ','), '', 'k = medián volatility za rok / volatilita za ' + P.vol.look + ' dní, omezeno ' + String(P.vol.min).replace('.', ',') + '–' + String(P.vol.max).replace('.', ',')) : '')
      : li('4H', 'Kanál ' + P.n + ' svíček', C ? usd(C.lo) + ' – ' + usd(C.hi) : '—', '', C && C.why)) +
    li('→', 'Vstup', s ? 'signál' : 'čekat', s ? dc(s.L ? 1 : -1) : '', MT.why);
  mtfSig = null;
  if (!s) { $('mtf-sig').innerHTML = ''; return; }
  const rp = MT.subs ? BOT.maxRiskPct / MT.subs.length * (MT.k || 1) : BOT.maxRiskPct, cap = capNow().cap, d = Math.abs(s.entry - s.sl), qty = cap * rp / 100 / d, k = s.L ? 1 : -1;
  mtfSig = { L: s.L, entry: s.entry, sl: s.sl, tp1: s.entry + k * 2 * d, tp2: s.entry + k * 4 * d, qty, notional: qty * s.entry, lev: qty * s.entry / (cap || 1), rr: 2, risk: cap * rp / 100, how: 'tržně teď' };
  $('mtf-sig').innerHTML = '<div class="mtfsig on"><b class="' + (s.L ? 'up' : 'dn') + '">' + (s.L ? 'Long' : 'Short') + '</b> · ' + esc(s.kind) +
    '<div class="note">Vstup ~' + usd(s.entry) + ' · SL ' + usd(s.sl) + ' (' + P.slAtr + '× ATR) · bez pevného cíle – trailing stop za ' + (s.L ? 'minimum' : 'maximum') + ' posledních ' + (MT.exitN || P.exitN) + ' svíček 4H · riziko ' + (Math.round(rp * 100) / 100).toString().replace('.', ',') + ' % kapitálu' + (MT.subs ? ' (1/' + MT.subs.length + ' souboru × k volatility)' : '') + '. Cíle ve formuláři (2 R / 4 R) jsou jen orientační.</div>' +
    '<div class="row2" style="margin-top:8px"><button class="btn primary" type="button" id="mtf-trade">Realizovat obchod</button></div></div>';
}
/* ---------- ETF toky (data ukládá paper bot do pythia-data/etf.json) ---------- */
async function loadEtf() {
  if (!sync.connected()) { renderEtf('Data ETF ukládá paper bot do repozitáře ' + SYNC.repo + '. Připoj klíč v kartě Obchody → Synchronizace.'); return; }
  try { ETFD = await sync.getFile(ETF.path); } catch (e) { renderEtf('Načtení ETF dat selhalo: ' + e.message); return; }
  if (!ETFD || !ETFD.days || !ETFD.days.length) { renderEtf('Zatím žádná data – paper bot je stáhne při příštím běhu (jednou za ' + ETF.checkH + ' h).'); return; }
  etfEv = etfEvents(ETFD.days, ETF); renderEtf();
}
function renderEtf(msg) {
  $('etf-src').textContent = ETF.credit + (ETFD && ETFD.updatedThrough ? ' · data do ' + dstr(Date.parse(ETFD.updatedThrough + 'T00:00:00Z') / 1000) : '');
  if (msg) { $('etf').innerHTML = '<li class="note">' + esc(msg) + '</li>'; return; }
  const d = ETFD.days, n = d.length, sum = k => d.slice(-k).reduce((a, x) => a + x.f, 0), last = d[n - 1];
  const bn = v => (v >= 0 ? '+' : '−') + (Math.abs(v) >= 1e9 ? (Math.abs(v) / 1e9).toFixed(2).replace('.', ',') + ' mld. $' : Math.round(Math.abs(v) / 1e6) + ' mil. $');
  const sg = v => '<span class="' + (v >= 0 ? 'up' : 'dn') + '">' + bn(v) + '</span>';
  let streak = 0; for (let k = n - 1; k >= 0 && Math.sign(d[k].f) === Math.sign(last.f) && d[k].f !== 0; k--) streak++;
  const cum = d.reduce((a, x) => a + x.f, 0), aum = [...d].reverse().find(x => x.a);
  const rows = [['Poslední den (' + dstr(Date.parse(last.d + 'T00:00:00Z') / 1000) + ')', sg(last.f)], ['5 obchodních dní', sg(sum(5))], ['20 obchodních dní', sg(sum(20))],
    ['Série', streak + ' ' + (streak === 1 ? 'den' : streak < 5 ? 'dny' : 'dní') + ' ' + (last.f >= 0 ? 'přílivu' : 'odlivu')], ['Celkem od 1/2024', sg(cum)]];
  if (aum) rows.push(['Majetek ETF', (aum.a / 1e9).toFixed(1).replace('.', ',') + ' mld. $']);
  $('etf').innerHTML = rows.map(([a, b]) => '<li><span>' + a + '</span><b>' + b + '</b></li>').join('') +
    '<li class="note">Velké dny (≥ ' + Math.round(ETF.bigDay / 1e6) + ' mil. $) a ' + ETF.weekDays + 'denní součty ≥ ' + (ETF.week / 1e9).toFixed(0) + ' mld. $ jsou v grafu jako značky (vrstva Fundament) a jdou do karty Edge.</li>';
}

/* ---------- Zprávy → Claude skóre (pythia-data/zpravy.json, ukládá paper bot) ---------- */
async function loadNews() {
  const msg = t => { $('news').innerHTML = '<li class="note">' + esc(t) + '</li>'; };
  if (!sync.connected()) return msg('Hodnocení zpráv ukládá paper bot do repozitáře ' + SYNC.repo + '. Připoj klíč v kartě Obchody → Synchronizace.');
  try { NEWSD = await sync.getFile(NEWS.path); } catch (e) { return msg('Načtení zpráv selhalo: ' + e.message); }
  if (!NEWSD || !NEWSD.days || !NEWSD.days.length) return msg('Zatím žádné hodnocení. Bot ho udělá jednou denně po ' + (NEWS.hourUTC + 1) + ':00 našeho času – potřebuje secret ANTHROPIC_API_KEY v repu pythia.');
  newsEv = newsEvents(NEWSD.days, NEWS);
  const d = NEWSD.days, last = d[d.length - 1], sc = v => '<span class="' + (v > 0 ? 'up' : v < 0 ? 'dn' : '') + '">' + (v > 0 ? '+' : '') + v.toFixed(1).replace('.', ',') + '</span>';
  const avg7 = d.slice(-7).reduce((a, x) => a + x.score, 0) / Math.min(7, d.length);
  $('news').innerHTML = '<li><span>Dnes (' + dstr(Date.parse(last.d + 'T00:00:00Z') / 1000) + ', ' + last.n + ' titulků)</span><b>' + sc(last.score) + '</b></li>' +
    '<li><span>Průměr ' + (d.length >= 7 ? '7 dní' : 'za ' + d.length + (d.length === 1 ? ' den' : d.length < 5 ? ' dny' : ' dní')) + '</span><b>' + sc(avg7) + '</b></li>' +
    '<li class="note" style="display:block">' + esc(last.summary || '') + '</li>' +
    (last.items || []).map(x => '<li><span><a href="' + esc(safeUrl(x.link)) + '" target="_blank" rel="noopener">' + esc(x.title) + '</a><span class="why">' + esc((x.src || '') + (x.why ? ' · ' + x.why : '')) + '</span></span><b>' + sc(x.s) + '</b></li>').join('');
}

async function runMtfBt() {
  if (!live) { $('mtf-bt-st').textContent = 'Backtest běží jen na živém webu (potřebuje historii z Binance).'; return; }
  const ST = curS(), MM = SM(ST), nB = ST.btBars || 25000;
  if (isDon(ST)) return runDonBt(ST, MM, nB);
  $('mtf-run').disabled = true; $('mtf-bt-st').textContent = ST.name + ': stahuji ' + ST.lo.toUpperCase() + ' historii (~' + Math.ceil(nB / 1000) + ' dotazů) a počítám…';
  try {
    const c4 = await fetchKlinesAll(ST.lo, nB), cut = ST.lo === '4h' ? Date.UTC(2023, 0, 1) / 1000 : Math.round((c4[0].time + c4[c4.length - 1].time) / 2 / 86400) * 86400;
    const r = mtfBacktest(c4, MM, { fund: DV && DV.fund }), a = mtfBacktest(c4, MM, { to: cut, fund: DV && DV.fund }).stats, b = mtfBacktest(c4, MM, { from: cut, fund: DV && DV.fund }).stats, S = r.stats;
    const f2 = v => v == null ? '—' : v.toFixed(2).replace('.', ','), pc = v => Math.round(v * 100) + ' %', sg = (v, t) => '<span class="' + (v >= 0 ? 'up' : 'dn') + '">' + t + '</span>';
    // filtr fundingu: porovnání bez / s filtrem jen za období, kdy je historie fundingu
    let fr = [];
    if (DV && DV.fund && DV.fund.length > 300) {
      const f0 = DV.fund[0].t + 86400 * 8, on = { ...MM, fund: { ...MM.fund, on: true } }, off = { ...MM, fund: { ...MM.fund, on: false } };
      const x0 = mtfBacktest(c4, off, { from: f0, fund: DV.fund }).stats, x1 = mtfBacktest(c4, on, { from: f0, fund: DV.fund }).stats;
      fr = [['Bez filtru fundingu <span class="note">od ' + dstr(f0) + '</span>', sg(x0.totalR, f2(x0.totalR) + ' R') + ' <span class="note">' + x0.n + '× PF ' + f2(x0.pf) + '</span>'],
        ['S filtrem fundingu', sg(x1.totalR, f2(x1.totalR) + ' R') + ' <span class="note">' + x1.n + '× PF ' + f2(x1.pf) + (MTF.fund.on ? ' · zapnutý' : ' · vypnutý') + '</span>']];
    }
    $('mtf-bt-st').textContent = ST.name + ' · ' + c4.length + ' svíček ' + ST.lo.toUpperCase() + ' (' + dstr(r.from) + ' – ' + dstr(r.to) + '). Riziko ' + MTF.bt.riskPct + ' % na obchod (× násobek), poplatek maker ' + String(COST.maker).replace('.', ',') + ' % / taker ' + String(COST.taker).replace('.', ',') + ' %' + (COST.fund ? ' + funding (' + (DV && DV.fund && DV.fund.length ? 'historie Binance, dřív ' : '') + String(COST.fundDefault * 100).replace('.', ',') + ' % / 8 h)' : '') + ', skluz ' + String(MM.bt.slipPct || 0).replace('.', ',') + ' % na tržní vstup a stop, ' +
      Math.round(MTF.bt.partial * 100) + ' % na cíli 1, pak ' + (MM.exit.trailAtr > 0 ? 'trailing za ' + ST.lo.toUpperCase() + ' EMA' + MM.h4.ema[0] : 'SL na vstup a cíl 2') + '. SL i cíl v jedné svíčce = SL. Minulost nezaručuje budoucnost.';
    $('mtf-bt-stats').innerHTML = [['Obchodů', S.n + ' <span class="note">' + S.perYear.toFixed(0) + '/rok</span>'], ['Úspěšnost', pc(S.win)], ['Průměr R', sg(S.avgR, f2(S.avgR))], ['Celkem R', sg(S.totalR, f2(S.totalR))],
      ['Profit factor', f2(S.pf)], ['Výnos kapitálu', sg(S.ret, pc(S.ret))], ['Max. propad', '<span class="dn">' + pc(S.mdd) + '</span>'],
      ['Do ' + dstr(cut), sg(a.totalR, f2(a.totalR) + ' R') + ' <span class="note">PF ' + f2(a.pf) + '</span>'], ['Od ' + dstr(cut), sg(b.totalR, f2(b.totalR) + ' R') + ' <span class="note">PF ' + f2(b.pf) + '</span>'], ...fr]
      .map(([x, y]) => '<div><span>' + x + '</span><b>' + y + '</b></div>').join('');
    const L = ['Skupina', 'Počet', 'Úsp.', 'Ø R', 'Σ R'], nm = { trend: 'Trend', weak: 'Slabý trend', range: 'Boční trh' };
    const rows = [...S.bySide, ...S.byStrat.map(x => ({ ...x, k: nm[x.k] || x.k })), ...S.byYear.map(x => ({ ...x, k: 'Rok ' + x.k }))];
    $('mtf-bt-tab').innerHTML = '<thead><tr>' + L.map(x => '<th>' + x + '</th>').join('') + '</tr></thead><tbody>' + rows.map(x => {
      const c = [esc(x.k), x.n, pc(x.win), sg(x.avgR, f2(x.avgR)), sg(x.R, f2(x.R))];
      return '<tr>' + c.map((v, i) => '<td data-l="' + L[i] + '">' + v + '</td>').join('') + '</tr>'; }).join('') + '</tbody>';
  } catch (e) { $('mtf-bt-st').textContent = 'Backtest selhal: ' + e.message; }
  $('mtf-run').disabled = false;
}
async function runDonBt(ST, P, nB) {
  $('mtf-run').disabled = true; $('mtf-bt-st').textContent = ST.name + ': stahuji 4H historii (~' + Math.ceil(nB / 1000) + ' dotazů) a počítám…';
  try {
    const c4 = await fetchKlinesAll('4h', nB), cut = Date.UTC(2023, 0, 1) / 1000;
    const bt = P.ens ? ensBacktest : donBacktest, fo = { fund: DV && DV.fund }, r = bt(c4, P, fo), a = bt(c4, P, { ...fo, to: cut }).stats, b = bt(c4, P, { ...fo, from: cut }).stats, S = r.stats;
    const f2 = v => v == null ? '—' : v.toFixed(2).replace('.', ','), pc = v => Math.round(v * 100) + ' %', sg = (v, t) => '<span class="' + (v >= 0 ? 'up' : 'dn') + '">' + t + '</span>';
    $('mtf-bt-st').textContent = ST.name + ' · ' + c4.length + ' svíček 4H (' + dstr(r.from) + ' – ' + dstr(r.to) + '). Vstup na open další svíčky, riziko ' + P.bt.riskPct + ' % na obchod, poplatek maker ' + String(COST.maker).replace('.', ',') + ' % / taker ' + String(COST.taker).replace('.', ',') + ' %' + (COST.fund ? ' + funding (' + (DV && DV.fund && DV.fund.length ? 'historie Binance, dřív ' : '') + String(COST.fundDefault * 100).replace('.', ',') + ' % / 8 h)' : '') + ', ' +
      'SL ' + P.slAtr + '× ATR, bez cíle, trailing za kanál ' + (P.ens ? 'N/2' : P.exitN) + ' svíček.' + (P.ens ? ' Soubor kanálů ' + P.ens.join(' / ') + ', každý 1/' + P.ens.length + ' rizika' + (P.vol ? ' × k podle volatility' : '') + ', kapitál bez složeného úročení.' : '') + ' Skluz ' + String(P.bt.slipPct || 0).replace('.', ',') + ' % na vstup a stop (gap přes stop = open). Minulost nezaručuje budoucnost.';
    $('mtf-bt-stats').innerHTML = [['Obchodů', S.n + ' <span class="note">' + S.perYear.toFixed(0) + '/rok</span>'], ['Úspěšnost', pc(S.win)], ['Průměr R', sg(S.avgR, f2(S.avgR))], ['Celkem R', sg(S.totalR, f2(S.totalR))],
      ['Profit factor', f2(S.pf)], ['Výnos kapitálu', sg(S.ret, pc(S.ret))], ['Max. propad', '<span class="dn">' + pc(S.mdd) + '</span>'],
      ['Do ' + dstr(cut), sg(a.totalR, f2(a.totalR) + ' R') + ' <span class="note">PF ' + f2(a.pf) + '</span>'], ['Od ' + dstr(cut), sg(b.totalR, f2(b.totalR) + ' R') + ' <span class="note">PF ' + f2(b.pf) + '</span>']]
      .map(([x, y]) => '<div><span>' + x + '</span><b>' + y + '</b></div>').join('');
    const L = ['Skupina', 'Počet', 'Úsp.', 'Ø R', 'Σ R'], rows = [...S.bySide, ...S.byYear.map(x => ({ ...x, k: 'Rok ' + x.k }))];
    $('mtf-bt-tab').innerHTML = '<thead><tr>' + L.map(x => '<th>' + x + '</th>').join('') + '</tr></thead><tbody>' + rows.map(x => {
      const c = [esc(x.k), x.n, pc(x.win), sg(x.avgR, f2(x.avgR)), sg(x.R, f2(x.R))];
      return '<tr>' + c.map((v, i) => '<td data-l="' + L[i] + '">' + v + '</td>').join('') + '</tr>'; }).join('') + '</tbody>';
  } catch (e) { $('mtf-bt-st').textContent = 'Backtest selhal: ' + e.message; }
  $('mtf-run').disabled = false;
}
function renderScore() {
  if (!PS) return;
  const cls = PS.bias > 0 ? 'up' : PS.bias < 0 ? 'dn' : '';
  $('pchip').innerHTML = '<span class="lbl">Pythia </span><span class="sm">P </span><b class="' + cls + '">' + PS.score + ' · ' + PS.label + '</b>';
  $('ps-num').textContent = PS.score; $('ps-num').className = 'psnum ' + cls;
  $('ps-label').textContent = PS.label + (PS.agree ? ' · všechny timeframy souhlasí' : '');
  $('ps-bar').style.left = 'calc(' + PS.score + '% - 1px)';
  $('ps-tf').innerHTML = ['4h', '1d', '1w'].map(k => { const x = PS.tf[k]; const d = x ? x.dir : null;
    return '<span class="light ' + (d > 0 ? 'up' : d < 0 ? 'dn' : '') + '">' + LBL[k] + ' ' + (d == null ? '…' : d > 0 ? '▲' : d < 0 ? '▼' : '■') + '</span>'; }).join('');
  $('ps-parts').innerHTML = PS.parts.map(p => '<li><span>' + esc(p.text) + '</span><b class="' + (p.pts >= 0 ? 'up' : 'dn') + '">' + (p.pts >= 0 ? '+' : '') + (Math.round(p.pts * 10) / 10).toString().replace('.', ',') + '</b></li>').join('');
}

/* ---------- deriváty ---------- */
function renderDeriv() {
  if (!DV) { $('dv').innerHTML = '<li class="note">' + (live ? 'Data z Binance Futures se nepodařilo načíst.' : 'V náhledu nedostupné – běží jen na živém webu.') + '</li>'; return; }
  const out = [], f8 = r => (r * 100).toFixed(4).replace('.', ',') + ' %', ann = r => (r * 3 * 365 * 100).toFixed(1).replace('.', ',') + ' % ročně';
  if (DV.now) {
    const r = DV.now.rate, st = r >= DERIV.fundHigh ? ' – vysoký (historicky spíš pokračování růstu)' : r <= DERIV.fundLow ? ' – záporný (přeplněné shorty, historicky ↑)' : ' – neutrální';
    out.push(['Funding teď (8 h)', f8(r) + ' (' + ann(r) + ')' + st]);
  }
  const last21 = DV.fund.slice(-21);
  if (last21.length) { const a = last21.reduce((x, y) => x + y.r, 0) / last21.length; out.push(['Funding Ø 7 dní', f8(a) + ' (' + ann(a) + ')']); }
  if (DV.oi.length > 1) {
    const o = DV.oi, v = o[o.length - 1].v, c7 = o.length > 7 ? v / o[o.length - 8].v - 1 : null, c30 = v / o[0].v - 1;
    out.push(['Open interest', usd(v) + (c7 != null ? ' · 7 dní ' + pct(c7 * 100) : '') + ' · ' + o.length + ' dní ' + pct(c30 * 100)]);
    const pc = daily.length > 7 ? price() / daily[daily.length - 8].close - 1 : 0;
    if (c7 != null) out.push(['Výklad', c7 < -0.05 && pc < 0 ? 'Cena i OI klesají – páka odchází (likvidace longů / deleveraging).' : c7 > 0.05 && pc < 0 ? 'Cena klesá a OI roste – přibývají shorty, pozor na short squeeze.' : c7 > 0.05 && pc > 0 ? 'Cena i OI rostou – růst tlačí nová páka.' : 'OI bez výrazné změny.']);
  }
  if (DV.ls.length) { const x = DV.ls[DV.ls.length - 1].r; out.push(['Long/short účty', x.toFixed(2).replace('.', ',') + (x >= DERIV.lsHigh ? ' – přeplněné longy' : x <= DERIV.lsLow ? ' – přeplněné shorty' : '')]); }
  $('dv').innerHTML = out.map(([a, b]) => '<li><span>' + a + '</span><b>' + esc(b) + '</b></li>').join('') + '<li class="note">OI a long/short Binance poskytuje jen za posledních 30 dní; funding za ~' + Math.round(DV.fund.length / 3) + ' dní.</li>';
}

/* ---------- vyhodnocení edge ---------- */
const edgeCache = {};
async function runEdge() {
  const t = tf;
  $('edge-st').textContent = 'Stahuji historii a počítám…'; $('edge-run').disabled = true;
  try {
    let c = candles;
    if (live) { try { c = await fetchKlinesAll(t, EDGE.bars[t]); } catch (e) { c = candles; } }
    const A2 = analyze(c, { par: PAR[t], dur: DUR[t], ext: [...sentEv, ...derEv, ...etfEv, ...newsEv] });
    edgeCache[t] = { ...edgeStats(c, A2.ev, EDGE.hz), from: c[0].time, to: c[c.length - 1].time, bars: c.length };
    if (t === tf) renderEdge();
  } catch (e) { $('edge-st').textContent = 'Výpočet selhal: ' + e.message; }
  $('edge-run').disabled = false;
}
function renderEdge() {
  const E = edgeCache[tf], H = EDGE.mainH, sg = v => (v >= 0 ? '+' : '') + (v * 100).toFixed(2).replace('.', ',') + ' %';
  $('edge-tf').textContent = LBL[tf];
  if (!E) { $('edge-st').textContent = 'Spočítá, jak se cena vyvíjela po každém typu signálu na celé dostupné historii ' + LBL[tf] + '.'; $('edge-tab').innerHTML = ''; return; }
  const b = E.base[H];
  $('edge-st').textContent = E.bars + ' svíček (' + dstr(E.from) + ' – ' + dstr(E.to) + '). Náhodná svíčka: za ' + H + ' svíček Ø ' + sg(b.avg) + ', růst v ' + Math.round(b.upRate * 100) + ' % případů. ' +
    'Úspěšnost = cena se pohnula ve směru signálu. Edge = o kolik byl výsledek lepší než náhodná svíčka. Méně než ' + EDGE.minN + ' výskytů = málo dat.';
  const rows = E.rows.slice().sort((x, y) => ((y[H]?.edge ?? -9) - (x[H]?.edge ?? -9)));
  const L = ['Signál', 'Počet', 'Úspěšnost ' + H + ' sv.', ...EDGE.hz.map(h => 'Ø ' + h + ' sv.'), 'Edge ' + H + ' sv.'];
  const cls = v => v == null ? '' : v >= 0 ? 'up' : 'dn';
  $('edge-tab').innerHTML = '<thead><tr>' + L.map(x => '<th>' + x + '</th>').join('') + '</tr></thead><tbody>' + rows.map(r => {
    const few = r.n < EDGE.minN, m = r[H];
    const c = [esc(r.group) + (few ? ' <span class="note">· málo dat</span>' : ''), r.n, m ? Math.round(m.win * 100) + ' %' : '—',
      ...EDGE.hz.map(h => r[h] ? '<span class="' + cls(r[h].avg) + '">' + sg(r[h].avg) + '</span>' : '—'),
      m ? '<b class="' + cls(m.edge) + '">' + sg(m.edge) + '</b>' : '—'];
    return '<tr' + (few ? ' class="few"' : '') + '>' + c.map((v, i) => '<td data-l="' + L[i] + '">' + v + '</td>').join('') + '</tr>';
  }).join('') + '</tbody>';
}

/* ---------- papírový bot (běží na GitHub Actions, tady jen čtení paper.json) ---------- */
let BS = null, BSall = {}, botErr = '';
// Donchian soubor ukládá pod-účty (st.subs[N]) → pro kartu se sloučí do jednoho účtu (kapitál = součet, obchody a log dohromady)
function ensFlat(st) {
  if (!st || !st.subs) return st;
  const ss = Object.entries(st.subs);
  return { ...st, cap0: ss.reduce((a, [, x]) => a + x.cap0, 0), trades: ss.flatMap(([, x]) => x.trades || []).sort((a, b) => b.createdAt - a.createdAt),
    log: ss.flatMap(([n, x]) => (x.log || []).map(l => ({ ...l, txt: 'N ' + n + ': ' + l.txt }))).sort((a, b) => b.t - a.t),
    pause: ss.filter(([, x]) => x.pause).map(([n, x]) => 'N ' + n + ' ' + x.pause).join(', ') || null };
}
async function loadBot() {
  if (!sync.connected()) { BS = null; botErr = ''; renderBot(); return; }
  $('bot-st').textContent = 'Načítám…';
  try { const all = await Promise.all(STRATS.map(x => sync.getFile(x.path).catch(() => null))); STRATS.forEach((x, k) => BSall[x.id] = ensFlat(all[k])); botErr = ''; }
  catch (e) { botErr = e.message || 'Načtení selhalo.'; }
  renderBot();
}
function renderBot() {
  const hm = t => new Date(t * 1000).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
  const mtfMode = BOT.mode === 'mtf', SS = curS(), SMM = SM(SS), SL = mtfLbl(SMM);
  if (mtfMode) BS = BSall[SS.id] || null;
  stratChips('bot-strats'); $('bot-cmp').innerHTML = mtfMode && STRATS.length > 1 ? stratCompare() : '';
  $('bot-h').textContent = 'Paper bot · ' + (mtfMode ? SS.name : 'skóre 1D');
  if (mtfMode && isDon(SS) && SMM.ens) $('bot-desc').textContent = 'Obchoduje papírově (vlastní účet 1 000 $ = 3 pod-účty po 333 $) soubor průrazů kanálu ' + SMM.ens.join(' / ') + ' svíček 4H, každý kanál vlastní pozice. ' +
    'Long při close nad maximem kanálu a 1D nad EMA' + SMM.dEma + ' (Short zrcadlově), SL ' + SMM.slAtr + '× ATR, bez cíle – trailing za kanál N/2. Riziko 1 % pod-účtu × k podle volatility ' +
    '(klidný trh víc, divoký míň, ' + String(SMM.vol.min).replace('.', ',') + '–' + String(SMM.vol.max).replace('.', ',') + '×) → celý soubor max. ~1 % kapitálu. Stav v pythia-data/' + SS.path + '. Mechanická pravidla, ne doporučení.';
  else if (mtfMode && isDon(SS)) $('bot-desc').textContent = 'Obchoduje papírově (vlastní účet 1 000 $) průrazy kanálu: Long, když 4H svíčka zavře nad maximem předchozích ' + SMM.n + ' svíček a 1D je nad EMA' + SMM.dEma + ' (Short zrcadlově). ' +
    'Vstup tržně, SL ' + SMM.slAtr + '× ATR, bez pevného cíle – trailing stop za minimum/maximum posledních ' + SMM.exitN + ' svíček 4H, takže drží velké trendy. Vyhrává ~1/3 obchodů, zisk dělají ty velké. ' +
    'Riziko ' + BOT.maxRiskPct + ' %, max. 1 pozice, denní ztráta ' + BOT.dayLossPct + ' %, týdenní ' + BOT.weekLossPct + ' %. Stav v pythia-data/' + SS.path + '. Mechanická pravidla, ne doporučení.';
  else if (mtfMode) $('bot-desc').textContent = 'Obchoduje papírově (bez peněz, vlastní účet 1 000 $ pro každou strategii) podle hierarchie: ' + SL.hi + ' určí směr, ' + SL.mid + ' musí být v silném trendu stejným směrem (ADX ≥ ' + SMM.d.adxTrend + '), ' +
    'na ' + SL.lo + ' limitní příkaz u EMA' + SMM.h4.ema[0] + ' (platí do další ' + SL.lo + ' svíčky), riziko ' + BOT.maxRiskPct + ' %. ' + Math.round(SMM.bt.partial * 100) + ' % na cíli 1 (' + String(SMM.h4.tpR[0]).replace('.', ',') + ' R), pak SL na vstup a trailing za ' + SL.lo + ' EMA' + SMM.h4.ema[0] + '. ' +
    (SMM.fund.on ? 'Short se neotevře při záporném fundingu (Ø ' + MTF.fund.days + ' dní). ' : '') + 'Limity: max. 1 pozice, pauza 24 h po stop-lossu, denní ztráta ' + BOT.dayLossPct + ' %, týdenní ' + BOT.weekLossPct + ' %. ' +
    'Běží zdarma na GitHub Actions každých 15 min, stav v pythia-data/paper.json. Mechanická pravidla, ne doporučení.';
  if (!sync.connected()) { $('bot-st').textContent = 'Paper bot ukládá stav do repozitáře ' + SYNC.repo + '. Připoj klíč v kartě Obchody → Synchronizace.'; ['bot-stats', 'bot-eq', 'bot-act', 'bot-hist', 'bot-log'].forEach(id => $(id).innerHTML = ''); return; }
  if (botErr) { $('bot-st').textContent = botErr; $('bot-st').className = 'note dn'; return; }
  $('bot-st').className = 'note';
  if (!BS) { $('bot-st').textContent = 'Bot zatím nic neuložil – na GitHubu v repozitáři pythia → Actions → Pythia paper bot → Run workflow (návod v README).'; return; }
  const p = candles.length ? price() : BS.last?.price, L = BS.last, ageMin = L ? Math.round((Date.now() / 1000 - L.t) / 60) : null;
  const alive = ageMin != null && ageMin <= BOT.heartbeatH * 60 + 30;
  $('bot-st').innerHTML = (alive ? '<span class="up">● běží</span>' : '<span class="dn">● bez signálu' + (ageMin != null ? ' ' + Math.round(ageMin / 60) + ' h' : '') + '</span>') +
    ' · kontrola ' + (L ? hm(L.t) : '—') + (L ? (L.mode === 'mtf' || L.mode === 'don' ? ' · ' + esc(L.label || '') : ' · skóre ' + L.score + ' ' + esc(L.label || '')) + ' · ' + esc(L.why) + (L.mode === 'don' ? '' : ' · funding ' + (L.funding ? esc(L.fundSrc || 'ano') : '<span class="dn">ne</span>')) : '') + (BS.pause ? ' · <span class="dn">pauza: ' + esc(BS.pause) + '</span>' : '');
  const tr = BS.trades || [], st = statsOf(tr), act = tr.filter(t => t.status === 'open' || t.status === 'pending');
  const open = act.filter(t => t.status === 'open').reduce((a, t) => a + pnlOf(t, p) + realized(t), 0), eq = BS.cap0 + st.pnl;
  const sg = v => '<span class="' + (v >= 0 ? 'up' : 'dn') + '">' + (v >= 0 ? '+' : '') + usd(v) + '</span>';
  $('bot-stats').innerHTML = [
    ['Kapitál', usd(eq) + ' <span class="note">z ' + usd(BS.cap0) + '</span>'], ['Realizovaný P&L', sg(st.pnl)], ['Otevřený P&L', sg(open)],
    ['Uzavřené obchody', st.count], ['Úspěšnost', st.winRate == null ? '—' : Math.round(st.winRate * 100) + ' %'], ['Průměr R', st.avgR == null ? '—' : st.avgR.toFixed(2).replace('.', ',')],
    ['Profit factor', st.pf == null ? '—' : st.pf.toFixed(2).replace('.', ',')], ...[true, false].map(L => { const a = tr.filter(t => t.status === 'closed' && t.L === L && t.r != null), m = a.length ? a.reduce((x, t) => x + t.r, 0) / a.length : null;
      return [(L ? 'Long' : 'Short') + ' · Ø R', a.length ? '<span class="' + (m >= 0 ? 'up' : 'dn') + '">' + m.toFixed(2).replace('.', ',') + '</span> <span class="note">' + a.length + '×</span>' : '—']; }), ['Max. propad', st.count ? '<span class="dn">' + usd(-st.maxDD) + '</span>' : '—'], ['Nejdelší série ztrát', st.count ? st.maxStreak : '—']
  ].map(([a, b]) => '<div><span>' + a + '</span><b>' + b + '</b></div>').join('');
  $('bot-vs').innerHTML = BOT.mode === 'mtf' ? botVsBacktest(tr) : '';
  $('bot-eq').innerHTML = equity(st, BS.cap0);
  $('bot-act').innerHTML = act.length ? act.map(t => {
    const lv = t.status === 'open' ? pnlOf(t, p) + realized(t) : null;
    return '<div class="tcard"><div class="top2"><span class="' + (t.L ? 'up' : 'dn') + '">' + (t.L ? 'Long' : 'Short') + ' · ' + LBL[t.tf] + (t.status === 'pending' ? ' · limit čeká' : ' · otevřený') + (t.tp1Done ? ' · cíl 1 ✓' : '') + '</span>' +
      (lv == null ? '' : sg(lv)) + '</div><div class="meta">Vstup ' + usd(t.entry) + ' · SL ' + usd(t.sl) + (t.tp1 == null ? (t.sl0 != null && t.sl !== t.sl0 ? ' (trailing)' : '') + ' · bez cíle, trailing za kanál' : (t.tp1Done ? (t.sl === t.entry ? ' (breakeven)' : ' (trailing)') : '') + ' · cíl 1 ' + usd(t.tp1) + ' · cíl 2 ' + (t.tp2 == null ? 'trailing' : usd(t.tp2))) + ' · ' + t.qty.toFixed(5).replace('.', ',') + ' BTC · riziko ' + usd(t.risk) + '</div>' +
      '<div class="meta">' + esc(t.note || '') + '</div></div>';
  }).join('') : '<p class="note">Bot teď nemá pozici ani čekající příkaz.</p>';
  const hist = tr.filter(t => t.status === 'closed' || t.status === 'cancelled').slice(0, 30), H = ['Datum', 'Obchod', 'Vstup', 'Výstup', 'Důvod', 'P&L', 'R'];
  $('bot-hist').innerHTML = hist.length ? '<thead><tr>' + H.map(x => '<th>' + x + '</th>').join('') + '</tr></thead><tbody>' + hist.map(t => {
    const c = [dstr(t.closedAt || t.createdAt), (t.L ? 'Long' : 'Short') + ' ' + LBL[t.tf], usd(t.entry), t.exit == null ? '—' : usd(t.exit), esc(t.reason || ''), t.pnl == null ? '—' : sg(t.pnl), t.r == null ? '—' : t.r.toFixed(2).replace('.', ',')];
    return '<tr>' + c.map((v, i) => '<td data-l="' + H[i] + '">' + v + '</td>').join('') + '</tr>';
  }).join('') + '</tbody>' : '<tbody><tr><td class="note">Zatím žádný uzavřený obchod.</td></tr></tbody>';
  $('bot-log').innerHTML = (BS.log || []).slice(0, 12).map(x => '<li><time>' + hm(x.t) + '</time>' + esc(x.txt) + '</li>').join('') || '<li class="note">Zatím žádné události.</li>';
}

/* ---------- synchronizace ---------- */
function syncStatus({ state, msg, last, connected }) {
  const t = last ? ' · naposledy ' + last.toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' }) : '';
  $('sync-st').textContent = connected ? msg + t : 'Vypnuto – deník je jen v tomhle zařízení. Vlož klíč z GitHubu a obchody se budou ukládat do repozitáře pythia-data (a do složky Dokumenty\\pythia-data na PC).';
  $('sync-st').className = 'note' + (state === 'error' ? ' dn' : state === 'ok' ? ' up' : '');
  $('sync-form').hidden = connected; $('sync-on').hidden = !connected;
}

function countdown() {
  const now = Date.now() / 1000, d = DUR[tf];
  const next = tf === '1w' ? (() => { const n = new Date(), wd = (n.getUTCDay() + 6) % 7; return Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() - wd + 7) / 1000; })() : Math.ceil(now / d) * d;
  let t = Math.max(0, next - now); const dd = Math.floor(t / 86400); t %= 86400;
  $('cd').textContent = (dd ? dd + ' d ' : '') + Math.floor(t / 3600) + ':' + String(Math.floor(t % 3600 / 60)).padStart(2, '0') + ':' + String(Math.floor(t % 60)).padStart(2, '0');
}
function renderAll() {
  A = analyze(candles, { par: PAR[tf], dur: DUR[tf], ext: [...FUND, ...sentEv, ...derEv, ...etfEv, ...newsEv] });
  enrichLevels();
  computeScore();
  header(); say(); events(); plan();
  view && view.render(candles, A, tf, show);
  checkTrades();
  alerts.check(A, candles[candles.length - 1].close, tf); alerts.checkPrice(price()); alertsUI(); renderAlarms();
}

/* ---------- doplnění úrovní ---------- */
// Když na 4H/1D chybí úrovně (cena mimo rozsah načtených dat), doplní se z týdenního grafu (1W má data od 2017)
// a pak psychologickými kulatými čísly, aby byly vždy aspoň 2 úrovně nad i pod cenou.
async function loadWeeklyLevels() {
  if (wLevels.length) return;
  try { const w = await getTF('1w'); wLevels = analyze(w, { par: PAR['1w'], dur: DUR['1w'], ext: [] }).levels.map(l => ({ ...l, src: '1W' })); } catch (e) {}
}
function enrichLevels() {
  enrichLv(A, candles, tf !== '1w' ? wLevels : [], price(), LEVELS.roundStep);
}

/* ---------- data ---------- */
async function getTF(t) {
  if (cache[t]) return cache[t];
  if (t === '1d') return cache[t] = daily;
  if (live) { try { return cache[t] = await fetchKlines(t); } catch (e) {} }
  return cache[t] = t === '4h' ? demo4h(daily) : toWeekly(daily);
}
async function setTF(t) {
  tf = t; alerts.resetPrime();
  document.querySelectorAll('.tf').forEach(b => b.setAttribute('aria-pressed', b.dataset.tf === t));
  $('tfl').textContent = LBL[t];
  candles = await getTF(t);
  if (t !== '1w') await loadWeeklyLevels();
  renderAll(); renderEdge(); countdown(); store.set('pythia.tf', t);
  startStream(t);
}
function startStream(t) {
  if (!live) return;
  stopStream && stopStream();
  let last = 0;
  stopStream = stream(t, b => {
    if (t !== tf) return;
    const L = candles[candles.length - 1];
    if (b.time > L.time + DUR[tf]) { resync(); return; }   // mezera (telefon spal, WebSocket se znovu připojil) → dočíst chybějící svíčky
    if (b.time === L.time) candles[candles.length - 1] = b; else if (b.time > L.time) { candles.push(b); renderAll(); return; } else return;
    view && view.update(b);
    if (alerts.checkPrice(b.close)) renderAlarms();
    if (Date.now() - last > 5000) { last = Date.now(); header(); plan(); checkTrades(); alerts.check(A, b.close, tf); }
  });
}
// Dočtení svíček po návratu do appky / po mezeře ve streamu: sloučí čerstvá data z Binance do polí na místě (cache[tf] i daily zůstávají stejné pole)
let resyncing = false;
const mergeInto = (arr, k) => { const m = new Map(arr.map(c => [c.time, c])); k.forEach(c => m.set(c.time, c)); arr.splice(0, arr.length, ...[...m.values()].sort((a, b) => a.time - b.time)); };
async function resync() {
  if (!live || resyncing || !candles.length) return; resyncing = true;
  try {
    const t = tf, k = await fetchKlines(t);
    mergeInto(candles, k);
    for (const o of ['4h', '1d', '1w']) { const arr = o === '1d' ? daily : cache[o]; if (o !== t && arr && arr.length) { try { mergeInto(arr, await fetchKlines(o)); } catch (e) {} } }
    await loadFine();
    if (t === tf) { renderAll(); startStream(t); }
  } catch (e) {}
  resyncing = false;
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') resync(); });
async function boot() {
  try { daily = await fetchKlines('1d'); live = true; try { fg = await fetchFG(); } catch (e) {} }
  catch (e) { live = false; daily = demoDaily(); fg = demoFG(daily); }
  sentEv = sentEvents(daily, fg);
  $('src').className = 'chip' + (live ? ' live' : '');
  $('src').innerHTML = '<span class="dot"></span>' + (live ? 'Živě<span class="lbl"> · Binance</span>' : 'Ukázková data');
  $('demoNote').textContent = live ? '' : 'Ceny jsou simulované (externí API jsou tady blokovaná). Fundamentální události jsou skutečné.';
  $('next').innerHTML = NEXT.map(s => '<li>' + esc(s) + '</li>').join('');
  const saved = store.get('pythia.tf');
  await setTF(DUR[saved] ? saved : '1d');
  syncStatus({ state: 'off', msg: '', last: null, connected: sync.connected() });
  // ostatní timeframy pro Pythia skóre (na pozadí)
  Promise.all(['4h', '1w'].map(k => getTF(k).catch(() => null))).then(() => { computeScore(); plan(); });
  // deriváty (funding, OI, long/short) – pak přepočítat graf, a teprve potom edge 1D na pozadí (pro Kellyho)
  if (live) Promise.all([fetchDeriv(DERIV.fundDays).then(d => { DV = d; derEv = derivEvents(d, DERIV); renderDeriv(); }).catch(() => renderDeriv()), loadEtf(), loadNews()])
    .then(() => { renderAll(); computeScore(); }).then(() => fetchKlinesAll('1d', EDGE.bars['1d'])).then(c => {
    const A2 = analyze(c, { par: PAR['1d'], dur: DUR['1d'], ext: [...sentEv, ...derEv, ...etfEv, ...newsEv] });
    edgeCache['1d'] = { ...edgeStats(c, A2.ev, EDGE.hz), from: c[0].time, to: c[c.length - 1].time, bars: c.length };
    if (tf === '1d') renderEdge(); plan();
  }).catch(() => {});
  if (!live) { renderDeriv(); loadEtf(); loadNews(); }
  if (live) { await loadFine(); checkTrades(); setInterval(() => { if (document.visibilityState === 'visible') loadFine(); }, 5 * 60 * 1000); }
  sync.start(() => checkTrades());
  loadBot(); setInterval(() => { if (document.visibilityState === 'visible') loadBot(); }, 5 * 60 * 1000);
  if (!live) setInterval(() => {
    const l = candles[candles.length - 1]; l.close *= 1 + (Math.random() - 0.5) * 0.0012; l.high = Math.max(l.high, l.close); l.low = Math.min(l.low, l.close);
    view && view.update(l); header(); checkTrades();
  }, 2000);
}

/* ---------- události UI ---------- */
document.querySelectorAll('.tf').forEach(b => b.onclick = () => { if (b.dataset.tf !== tf && daily.length) setTF(b.dataset.tf); });
document.querySelectorAll('.tog').forEach(b => b.onclick = () => { const l = b.dataset.l; show[l] = !show[l]; b.setAttribute('aria-pressed', show[l]); if (!A) return; if (l === 'trd') { view && view.setTrades(journal.all()); return; } view && view.refresh(l); if (!['lvl', 'pat', 'vp', 'rsi', 'fib'].includes(l)) events(); });
$('evs-more').onclick = () => { evLimit += UI.eventsShown * 2; events(); };
$('evs').onclick = e => { const b = e.target.closest('.ev'); if (!b || e.target.closest('a')) return; goTab('graf'); view && view.focus(+b.dataset.t); showDetail({ t: +b.dataset.t }); document.querySelector('.fig').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
view && view.onClick(showDetail);
$('mdet').onclick = e => {
  if (e.target.closest('[data-mclose]')) { $('mdet').hidden = true; return; }
  const a = e.target.closest('[data-alarm]'); if (a) addAlarm(+a.dataset.alarm);
  const tb = e.target.closest('[data-at]');
  if (tb && A) {
    const r = $('risk').value === 'kelly' ? 1 : +$('risk').value, x = planAt(A, candles, capNow().cap, r, +tb.dataset.at, tb.dataset.side === 'L');
    if ((x.L ? x.sl >= x.entry : x.sl <= x.entry) || !(x.qty > 0)) { toast({ title: 'Obchod nejde sestavit', body: 'Zkontroluj kapitál v plánu obchodu.' }); return; }
    openForm(x); $('tf-title').textContent += ' · od ' + usd(x.entry) + ' · R:R ' + x.rr.toFixed(2).replace('.', ',');
  }
};
$('pa-form').onsubmit = e => { e.preventDefault(); const v = +$('pa-price').value; if (v) { addAlarm(v); $('pa-price').value = ''; } };
$('pa-list').onclick = e => { const b = e.target.closest('[data-pa-del]'); if (!b) return; alerts.removePrice(b.dataset.paDel); renderAlarms(); };
$('plans').onclick = e => {
  const tr = e.target.closest('[data-trade]'); if (tr) { openForm(plans[+tr.dataset.trade]); return; }
  const b = e.target.closest('[data-plan]'); if (!b || !view) return; goTab('graf'); view.showPlan(plans[+b.dataset.plan]); document.querySelector('.fig').scrollIntoView({ behavior: 'smooth', block: 'center' });
};
$('tform').onsubmit = e => {
  e.preventDefault(); if (!draft) return;
  const n = id => +$(id).value, sl = n('tf-sl'), qty = n('tf-qty'), L = draft.L, market = $('tf-market').checked;
  const entry = market ? price() : n('tf-entry');
  // každá chyba má vlastní hlášku (dřív i nulová velikost hlásila „stop-loss musí být nad vstupem“)
  if (!(entry > 0 && sl > 0)) return formError('vyplň vstup i stop-loss.');
  if (L ? sl >= entry : sl <= entry) return formError('stop-loss musí být ' + (L ? 'pod' : 'nad') + ' vstupem' + (market ? ' (tržní cena ' + usd(entry) + ')' : '') + '.');
  if (!(qty > 0)) return formError(draft.risk > 0 ? 'velikost musí být větší než 0 BTC.' : 'velikost je 0 BTC (Kelly: bez edge). Zadej ji ručně, nebo přepni riziko na %.');
  const t = journal.add({ tf, L, entry, sl, tp1: n('tf-tp1'), tp2: n('tf-tp2'), qty, risk: Math.abs(entry - sl) * qty, market, note: $('tf-note').value.trim() });
  $('tform').hidden = true; draft = null;
  toast({ title: market ? 'Obchod otevřen' : 'Limitní příkaz zadán', body: (t.L ? 'Long ' : 'Short ') + usd(t.entry) + ', SL ' + usd(t.sl) + '.' });
  renderTrades();
};
// Při změně vstupu nebo SL přepočítat velikost tak, aby riziko zůstalo podle plánu (při riziku 0 = Kelly bez edge se ručně zadaná velikost nepřepisuje)
const resize = () => { if (!draft || !(draft.risk > 0)) return; const e = $('tf-market').checked ? price() : +$('tf-entry').value, sl = +$('tf-sl').value; if (e > 0 && sl > 0 && e !== sl) $('tf-qty').value = (draft.risk / Math.abs(e - sl)).toFixed(5); };
$('tf-market').onchange = resize; $('tf-entry').oninput = resize; $('tf-sl').oninput = resize;
$('tf-cancel').onclick = () => { $('tform').hidden = true; draft = null; };
// Skrýt / zobrazit obchod v grafu (karta otevřeného obchodu i řádek historie)
document.addEventListener('click', e => { const h = e.target.closest('[data-hide]'); if (!h) return; journal.toggleHidden(h.dataset.hide); renderTrades(); });
$('tactive').onclick = e => {
  const tg = e.target.closest('[data-tog]');
  if (tg) { const id = tg.dataset.tog; tOpen.has(id) ? tOpen.delete(id) : tOpen.add(id); saveTOpen(); renderTrades(); return; }
  const be = e.target.closest('[data-be]');
  if (be) { const t = journal.all().find(x => x.id === be.dataset.be); if (t && journal.moveSL(t.id, t.entry)) toast({ title: 'Stop-loss na vstupu', body: (t.L ? 'Long ' : 'Short ') + usd(t.entry) + ' – obchod je teď bez rizika (kromě poplatků a skluzu).' }); renderTrades(); return; }
  const pt = e.target.closest('[data-part]');
  if (pt) { const r = journal.partial(pt.dataset.part, price(), TRADES.partialPct); if (r) toast({ title: 'Část pozice zavřena', body: TRADES.partialPct + ' % za ' + usd(price()) + ', ' + (r.pnl >= 0 ? '+' : '') + usd(r.pnl) + '.' }); renderTrades(); return; }
  const b = e.target.closest('[data-close]'); if (!b) return;
  const t = journal.close(b.dataset.close, price(), 'ručně');
  if (t && t.status === 'closed') toast({ title: 'Obchod zavřen', body: (t.pnl >= 0 ? '+' : '') + usd(t.pnl) + '.' });
  renderTrades();
};
$('tactive').onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('[data-tog]')) { e.preventDefault(); e.target.click(); } };
$('edge-run').onclick = runEdge;
$('mtf-run').onclick = runMtfBt;
$('mtf-sig').onclick = e => { if (e.target.closest('#mtf-trade') && mtfSig) { openForm(mtfSig); $('tf-title').textContent += ' · ' + curS().name; } };
$('sync-form').onsubmit = async e => { e.preventDefault(); const v = $('sync-token').value; $('sync-token').value = ''; if (v.trim()) { await sync.setToken(v); checkTrades(); loadBot(); } };
$('sync-now').onclick = async () => { await sync.run(true); checkTrades(); };
$('sync-off').onclick = () => { sync.disconnect(); loadBot(); };
$('bot-load').onclick = loadBot;
$('tcsv').onclick = async () => { try { await navigator.clipboard.writeText(journal.csv()); $('tcsv-st').textContent = 'CSV zkopírováno – vlož ho do Excelu nebo Google Sheets.'; } catch (e) { $('tcsv-st').textContent = 'Kopírování se nepovedlo.'; } };
$('cap').oninput = () => { if (A) { plan(); renderTrades(); renderMtf(); } }; $('risk').onchange = () => A && plan();
$('pf').onsubmit = e => e.preventDefault();
document.querySelectorAll('[data-al]').forEach(el => el.onchange = () => alerts.setPref(el.dataset.al, el.checked));
$('al-perm').onclick = async () => { const r = await alerts.askPermission(); $('al-perm-st').textContent = r === 'granted' ? 'Notifikace povoleny.' : 'Notifikace: ' + r + '. Upozornění se ukážou v appce.'; };
$('al-test').onclick = () => toast({ title: 'Zkušební upozornění', body: 'Takhle bude Pythia hlásit důležité věci.' });

$('cap').value = store.get('pythia.cap') || PLAN.defaultCap;
$('risk').value = store.get('pythia.risk') || String(PLAN.defaultRisk);
countdown(); setInterval(countdown, 1000);
boot();

if ('serviceWorker' in navigator && location.protocol === 'https:' && !location.hostname.endsWith('claude.ai') && !location.hostname.includes('claudeusercontent')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
