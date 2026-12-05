// Pythia – propojení UI
import { DUR, LBL, PAR, PLAN, COL, FUND, NEXT, UI, LEVELS, EDGE, SCORE, KELLY, DERIV } from './config.js';
import { analyze, sentEvents, nearLevels, levelRole, edgeStats, pythiaScore, derivEvents } from './analysis.js';
import { fetchKlines, fetchKlinesAll, fetchFG, fetchDeriv, stream, demoDaily, demo4h, toWeekly, demoFG } from './data.js';
import { computePlan, kellyPct } from './plan.js';
import { createChartView } from './chart.js';
import { createAlerts } from './alerts.js';
import { createJournal, pnlOf } from './trades.js';
import { createSync } from './sync.js';

const $ = id => document.getElementById(id);
const nf = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 0 });
const usd = v => nf.format(v) + ' $';
const pct = v => (v >= 0 ? '+' : '') + v.toFixed(2).replace('.', ',') + ' %';
const dstr = t => { const d = new Date(t * 1000); return d.getUTCDate() + '. ' + (d.getUTCMonth() + 1) + '. ' + d.getUTCFullYear(); };
const tstr = t => tf === '4h' ? new Date(t * 1000).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : dstr(t);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dot = n => n + (n >= 5 ? ' dotyků' : ' dotyky');
const kLbl = 'Kelly ' + (KELLY.fraction === 0.5 ? '½' : KELLY.fraction === 0.25 ? '¼' : '×' + KELLY.fraction);
const lc1 = s => s.charAt(0).toLowerCase() + s.slice(1); // malé jen první písmeno (MA50 zůstane MA50)
const store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };

