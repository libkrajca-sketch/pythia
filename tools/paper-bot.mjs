// Pythia – papírový bot pro GitHub Actions (zdarma, .github/workflows/paper-bot.yml, každých 15 min).
// Používá přímo js/analysis.js, js/plan.js a js/bot.js – stejná logika jako appka. Stav: pythia-data/paper.json.
// Proměnné prostředí (GitHub → Settings → Secrets and variables → Actions):
//   PYTHIA_DATA_TOKEN  fine-grained token jen pro repo pythia-data, Contents: Read and write (povinné)
//   TELEGRAM_TOKEN, TELEGRAM_CHAT_ID  zprávy na Telegram (nepovinné)
// Lokální zkouška bez zápisu: DRY_RUN=1 node tools/paper-bot.mjs
import { PAR, DUR, PLAN, SCORE, KELLY, EDGE, DERIV, LEVELS, BOT, SYNC, MTF, ETF, NEWS, STRATS, DON } from '../js/config.js';
import { analyze, derivEvents, edgeStats, pythiaScore, mtfPrepare, mtfAt, mtfTrail, mtfMerge, mtfLbl, mtfDur, donPrepare, donAt, donTrail, donSubs, volPrep, volK } from '../js/analysis.js';
import { computePlan, kellyFrom, enrichLevels } from '../js/plan.js';
import { botInit, botStep } from '../js/bot.js';

const env = process.env, DRY = !!env.DRY_RUN;
const now = Math.floor(Date.now() / 1000), day = Math.floor(now / 86400);
const log = (...a) => console.log('[pythia]', ...a);

async function getJSON(url, opts = {}) {
  const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(15000) });
  if (!r.ok) { const e = new Error(r.status + ' ' + url.split('?')[0]); e.status = r.status; throw e; }
  return r.json();
}

// Binance spot: api.binance.com z amerických serverů GitHubu vrací 451 → záložní veřejný endpoint data-api.binance.vision
const HOSTS = ['https://api.binance.com', 'https://data-api.binance.vision'];
let host = null;
const kl = k => k.map(x => ({ time: x[0] / 1000, open: +x[1], high: +x[2], low: +x[3], close: +x[4], volume: +x[5] }));
async function get(tf, limit = 1000, end) {
  const q = '/api/v3/klines?symbol=BTCUSDT&interval=' + tf + '&limit=' + limit + (end ? '&endTime=' + end : '');
  for (const h of host ? [host] : HOSTS) {
    try { const k = kl(await getJSON(h + q)); host = h; return k; } catch (e) { if (host) throw e; log('Binance', h, e.message); }
  }
  throw new Error('Binance nedostupné');
}
// Funding: Binance Futures (z GitHubu bývá blokovaný – 451), záloha OKX (BTC-USDT-SWAP, také 8h, stejná jednotka).
// fundSrc = odkud funding je ('Binance' | 'OKX' | null).
let fundSrc = null;
async function fundingBinance(startMs) {
  const out = []; let start = startMs;
  for (let q = 0; q < (startMs ? 10 : 1); q++) {
    const a = await getJSON('https://fapi.binance.com/fapi/v1/fundingRate?symbol=BTCUSDT&limit=1000' + (start ? '&startTime=' + start : ''));
    if (!a.length) break; a.forEach(x => out.push({ t: Math.floor(x.fundingTime / 1000), r: +x.fundingRate }));
    if (!startMs || a.length < 1000) break; start = a[a.length - 1].fundingTime + 1;
  }
  return out;
}
async function fundingOKX(startMs) {
  const out = []; let after = '';
  for (let q = 0; q < (startMs ? 60 : 1); q++) {           // OKX: max 100 záznamů na dotaz, stránkuje se do minulosti
    const j = await getJSON('https://www.okx.com/api/v5/public/funding-rate-history?instId=BTC-USDT-SWAP&limit=100' + (after ? '&after=' + after : ''));
    if (j.code !== '0') throw new Error('OKX ' + j.code + ' ' + (j.msg || ''));
    const a = j.data || []; if (!a.length) break;
    a.forEach(x => out.push({ t: Math.floor(+x.fundingTime / 1000), r: +(x.realizedRate || x.fundingRate) }));
    after = a[a.length - 1].fundingTime;
    if (!startMs || +after <= startMs || a.length < 100) break;
  }
  return out.filter(x => !startMs || x.t * 1000 >= startMs).sort((a, b) => a.t - b.t);
}
async function funding(startMs) {
  if (fundSrc !== 'OKX') try { const f = await fundingBinance(startMs); fundSrc = 'Binance'; return f; } catch (e) { log('funding Binance nedostupný:', e.message); }
  const f = await fundingOKX(startMs); fundSrc = 'OKX'; return f;
}

