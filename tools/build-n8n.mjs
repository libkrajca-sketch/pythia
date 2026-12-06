// Vygeneruje n8n workflowy ze stejného kódu, jaký používá appka:
//   n8n/pythia-alerts.json – upozornění na Telegram (js/analysis.js)
//   n8n/pythia-bot.json    – papírový bot (js/analysis.js + js/plan.js + js/bot.js), stav v pythia-data/paper.json
// Spuštění: node tools/build-n8n.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { PAR, DUR, PLAN, SCORE, KELLY, EDGE, DERIV, LEVELS, BOT, SYNC } from '../js/config.js';

const block = f => readFileSync(new URL('../js/' + f, import.meta.url), 'utf8').split('// @n8n-start')[1].split('// @n8n-end')[0].replace(/^export /gm, '');
const core = block('analysis.js');
const J = JSON.stringify;

/* ---------- 1) upozornění ---------- */
const alertCode = `// PYTHIA – hlídač (vygenerováno z js/analysis.js, needitovat ručně)
${core}
const PAR = ${J(PAR)};
const DUR = ${J(DUR)};
const TFS = ['4h', '1d'];          // které timeframy hlídat
const MIN_IMP = 4;                 // minimální důležitost signálu
const LEVEL_MIN_TOUCHES = 3;       // úroveň musí mít aspoň tolik dotyků

const kl = k => k.map(x => ({ time: x[0] / 1000, open: +x[1], high: +x[2], low: +x[3], close: +x[4], volume: +x[5] }));
const get = async tf => kl(await this.helpers.httpRequest({ url: 'https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=' + tf + '&limit=1000', json: true }));

const S = $getWorkflowStaticData('global');
S.seen = S.seen || {}; S.last = S.last || {};
const first = !S.primed, now = Date.now() / 1000, out = [];
const push = (key, tf, title, txt, price) => {
  if (S.seen[key]) return;
  S.seen[key] = now;
  if (!first) out.push({ json: { text: '<b>Pythia · ' + tf.toUpperCase() + '</b>\\n<b>' + title + '</b>\\n' + (txt || '') + '\\nCena: ' + usd(price) } });
};

for (const tf of TFS) {
  const c = await get(tf), A = analyze(c, { par: PAR[tf], dur: DUR[tf], ext: [] }), price = c[c.length - 1].close;
  A.ev.filter(e => e.t >= now - DUR[tf] * 3 && (e.imp >= MIN_IMP || e.kind === 'forming'))
      .forEach(e => push(tf + ':' + e.t + ':' + e.title, tf, e.title, e.txt, price));
  const prev = S.last[tf];
  if (prev != null) A.levels.filter(l => l.n >= LEVEL_MIN_TOUCHES).forEach(l => {
    if (prev < l.p && price >= l.p) push(tf + ':up:' + Math.round(l.p) + ':' + Math.floor(now / 86400), tf, 'Průraz nad úroveň ' + usd(l.p), 'Úroveň s ' + dotyk(l.n) + '.', price);
    if (prev > l.p && price <= l.p) push(tf + ':dn:' + Math.round(l.p) + ':' + Math.floor(now / 86400), tf, 'Pád pod úroveň ' + usd(l.p), 'Úroveň s ' + dotyk(l.n) + '.', price);
  });
  S.last[tf] = price;
}
for (const k in S.seen) if (S.seen[k] < now - 86400 * 45) delete S.seen[k];
S.primed = true;
return out;
`;

const tgNode = (id, x) => ({ parameters: { chatId: 'SEM_DEJ_SVOJE_CHAT_ID', text: '={{ $json.text }}', additionalFields: { parse_mode: 'HTML', appendAttribution: false } }, name: 'Telegram', type: 'n8n-nodes-base.telegram', typeVersion: 1.2, position: [x, 0], id, credentials: { telegramApi: { id: '', name: 'Telegram account' } } });

const alerts = {
  name: 'Pythia – upozornění',
  nodes: [
    { parameters: { rule: { interval: [{ field: 'minutes', minutesInterval: 15 }] } }, name: 'Každých 15 minut', type: 'n8n-nodes-base.scheduleTrigger', typeVersion: 1.2, position: [0, 0], id: 'a1b2c3d4-0001-4000-8000-000000000001' },
    { parameters: { jsCode: alertCode }, name: 'Pythia analýza', type: 'n8n-nodes-base.code', typeVersion: 2, position: [260, 0], id: 'a1b2c3d4-0002-4000-8000-000000000002' },
    tgNode('a1b2c3d4-0003-4000-8000-000000000003', 520)
  ],
  connections: {
    'Každých 15 minut': { main: [[{ node: 'Pythia analýza', type: 'main', index: 0 }]] },
    'Pythia analýza': { main: [[{ node: 'Telegram', type: 'main', index: 0 }]] }
  },
  settings: { executionOrder: 'v1' }
};
writeFileSync(new URL('../n8n/pythia-alerts.json', import.meta.url), J(alerts, null, 2));
console.log('OK: n8n/pythia-alerts.json');

