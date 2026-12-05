// Pythia – service worker: appka se otevře i offline (poslední stav), data jdou vždy ze sítě.
const CACHE = 'pythia-v18';
const SHELL = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/config.js', 'js/analysis.js', 'js/data.js', 'js/plan.js', 'js/chart.js', 'js/alerts.js', 'js/trades.js', 'js/sync.js', 'manifest.webmanifest', 'icons/icon-192.png',
  'https://cdn.jsdelivr.net/npm/lightweight-charts@4.2.0/dist/lightweight-charts.standalone.production.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.hostname.includes('binance') || u.hostname.includes('alternative.me')) return; // živá data nikdy z cache
  // cache: 'no-cache' = vždy se zeptat serveru na novou verzi (jinak prohlížeč drží staré soubory až 10 min)
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});
