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
  (repo libkrajca-sketch/pythia), živá data z Binance ověřena, appka na ploše iPhonu
- Nasazování: Claude zapíše soubory do C:\Users\libkr\Documents\pythia, Libor spustí nahrat.bat (git push)
- Pročištěný graf (MARKERS v configu), plán na novém min/max počítá cíle z ATR (fallbackAtr, maxLevelAtr)

- Patterny bílé (PATTERNS v configu), tvořící se čárkovaně
- Deník obchodů (js/trades.js): „Realizovat obchod“ z plánu, limitní/tržní vstup, automatické vyhodnocení SL/cíle,
  P&L, R, úspěšnost, historie, export CSV. Ukládá se v zařízení (localStorage).

## Známé problémy
- (zatím žádné otevřené)

## Další kroky
1. Napojit n8n + Telegram bota
2. Doladit výběr preferované varianty Long/Short
3. Synchronizace deníku obchodů mezi iPhonem a PC (např. přes n8n / Google Sheets)
4. Fáze 2: zprávy → Claude skóre, ETF toky, funding, open interest
5. Vyhodnocení edge podle typu značky