// GitHub: paper.json v soukromém repozitáři pythia-data
const GH = `https://api.github.com/repos/${SYNC.owner}/${SYNC.repo}/contents/${SYNC.paperPath}`;
const ghH = () => ({ Authorization: 'Bearer ' + env.PYTHIA_DATA_TOKEN, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'pythia-bot' });
async function loadState(path = SYNC.paperPath) {
  const GH = `https://api.github.com/repos/${SYNC.owner}/${SYNC.repo}/contents/${path}`;
  if (!env.PYTHIA_DATA_TOKEN) { if (DRY) return { st: botInit(BOT, now), sha: null }; throw new Error('Chybí secret PYTHIA_DATA_TOKEN.'); }
  const r = await fetch(GH + '?ref=' + SYNC.branch, { headers: ghH() });
  if (r.status === 404) return { st: botInit(BOT, now), sha: null };
  if (!r.ok) throw new Error('GitHub ' + r.status + ' při čtení paper.json – zkontroluj PYTHIA_DATA_TOKEN (repo pythia-data, Contents: Read and write).');
  const j = await r.json();
  return { st: JSON.parse(Buffer.from(j.content, 'base64').toString('utf8')), sha: j.sha };
}
async function saveState(st, sha, path = SYNC.paperPath) {
  const GH = `https://api.github.com/repos/${SYNC.owner}/${SYNC.repo}/contents/${path}`;
  const body = { message: 'Pythia bot: ' + new Date(now * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' UTC', branch: SYNC.branch,
    content: Buffer.from(JSON.stringify({ ...st, updated: new Date(now * 1000).toISOString() }, null, 1), 'utf8').toString('base64') };
  if (sha) body.sha = sha;
  const r = await fetch(GH, { method: 'PUT', headers: { ...ghH(), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error('GitHub ' + r.status + ' při ukládání ' + path + ': ' + (await r.text()).slice(0, 200));
}
async function telegram(text) {
  if (!env.TELEGRAM_TOKEN || !env.TELEGRAM_CHAT_ID) return;
  try {
    const r = await fetch('https://api.telegram.org/bot' + env.TELEGRAM_TOKEN + '/sendMessage', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text, parse_mode: 'HTML', disable_web_page_preview: true }) });
    if (!r.ok) log('Telegram', r.status, (await r.text()).slice(0, 200));
  } catch (e) { log('Telegram', e.message); }
}

// ETF toky: jednou za ETF.checkH hodin stáhnout data TFTC a při novém dni uložit zeštíhlená do pythia-data/etf.json
let etfChanged = false;
async function updateEtf(st) {
  if (st.etfChecked && now - st.etfChecked < ETF.checkH * 3600) return;
  st.etfChecked = now; etfChanged = true;   // uložit čas kontroly i při chybě (aby se nezkoušelo každých 15 min)
  try {
    const j = await getJSON(ETF.src);
    if (!j || !Array.isArray(j.days) || !j.days.length) throw new Error('neočekávaný formát');
    if (j.updatedThrough === st.etfThrough) { log('ETF beze změny (' + j.updatedThrough + ')'); return; }
    const out = { source: ETF.credit, updatedThrough: j.updatedThrough, fetched: new Date(now * 1000).toISOString(),
      days: j.days.filter(x => x && x.date && x.netFlowUsd != null).map(x => ({ d: x.date, f: x.netFlowUsd, a: x.totalNetAssetsUsd ?? null, p: x.btcCloseUsd ?? null })) };
    if (DRY) { log('ETF DRY_RUN', out.days.length, 'dní do', out.updatedThrough); return; }
    const url = `https://api.github.com/repos/${SYNC.owner}/${SYNC.repo}/contents/${ETF.path}`;
    const g = await fetch(url + '?ref=' + SYNC.branch, { headers: ghH() }), sha = g.ok ? (await g.json()).sha : null;
    const body = { message: 'Pythia ETF toky do ' + out.updatedThrough, branch: SYNC.branch, content: Buffer.from(JSON.stringify(out), 'utf8').toString('base64') };
    if (sha) body.sha = sha;
    const r = await fetch(url, { method: 'PUT', headers: { ...ghH(), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error('GitHub ' + r.status + ' při ukládání ' + ETF.path);
    st.etfThrough = out.updatedThrough; log('ETF uloženo:', out.days.length, 'dní do', out.updatedThrough);
  } catch (e) { log('ETF nedostupné:', e.message); }
}

// --- pomocné: číst / zapsat JSON soubor v pythia-data ---
async function ghGet(path) {
  const r = await fetch(`https://api.github.com/repos/${SYNC.owner}/${SYNC.repo}/contents/${path}?ref=${SYNC.branch}`, { headers: ghH() });
  if (r.status === 404) return { data: null, sha: null };
  if (!r.ok) throw new Error('GitHub ' + r.status + ' při čtení ' + path);
  const j = await r.json(); return { data: JSON.parse(Buffer.from(j.content, 'base64').toString('utf8')), sha: j.sha };
}
async function ghPut(path, data, sha, message) {
  const body = { message, branch: SYNC.branch, content: Buffer.from(JSON.stringify(data), 'utf8').toString('base64') };
  if (sha) body.sha = sha;
  const r = await fetch(`https://api.github.com/repos/${SYNC.owner}/${SYNC.repo}/contents/${path}`, { method: 'PUT', headers: { ...ghH(), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error('GitHub ' + r.status + ' při ukládání ' + path);
}

// --- Zprávy → Claude skóre (jednou denně po NEWS.hourUTC, jen s ANTHROPIC_API_KEY) ---
const unx = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).trim();
async function rss(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(15000), headers: { 'User-Agent': 'Mozilla/5.0 pythia-bot' } });
  if (!r.ok) throw new Error(r.status + ' ' + url);
  const x = await r.text(), src = new URL(url).hostname.replace(/^www\./, '');
  return [...x.matchAll(/<item[\s>][\s\S]*?<\/item>/g)].map(m => {
    const g = tag => { const k = m[0].match(new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)<\\/' + tag + '>')); return k ? unx(k[1]) : ''; };
    const link = g('link');
    // odkaz jen http(s) – appka ho zobrazuje jako <a href>
    return { title: g('title'), link: /^https?:\/\//i.test(link) ? link : '', t: Math.floor(Date.parse(g('pubDate')) / 1000) || 0, src };
  }).filter(i => i.title);
}
let newsChanged = false;
async function updateNews(st) {
  const day = new Date(now * 1000).toISOString().slice(0, 10), hour = new Date(now * 1000).getUTCHours();
  if (!env.ANTHROPIC_API_KEY || st.newsDay === day || hour < NEWS.hourUTC) return;
  st.newsDay = day; newsChanged = true;   // jeden pokus denně (i při chybě)
  try {
    const all = (await Promise.allSettled(NEWS.feeds.map(rss))).flatMap(p => p.status === 'fulfilled' ? p.value : (log('RSS:', p.reason.message), []));
    // titulky za lookH hodin; když je jich málo (víkend), okno se prodlouží na lookMaxH
    const pick = h => { const seen = new Set(); return all.filter(i => i.t >= now - h * 3600 && !seen.has(i.title.toLowerCase()) && seen.add(i.title.toLowerCase())).sort((a, b) => b.t - a.t).slice(0, NEWS.maxItems); };
    let items = pick(NEWS.lookH); if (items.length < NEWS.minItems) items = pick(NEWS.lookMaxH);
    if (!items.length) throw new Error('žádné titulky za posledních ' + NEWS.lookH + ' h');
    const prompt = 'Jsi analytik kryptotrhu. Níže jsou titulky zpráv za posledních 24 hodin (index. [zdroj] titulek).\n' +
      'Ohodnoť, jak pravděpodobně ovlivní cenu Bitcoinu v příštích dnech: −2 silně negativně, −1 negativně, 0 neutrálně, +1 pozitivně, +2 silně pozitivně.\n' +
      'Ignoruj reklamy, názorové sloupky bez nové informace a zprávy o jiných altcoinech bez dopadu na BTC.\n' +
      'Odpověz POUZE JSON objektem bez dalšího textu: {"score": číslo −2 až 2 (celkový dopad dne, desetinné číslo), "summary": "česky 1–2 věty, co je hlavní", ' +
      '"items": [{"i": index, "s": −2 až 2, "why": "česky max. 12 slov"}] – jen 5 nejdůležitějších}.\n\n' +
      items.map((x, k) => k + '. [' + x.src + '] ' + x.title).join('\n');
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal: AbortSignal.timeout(60000),
      headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: NEWS.model, max_tokens: 1200, messages: [{ role: 'user', content: prompt }] }) });
    if (!r.ok) throw new Error('Anthropic ' + r.status + ' ' + (await r.text()).slice(0, 200));
    const txt = (await r.json()).content.map(c => c.text || '').join(''), js = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1));
    const score = Math.max(-2, Math.min(2, +js.score || 0));
    const rec = { d: day, score: Math.round(score * 10) / 10, summary: String(js.summary || '').slice(0, 400), n: items.length, model: NEWS.model,
      items: (js.items || []).slice(0, 5).map(x => ({ ...(items[+x.i] || {}), s: Math.max(-2, Math.min(2, +x.s || 0)), why: String(x.why || '').slice(0, 120) })).filter(x => x.title) };
    if (DRY) { log('ZPRÁVY DRY_RUN', JSON.stringify(rec).slice(0, 400)); return; }
    const { data, sha } = await ghGet(NEWS.path), days = ((data && data.days) || []).filter(x => x.d !== day);
    days.push(rec); days.sort((a, b) => a.d < b.d ? -1 : 1);
    await ghPut(NEWS.path, { updated: new Date(now * 1000).toISOString(), days: days.slice(-NEWS.keepDays) }, sha, 'Pythia zprávy ' + day);
    st.newsLast = { d: day, score: rec.score }; log('Zprávy uloženy:', day, 'skóre', rec.score, '·', items.length, 'titulků');
    if (Math.abs(rec.score) >= 1.5) await telegram('<b>Pythia · zprávy</b>\nSkóre ' + (rec.score > 0 ? '+' : '') + rec.score + '\n' + rec.summary);
  } catch (e) { log('Zprávy selhaly:', e.message); st.newsLast = { d: day, error: e.message.slice(0, 200) }; }
}

