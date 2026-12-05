# Pythia – Věštírna pro Bitcoin

Osobní PWA jen pro BTC: živý graf 4H / 1D / 1W, automatické značky (technika, fundament, sentiment),
zakreslené silné patterny, důležité úrovně, plán Long/Short podle kapitálu a upozornění.

## Struktura

```
index.html              kostra appky
css/app.css             vzhled
js/config.js            VŠECHNY parametry k ladění (prahy, plán, upozornění, fundament události)
js/analysis.js          detekce (čisté funkce) – sdílí ji appka i n8n
js/data.js              Binance REST + WebSocket, Fear & Greed, ukázková data
js/chart.js             graf (Lightweight Charts 4.2.0)
js/plan.js              plán Long/Short
js/alerts.js            upozornění v appce
js/app.js               propojení UI
sw.js, manifest.webmanifest, icons/   instalace na plochu
n8n/pythia-alerts.json  workflow: každých 15 min → analýza → Telegram
tools/build-n8n.mjs     přegeneruje n8n workflow z js/analysis.js
```

## Nasazení (GitHub Pages, zdarma, jde i z iPadu)

1. Na github.com vytvoř veřejný repozitář `pythia`.
2. **Add file → Upload files** a nahraj obsah této složky (ne složku samotnou – `index.html` musí být v kořeni).
3. **Settings → Pages → Branch: main, / (root) → Save.**
4. Za minutu běží na `https://<tvuj-ucet>.github.io/pythia/` – tam už jdou živá data z Binance.
5. V Safari: **Sdílet → Přidat na plochu.** Pythia se otevře jako appka bez lišty prohlížeče.

## Upozornění na Telegram (n8n)

1. V Telegramu napiš **@BotFather → /newbot**, ulož token.
2. Napiš svému botovi cokoli a zjisti chat ID (např. přes @userinfobot).
3. V n8n: **Import from File → `n8n/pythia-alerts.json`**.
4. V nodu Telegram přidej credential s tokenem a místo `SEM_DEJ_SVOJE_CHAT_ID` dej svoje chat ID.
5. Workflow **aktivuj** (ruční spuštění si nepamatuje, co už poslal – to umí jen aktivní workflow).

První běh jen označí staré signály jako viděné, nic nepošle. Pak hlásí:
silné signály s důležitostí ≥ 4, tvořící se pattern, průraz úrovně s ≥ 3 dotyky (4H a 1D).

Po změně `js/analysis.js` nebo prahů spusť `node tools/build-n8n.mjs` a workflow znovu importuj.

## Co dál

- [ ] Doladit výběr preferované varianty Long/Short (`computePlan` v `js/plan.js`, `PLAN` v configu)
- [ ] Fáze 2: zprávy (CryptoPanic + RSS) → Claude skóre → nové fundament značky
- [ ] Toky do ETF, funding, open interest
- [ ] Vyhodnocení edge: výnosy 1/3/7/30 svíček po každém typu značky
