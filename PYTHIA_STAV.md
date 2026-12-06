# Pythia – stav projektu (6. 12. 2026)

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

- 5. 12. 2026 20:55: HOTOVO a nasazeno – úrovně R1/R2/S1/S2 (role, síla = tloušťka, poslední dotyk, ATH, psychologické úrovně),
  vizuál patternů přes primitive (výplň, název, průraz, cíl jen u nejnovějšího, zeslabení starších, tečky, hlídání překryvů popisků),
  kompaktní mobilní hlavička (grid), osa bez desetin, barva ceny podle denní změny (UI.priceColor). Ověřeno v prohlížeči desktop + mobil.

- 5. 12. 2026 21:20: úrovně pod/nad cenou doplněné z 1W (S1·1W) a kulatých čísel (○, LEVELS.roundStep);
  skrývání obchodů v grafu (u otevřených i v historii); SYNCHRONIZACE deníku přes soukromý repo libkrajca-sketch/pythia-data
  (obchody.json, js/sync.js, klíč = fine-grained token jen pro pythia-data, Contents R/W, uložený jen v zařízení).
  Na PC: obchody.bat → Dokumenty\pythia-data, nahrat.bat stahuje i deník. Ověřeno PC ↔ iPhone.

- 5. 12. 2026 21:30: VYHODNOCENÍ EDGE – karta „Edge signálů“ (edgeStats v analysis.js, fetchKlinesAll v data.js, EDGE v configu),
  historie 1D od 2017, 4H 5000 svíček, 1W celá. Výsledky prvního běhu v EDGE_VYSLEDKY.md.

- 5. 12. 2026 21:35: PYTHIA SKÓRE v1 (pythiaScore v analysis.js, SCORE v configu): trend MA50/MA200 na 4H/1D/1W (60 %),
  čerstvé signály vážené podle edge (30 %), Fear & Greed kontra (10 %). Karta + štítek v hlavičce, semafor TF,
  plán bere preferovanou stranu ze skóre (≥60 Long, ≤40 Short, mezi = neutrál). Živě ověřeno: 37 · Short (4H ▼, 1D ▼, 1W ■).

- 5. 12. 2026 21:40: KELLY ½ (kellyPct v plan.js, KELLY v configu, payoff v edgeStats): zdroj = deník (≥10 obchodů) nebo edge
  čerstvého 1D signálu; volba „Kelly ½“ v riziku; strop 3 %. Edge 1D se počítá na pozadí při startu.
  Živě: Short (skóre 37) „bez edge“ (Průraz ↓: úspěšnost shortu 37 %, zisk/ztráta 0,89), Long 3 % (63 %, 1,13) – konflikt trend vs. návrat po průrazu.
  Pozor: malé vzorky (20×) → Kelly často naráží na strop; zvážit fraction 0,25 nebo zmenšení W k 50 % podle počtu výskytů.

**5. 12. 2026 ~22:00 – Kelly ¼ + shrinkage, deriváty (čeká na nahrat.bat):**
- Kelly: f = W − (1−W)/R, W a R se stahují k neutrálu podle n/(n+shrinkN) (shrinkN 20), z toho ¼ (KELLY.fraction), strop 3 %.
- Deriváty z Binance Futures (fapi): funding (historie ~1500 dní), OI a long/short účty (Binance dává jen 30 dní).
  Nová vrstva „Deriváty“ (fialová): extrémní kladný/záporný funding, skok/propad OI, přeplněné longy/shorty (L/S).
  Prahy v config DERIV. Karta „Deriváty“: funding teď (8 h + ročně), Ø 7 dní, OI 7/30 dní, výklad cena×OI, L/S.
  Události jdou i do edge (vyhodnotí se po nasbírání dat). analysis.js změněn → n8n přegenerováno. SW pythia-v12.
- Ověřeno živě 21:45: CORS z fapi funguje, karta Deriváty OK (funding 0,0057 %, OI 7 dní −10 %, L/S 3,33 přeplněné longy).
  Oprava: Binance s endTime vrací jen 500 záznamů → stránkování fundingu přes startTime (historie ~4 roky). SW pythia-v13.
- 21:50: prahy fundingu sníženy (0,05 % → 0,02 %, −0,02 % → −0,005 % / 8 h, denní průměr) – za 4 roky ~15 resp. ~17 epizod
  místo 5 a 1, aby edge měl vzorek. SW pythia-v14.
- 21:55: edge fundingu (7 dní): záporný 17× 71 % +2,4 % (kontra ↑ funguje); vysoký 15× – cena rostla v 73 %, Ø +3,5 %
  → přeznačeno na „Vysoký funding ↑“ (pokračování trendu). Obě značky v SCORE.signals s vahou 0,5 (malý vzorek). SW pythia-v15.