// Jedna strategie hierarchie: rozhodnutí na poslední uzavřené svíčce vstupního TF, krok bota, uložení stavu
async function runStrat(S, M, D, Lb, cLo, st, sha, main, { bars, c1d, c1w, price, fund, fundOk }) {
  const i = cLo[cLo.length - 1].time + D.lo <= now ? cLo.length - 1 : cLo.length - 2;
  const X = mtfPrepare(cLo, c1d, c1w, M, fund), MT = mtfAt(X, i, M), s = MT.signal, W = MT.w, Dd = MT.d || {};
  const trail = { long: mtfTrail(X, i, true, M), short: mtfTrail(X, i, false, M) };
  const tag = Lb.hi + ' ' + W.label + ' · ' + Lb.mid + ' ' + (Dd.label || '—') + (Dd.dir ? (Dd.dir > 0 ? ' ↑' : ' ↓') : '');
  let pk = null, why = null;
  if (s && st.mtfSigT === MT.t && !st.trades.some(t => t.status === 'pending')) why = 'signál z této ' + Lb.lo + ' svíčky už byl použit';
  else if (s) {
    // limit: příkaz u EMA20 (když je cena už za limitem, vstup tržně); potvrzení: tržně, cíle posunuté o rozdíl proti close signální svíčky
    const lim = s.how === 'limit', through = lim && (s.L ? price <= s.entry : price >= s.entry), market = !lim || through;
    const sh = lim ? (through ? price - s.entry : 0) : price - s.entry, entry = market ? price : s.entry, ok = s.L ? entry > s.sl : entry < s.sl;
    if (ok) pk = { L: s.L, entry, sl: s.sl, tp1: s.tp1 + sh, tp2: s.tp2 == null ? null : s.tp2 + sh, rr: Math.abs(s.tp1 + sh - entry) / Math.abs(entry - s.sl), how: market ? 'tržně teď' : 'limitní příkaz' };
    else why = 'signál ' + Lb.lo + ', ale cena už je za stop-lossem';
  } else why = (MT.rule || 'bez směru') + ' · ' + Lb.lo + ': ' + ((MT.h4 && MT.h4.why) || '—');
  const score = { score: tag, bias: pk ? (pk.L ? 1 : -1) : 0, label: tag };
  const kelly = pk ? { pct: BOT.maxRiskPct * s.risk, src: 'hierarchie, riziko ×' + s.risk } : null;
  const note = pk ? '[' + S.short + '] ' + tag + ' · ' + s.kind + ' · riziko ' + (BOT.maxRiskPct * s.risk) + ' %' + (s.trail ? ' · po cíli 1 trailing za EMA' + M.h4.ema[0] : '') : null;
  const wasPending = new Set(st.trades.filter(t => t.status === 'pending').map(t => t.id));
  const res = botStep(st, { bars, price, score, pick: pk, kelly, tf: S.lo, why, note, mode: 'mtf', trail, fund }, { ...BOT, ...(S.bot || {}) }, now);
  if (pk && res.st.trades[0] && res.st.trades[0].createdAt === now) res.st.mtfSigT = MT.t;
  // čekající limit posunutý na signál této svíčky (nebo naplněný) = signál použit → po výstupu se z něj znovu nevstoupí
  if (pk && res.st.trades.some(t => wasPending.has(t.id) && (t.status === 'pending' || t.status === 'open'))) res.st.mtfSigT = MT.t;
  Object.assign(res.st.last, { strat: S.id, funding: fundOk, fundSrc, host, mtf: { w: W.label, d: Dd.label || null, rule: MT.rule || null, h4: (MT.h4 && MT.h4.why) || null } });
  log('[' + S.id + '] cena', Math.round(price), '|', tag, '|', MT.rule, '|', s ? (s.L ? 'Long' : 'Short') + ' ' + s.kind : Lb.lo + ' čeká', '| →', res.st.last.why);
  const extra = main && (etfChanged || newsChanged);
  if (res.changed || extra) { if (DRY) log('DRY_RUN – neukládám ' + S.path + ', zpráv:', res.msgs.length); else { await saveState(res.st, sha, S.path); log(S.path + ' uložen'); } }
  const pre = main ? '' : '[' + S.name + '] ';
  if (!DRY) for (const m of res.msgs) await telegram(m.replace('Pythia · paper bot</b>', 'Pythia · paper bot</b> ' + pre)); else res.msgs.forEach(m => log('zpráva:', pre + m.replace(/\n/g, ' | ')));
}

