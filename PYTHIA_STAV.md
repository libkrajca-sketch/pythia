# Pythia – stav projektu (5. 12. 2026)

## Co to je
Osobní mobilní PWA jen pro Bitcoin. Graf 4H / 1D / 1W, automatické značky ve třech vrstvách
(technika, fundament, sentiment), zakreslené silné patterny, důležité úrovně, plán Long/Short
podle kapitálu a upozornění (v appce + Telegram přes n8n).

## Rozhodnutí
- Jen BTC/USDT, data Binance (REST + WebSocket), Fear & Greed z alternative.me.
- Hlavní timeframe D1, navíc 4H a 1W.
- PWA na GitHub Pages, přidaná na plochu iPhonu. Žádný App Store.
- Graf: TradingView Lightweight Charts 4.2.0.
- Analýza = čisté funkce v js/analysis.js, sdílené s n8n (tools/build-n8n.mjs).
- Plán obchodu = mechanická pravidla (úrovně + ATR), ne investiční doporučení.
- Upozornění: v appce jen když je otevřená; na pozadí hlídá n8n každých 15 min → Telegram.

## Hotovo
- Kostra appky, moduly, manifest, service worker, ikony
- Detekce: MA cross, průlom/průraz 60 svíček, konsolidace → break, dvojitý vrchol/dno,
  trojúhelníky a klíny (vč. tvořících se), důležité úrovně
- Plán Long/Short, upozornění v appce, n8n workflow

- 5. 12. 2026: nasazeno na GitHub Pages – https://libkrajca-sketch.github.io/pythia/
  (repo libkrajca-sketch/pythia), živá data z Binance ověřena

## Známé problémy
- Graf je přeplněný: popisky značek se překrývají (hlavně u starších svíček)
- Při nových minimech chybí úroveň pod cenou → plán použije nouzovou hodnotu (−6 %)

## Další kroky
1. Přidat na plochu iPhonu a otestovat
2. Pročistit graf (popisky jen u nejdůležitějších / nejnovějších značek)
3. Napojit n8n + Telegram bota
4. Doladit výběr preferované varianty Long/Short
5. Fáze 2: zprávy → Claude skóre, ETF toky, funding, open interest
6. Vyhodnocení edge podle typu značky
