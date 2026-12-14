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
```

## Nasazení

Běží na https://libkrajca-sketch.github.io/pythia/ (GitHub Pages, repo `libkrajca-sketch/pythia`).

- Lokální složka: `C:\Users\libkr\Documents\pythia` (propojená s GitHubem přes `propojit.bat`, jednorázově).
- Každá změna: spustit `nahrat.bat` → git add + commit + push → web se obnoví za 1–2 minuty.
- iPhone: Safari → **Sdílet → Přidat na plochu.**
- Deník obchodů: v appce Obchody → Synchronizace → vložit klíč (fine-grained token jen pro `pythia-data`, Contents: Read and write).
  Na PC `obchody.bat` → složka `Dokumenty\pythia-data\obchody.json`.

## Papírový bot (GitHub Actions, zdarma)

Obchoduje bez peněz podle strategií ve `STRATS` (`BOT`, `MTF`, `DON`, `COST` v `js/config.js`), každá má vlastní papírový účet, stav ukládá do `pythia-data/paper.json`. Zprávy o obchodech a chybách jsou jen v logu běhu (Actions), přehled v appce.
Běží na GitHubu (`.github/workflows/paper-bot.yml` → `tools/paper-bot.mjs`), PC nemusí být zapnuté. Vlastní plán GitHubu je à 15 min, reálně ale zhruba à 1 h;
přesné spouštění à 15 min obstarává cron-job.org (níže).
Appka ho ukazuje v kartě **Paper bot** (čte stejným klíčem jako synchronizace deníku).

Nastavení (jednou): repo `pythia` na GitHubu → **Settings → Secrets and variables → Actions → New repository secret**:
- `PYTHIA_DATA_TOKEN` = fine-grained token jen pro `pythia-data`, Contents: Read and write (povinné)
- `ANTHROPIC_API_KEY` = klíč pro denní hodnocení zpráv (nepovinné)

Pak **Actions → Pythia paper bot → Run workflow** (první běh vytvoří `paper.json`). Dál jede sám.

- Z amerických serverů GitHubu je `api.binance.com` blokované → bot bere svíčky z `data-api.binance.vision` (stejná data).
  Funding (Binance Futures) bývá blokovaný úplně → bot pak jede bez derivátových signálů (v kartě/logu „funding ne“).
- GitHub může běh o pár minut zpozdit; u veřejného repozitáře plánované běhy vypne po 60 dnech bez commitu (pošle e-mail, stačí znovu povolit).
- Vypnutí: `BOT.enabled = false` + `nahrat.bat`, nebo Actions → Pythia paper bot → **⋯ → Disable workflow**.
- Nový start od nuly: smazat `paper.json` v repozitáři `pythia-data`.
- Náklady jako na Binance USDⓈ-M: maker 0,02 % (limit, cíl), taker 0,05 % (tržně, stop) a funding za držení pozice (`COST`).
- Chyba jedné strategie nezastaví ostatní; běh se na konci označí jako chybný (červený běh v Actions, GitHub pošle e-mail).

## Přesné spouštění à 15 min (cron-job.org)

GitHub plánované běhy zdarma zpožďuje (~1 h). Hierarchii to stojí PF 1,89 → 1,59 (limit u EMA20 nestihne první dotyk, EDGE_VYSLEDKY.md → Náklady a zpoždění).
cron-job.org (zdarma) proto každých 15 min spustí workflow přes GitHub API. Plán GitHubu v workflow zůstává jako záloha (běhy se řadí za sebe, `concurrency`).

1. **Token:** GitHub → Settings → Developer settings → Fine-grained tokens → Generate new token. Název `pythia cron`,
   Repository access: **Only select repositories → `pythia`**, Permissions → Repository → **Actions: Read and write** (nic jiného), platnost max. 1 rok.
2. **cron-job.org:** účet zdarma → Create cronjob:
   - URL: `https://api.github.com/repos/libkrajca-sketch/pythia/actions/workflows/paper-bot.yml/dispatches`
   - Schedule: Every 15 minutes
   - Advanced → Request method **POST**, Headers:
     `Authorization: Bearer <token>`, `Accept: application/vnd.github+json`, `X-GitHub-Api-Version: 2022-11-28`, `Content-Type: application/json`
   - Request body: `{"ref":"main"}`
   - Uložit → **Test run** má vrátit **204**. V Actions se objeví běh „workflow_dispatch“.
3. Kontrola po dni: Actions → Pythia paper bot – běhy à 15 min s událostí `workflow_dispatch`.
4. Token vyprší za rok → obnovit (Regenerate) a vložit do cron-job.org (spolu s ostatními tokeny v 12/2027).

## Co dál

Aktuální stav a další kroky jsou v `PYTHIA_STAV.md`.
