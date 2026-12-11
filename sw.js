// Pythia – service worker: appka se otevře i offline (poslední stav), data jdou vždy ze sítě.
// Do cache jen soubory appky (GET z vlastní domény, úspěšné odpovědi). API (Binance, GitHub, OKX, TFTC, RSS…) se nikdy necachuje –
// GitHub odpovědi nesou soukromý deník a stav bota a každá má unikátní adresu (&t=…), cache by rostla bez omezení.
const CACHE = 'pythia-v34';
const SHELL = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/config.js', 'js/analysis.js', 'js/data.js', 'js/plan.js', 'js/chart.js', 'js/alerts.js', 'js/trades.js', 'js/sync.js',
  'js/vendor/lightweight-charts-4.2.0.js', 'manifest.webmanifest', 'icons/icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin) return;   // cizí domény a zápisy jdou přímo do sítě
  // cache: 'no-cache' = vždy se zeptat serveru na novou verzi (jinak prohlížeč drží staré soubory až 10 min)
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok && r.type === 'basic') { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {}); }
    return r;
  }).catch(() => caches.match(e.request)));
});
