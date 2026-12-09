# Pythia – Věštírna pro Bitcoin

Osobní PWA jen pro BTC: živý graf 4H / 1D / 1W, automatické značky (technika, fundament, sentiment),
zakreslené silné patterny, důležité úrovně, plán Long/Short podle kapitálu a upozornění.

## Struktura

```
index.html              kostra appky
css/app.css             vzhled
js/config.js            VŠECHNY parametry k ladění (prahy, plán, upozornění, fundament události)
js/analysis.js          detekce, hierarchie, Donchian, backtesty (čisté funkce) – sdílí ji appka i papírový bot
js/data.js              Binance REST + WebSocket, Fear & Greed, ukázková data
js/chart.js             graf (Lightweight Charts 4.2.0)
js/plan.js              plán Long/Short
js/alerts.js            upozornění v appce
js/trades.js            deník obchodů (localStorage)
js/sync.js              synchronizace deníku přes soukromý repo pythia-data (obchody.json)
js/bot.js               papírový bot – krok bota, poplatky, funding, limity (čisté funkce)
js/app.js               propojení UI
js/vendor/              Lightweight Charts 4.2.0 (vlastní kopie z npm místo CDN)
sw.js, manifest.webmanifest, icons/   instalace na plochu (cache jen souborů appky)
tools/paper-bot.mjs     papírový bot pro GitHub Actions (.github/workflows/paper-bot.yml – jediná kopie workflow)
tools/*-lab.mjs         laboratoře (backtesty variant; spouští se na GitHub Actions, Binance z prostředí Clauda nejde)
n8n/*.json              ARCHIV – n8n se nepoužívá (bot běží na GitHub Actions); generuje tools/build-n8n.mjs
```

## Nasazení

Běží na https://libkrajca-sketch.github.io/pythia/ (GitHub Pages, repo `libkrajca-sketch/pythia`).

- Lokální složka: `C:\Users\libkr\Documents\pythia` (propojená s GitHubem přes `propojit.bat`, jednorázově).
- Každá změna: spustit `nahrat.bat` → git add + commit + push → web se obnoví za 1–2 minuty.
- iPhone: Safari → **Sdílet → Přidat na plochu.**
- Deník obchodů: v appce Obchody → Synchronizace → vložit klíč (fine-grained token jen pro `pythia-data`, Contents: Read and write).
  Na PC `obchody.bat` → složka `Dokumenty\pythia-data\obchody.json`.

## Upozornění na Telegram (n8n) – archiv, nepoužívá se

Pozadí dnes obstarává papírový bot na GitHub Actions (níže). Návod zůstává pro případ, že by se n8n vrátilo.

1. V Telegramu napiš **@BotFather → /newbot**, ulož token.
2. Napiš svému botovi cokoli a zjisti chat ID (např. přes @userinfobot).
3. V n8n: **Import from File → `n8n/pythia-alerts.json`**.
4. V nodu Telegram přidej credential s tokenem a místo `SEM_DEJ_SVOJE_CHAT_ID` dej svoje chat ID.
5. Workflow **aktivuj** (ruční spuštění si nepamatuje, co už poslal – to umí jen aktivní workflow).

První běh jen označí staré signály jako viděné, nic nepošle. Pak hlásí:
silné signály s důležitostí ≥ 4, tvořící se pattern, průraz úrovně s ≥ 3 dotyky (4H a 1D).

Po změně `js/analysis.js` nebo prahů spusť `node tools/build-n8n.mjs` a workflow znovu importuj.

## Papírový bot (GitHub Actions, zdarma)

Obchoduje bez peněz podle strategií ve `STRATS` (`BOT`, `MTF`, `DON`, `COST` v `js/config.js`), každá má vlastní papírový účet, stav ukládá do `pythia-data/paper.json`, zprávy posílá na Telegram.
Běží na GitHubu každých 15 min (ve skutečnosti GitHub spouští zhruba à 1 h) (`.github/workflows/paper-bot.yml` → `tools/paper-bot.mjs`), PC nemusí být zapnuté.
Appka ho ukazuje v kartě **Paper bot** (čte stejným klíčem jako synchronizace deníku).

Nastavení (jednou): repo `pythia` na GitHubu → **Settings → Secrets and variables → Actions → New repository secret**:
- `PYTHIA_DATA_TOKEN` = fine-grained token jen pro `pythia-data`, Contents: Read and write (povinné)
- `TELEGRAM_TOKEN` = token bota od @BotFather, `TELEGRAM_CHAT_ID` = tvoje chat ID (nepovinné)

Pak **Actions → Pythia paper bot → Run workflow** (první běh vytvoří `paper.json`). Dál jede sám.

- Z amerických serverů GitHubu je `api.binance.com` blokované → bot bere svíčky z `data-api.binance.vision` (stejná data).
  Funding (Binance Futures) bývá blokovaný úplně → bot pak jede bez derivátových signálů (v kartě/logu „funding ne“).
- GitHub může běh o pár minut zpozdit; u veřejného repozitáře plánované běhy vypne po 60 dnech bez commitu (pošle e-mail, stačí znovu povolit).
- Vypnutí: `BOT.enabled = false` + `nahrat.bat`, nebo Actions → Pythia paper bot → **⋯ → Disable workflow**.
- Nový start od nuly: smazat `paper.json` v repozitáři `pythia-data`.
- Náklady jako na Binance USDⓈ-M: maker 0,02 % (limit, cíl), taker 0,05 % (tržně, stop) a funding za držení pozice (`COST`).
- Chyba jedné strategie nezastaví ostatní; běh se na konci označí jako chybný a pošle zprávu.

## Co dál

- [ ] Doladit výběr preferované varianty Long/Short (`computePlan` v `js/plan.js`, `PLAN` v configu)
- [ ] Fáze 2: zprávy (CryptoPanic + RSS) → Claude skóre → nové fundament značky
- [ ] Toky do ETF, funding, open interest
- [ ] Vyhodnocení edge: výnosy 1/3/7/30 svíček po každém typu značky