/* ---------- 2) papírový bot ---------- */
const botCode = `// PYTHIA – papírový bot (vygenerováno z js/analysis.js, js/plan.js, js/bot.js – needitovat ručně)
${core}
${block('plan.js')}
${block('bot.js')}
const PAR = ${J(PAR)};
const DUR = ${J(DUR)};
const PLAN = ${J(PLAN)};
const SCORE = ${J(SCORE)};
const KELLY = ${J(KELLY)};
const EDGE = ${J(EDGE)};
const DERIV = ${J(DERIV)};
const LEVELS = ${J(LEVELS)};
const BOT = ${J(BOT)};
const BRANCH = ${J(SYNC.branch)};

const now = Math.floor(Date.now() / 1000), day = Math.floor(now / 86400);
const http = url => this.helpers.httpRequest({ url, json: true, timeout: 15000 });
const kl = k => k.map(x => ({ time: x[0] / 1000, open: +x[1], high: +x[2], low: +x[3], close: +x[4], volume: +x[5] }));
const get = (tf, limit = 1000, end) => http('https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=' + tf + '&limit=' + limit + (end ? '&endTime=' + end : '')).then(kl);
const b64dec = s => typeof Buffer !== 'undefined' ? Buffer.from(s, 'base64').toString('utf8') : decodeURIComponent(escape(atob(s.replace(/\\n/g, ''))));
const b64enc = s => typeof Buffer !== 'undefined' ? Buffer.from(s, 'utf8').toString('base64') : btoa(unescape(encodeURIComponent(s)));

// 1) stav z GitHubu (pythia-data/paper.json); 404 = první běh
const inp = $input.first().json;
let st, sha = null;
if (inp.content) { st = JSON.parse(b64dec(inp.content)); sha = inp.sha; }
else if (inp.message === 'Not Found') st = botInit(BOT, now);
else throw new Error('GitHub: ' + (inp.message || 'paper.json nejde načíst') + ' – zkontroluj credential „GitHub pythia-data“.');

// 2) trh: 15min (vyhodnocení obchodů), 4H / 1D / 1W (skóre a plán), Fear & Greed, funding (deriváty do skóre)
const [bars, c4h, c1d, c1w, fgj, fr] = await Promise.all([get('15m'), get('4h'), get('1d'), get('1w'),
  http('https://api.alternative.me/fng/?limit=1').catch(() => null),
  http('https://fapi.binance.com/fapi/v1/fundingRate?symbol=BTCUSDT&limit=1000').catch(() => [])]);
const price = bars[bars.length - 1].close, fg = fgj && fgj.data && fgj.data[0] ? +fgj.data[0].value : null;
const derEv = derivEvents({ fund: fr.map(x => ({ t: Math.floor(x.fundingTime / 1000), r: +x.fundingRate })) }, DERIV);
const A1d = analyze(c1d, { par: PAR['1d'], dur: DUR['1d'], ext: derEv });
const A4h = analyze(c4h, { par: PAR['4h'], dur: DUR['4h'], ext: [] });
const A1w = analyze(c1w, { par: PAR['1w'], dur: DUR['1w'], ext: [] });
enrichLevels(A1d, c1d, A1w.levels.map(l => ({ ...l, src: '1W' })), c1d[c1d.length - 1].close, LEVELS.roundStep);
const PS = pythiaScore({ '4h': { A: A4h, c: c4h }, '1d': { A: A1d, c: c1d }, '1w': { A: A1w, c: c1w } }, fg, SCORE);
const pick = computePlan(A1d, c1d, BOT.cap, 1, PS.bias).pick;

// 3) edge 1D na celé historii – jednou denně, uloží se do stavu (pro Kellyho)
let edgeNew = false;
if (!st.edge || st.edge.day !== day) {
  try {
    let all = [], end = null;
    while (all.length < EDGE.bars['1d']) {
      const k = await get('1d', 1000, end); if (!k.length) break;
      all = k.concat(all.filter(x => x.time > k[k.length - 1].time)); if (k.length < 1000) break;
      end = k[0].time * 1000 - 1;
    }
    const fund = []; let start = Date.now() - DERIV.fundDays * 86400000;
    for (let q = 0; q < 10; q++) {
      const a = await http('https://fapi.binance.com/fapi/v1/fundingRate?symbol=BTCUSDT&limit=1000&startTime=' + start);
      if (!a.length) break; a.forEach(x => fund.push({ t: Math.floor(x.fundingTime / 1000), r: +x.fundingRate }));
      if (a.length < 1000) break; start = a[a.length - 1].fundingTime + 1;
    }
    const A2 = analyze(all, { par: PAR['1d'], dur: DUR['1d'], ext: derivEvents({ fund }, DERIV) }), H = EDGE.mainH;
    st.edge = { day, bars: all.length, rows: edgeStats(all, A2.ev, EDGE.hz).rows.map(r => ({ group: r.group, dir: r.dir, n: r.n, [H]: r[H] && { win: r[H].win, payoff: r[H].payoff, avg: r[H].avg } })) };
    edgeNew = true;
  } catch (e) { /* zkusí se příště, Kelly zatím ze starých dat */ }
}

// 4) Kelly a krok bota
const groups = PS.parts.filter(p => p.text.endsWith('(1D)')).map(p => p.text.slice(0, -5));
const done = st.trades.filter(t => t.status === 'closed' && t.r != null);
const kelly = pick ? kellyFrom(done, groups, st.edge && st.edge.rows, pick, KELLY, EDGE.minN, EDGE.mainH) : null;
const res = botStep(st, { bars, price, score: PS, pick, kelly, tf: BOT.tf }, BOT, now);
const save = res.changed || edgeNew;
const body = { message: 'Pythia bot: ' + new Date(now * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' UTC', branch: BRANCH,
  content: b64enc(JSON.stringify({ ...res.st, updated: new Date(now * 1000).toISOString() }, null, 1)) };
if (sha) body.sha = sha;
return [{ json: { save, body, msgs: res.msgs, why: res.st.last.why, score: PS.score, price } }];
`;

