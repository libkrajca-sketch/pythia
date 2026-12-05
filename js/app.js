// Pythia – propojení UI
import { DUR, LBL, PAR, PLAN, COL, FUND, NEXT } from './config.js';
import { analyze, sentEvents, nearLevels } from './analysis.js';
import { fetchKlines, fetchFG, stream, demoDaily, demo4h, toWeekly, demoFG } from './data.js';
import { computePlan } from './plan.js';
import { createChartView } from './chart.js';
import { createAlerts } from './alerts.js';

const $ = id => document.getElementById(id);
const nf = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 0 });
const usd = v => nf.format(v) + ' $';
const pct = v => (v >= 0 ? '+' : '') + v.toFixed(2).replace('.', ',') + ' %';
const dstr = t => { const d = new Date(t * 1000); return d.getUTCDate() + '. ' + (d.getUTCMonth() + 1) + '. ' + d.getUTCFullYear(); };
const tstr = t => tf === '4h' ? new Date(t * 1000).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : dstr(t);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dot = n => n + (n >= 5 ? ' dotyků' : ' dotyky');
const store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };

let tf = '1d', live = false, daily = [], candles = [], fg = {}, sentEv = [], A = null, cache = {}, stopStream = null, plans = [];
const show = { tech: true, fund: true, sent: true, lvl: true, pat: true };
const view = createChartView($('chart'));
const alerts = createAlerts(toast);