**5. 12. 2026 ~22:15 – graf a obchody (čeká na nahrat.bat, SW pythia-v16):**
- DETAIL ZNAČKY: ťuknutí do grafu (nebo na událost v seznamu) → panel pod grafem: název, vrstva, datum, směr, popis,
  obecný výklad typu značky, edge daného signálu z karty Edge (počet, úspěšnost, Ø, edge), změna ceny od signálu.
  Bez značky ukáže OHLC svíčky. Tlačítko „⏰ Alarm na X $“ podle místa ťuknutí.
- CENOVÉ ALARMY (alerts.js): jednorázové, nad/pod podle aktuální ceny, v kartě Upozornění (zadat cenu / smazat),
  v grafu modrá čárkovaná čára ⏰ (CHART.alarmColor). Kontrola při každém ticku WebSocketu.
- STATISTIKY + KŘIVKA KAPITÁLU: profit factor, Ø zisk/ztráta, max. propad, nejdelší série ztrát; SVG křivka od kapitálu z plánu.
- SPRÁVA OBCHODU: „SL na vstup“ (breakeven, jen když je obchod v zisku), „Zavřít 50 %“ (TRADES.partialPct, uloží se do t.parts,
  připočte se k výslednému P&L a R), „Zavřít vše“.
- Oprava: barevná čísla ve statistikách byla malá (CSS .tstats span). Ověřeno headless (demo data, 390 px): bez chyb.

- Ověřeno živě 22:00: detail značky (ťuknutí do grafu) a cenové alarmy OK.

**5. 12. 2026 ~22:10 – vstup z grafu, zóny, volume profile (čeká na nahrat.bat, SW pythia-v17):**
- VSTUP Z GRAFU: v detailu po ťuknutí „Long od X“ / „Short od X“ – přichytí se k nejbližší úrovni (PLAN.clickSnap 2 %),
  planAt() v plan.js: vstup = úroveň (u ceny tržně), SL za zónu + slAtr × ATR, cíle = další úrovně / ATR; otevře formulář obchodu s R:R.
- ZÓNY ÚROVNÍ: pásmo kolem R1/R2/S1/S2 (šířka PAR[tf].cl, sytost podle počtu dotyků, LEVELS.zoneRgb/zoneAlpha); čáry s popisky zůstávají.
- VOLUME PROFILE: objem podle ceny za viditelnou část grafu, vpravo, POC oranžově (VPROFILE v configu), přepínač „Objem dle ceny“.
- Kreslí nový primitive createBackdropPrimitive (pod svíčkami). Oprava: L/S poměr s desetinnou čárkou (analysis.js → n8n přegenerováno).

- Ověřeno živě 22:05: zóny, volume profile, vstup z grafu OK. Oprava: planAt bral cíl i ~50 % daleko → stejný limit
  vzdálenosti úrovní jako hlavní plán (maxLevelAtr / maxLevelPct), jinak ATR. SW pythia-v18.

**6. 12. 2026 – PAPER BOT v1 (čeká na nahrat.bat + nastavení v n8n):**
- Libor zvolil: nejdřív pravidla + paper trading; vstup „plán + edge“, výstup 50 % na TP1 + SL na vstup, kapitál 1 000 $, Kelly ¼ max 1 %.
- js/bot.js (čisté funkce, blok @n8n): botInit / botStep. Pravidla: jen ve směru skóre (≥60 / ≤40), preferovaný plán 1D (R:R ≥ 1,5) a Kelly > 0;
  riziko min(Kelly ¼, 1 %), pozice max 3× kapitál; limit = čekající příkaz, posouvá se s plánem, zruší se při otočení skóre / zmizení plánu / ztrátě edge;
  vyhodnocení na uzavřených 15min svíčkách + aktuální ceně (SL i cíl v jedné svíčce → SL); 50 % na TP1 → SL na vstup → zbytek TP2.
  Limity: max 1 pozice, 24 h pauza po SL, ztráta 2 % / 24 h, 5 % / 7 dní, kill-switch při propadu 20 % nebo BOT.enabled = false.
