// Pythia – papírový bot pro GitHub Actions (zdarma, .github/workflows/paper-bot.yml, každých 15 min).
// Používá přímo js/analysis.js, js/plan.js a js/bot.js – stejná logika jako appka. Stav: pythia-data/paper.json.
// Proměnné prostředí (GitHub → Settings → Secrets and variables → Actions):
//   PYTHIA_DATA_TOKEN  fine-grained token jen pro repo pythia-data, Contents: Read and write (povinné)
//   TELEGRAM_TOKEN, TELEGRAM_CHAT_ID  zprávy na Telegram (nepovinné)
// Lokální zkouška bez zápisu: DRY_RUN=1 node tools/paper-bot.mjs
import { PAR, DUR, PLAN, SCORE, KELLY, EDGE, DERIV, LEVELS, BOT, SYNC } from '../js/config.js';
import { analyze, derivEvents, edgeStats, pythiaScore } from '../js/analysis.js';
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
// Funding z Binance Futures – z GitHubu bývá blokovaný (451), pak bot jede bez derivátových signálů
async function funding(startMs) {
  const out = []; let start = startMs;
  for (let q = 0; q < (startMs ? 10 : 1); q++) {
    const a = await getJSON('https://fapi.binance.com/fapi/v1/fundingRate?symbol=BTCUSDT&limit=1000' + (start ? '&startTime=' + start : ''));
    if (!a.length) break; a.forEach(x => out.push({ t: Math.floor(x.fundingTime / 1000), r: +x.fundingRate }));
    if (!startMs || a.length < 1000) break; start = a[a.length - 1].fundingTime + 1;
  }
  return out;
}

// GitHub: paper.json v soukromém repozitáři pythia-data
const GH = `https://api.github.com/repos/${SYNC.owner}/${SYNC.repo}/contents/${SYNC.paperPath}`;
const ghH = () => ({ Authorization: 'Bearer ' + env.PYTHIA_DATA_TOKEN, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'pythia-bot' });
async function loadState() {
  if (!env.PYTHIA_DATA_TOKEN) { if (DRY) return { st: botInit(BOT, now), sha: null }; throw new Error('Chybí secret PYTHIA_DATA_TOKEN.'); }
  const r = await fetch(GH + '?ref=' + SYNC.branch, { headers: ghH() });
  if (r.status === 404) return { st: botInit(BOT, now), sha: null };
  if (!r.ok) throw new Error('GitHub ' + r.status + ' při čtení paper.json – zkontroluj PYTHIA_DATA_TOKEN (repo pythia-data, Contents: Read and write).');
  const j = await r.json();
  return { st: JSON.parse(Buffer.from(j.content, 'base64').toString('utf8')), sha: j.sha };
}
async function saveState(st, sha) {
  const body = { message: 'Pythia bot: ' + new Date(now * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' UTC', branch: SYNC.branch,
    content: Buffer.from(JSON.stringify({ ...st, updated: new Date(now * 1000).toISOString() }, null, 1), 'utf8').toString('base64') };
  if (sha) body.sha = sha;
  const r = await fetch(GH, { method: 'PUT', headers: { ...ghH(), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error('GitHub ' + r.status + ' při ukládání paper.json: ' + (await r.text()).slice(0, 200));
}
async function telegram(text) {
  if (!env.TELEGRAM_TOKEN || !env.TELEGRAM_CHAT_ID) return;
  try {
    const r = await fetch('https://api.telegram.org/bot' + env.TELEGRAM_TOKEN + '/sendMessage', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text, parse_mode: 'HTML', disable_web_page_preview: true }) });
    if (!r.ok) log('Telegram', r.status, (await r.text()).slice(0, 200));
  } catch (e) { log('Telegram', e.message); }
}

async function main() {
  const { st, sha } = await loadState();

  // trh: 15min (vyhodnocení obchodů), 4H / 1D / 1W (skóre a plán), Fear & Greed, funding (pokud jde)
  const [bars, c4h, c1d, c1w] = await Promise.all([get('15m'), get('4h'), get('1d'), get('1w')]);
  const fgj = await getJSON('https://api.alternative.me/fng/?limit=1').catch(() => null);
  let fund = [], fundOk = true;
  try { fund = await funding(); } catch (e) { fundOk = false; log('funding nedostupný:', e.message); }
  const price = bars[bars.length - 1].close, fg = fgj && fgj.data && fgj.data[0] ? +fgj.data[0].value : null;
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
  const res = botStep(st, { bars, price, score: PS, pick, kelly, tf: BOT.tf }, BOT, now);
  res.st.last.funding = fundOk;
  res.st.last.host = host;
  log('cena', Math.round(price), '| skóre', PS.score, PS.label, '| plán', pick ? (pick.L ? 'Long' : 'Short') + ' R:R ' + pick.rr.toFixed(2) : '—',
    '| Kelly', kelly ? kelly.pct.toFixed(2) + ' % (' + kelly.src + ')' : '—', '| →', res.st.last.why, '| funding', fundOk ? 'ano' : 'ne');

  if (res.changed || edgeNew) {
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