let tf = '1d', live = false, daily = [], candles = [], fg = {}, sentEv = [], A = null, cache = {}, stopStream = null, plans = [];
const show = { tech: true, fund: true, sent: true, der: true, lvl: true, pat: true, trd: true };
const view = createChartView($('chart'));
const alerts = createAlerts(toast);
const journal = createJournal(() => sync && sync.changed());
const sync = createSync(journal, syncStatus);
let draft = null, wLevels = [], PS = null, derEv = [], DV = null;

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
  const fm = A.ev.filter(e => e.kind === 'forming').pop();
  if (fm) out.push('Právě se tvoří: ' + lc1(fm.title.replace(' – tvoří se', '')) + '. ' + fm.txt);
  const lt = A.ev.filter(e => e.layer === 'tech' && e.imp >= 4 && e.kind !== 'forming').pop();
  if (lt) out.push('Poslední technický signál: ' + lc1(lt.title) + ' (' + tstr(lt.t) + ').');
  const lf = A.ev.filter(e => e.layer === 'fund').pop();
  if (lf) out.push('Poslední fundament: ' + lf.title + ' (' + dstr(lf.ot) + ').');
  $('say').innerHTML = out.map(s => '<li>' + esc(s) + '</li>').join('');
}
function events() {
  const list = A.ev.filter(e => show[e.layer] && e.imp >= 3).slice().reverse();
  $('evs').innerHTML = list.length ? list.map(e => '<li><button class="ev" data-t="' + e.t + '"><time>' + (e.ot ? dstr(e.ot) : tstr(e.t)) + '</time><strong><span class="tag" style="background:' + COL[e.layer] + '"></span>' + esc(e.title) + '</strong><p>' + esc(e.txt || '') + (e.url ? ' <a href="' + esc(e.url) + '" target="_blank" rel="noopener">zdroj</a>' : '') + '</p></button></li>').join('') : '<li class="note">Žádné události ve vybraných vrstvách.</li>';
}
// Odkud vzít pravděpodobnost výhry pro Kellyho: deník (≥ KELLY.minTrades uzavřených) → edge čerstvého signálu na 1D → nic
function kellyFor(x) {
  const done = journal.all().filter(t => t.status === 'closed' && t.r != null);
  if (done.length >= KELLY.minTrades) {
    const win = done.filter(t => t.r > 0), loss = done.filter(t => t.r <= 0), W = win.length / done.length;
    const R = win.length && loss.length ? (win.reduce((a, t) => a + t.r, 0) / win.length) / (-loss.reduce((a, t) => a + t.r, 0) / loss.length || 1) : x.rr;
    return { pct: kellyPct(W, R, KELLY, done.length), src: 'deník ' + done.length + ' obchodů, úspěšnost ' + Math.round(W * 100) + ' %, zisk/ztráta ' + R.toFixed(2).replace('.', ',') };
  }
  const E = edgeCache['1d'];
  if (E && PS) {
    const groups = PS.parts.filter(p => p.text.endsWith('(1D)')).map(p => p.text.slice(0, -5));
    const rows = E.rows.filter(r => groups.includes(r.group) && r.n >= EDGE.minN && r[EDGE.mainH]);
    if (rows.length) {
      // stejný směr jako signál → jeho úspěšnost a poměr zisk/ztráta; opačný směr → obrácené
      const r = rows.sort((a, b) => b.n - a.n)[0], m = r[EDGE.mainH], same = (r.dir > 0) === x.L;
      const W = same ? m.win : 1 - m.win, R = m.payoff ? (same ? m.payoff : 1 / m.payoff) : 1;
      return { pct: kellyPct(W, R, KELLY, r.n), src: 'edge: ' + r.group + ' (' + r.n + '×), úspěšnost ' + Math.round(W * 100) + ' %, zisk/ztráta ' + R.toFixed(2).replace('.', ',') };
    }
  }
  return null;
}
function plan() {
  const cap = +$('cap').value || 0, useKelly = $('risk').value === 'kelly', r = useKelly ? 1 : +$('risk').value;
  plans = computePlan(A, candles, cap, r, PS ? PS.bias : null).plans;
  plans.forEach(x => {
    x.kelly = kellyFor(x);
    if (useKelly) { const f = x.kelly ? x.kelly.pct / r : 0; x.qty *= f; x.notional *= f; x.lev *= f; x.risk *= f; }
  });
  $('tfp').textContent = LBL[tf];
  $('plans').innerHTML = plans.map((x, k) => '<div class="plan' + (x.badge === 'Preferovaný' ? ' best' : '') + '"><h3><span class="' + (x.L ? 'up' : 'dn') + '">' + (x.L ? 'Long' : 'Short') + '</span><span class="badge">' + x.badge + '</span></h3><dl class="kv">' +
    [['Vstup (' + x.how + ')', usd(x.entry)], ['Stop-loss', usd(x.sl)], ['Cíl 1', usd(x.tp1)], ['Cíl 2', usd(x.tp2)], ['Velikost', x.qty.toFixed(4).replace('.', ',') + ' BTC'], ['Hodnota pozice', usd(x.notional)], ['Potřebná páka', x.lev < 1 ? 'bez páky' : x.lev.toFixed(1).replace('.', ',') + '×'], ['Riziko', usd(x.risk)], ['R:R k cíli 1', x.rr.toFixed(2).replace('.', ',')],
      [kLbl, x.kelly ? (x.kelly.pct ? x.kelly.pct.toFixed(1).replace('.', ',') + ' % kapitálu' : 'bez edge – nevstupovat') : 'málo dat']]
      .map(([a, b]) => '<dt>' + a + '</dt><dd>' + b + '</dd>').join('') + '</dl>' + (x.kelly ? '<p class="note" style="margin:6px 0 0">Kelly z: ' + esc(x.kelly.src) + '</p>' : '') + '<div class="row2"><button class="btn" type="button" data-plan="' + k + '">Ukázat v grafu</button><button class="btn primary" type="button" data-trade="' + k + '">Realizovat obchod</button></div></div>').join('');
  store.set('pythia.cap', $('cap').value); store.set('pythia.risk', $('risk').value);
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
/* ---------- obchody ---------- */
const price = () => candles[candles.length - 1].close;
function openForm(x) {
  draft = x;
  $('tf-title').textContent = 'Realizovat ' + (x.L ? 'Long' : 'Short') + ' · ' + LBL[tf];
  $('tf-entry').value = x.entry.toFixed(0); $('tf-sl').value = x.sl.toFixed(0); $('tf-tp1').value = x.tp1.toFixed(0); $('tf-tp2').value = x.tp2.toFixed(0);
  $('tf-qty').value = x.qty.toFixed(5); $('tf-note').value = ''; $('tf-market').checked = x.how === 'tržně teď';
  resize(); $('tform').hidden = false; $('tform').scrollIntoView({ behavior: 'smooth', block: 'center' });
}
function renderTrades() {
  const st = journal.stats(), p = price(), act = journal.active(), hist = journal.all().filter(t => t.status === 'closed' || t.status === 'cancelled');
  const open = act.filter(t => t.status === 'open').reduce((a, t) => a + pnlOf(t, p), 0);
  $('tstats').innerHTML = [
    ['Uzavřené obchody', st.count], ['Úspěšnost', st.winRate == null ? '—' : Math.round(st.winRate * 100) + ' %'],
    ['Realizovaný P&L', '<span class="' + (st.pnl >= 0 ? 'up' : 'dn') + '">' + (st.pnl >= 0 ? '+' : '') + usd(st.pnl) + '</span>'],
    ['Průměr R', st.avgR == null ? '—' : st.avgR.toFixed(2).replace('.', ',')],
    ['Otevřený P&L', '<span class="' + (open >= 0 ? 'up' : 'dn') + '">' + (open >= 0 ? '+' : '') + usd(open) + '</span>']
  ].map(([a, b]) => '<div><span>' + a + '</span><b>' + b + '</b></div>').join('');
  $('tactive').innerHTML = act.length ? act.map(t => {
    const live = t.status === 'open' ? pnlOf(t, p) : null;
    return '<div class="tcard"><div class="top2"><span class="' + (t.L ? 'up' : 'dn') + '">' + (t.L ? 'Long' : 'Short') + ' · ' + LBL[t.tf] + (t.status === 'pending' ? ' · čeká na vstup' : ' · otevřený') + '</span>' +
      (live == null ? '' : '<span class="' + (live >= 0 ? 'up' : 'dn') + '">' + (live >= 0 ? '+' : '') + usd(live) + '</span>') + '</div>' +
      '<div class="meta">Vstup ' + usd(t.entry) + ' · SL ' + usd(t.sl) + ' · cíl ' + usd(t.target === 'tp2' ? t.tp2 : t.tp1) + ' · ' + t.qty.toFixed(4).replace('.', ',') + ' BTC' + (t.note ? ' · ' + esc(t.note) : '') + '</div>' +
      '<div class="row2"><button class="btn" type="button" data-close="' + t.id + '">' + (t.status === 'pending' ? 'Zrušit příkaz' : 'Zavřít za ' + usd(p)) + '</button>' +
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
function checkTrades() {
  journal.evaluate(candles, price()).forEach(({ t, what }) => {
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
  renderScore();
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
    const A2 = analyze(c, { par: PAR[t], dur: DUR[t], ext: [...sentEv, ...derEv] });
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
  A = analyze(candles, { par: PAR[tf], dur: DUR[tf], ext: [...FUND, ...sentEv, ...derEv] });
  enrichLevels();
  computeScore();
  header(); say(); events(); plan();
  view && view.render(candles, A, tf, show);
  checkTrades();
  alerts.check(A, candles[candles.length - 1].close, tf); alertsUI();
}

/* ---------- doplnění úrovní ---------- */
// Když na 4H/1D chybí úrovně (cena mimo rozsah načtených dat), doplní se z týdenního grafu (1W má data od 2017)
// a pak psychologickými kulatými čísly, aby byly vždy aspoň 2 úrovně nad i pod cenou.
async function loadWeeklyLevels() {
  if (wLevels.length) return;
  try { const w = await getTF('1w'); wLevels = analyze(w, { par: PAR['1w'], dur: DUR['1w'], ext: [] }).levels.map(l => ({ ...l, src: '1W' })); } catch (e) {}
}
function enrichLevels() {
  const p = price(), lo = Math.min(...candles.map(c => c.low)), hi = Math.max(...candles.map(c => c.high));
  if (tf !== '1w') A.levels.push(...wLevels.filter(l => l.p < lo * 0.99 || l.p > hi * 1.01));
  const st = LEVELS.roundStep, { above, below } = nearLevels(A, p), add = r => A.levels.push({ p: r, n: 0, hi: 0, lo: 0, round: true });
  for (let r = Math.floor(p / st) * st, k = below.length; k < 2; r -= st) if (r < p && !A.levels.some(l => Math.abs(l.p - r) / r < 0.01)) { add(r); k++; }
  for (let r = Math.ceil(p / st) * st, k = above.length; k < 2; r += st) if (r > p && !A.levels.some(l => Math.abs(l.p - r) / r < 0.01)) { add(r); k++; }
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
  if (live) {
    stopStream && stopStream();
    let last = 0;
    stopStream = stream(t, b => {
      if (b.time === candles[candles.length - 1].time) candles[candles.length - 1] = b; else { candles.push(b); renderAll(); return; }
      view && view.update(b);
      if (Date.now() - last > 5000) { last = Date.now(); header(); plan(); checkTrades(); alerts.check(A, b.close, tf); }
    });
  }
}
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
  if (live) fetchDeriv(DERIV.fundDays).then(d => { DV = d; derEv = derivEvents(d, DERIV); renderDeriv(); renderAll(); }).catch(() => renderDeriv())
    .then(() => fetchKlinesAll('1d', EDGE.bars['1d'])).then(c => {
    const A2 = analyze(c, { par: PAR['1d'], dur: DUR['1d'], ext: [...sentEv, ...derEv] });
    edgeCache['1d'] = { ...edgeStats(c, A2.ev, EDGE.hz), from: c[0].time, to: c[c.length - 1].time, bars: c.length };
    if (tf === '1d') renderEdge(); plan();
  }).catch(() => {});
  if (!live) renderDeriv();
  sync.start(() => checkTrades());
  if (!live) setInterval(() => {
    const l = candles[candles.length - 1]; l.close *= 1 + (Math.random() - 0.5) * 0.0012; l.high = Math.max(l.high, l.close); l.low = Math.min(l.low, l.close);
    view && view.update(l); header(); checkTrades();
  }, 2000);
}

/* ---------- události UI ---------- */
document.querySelectorAll('.tf').forEach(b => b.onclick = () => { if (b.dataset.tf !== tf && daily.length) setTF(b.dataset.tf); });
document.querySelectorAll('.tog').forEach(b => b.onclick = () => { const l = b.dataset.l; show[l] = !show[l]; b.setAttribute('aria-pressed', show[l]); if (!A) return; if (l === 'trd') { view && view.setTrades(journal.all()); return; } view && view.refresh(l); if (!['lvl', 'pat'].includes(l)) events(); });
$('evs').onclick = e => { const b = e.target.closest('.ev'); if (!b || e.target.closest('a') || !view) return; view.focus(+b.dataset.t); document.querySelector('.fig').scrollIntoView({ behavior: 'smooth', block: 'center' }); };
$('plans').onclick = e => {
  const tr = e.target.closest('[data-trade]'); if (tr) { openForm(plans[+tr.dataset.trade]); return; }
  const b = e.target.closest('[data-plan]'); if (!b || !view) return; view.showPlan(plans[+b.dataset.plan]); document.querySelector('.fig').scrollIntoView({ behavior: 'smooth', block: 'center' });
};
$('tform').onsubmit = e => {
  e.preventDefault(); if (!draft) return;
  const n = id => +$(id).value, entry = n('tf-entry'), sl = n('tf-sl'), qty = n('tf-qty'), L = draft.L;
  if (!(entry > 0 && sl > 0 && qty > 0) || (L ? sl >= entry : sl <= entry)) { $('tf-title').textContent = 'Zkontroluj čísla: stop-loss musí být ' + (L ? 'pod' : 'nad') + ' vstupem.'; return; }
  const market = $('tf-market').checked;
  const t = journal.add({ tf, L, entry: market ? price() : entry, sl, tp1: n('tf-tp1'), tp2: n('tf-tp2'), qty, risk: Math.abs((market ? price() : entry) - sl) * qty, market, note: $('tf-note').value.trim() });
  $('tform').hidden = true; draft = null;
  toast({ title: market ? 'Obchod otevřen' : 'Limitní příkaz zadán', body: (t.L ? 'Long ' : 'Short ') + usd(t.entry) + ', SL ' + usd(t.sl) + '.' });
  renderTrades();
};
// Při změně vstupu nebo SL přepočítat velikost tak, aby riziko zůstalo podle plánu
const resize = () => { if (!draft) return; const e = $('tf-market').checked ? price() : +$('tf-entry').value, sl = +$('tf-sl').value; if (e > 0 && sl > 0 && e !== sl) $('tf-qty').value = (draft.risk / Math.abs(e - sl)).toFixed(5); };
$('tf-market').onchange = resize; $('tf-entry').oninput = resize; $('tf-sl').oninput = resize;
$('tf-cancel').onclick = () => { $('tform').hidden = true; draft = null; };
// Skrýt / zobrazit obchod v grafu (karta otevřeného obchodu i řádek historie)
document.addEventListener('click', e => { const h = e.target.closest('[data-hide]'); if (!h) return; journal.toggleHidden(h.dataset.hide); renderTrades(); });
$('tactive').onclick = e => {
  const b = e.target.closest('[data-close]'); if (!b) return;
  const t = journal.close(b.dataset.close, price(), 'ručně');
  if (t && t.status === 'closed') toast({ title: 'Obchod zavřen', body: (t.pnl >= 0 ? '+' : '') + usd(t.pnl) + '.' });
  renderTrades();
};
$('edge-run').onclick = runEdge;
$('sync-form').onsubmit = async e => { e.preventDefault(); const v = $('sync-token').value; $('sync-token').value = ''; if (v.trim()) { await sync.setToken(v); checkTrades(); } };
$('sync-now').onclick = async () => { await sync.run(true); checkTrades(); };
$('sync-off').onclick = () => sync.disconnect();
$('tcsv').onclick = async () => { try { await navigator.clipboard.writeText(journal.csv()); $('tcsv-st').textContent = 'CSV zkopírováno – vlož ho do Excelu nebo Google Sheets.'; } catch (e) { $('tcsv-st').textContent = 'Kopírování se nepovedlo.'; } };
$('cap').oninput = () => A && plan(); $('risk').onchange = () => A && plan();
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
