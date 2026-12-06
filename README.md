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
js/trades.js            deník obchodů (localStorage)
js/sync.js              synchronizace deníku přes soukromý repo pythia-data (obchody.json)
js/bot.js               papírový bot – pravidla v1 (čisté funkce, běží v n8n)
js/app.js               propojení UI
sw.js, manifest.webmanifest, icons/   instalace na plochu
n8n/pythia-alerts.json  workflow: každých 15 min → analýza → Telegram
n8n/pythia-bot.json     workflow: papírový bot každých 15 min → pythia-data/paper.json + Telegram
tools/paper-bot.mjs     papírový bot pro GitHub Actions (.github/workflows/paper-bot.yml)
tools/build-n8n.mjs     přegeneruje oba n8n workflowy z js/analysis.js, js/plan.js, js/bot.js
```

## Nasazení

Běží na https://libkrajca-sketch.github.io/pythia/ (GitHub Pages, repo `libkrajca-sketch/pythia`).

- Lokální složka: `C:\Users\libkr\Documents\pythia` (propojená s GitHubem přes `propojit.bat`, jednorázově).
- Každá změna: spustit `nahrat.bat` → git add + commit + push → web se obnoví za 1–2 minuty.
- iPhone: Safari → **Sdílet → Přidat na plochu.**
- Deník obchodů: v appce Obchody → Synchronizace → vložit klíč (fine-grained token jen pro `pythia-data`, Contents: Read and write).
  Na PC `obchody.bat` → složka `Dokumenty\pythia-data\obchody.json`.

## Upozornění na Telegram (n8n)

1. V Telegramu napiš **@BotFather → /newbot**, ulož token.
2. Napiš svému botovi cokoli a zjisti chat ID (např. přes @userinfobot).
3. V n8n: **Import from File → `n8n/pythia-alerts.json`**.
4. V nodu Telegram přidej credential s tokenem a místo `SEM_DEJ_SVOJE_CHAT_ID` dej svoje chat ID.
5. Workflow **aktivuj** (ruční spuštění si nepamatuje, co už poslal – to umí jen aktivní workflow).

První běh jen označí staré signály jako viděné, nic nepošle. Pak hlásí:
silné signály s důležitostí ≥ 4, tvořící se pattern, průraz úrovně s ≥ 3 dotyky (4H a 1D).

Po změně `js/analysis.js` nebo prahů spusť `node tools/build-n8n.mjs` a workflow znovu importuj.

## Papírový bot (GitHub Actions, zdarma)

Obchoduje bez peněz podle pravidel v1 (`BOT` v `js/config.js`), stav ukládá do `pythia-data/paper.json`, zprávy posílá na Telegram.
Běží na GitHubu každých 15 min (`.github/workflows/paper-bot.yml` → `tools/paper-bot.mjs`), PC nemusí být zapnuté.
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
- Alternativa: `n8n/pythia-bot.json` (stejná logika pro n8n, generuje `tools/build-n8n.mjs`).

## Co dál

- [ ] Doladit výběr preferované varianty Long/Short (`computePlan` v `js/plan.js`, `PLAN` v configu)
- [ ] Fáze 2: zprávy (CryptoPanic + RSS) → Claude skóre → nové fundament značky
- [ ] Toky do ETF, funding, open interest
- [ ] Vyhodnocení edge: výnosy 1/3/7/30 svíček po každém typu značky