// Donchian průraz 4H: signál na poslední uzavřené 4H svíčce, vstup tržně, bez cíle – jen trailing za kanál DON.exitN
async function runDon(S, P, c4, st, sha, { bars, c1d, price, fund }) {
  const i = c4[c4.length - 1].time + 14400 <= now ? c4.length - 1 : c4.length - 2;
  const X = donPrepare(c4, c1d, P), R = donAt(X, i, P), s = R.signal;
  const trail = { long: donTrail(X, i, true, P), short: donTrail(X, i, false, P) };
  const tag = '1D ' + (R.trend ? R.trend.label : '—') + ' · kanál ' + (R.ch ? Math.round(R.ch.lo) + '–' + Math.round(R.ch.hi) : '—');
  let pk = null, why = null;
  if (s && st.mtfSigT === R.t) why = 'signál z této 4H svíčky už byl použit';
  else if (s) { if (s.L ? price > s.sl : price < s.sl) pk = { L: s.L, entry: price, sl: s.sl, tp1: null, tp2: null, rr: null, how: 'tržně teď' }; else why = 'průraz, ale cena už je za stop-lossem'; }
  else why = R.why;
  const score = { score: tag, bias: pk ? (pk.L ? 1 : -1) : 0, label: tag };
  const kelly = pk ? { pct: BOT.maxRiskPct, src: 'Donchian, riziko 1 %' } : null;
  const note = pk ? '[' + S.short + '] ' + s.kind + ' · SL ' + P.slAtr + '× ATR · bez cíle, trailing za ' + P.exitN + ' svíček' : null;
  const res = botStep(st, { bars, price, score, pick: pk, kelly, tf: '4h', why, note, mode: 'don', trail, fund }, { ...BOT, ...(S.bot || {}) }, now);
  if (pk && res.st.trades[0] && res.st.trades[0].createdAt === now) res.st.mtfSigT = R.t;
  Object.assign(res.st.last, { strat: S.id, don: { trend: R.trend && R.trend.why, ch: R.ch && R.ch.why, why: R.why } });
  log('[' + S.id + '] cena', Math.round(price), '|', tag, '|', R.why, '| →', res.st.last.why);
  if (res.changed) { if (DRY) log('DRY_RUN – neukládám ' + S.path + ', zpráv:', res.msgs.length); else { await saveState(res.st, sha, S.path); log(S.path + ' uložen'); } }
  const pre = '[' + S.name + '] ';
  if (!DRY) for (const m of res.msgs) await telegram(m.replace('Pythia · paper bot</b>', 'Pythia · paper bot</b> ' + pre)); else res.msgs.forEach(m => log('zpráva:', pre + m.replace(/\n/g, ' | ')));
}

