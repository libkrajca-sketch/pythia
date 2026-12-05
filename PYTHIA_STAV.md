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

## Další kroky
**Na řadě:** Pak automatizace: n8n + Telegram (signály, cenové alarmy,
stav otevřených obchodů z pythia-data), vyhodnocení deníku na pozadí.
Později: ladit váhy SCORE podle dalších běhů edge (out-of-sample).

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