/* ---------- render ---------- */
function header() {
  const p = candles[candles.length - 1].close, ch = (p / daily[daily.length - 2].close - 1) * 100;
  $('price').textContent = usd(p);
  $('chg').innerHTML = '<span class="' + (ch >= 0 ? 'up' : 'dn') + '">' + pct(ch) + '</span> <span class="note">dnes</span>';
  const v = fg[daily[daily.length - 1].time] ?? fg[daily[daily.length - 2].time];
  $('fg').textContent = v == null ? '—' : v;
}
function say() {
  const i = candles.length - 1, { p, above, below } = nearLevels(A, candles[i].close), m200 = A.m200[i], m50 = A.m50[i], out = [];
  if (m200) out.push(p > m200 ? 'Cena je nad MA200 (' + usd(m200) + ') – trend na ' + LBL[tf] + ' je býčí.' : 'Cena je pod MA200 (' + usd(m200) + ') – trend na ' + LBL[tf] + ' je medvědí.');
  if (m50) out.push(p > m50 ? 'Nad MA50 – krátkodobě drží kupci.' : 'Pod MA50 – krátkodobě tlačí prodejci.');
  if (above[0]) out.push('Důležitá úroveň nad cenou: ' + usd(above[0].p) + ' (' + dot(above[0].n) + '), ' + pct((above[0].p / p - 1) * 100).replace('+', '') + ' daleko.');
  if (!above[0]) out.push('Cena je na novém maximu – nad ní není žádná historická úroveň, cíle počítám z ATR.');
  if (!below[0]) out.push('Cena je na novém minimu – pod ní není žádná historická úroveň, cíle počítám z ATR.');
  if (below[0]) out.push('Důležitá úroveň pod cenou: ' + usd(below[0].p) + ' (' + dot(below[0].n) + '), ' + pct((p / below[0].p - 1) * 100).replace('+', '') + ' pod cenou.');
  const fm = A.ev.filter(e => e.kind === 'forming').pop();
  if (fm) out.push('Právě se tvoří: ' + fm.title.replace(' – tvoří se', '').toLowerCase() + '. ' + fm.txt);
  const lt = A.ev.filter(e => e.layer === 'tech' && e.imp >= 4 && e.kind !== 'forming').pop();
  if (lt) out.push('Poslední technický signál: ' + lt.title.toLowerCase() + ' (' + tstr(lt.t) + ').');
  const lf = A.ev.filter(e => e.layer === 'fund').pop();
  if (lf) out.push('Poslední fundament: ' + lf.title + ' (' + dstr(lf.ot) + ').');
  $('say').innerHTML = out.map(s => '<li>' + esc(s) + '</li>').join('');
}
function events() {
  const list = A.ev.filter(e => show[e.layer] && e.imp >= 3).slice().reverse();
  $('evs').innerHTML = list.length ? list.map(e => '<li><button class="ev" data-t="' + e.t + '"><time>' + (e.ot ? dstr(e.ot) : tstr(e.t)) + '</time><strong><span class="tag" style="background:' + COL[e.layer] + '"></span>' + esc(e.title) + '</strong><p>' + esc(e.txt || '') + (e.url ? ' <a href="' + esc(e.url) + '" target="_blank" rel="noopener">zdroj</a>' : '') + '</p></button></li>').join('') : '<li class="note">Žádné události ve vybraných vrstvách.</li>';
}
function plan() {
  const cap = +$('cap').value || 0, r = +$('risk').value;
  plans = computePlan(A, candles, cap, r).plans;
  $('tfp').textContent = LBL[tf];
  $('plans').innerHTML = plans.map((x, k) => '<div class="plan' + (x.badge === 'Preferovaný' ? ' best' : '') + '"><h3><span class="' + (x.L ? 'up' : 'dn') + '">' + (x.L ? 'Long' : 'Short') + '</span><span class="badge">' + x.badge + '</span></h3><dl class="kv">' +
    [['Vstup (' + x.how + ')', usd(x.entry)], ['Stop-loss', usd(x.sl)], ['Cíl 1', usd(x.tp1)], ['Cíl 2', usd(x.tp2)], ['Velikost', x.qty.toFixed(4).replace('.', ',') + ' BTC'], ['Hodnota pozice', usd(x.notional)], ['Potřebná páka', x.lev < 1 ? 'bez páky' : x.lev.toFixed(1).replace('.', ',') + '×'], ['Riziko', usd(x.risk)], ['R:R k cíli 1', x.rr.toFixed(2).replace('.', ',')]]
      .map(([a, b]) => '<dt>' + a + '</dt><dd>' + b + '</dd>').join('') + '</dl><button class="btn" type="button" data-plan="' + k + '">Ukázat v grafu</button></div>').join('');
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
function countdown() {
  const now = Date.now() / 1000, d = DUR[tf];
  const next = tf === '1w' ? (() => { const n = new Date(), wd = (n.getUTCDay() + 6) % 7; return Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() - wd + 7) / 1000; })() : Math.ceil(now / d) * d;
  let t = Math.max(0, next - now); const dd = Math.floor(t / 86400); t %= 86400;
  $('cd').textContent = (dd ? dd + ' d ' : '') + Math.floor(t / 3600) + ':' + String(Math.floor(t % 3600 / 60)).padStart(2, '0') + ':' + String(Math.floor(t % 60)).padStart(2, '0');
}
function renderAll() {
  A = analyze(candles, { par: PAR[tf], dur: DUR[tf], ext: [...FUND, ...sentEv] });
  header(); say(); events(); plan();
  view && view.render(candles, A, tf, show);
  alerts.check(A, candles[candles.length - 1].close, tf); alertsUI();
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
  renderAll(); countdown(); store.set('pythia.tf', t);
  if (live) {
    stopStream && stopStream();
    let last = 0;
    stopStream = stream(t, b => {
      if (b.time === candles[candles.length - 1].time) candles[candles.length - 1] = b; else { candles.push(b); renderAll(); return; }
      view && view.update(b);
      if (Date.now() - last > 5000) { last = Date.now(); header(); plan(); alerts.check(A, b.close, tf); }
    });
  }
}
async function boot() {
  try { daily = await fetchKlines('1d'); live = true; try { fg = await fetchFG(); } catch (e) {} }
  catch (e) { live = false; daily = demoDaily(); fg = demoFG(daily); }
  sentEv = sentEvents(daily, fg);
  $('src').className = 'chip' + (live ? ' live' : '');
  $('src').innerHTML = '<span class="dot"></span>' + (live ? 'Živě · Binance' : 'Ukázková data');
  $('demoNote').textContent = live ? '' : 'Ceny jsou simulované (externí API jsou tady blokovaná). Fundamentální události jsou skutečné.';
  $('next').innerHTML = NEXT.map(s => '<li>' + esc(s) + '</li>').join('');
  const saved = store.get('pythia.tf');
  await setTF(DUR[saved] ? saved : '1d');
  if (!live) setInterval(() => {
    const l = candles[candles.length - 1]; l.close *= 1 + (Math.random() - 0.5) * 0.0012; l.high = Math.max(l.high, l.close); l.low = Math.min(l.low, l.close);
    view && view.update(l); header();
  }, 2000);
}

/* ---------- události UI ---------- */
document.querySelectorAll('.tf').forEach(b => b.onclick = () => { if (b.dataset.tf !== tf && daily.length) setTF(b.dataset.tf); });
document.querySelectorAll('.tog').forEach(b => b.onclick = () => { const l = b.dataset.l; show[l] = !show[l]; b.setAttribute('aria-pressed', show[l]); if (!A) return; view && view.refresh(l); if (!['lvl', 'pat'].includes(l)) events(); });
$('evs').onclick = e => { const b = e.target.closest('.ev'); if (!b || e.target.closest('a') || !view) return; view.focus(+b.dataset.t); document.querySelector('.fig').scrollIntoView({ behavior: 'smooth', block: 'center' }); };
$('plans').onclick = e => { const b = e.target.closest('[data-plan]'); if (!b || !view) return; view.showPlan(plans[+b.dataset.plan]); document.querySelector('.fig').scrollIntoView({ behavior: 'smooth', block: 'center' }); };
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