// Donchian soubor: každý kanál (P.ens) má vlastní pod-účet (st.subs[N], kapitál cap / počet), riziko 1 % pod-účtu × k podle volatility.
// Soubor celkem tedy riskuje max. 1 % × k. Jeden soubor S.path, appka pod-účty sloučí.
async function runDonEns(S, P, c4, st, sha, { bars, c1d, price, fund }) {
  const subs = donSubs(P), w = subs.length, i = c4[c4.length - 1].time + 14400 <= now ? c4.length - 1 : c4.length - 2;
  const k = P.vol ? volK(volPrep(c1d, P.vol), now, P.vol) : 1, B0 = { ...BOT, ...(S.bot || {}) };
  const B = { ...B0, cap: B0.cap / w, maxRiskPct: B0.maxRiskPct * (P.vol ? P.vol.max : 1) };   // strop jen kvůli k > 1, skutečné riziko = maxRiskPct × k
  if (!st.subs) st = { v: 1, ens: true, cap0: B0.cap, created: now, saved: 0, subs: {} };
  let changed = false; const msgs = [], why = [];
  for (const Q of subs) {
    const ss = st.subs[Q.n] || (st.subs[Q.n] = botInit(B, now));
    const X = donPrepare(c4, c1d, Q), R = donAt(X, i, Q), s = R.signal;
    const trail = { long: donTrail(X, i, true, Q), short: donTrail(X, i, false, Q) };
    let pk = null, wy = null;
    if (s && ss.mtfSigT === R.t) wy = 'signál z této 4H svíčky už byl použit';
    else if (s) { if (s.L ? price > s.sl : price < s.sl) pk = { L: s.L, entry: price, sl: s.sl, tp1: null, tp2: null, rr: null, how: 'tržně teď' }; else wy = 'průraz, ale cena už je za stop-lossem'; }
    else wy = R.why;
    const tag = 'N ' + Q.n + ' · 1D ' + (R.trend ? R.trend.label : '—') + ' · kanál ' + (R.ch ? Math.round(R.ch.lo) + '–' + Math.round(R.ch.hi) : '—');
    const score = { score: tag, bias: pk ? (pk.L ? 1 : -1) : 0, label: tag }, pct = B0.maxRiskPct * k;
    const kelly = pk ? { pct, src: 'soubor N ' + Q.n + ', riziko ' + pct.toFixed(2) + ' % pod-účtu (k ' + k.toFixed(2) + ')' } : null;
    const note = pk ? '[' + S.short + ' N ' + Q.n + '] ' + s.kind + ' · SL ' + Q.slAtr + '× ATR · trailing za ' + Q.exitN + ' svíček · k vol. ' + k.toFixed(2).replace('.', ',') : null;
    const res = botStep(ss, { bars, price, score, pick: pk, kelly, tf: '4h', why: wy, note, mode: 'don', trail, fund }, B, now);
    if (pk && res.st.trades[0] && res.st.trades[0].createdAt === now) { res.st.mtfSigT = R.t; res.st.trades[0].sub = Q.n; }
    res.st.last.don = { trend: R.trend && R.trend.why, ch: R.ch && R.ch.why, why: R.why };
    st.subs[Q.n] = res.st; changed = changed || res.changed; msgs.push(...res.msgs.map(m => m.replace('Pythia · paper bot</b>', 'Pythia · paper bot</b> [' + S.name + ' · N ' + Q.n + '] ')));
    why.push('N ' + Q.n + ': ' + res.st.last.why);
    log('[' + S.id + ' N ' + Q.n + '] cena', Math.round(price), '|', tag, '|', R.why, '| →', res.st.last.why);
  }
  const L0 = st.subs[subs[0].n].last;
  st.last = { ...L0, strat: S.id, mode: 'don', k, label: ((L0.label || '').match(/1D [^·]+/) || ['1D —'])[0].trim() + ' · k vol. ' + k.toFixed(2).replace('.', ','), why: why.join(' · '), equity: Object.values(st.subs).reduce((a, x) => a + (x.last ? x.last.equity : x.cap0), 0) };
  if (changed) { st.saved = now; if (DRY) log('DRY_RUN – neukládám ' + S.path + ', zpráv:', msgs.length); else { await saveState(st, sha, S.path); log(S.path + ' uložen'); } }
  if (!DRY) for (const m of msgs) await telegram(m); else msgs.forEach(m => log('zpráva:', m.replace(/\n/g, ' | ')));
}

