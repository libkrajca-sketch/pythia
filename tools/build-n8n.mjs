// Vygeneruje n8n/pythia-alerts.json ze stejné analýzy, jakou používá appka.
// Spuštění: node tools/build-n8n.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { PAR, DUR } from '../js/config.js';

const src = readFileSync(new URL('../js/analysis.js', import.meta.url), 'utf8');
const core = src.split('// @n8n-start')[1].split('// @n8n-end')[0].replace(/^export /gm, '');

const code = `// PYTHIA – hlídač (vygenerováno z js/analysis.js, needitovat ručně)
${core}
const PAR = ${JSON.stringify(PAR)};
const DUR = ${JSON.stringify(DUR)};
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

const wf = {
  name: 'Pythia – upozornění',
  nodes: [
    { parameters: { rule: { interval: [{ field: 'minutes', minutesInterval: 15 }] } }, name: 'Každých 15 minut', type: 'n8n-nodes-base.scheduleTrigger', typeVersion: 1.2, position: [0, 0], id: 'a1b2c3d4-0001-4000-8000-000000000001' },
    { parameters: { jsCode: code }, name: 'Pythia analýza', type: 'n8n-nodes-base.code', typeVersion: 2, position: [260, 0], id: 'a1b2c3d4-0002-4000-8000-000000000002' },
    { parameters: { chatId: 'SEM_DEJ_SVOJE_CHAT_ID', text: '={{ $json.text }}', additionalFields: { parse_mode: 'HTML', appendAttribution: false } }, name: 'Telegram', type: 'n8n-nodes-base.telegram', typeVersion: 1.2, position: [520, 0], id: 'a1b2c3d4-0003-4000-8000-000000000003', credentials: { telegramApi: { id: '', name: 'Telegram account' } } }
  ],
  connections: {
    'Každých 15 minut': { main: [[{ node: 'Pythia analýza', type: 'main', index: 0 }]] },
    'Pythia analýza': { main: [[{ node: 'Telegram', type: 'main', index: 0 }]] }
  },
  settings: { executionOrder: 'v1' }
};
writeFileSync(new URL('../n8n/pythia-alerts.json', import.meta.url), JSON.stringify(wf, null, 2));
console.log('OK: n8n/pythia-alerts.json');