const ghUrl = 'https://api.github.com/repos/' + SYNC.owner + '/' + SYNC.repo + '/contents/' + SYNC.paperPath;
const ghAuth = { authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth', sendHeaders: true,
  headerParameters: { parameters: [{ name: 'Accept', value: 'application/vnd.github+json' }, { name: 'X-GitHub-Api-Version', value: '2022-11-28' }] } };
const ghCred = { httpHeaderAuth: { id: '', name: 'GitHub pythia-data' } };
const bot = {
  name: 'Pythia – paper bot',
  nodes: [
    { parameters: { rule: { interval: [{ field: 'minutes', minutesInterval: 15 }] } }, name: 'Každých 15 minut', type: 'n8n-nodes-base.scheduleTrigger', typeVersion: 1.2, position: [0, 0], id: 'b1b2c3d4-0001-4000-8000-000000000001' },
    { parameters: { url: ghUrl + '?ref=' + SYNC.branch, ...ghAuth, options: { response: { response: { neverError: true } } } }, name: 'Načíst stav', type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: [220, 0], id: 'b1b2c3d4-0002-4000-8000-000000000002', credentials: ghCred },
    { parameters: { jsCode: botCode }, name: 'Paper bot', type: 'n8n-nodes-base.code', typeVersion: 2, position: [440, 0], id: 'b1b2c3d4-0003-4000-8000-000000000003' },
    { parameters: { jsCode: 'return $input.all().filter(i => i.json.save).map(i => ({ json: i.json.body }));' }, name: 'Je co uložit?', type: 'n8n-nodes-base.code', typeVersion: 2, position: [660, -100], id: 'b1b2c3d4-0004-4000-8000-000000000004' },
    { parameters: { method: 'PUT', url: ghUrl, ...ghAuth, sendBody: true, specifyBody: 'json', jsonBody: '={{ JSON.stringify($json) }}', options: {} }, name: 'Uložit stav', type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: [880, -100], id: 'b1b2c3d4-0005-4000-8000-000000000005', credentials: ghCred },
    { parameters: { jsCode: 'return $input.all().flatMap(i => (i.json.msgs || []).map(text => ({ json: { text } })));' }, name: 'Zprávy', type: 'n8n-nodes-base.code', typeVersion: 2, position: [660, 100], id: 'b1b2c3d4-0006-4000-8000-000000000006' },
    { ...tgNode('b1b2c3d4-0007-4000-8000-000000000007', 880), position: [880, 100] }
  ],
  connections: {
    'Každých 15 minut': { main: [[{ node: 'Načíst stav', type: 'main', index: 0 }]] },
    'Načíst stav': { main: [[{ node: 'Paper bot', type: 'main', index: 0 }]] },
    'Paper bot': { main: [[{ node: 'Je co uložit?', type: 'main', index: 0 }, { node: 'Zprávy', type: 'main', index: 0 }]] },
    'Je co uložit?': { main: [[{ node: 'Uložit stav', type: 'main', index: 0 }]] },
    'Zprávy': { main: [[{ node: 'Telegram', type: 'main', index: 0 }]] }
  },
  settings: { executionOrder: 'v1' }
};
writeFileSync(new URL('../n8n/pythia-bot.json', import.meta.url), J(bot, null, 2));
console.log('OK: n8n/pythia-bot.json');