async function main() {
  const { st, sha } = await loadState();
  await updateEtf(st);
  await updateNews(st);

  // trh: 15min (vyhodnocení obchodů), 4H / 1D / 1W (skóre a plán), Fear & Greed, funding (pokud jde)
  const [bars, c4h, c1d, c1w] = await Promise.all([get('15m'), get('4h'), get('1d'), get('1w')]);
  const fgj = await getJSON('https://api.alternative.me/fng/?limit=1').catch(() => null);
  let fund = [], fundOk = true;
  try { fund = await funding(); } catch (e) { fundOk = false; log('funding nedostupný:', e.message); }
  const price = bars[bars.length - 1].close, fg = fgj && fgj.data && fgj.data[0] ? +fgj.data[0].value : null;

  // ---- režim 'mtf': všechny strategie ze STRATS, každá s vlastním papírovým účtem (soubor S.path v pythia-data) ----
  // Chyba jedné strategie nezastaví ostatní; běh se označí jako chybný až na konci (Telegram + červený běh v Actions).
  if (BOT.mode === 'mtf') {
    if (st.edge) delete st.edge;   // blok edge patří jen režimu skóre
    const errs = [];
    for (const S of STRATS) {
      const main = S.path === SYNC.paperPath;
      try {
        if (S.type === 'donchian' && S.over && S.over.ens) { const L = env.PYTHIA_DATA_TOKEN ? await ghGet(S.path) : { data: null, sha: null }; await runDonEns(S, mtfMerge(DON, S.over), c4h, L.data || {}, L.sha, { bars, c1d, price, fund }); continue; }
        if (S.type === 'donchian') { const L = await loadState(S.path); await runDon(S, mtfMerge(DON, S.over), c4h, L.st, L.sha, { bars, c1d, price, fund }); continue; }
        const M = mtfMerge(MTF, S.over), D = mtfDur(M), Lb = mtfLbl(M);
        const cLo = S.lo === '4h' ? c4h : await get(S.lo), loaded = main ? { st, sha } : await loadState(S.path);
        await runStrat(S, M, D, Lb, cLo, loaded.st, loaded.sha, main, { bars, c1d, c1w, price, fund, fundOk });
      } catch (e) { log('Strategie ' + S.id + ' selhala:', e.message); errs.push(S.id + ': ' + e.message); }
    }
    if (errs.length) throw new Error(errs.join(' · '));
    return;
  }

  // ---- režim 'score' (v1): Pythia skóre + plán 1D + Kelly ----
  const derEv = derivEvents({ fund }, DERIV);
  const A1d = analyze(c1d, { par: PAR['1d'], dur: DUR['1d'], ext: derEv });
  const A4h = analyze(c4h, { par: PAR['4h'], dur: DUR['4h'], ext: [] });
  const A1w = analyze(c1w, { par: PAR['1w'], dur: DUR['1w'], ext: [] });
  enrichLevels(A1d, c1d, A1w.levels.map(l => ({ ...l, src: '1W' })), c1d[c1d.length - 1].close, LEVELS.roundStep);
  const PS = pythiaScore({ '4h': { A: A4h, c: c4h }, '1d': { A: A1d, c: c1d }, '1w': { A: A1w, c: c1w } }, fg, SCORE);
  const pick = computePlan(A1d, c1d, BOT.cap, 1, PS.bias).pick;

  // edge 1D na celé historii – jednou denně, uloží se do stavu (pro Kellyho)
  let edgeNew = false;
  if (!st.edge || st.edge.day !== day) {
    try {
      let all = [], end = null;
      while (all.length < EDGE.bars['1d']) {
        const k = await get('1d', 1000, end); if (!k.length) break;
        all = k.concat(all.filter(x => x.time > k[k.length - 1].time)); if (k.length < 1000) break;
        end = k[0].time * 1000 - 1;
      }
      let fAll = [];
      if (fundOk) try { fAll = await funding(Date.now() - DERIV.fundDays * 86400000); } catch (e) { log('historie fundingu nedostupná:', e.message); }
      const A2 = analyze(all, { par: PAR['1d'], dur: DUR['1d'], ext: derivEvents({ fund: fAll }, DERIV) }), H = EDGE.mainH;
      st.edge = { day, bars: all.length, funding: fAll.length > 0, rows: edgeStats(all, A2.ev, EDGE.hz).rows.map(r => ({ group: r.group, dir: r.dir, n: r.n, [H]: r[H] && { win: r[H].win, payoff: r[H].payoff, avg: r[H].avg } })) };
      edgeNew = true;
    } catch (e) { log('edge selhal (zkusí se příště):', e.message); }
  }

  // Kelly a krok bota
  const groups = PS.parts.filter(p => p.text.endsWith('(1D)')).map(p => p.text.slice(0, -5));
  const done = st.trades.filter(t => t.status === 'closed' && t.r != null);
  const kelly = pick ? kellyFrom(done, groups, st.edge && st.edge.rows, pick, KELLY, EDGE.minN, EDGE.mainH) : null;
  const res = botStep(st, { bars, price, score: PS, pick, kelly, tf: BOT.tf, fund }, BOT, now);
  res.st.last.funding = fundOk; res.st.last.fundSrc = fundSrc;
  res.st.last.host = host;
  log('cena', Math.round(price), '| skóre', PS.score, PS.label, '| plán', pick ? (pick.L ? 'Long' : 'Short') + ' R:R ' + pick.rr.toFixed(2) : '—',
    '| Kelly', kelly ? kelly.pct.toFixed(2) + ' % (' + kelly.src + ')' : '—', '| →', res.st.last.why, '| funding', fundOk ? 'ano' : 'ne');

  if (res.changed || edgeNew || etfChanged || newsChanged) {
    if (DRY) log('DRY_RUN – neukládám, zpráv:', res.msgs.length);
    else { await saveState(res.st, sha); log('paper.json uložen'); }
  }
  if (!DRY) for (const m of res.msgs) await telegram(m);
  else res.msgs.forEach(m => log('zpráva:', m.replace(/\n/g, ' | ')));
}

main().catch(async e => {
  console.error('[pythia] CHYBA:', e.message);
  if (!DRY) await telegram('<b>Pythia · paper bot</b>\n⚠️ Chyba běhu: ' + String(e.message).replace(/[<>&]/g, ''));
  process.exit(1);
});