- Kelly: vlastní obchody bota (≥ 10), jinak edge čerstvého 1D signálu – edge 1D (od 2017 + funding) se počítá v n8n jednou denně a ukládá do stavu.
- n8n/pythia-bot.json (generuje tools/build-n8n.mjs): 15 min → GET paper.json (GitHub, Header Auth) → Paper bot → PUT paper.json (jen při změně / à 4 h) + Telegram.
- plan.js: kellyFrom() a enrichLevels() přesunuty z app.js (sdílí appka i bot), blok @n8n. trades.js: statsOf(). sync.js: getFile().
- Appka: karta „Paper bot“ (stav, skóre a důvod, statistiky, křivka od 1 000 $, aktivní obchod, historie, log). SW pythia-v19.
- Testy: syntaxe všech souborů, simulace botStep (limit → fill → TP1 50 % → breakeven, otočení skóre, SL → pauza 24 h),
  celý kód n8n nodu na syntetických datech. Naživo zatím neověřeno (Binance z prostředí Claude nedostupné).

## Další kroky
**6. 12. 2026 07:10 – bot přesunut na GitHub Actions (zdarma, Libor nemá placené n8n):**
- tools/paper-bot.mjs (importuje přímo js/analysis.js, plan.js, bot.js), .github/workflows/paper-bot.yml (cron */15, Run workflow ručně),
  package.json {"type":"module"}. Secrets v repu pythia: PYTHIA_DATA_TOKEN (povinný), TELEGRAM_TOKEN, TELEGRAM_CHAT_ID.
- Binance spot z GitHubu (USA) → 451, fallback data-api.binance.vision; funding (fapi) blokovaný → bot jede bez derivátových signálů (st.last.funding).
- Při chybě běhu pošle zprávu na Telegram. n8n workflow zůstává jako alternativa.

**Na řadě: přidat secrets v repu pythia + Run workflow (README → Papírový bot), ověřit první běh, pak sbírat výsledky min. 4–8 týdnů / 20+ obchodů.**
Otevřené: funding z GitHubu nejspíš nepůjde → zvážit jiný zdroj fundingu (OKX/Bybit) nebo zápis fundingu z appky.
Pak: porovnat paper výsledky s edge, rozhodnout o testnetu (fáze 2) a pak ostrém účtu (fáze 3).
Pozn.: detekce pivotů dívá 5 svíček dopředu → edge je mírně optimistický; paper trading je první čistý out-of-sample test.

**Původně: AUTOMATICKÉ OBCHODOVÁNÍ** (Libor 5. 12. 22:05 – „automatizací jsem myslel automatické obchodování“).
Navržený postup (rozhodne Libor):
1. Paper trading – bot podle pravidel zakládá obchody do deníku bez peněz, měří výsledky naživo (out-of-sample).
2. Binance Futures testnet – skutečné příkazy (vstup, SL, TP) na testovacím účtu.
3. Ostrý účet s malým kapitálem a tvrdými limity (max. riziko/obchod, denní ztráta, kill-switch).
Bot musí běžet na serveru (n8n nebo malý Node skript), ne v PWA; API klíč jen na serveru, bez práva výběru, s IP whitelistem.


**Hotovo (viz výše) – původní zadání:**
- A) Úrovně podle varianty B: na ose krátce R1/R2 (nad cenou), S1/S2 (pod cenou); v „Co teď graf říká“ role a příběh
  (prolomená podpora/rezistence, dno/vrchol z data, ATH, psychologická kulatá čísla, MA200). Síla úrovně = tloušťka čáry místo „2×“.
- B) Vizuál patternů (všech 6 bodů): 1) jemně vyplněná plocha mezi hranami (~8 % bílá), 2) název přímo u patternu,
  3) bod průrazu (kolečko + šipka), 4) cíl podle výšky formace (čárkovaná čára + „Cíl ~X“),
  5) tvořící se = plné obrysy protažené k vrcholu, starší hotové = zeslabené ~40 %, 6) tenčí čáry 1,5 px + tečky na vrcholech dvojitého vrcholu/dna.
  Řešit přes Lightweight Charts primitives (vlastní vykreslování).
- C) Pak: vyhodnocení edge → Pythia skóre + shoda 4H/1D/1W → Kelly velikost pozice → funding/OI → drobnosti (detail značky, alarmy, equity křivka).

- D) Barva ceny – zvoleno „change“ (zelená/červená), Libor může změnit v UI.priceColor.

**Kontrola 5. 12. 2026 20:10 (živý web, desktop + mobil 375 px):** bez chyb v konzoli, živá data OK, 4H/1D/1W OK
(odpočty svíček správně), plán, formulář obchodu, úrovně bez popisku OK. Opraveno (čeká na nahrat.bat):
graf na mobilu nebral stránce svislé posouvání, na mobilu méně svíček (CHART.mobileViewFactor), „ma50“ místo „MA50“ v komentáři.

**Odloženo:**
1. Napojit n8n + Telegram bota
2. Doladit výběr preferované varianty Long/Short
3. Fáze 2: zprávy → Claude skóre, ETF toky
4. Vyhodnocení edge podle typu značky
