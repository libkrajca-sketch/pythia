# Pythia – stav projektu (14. 12. 2026, 14:40)

## Co to je
Osobní mobilní PWA jen pro Bitcoin. Graf 4H / 1D / 1W, automatické značky ve třech vrstvách
(technika, fundament, sentiment), zakreslené silné patterny, důležité úrovně, plán Long/Short
podle kapitálu, upozornění v appce a papírový bot (GitHub Actions → pythia-data + Telegram).

## Rozhodnutí
- Jen BTC/USDT, data Binance (REST + WebSocket), Fear & Greed z alternative.me.
- Hlavní timeframe D1, navíc 4H a 1W.
- PWA na GitHub Pages, přidaná na plochu iPhonu. Žádný App Store.
- Graf: TradingView Lightweight Charts 4.2.0.
- Analýza = čisté funkce v js/analysis.js, sdílené appkou a papírovým botem (tools/paper-bot.mjs). n8n SMAZÁNO (14. 12.), Telegram se dělat NEBUDE.
- Zdroj pravdy pro kód = repo libkrajca-sketch/pythia (veřejné). Projekt na claude.ai drží jen STAV, EDGE, README a audit.
- Plán obchodu = mechanická pravidla (úrovně + ATR), ne investiční doporučení.
- Upozornění: jen v appce, když je otevřená. Papírový bot na GitHub Actions (spouštění cron-job.org à 15 min, záloha cron GitHubu) → stav v pythia-data, zprávy jen v logu běhu.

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
**▶ OTEVŘENÉ (14. 12. 2026):**
1. ✅ 14. 12. 14:31 cron-job.org nastaven (úloha „Pythia bot“, à 15 min), test 204, běh workflow_dispatch na GitHubu zelený. Token `pythia cron` platí do 13. 12. 2027.
   Pozn.: plán GitHubu reálně spouštěl bota jen pár× denně (12.–14. 12.: 20:18, 08:47, 00:20 UTC) → cron-job.org je nutnost. Zítra zkontrolovat běhy à 15 min v Actions.
2. Po ověření cron-job.org: laťku MTF.expect přepočítat z varianty D (zpoždění 1 h) na C (bez zpoždění) – nový běh cost-lab jen od 2023.
3. ✅ 14. 12. instrukce projektu na claude.ai aktualizované (GitHub Actions + cron-job.org, bez n8n a Telegramu).
4. Čekat na data: paper bot 20–30 obchodů (Hierarchie / Donchian / soubor) → Shorty, filtr úrovní, walk-forward varianta; edge zpráv a ETF ~3/2027.
5. Před testnetem ověřit Binance Futures pro retail z ČR/EU. Tokeny (Pythia, n8n pythia-bot, pythia cron) obnovit na začátku 12/2027.

**14. 12. 2026 19:05 – DETAIL OBCHODU (Libor „chci rozkliknout obchod, vidět % do TP a SL“, SW pythia-v40):**
- Karta Obchody: ťuknutí na hlavičku obchodu (šipka ▾) rozbalí detail. Stav rozbalení se pamatuje v zařízení (localStorage pythia.topen).
- Detail: cena teď + aktuální R, do vstupu (čekající), do cíle (1 a 2), do SL – vždy cena, % pohybu od aktuální ceny a vzdálenost v $;
  pruh SL → cíl s polohou ceny (oranžová tečka) a vstupu (čárka), „cesta k cíli X %“; od vstupu % k cíli / SL a R:R; P&L na SL a na cíli po poplatcích; datum.
- Ověřeno headless 390 px (demo data, otevřený i čekající Short), bez chyb v konzoli.

**14. 12. 2026 – ÚKLID + EDGE (Libor: „Telegram vůbec dělat nebudeme“, „další body můžeme“, SW pythia-v39):**
- Kontrola na iPhonu (RSI, Fibonacci, plán v34–v37, ovládání grafu) – Libor: hotovo.
- TELEGRAM odstraněn: paper-bot.mjs (zprávy bota a chyby jen do logu běhu, report()), workflow bez TELEGRAM_* secrets, README. Secrets TELEGRAM_* v repu nejsou potřeba.
- n8n SMAZÁNO: n8n/*.json, tools/build-n8n.mjs, značky @n8n-start/@n8n-end v analysis.js, plan.js, bot.js. Pravidlo „po změně analysis.js přegeneruj n8n“ už neplatí.
  Poznámka v kartě Upozornění opravena (žádné n8n). V gitu zůstává historie, kdyby bylo potřeba.
- CRON-JOB.ORG připraveno: workflow_dispatch už existuje, návod v README („Přesné spouštění à 15 min“), cron GitHubu ve workflow zůstává jako záloha.
  Čeká na Libora (token + účet). Očekávaný přínos: hierarchie PF ~1,59 → ~1,89 (cost-lab varianta C vs. D).
- EDGE PŘEPOČTEN po opravě detekce (tools/edge-lab.mjs, větev lab-edge, výsledky v EDGE_VYSLEDKY.md): Dvojitý vrchol ↓ +7,2 % → +3,2 %, Průraz 60 ↓ a Dvojité dno ↑ bez edge,
  Sweep minima 60 ↑ na 1D −5,7 % (t −2,95, obě půlky) = pokračování dolů. SCORE.signals: Dvojitý vrchol −2, Průlom 60 ↑ 1, Sweep minima −1, Sweep maxima +0,5, funding 0,5 / 0,5
  (Průraz 60 a Dvojité dno vyřazeny). Ovlivňuje jen kartu Pythia skóre; plán i bot jedou podle hierarchie.
- Ověřeno: syntaxe všech js/tools, DRY_RUN bota s mock daty (všechny 3 strategie), pythiaScore s novými skupinami. Větev lab-edge = archiv.

**12. 12. 2026 16:45 – RSI + FIBONACCI (Libor „přidej všechny a udělej test“, SW pythia-v38):**
- GRAF: RSI(14) pásmo pod svíčkami (vlastní osa 0–100, čáry 30 / 50 / 70, RSIV v configu), Fibonacci posledního pohybu (fibLeg, PAR[tf].fib: okno 120 svíček 4H/1D,
  104 1W; návraty 0,382–0,786 + extenze 1,272 / 1,618, růžově, FIB v configu; ořízne se nad RSI pásmem). Přepínače „RSI“ a „Fibonacci“.
  „Co teď graf říká“: hodnota RSI a mezi kterými fib úrovněmi je cena + shoda s úrovní. Detail svíčky ukazuje RSI.
- ÚROVNĚ: R/S nebo swing do PAR.cl × fib.tag (0,5) od fib návratu má popisek „+fib“ (graf, řádek pod plánem). Zónu NEzesiluje (test níž).
- UDÁLOSTI (analyze, @n8n): RSI z přeprodání ↑ / z překoupení ↓ (návrat přes 30 / 70), RSI divergence ↑ / ↓ (dva potvrzené pivoty, značka až po potvrzení – bez pohledu
  do budoucnosti, ověřeno). imp 3 → seznam + malá značka + karta Edge, ne upozornění, skóre, hierarchie ani bot.
- PLÁN: planTargets umí cíl z fib extenze místo náhradního ATR (PLAN.fibTarget) – po testu VYPNUTO. Hierarchie umí h4.entry 'fib' / 'emafib' – jen laboratoř, výchozí 'limit'.
- TEST (tools/fib-rsi-lab.mjs, GitHub Actions, detail v EDGE_VYSLEDKY.md): RSI události bez edge (1D výstup z překoupení = spíš momentum nahoru); fib návraty drží
  hůř než kontrolní poměry (1D 42 vs. 47 %), shoda s R/S nepomáhá; extenze nejsou lepší cíl; fib vstup v hierarchii horší než EMA20 (PF 0,85–1,30 vs. 1,59).
  → RSI a Fibonacci zůstávají jen jako informace v grafu. Hierarchie a bot beze změny (kontrolní PF 1,59 = cost-lab D).
- Ověřeno: syntaxe, syntetické svíčky (události, fib, plán, backtest 3 variant), laboratoř s mock daty, appka headless 390 px (demo data, bez chyb kromě blokované sítě).
  n8n přegenerováno. Živá data v appce NEOVĚŘENA (Binance z prostředí Claude nejde) → Libor zkontroluje na iPhonu RSI pásmo a fib čáry na 4H / 1D / 1W.
- Větev lab-fib (laboratoř + výsledky) zůstává jako archiv, do main nejde workflow lab.yml.

**12. 12. 2026 10:10 – DYNAMICKÝ KAPITÁL PRO VELIKOST POZICE (Libor „chci aby to bylo dynamické“, SW pythia-v37):**
- Dřív: velikost = kapitál z pole × riziko % / |vstup − SL|, kapitál pevný. Nově PLAN.capMode = 'equity' (app.js capNow): kapitál = počáteční kapitál (pole přejmenováno)
  + uzavřený P&L deníku + vybrané části otevřených obchodů − riziko otevřených a čekajících obchodů (vstup → aktuální SL, SL na vstupu = 0; PLAN.capOpenRisk).
- Platí pro plán, Kelly, vstup z grafu (planAt) i „Realizovat“ z karty Strategie. Pod polem řádek „Velikost pozice z X = start Y ± P&L − riziko otevřených“.
  Křivka kapitálu dál začíná na počátečním kapitálu. Uložené obchody v deníku se nepřepočítávají (velikost se fixuje při potvrzení). 'fixed' = staré chování.

**12. 12. 2026 10:00 – PLÁN: VSTUP POSUNUTÝ PRO VÝHODNÉ R:R (Libor „RR by mělo být výhodné“, SW pythia-v36):**
- Vstup z ATR + SL za strukturou dával R:R < 1,5. Nově (computePlan): když vstup není u úrovně a SL je za úrovní/swingem, limit se posune blíž ke struktuře
  tak, aby R:R k cíli 1 = PLAN.targetRR (2): vstup = (TP1 + 2 × SL) / 3, nejdál 0,3 % před úrovní/swingem, nikdy za aktuální cenu. x.rrAdj.
- Test (synt. 4H, swing ~51,7k, ATR ~730): Short limit 50 260, SL 52 383, TP1 46 013, R:R 2,00 (dřív vstup 48 770, R:R 0,76). Dnešní 1D Short (R:R 2,64) beze změny.
- Řádek pod plánem: „Vstup posunut ke struktuře pro R:R 2“. Když ani u struktury R:R nevyjde, zůstává „Slabé R:R – čekat“. n8n přegenerováno.

**12. 12. 2026 09:50 – SWINGY V PLÁNU OBCHODU (Libor „ano oprav“, SW pythia-v35):**
- Problém (4H, screenshot): plán celý z ATR (vstup 49 161, SL 49 862, TP 45 621 / 44 238) – appka neviděla lokální vrchol ~51,5k (9.–10. 12.) ani dno ~44k,
  protože úroveň = shluk ≥ 2 pivotů do PAR.cl. SL tak visel uprostřed pásma pod vrcholem.
- analysis.js (@n8n): analyze vrací A.swings = potvrzené pivoty (k 5) za posledních PAR[tf].swb svíček (4H/1D 60, 1W 40), které cena od té doby
  nepřekonala, mimo PAR.cl od úrovní. A.levels beze změny → R/S, upozornění, skóre, hierarchie i bot beze změny.
- plan.js: planLevels(A) = úrovně + swingy pro computePlan i planAt. slBeyond(…, first): při vstupu z ATR jde SL nejdřív za NEJBLIŽŠÍ úroveň/swing za vstupem
  (do PLAN.maxLevelPct = 12 %), pak běžný shluk. Výsledek v dnešní situaci: SL nad swingem ~51,6k, R:R < 1,5 → „Slabé R:R – čekat“ (cena uprostřed pásma).
- Graf: swingy tenká šedá tečkovaná čára „sw“ (LEVELS.swingColor), max. 2 nad a 2 pod cenou, jen bližší než R2/S2. Ťuknutí do grafu se přichytí i ke swingu.
  Řádek opory pod plánem píše „(swing)“. n8n přegenerováno. NEOVĚŘENO živě (test na syntetických svíčkách).

**11. 12. 2026 20:30 – OPRAVA PLÁNU OBCHODU: respektuje úrovně (Libor „ano, naprav logiku“, SW pythia-v34):**
- Problém: při vysoké volatilitě (1D ATR ~4 100 $) byl dosah úrovní min(3 ATR, 12 % ceny) ≈ 5 600 $ menší než náhradní 2 ATR ≈ 8 200 $
  → plán zahodil i úrovně bližší než náhradní výpočet. Short: vstup v „prázdnu“ 54 824, SL 57 445 POD R1 57 958, TP1 38 616 ZA S1·1W 39 078, R:R 6,18 (klamné).
- plan.js (@n8n): planReach – dosah nikdy menší než fallbackAtr (vstup ≥ 2 ATR, cíle ≥ 3,5 ATR); slBeyond – SL za každou úroveň mezi vstupem a SL
  (+ zone/3 + slAtr × ATR, shluk postupně); planTargets – cíl PŘED úrovní (zone/3), náhradní ATR cíl nikdy za nejbližší úroveň.
  Totéž v planAt (vstup z grafu). Plán vrací x.atrEntry a x.basis (z čeho vstup / SL / cíle vychází).
- Appka: pod každým plánem řádek „Vstup u X · SL za X · Cíl 1 před X · Cíl 2 z ATR“, vstup z ATR žlutě „Vstup z ATR – v dosahu není úroveň“;
  když hierarchie neobchoduje, nad plány žlutá poznámka s důvodem (plány jen orientační).
- Dnešní čísla (test na úrovních 57 958 / 59 565 / 39 078 / 31 402, ATR 4 093): Short vstup 54 823 (z ATR), SL 60 704 (za R1), TP1 39 273 (před S1·1W), TP2 33 134, R:R 2,64;
  Long vstup 39 195 (u S1·1W), SL 36 622, TP1 57 668 (před R1), TP2 59 267.
- Bot: v režimu mtf plán nepoužívá (jen režim score) → paper výsledky beze změny. n8n přegenerováno. NEOVĚŘENO živě v appce (Binance z prostředí Claude nejde).

**9. 12. 2026 22:00 – OPRAVY PO HLOUBKOVÉM AUDITU (Libor „oprav vše co lze“, SW pythia-v33; audit v projektu: AUDIT_2026-12-09.md):**
- BEZPEČNOST: sw.js cachuje jen GET z vlastní domény s odpovědí OK (dřív i api.github.com s unikátním &t= → cache rostla bez omezení a držela deník / stav bota;
  i chybové odpovědi a PUT). Odkazy z RSS / dat jen http(s) (safeUrl v app.js, bot ukládá jen http(s)). Knihovna grafu už ne z CDN, ale js/vendor/lightweight-charts-4.2.0.js
  (stažená z npm na GitHub Actions, ověřená npm integritou) + atribut integrity (sha384) v index.html.
- NÁKLADY (COST v configu): maker 0,02 % (limit, cíl) / taker 0,05 % (tržně, stop, čas) podle Binance USDⓈ-M + FUNDING za držení pozice (8h sazby, Long platí kladnou,
  chybějící = 0,01 %). V backtestech (mtfBacktest, donBacktest, ensBacktest – opts.fund) i v botovi (bot.js: t.fin, accrue → t.fundPaid, odečte se z P&L). Deník (TRADES.feePct) 0,05 %.
- ZPOŽDĚNÍ: backtesty umí opts.delay = { bars: 1H, sec: 3600 } (vstup až po 1 h jako bot na GitHub cronu).
- LAB tools/cost-lab.mjs (větev lab-cost, workflow commitne výsledky do větve; funding z data.binance.vision od 1/2020, Ø 0,0106 % / 8 h):
  Hierarchie PF 1,95 → maker/taker 1,97 → +funding 1,89 → +zpoždění 1 h **1,59** (Ø R 0,52 → 0,37; zpoždění bolí limit u EMA20 hlavně před 2023, od 2023 PF 1,62).
  Donchian 1,79 → 1,77 → 1,72 → 1,70. Soubor 2,02 → 2,00 → 1,92 → 1,99. Funding stojí Ø 0,01–0,035 R na obchod.
  → expect (karta Bot) přepočteno na variantu D jen od 2023 (na starší historii se ladilo): Hierarchie 44 %, Ø +0,38 R, PF 1,62, 15/rok · Donchian 29 %, +0,41 R, PF 1,72, 44/rok ·
  Soubor 29 %, +0,49 R, PF 1,77, 100/rok. Detail v EDGE_VYSLEDKY.md.
- APPKA: po návratu do appky (visibilitychange) a při mezeře ve WebSocketu dočte svíčky všech TF a znovu připojí stream (resync) → graf bez děr po spánku telefonu.
  Deník se vyhodnocuje na 15min svíčkách (+ starší úsek 4H) nezávisle na zobrazeném TF (dřív na 1D/1W přehlédl SL/cíl z doby, kdy byla appka zavřená).
- BOT: chyba jedné strategie nezastaví ostatní (chyba se nahlásí až na konci běhu). Donchian a soubor bez denního / týdenního limitu ztráty (backtest je nemá; kill-switch zůstává).
  Limity 0 = vypnuto. Kill-switch popsán správně (ztráta proti počátečnímu kapitálu). V režimu mtf se už nepočítá nepoužité skóre / plán; z paper.json smazán starý blok edge.
- DETEKCE: break dvojitého vrcholu/dna a trojúhelníků/klínů až po potvrzení pivotu (k = 5 svíček) – dřív pohled do budoucnosti. Edge tabulky v EDGE_VYSLEDKY.md a váhy SCORE.signals
  jsou ze staré detekce → přepočítat v appce (karta Edge) a případně upravit SCORE.signals (skóre dnes ovlivňuje jen kartu).
- ÚKLID: tools/paper-bot.yml smazán (jediná kopie workflow je .github/workflows/paper-bot.yml, nahrat.bat už nic nekopíruje). n8n označeno v README jako archiv (přegenerováno).
- Ověřeno: syntaxe, syntetické backtesty (staré / nové náklady / zpoždění), botStep (taker vstup, 3 dny fundingu, SL → P&L i R sedí ručnímu výpočtu), DRY_RUN bota s mock daty
  (všechny 3 strategie), appka headless 390 px (graf z vlastní kopie knihovny, záložky, bez chyb v konzoli).
- NEŠLO OPRAVIT (rozhodne Libor): 1) zpoždění GitHub cronu – řešení cron-job.org → workflow_dispatch (token s Actions: write) – u hierarchie by vrátilo PF ~1,9;
  2) n8n smazat úplně?; 3) obnova tokenů 12/2027; 4) před testnetem ověřit dostupnost Binance Futures pro retail z ČR/EU; 5) instrukce projektu na claude.ai pořád zmiňují n8n.

**8. 12. 2026 19:20 – TEST 1H DONCHIAN (Libor „otestuj“) → nepřidáno:** krátké kanály 1H zamítnuty (PF 1,2–1,4); dlouhé (N 80–240) jsou časově
tatáž strategie jako 4H (korelace 0,90, PF souboru 2,03 vs. 2,01) a se zpožděním 1 h (GitHub) padají na PF 1,42. Vrátit se k tomu až s botem na serveru
(1H soubor 80/160/240 jako kandidát na náhradu 4H souboru). Detail v EDGE_VYSLEDKY.md, skript tools/don1h-lab.mjs.

**8. 12. 2026 19:00 – 4. PAPÍROVÁ STRATEGIE „Donchian soubor 20/40/60“ (donens, SW pythia-v32; Libor: nejdřív papír, napojení na burzu až po výsledcích):**
- Lab tools/ens-lab.mjs (výsledky v EDGE_VYSLEDKY.md): soubor kanálů 20/40/60 + velikost podle volatility → 25,6 %/rok, propad 4,4 %, PF 2,28 (2,44 / 2,10)
  vs. dnešní Don N 20 17,8 %/rok, PF 1,79. Velikost podle volatility u hierarchie bez přínosu → nepoužito. Parametry neladěné (zvolené předem).
- analysis.js (@n8n): donSubs, volPrep, volK, ensBacktest. config: STRATS „donens“ (over.ens, over.vol, over.expect: 32 %, Ø +0,58 R, PF 2,02, 97/rok, sdR 3,59).
- Bot (paper-bot.mjs runDonEns): pythia-data/paper-ens.json, 3 pod-účty po 333 $ (st.subs[N]), riziko 1 % pod-účtu × k (strop 1,5 %), každý kanál vlastní pozice,
  trailing za N/2. Zprávy „[Donchian soubor · N 40]“. Appka: pod-účty sloučené (ensFlat), karta Signály ukazuje všechny 3 kanály + k, backtest přes ensBacktest.
- Ověřeno: syntaxe, DRY_RUN se simulovanými daty (3 vstupy, k 1,17), appka headless 390 px (karta Bot, porovnání, Signály, backtest), ensBacktest na GitHubu = lab.
- Kontrola: po ~20–30 obchodech (≈ 3–4 měsíce) Ens vs. Don vs. backtest. Pozor: obchody souboru jsou korelované (často všechny 3 najednou).
- Laboratoř běží na větvi lab-ens (dočasná, workflow jen pro push na ni).

**8. 12. 2026 18:40 – OPRAVY PO KONTROLE (Libor „ano“, nasazeno):**
- Keepalive: .github/workflows/keepalive.yml – 1. den v měsíci 4:23 UTC commit .github/keepalive → GitHub nevypne paper bota po 60 dnech.
  Ručně jde spustit Actions → Pythia keepalive → Run workflow.
- bot.js: limit naplněný v gapu (svíčka otevřela za limitem) se plní na open a riziko se přepočte; SL ve svíčce naplnění bere gap (bstop) – jako backtest.
  Test: gap přes limit i SL → −0,11 R místo plné ztráty; běžný případ −1,01 R. n8n přegenerováno.
- paper-bot.mjs: posunutý / naplněný čekající limit označí signál své 4H svíčky jako použitý (mtfSigT) → žádný druhý vstup ze stejného signálu.
- Deník (pythia-data/obchody.json): 4 skryté čekající limity z 5.–6. 12. zrušeny (status cancelled, reason „zrušeno“, novější updatedAt → přepíše i zařízení).
- Tokeny ověřeny 8. 12.: „Pythia“ platí do 5. 12. 2027, „n8n pythia-bot“ do 6. 12. 2027 → obnovit (Regenerate) na začátku 12/2027,
  pak aktualizovat secret PYTHIA_DATA_TOKEN v repu pythia a klíč synchronizace v appce.
- GitHub spouští paper bota zhruba 1× za hodinu místo à 15 min (běžné u cronu zdarma). SL/cíle se dohledají ze 15min svíček,
  vstupy mohou být až ~1 h zpožděné. Případné řešení: cron-job.org → workflow_dispatch à 15 min (nutný token s Actions: write).
**8. 12. 2026 18:00 – KONTROLA (Libor „prověř Pythii“, jen čtení, nic neměněno):**
- Bot běží: pythia-data má commity průběžně 6.–8. 12. (poslední uložení 8. 12. 12:58 UTC), zprávy denně (6. 12. +0,4 · 7. 12. +0,5 · 8. 12. −0,6),
  funding z OKX, Binance přes data-api.binance.vision. Syntaxe všech js/tools OK, SW pythia-v31, workflow má concurrency.
- Obchody: obě strategie 0 (v pořádku): Hierarchie – 1W Medvědí, 1D Extrémní volatilita ↓ (blokuje od 6. 12.); Donchian – 1D medvědí, čeká na close pod 40 833.
  Cena ~47 700, 1D EMA50 ~65 000. Parametry neměnit (extrémní volatilita je i v backtestu).
- ETF: etfThrough 4. 12. – zdroj TFTC sám ještě neměl novější data (ne chyba bota).
- RIZIKA K ŘEŠENÍ: 1) GitHub vypne plánované workflow po 60 dnech bez commitu v repu pythia (commity bota jdou do pythia-data) → cca 4. 2. 2027
  bot přestane běžet; řešení = keepalive (měsíční commit / workflow) nebo občas commit do pythia. 2) Zkontrolovat expiraci PYTHIA_DATA_TOKEN
  (fine-grained token má výchozí platnost 30 dní → bot i synchronizace deníku by selhaly). 3) V deníku (obchody.json) 4 skryté čekající limity
  z 5.–6. 12. (Short 51 137 / 51 075 / 49 700, Long 39 195) – nejspíš testy; při dotyku se naplní a započítají do statistik → zrušit.
- Drobnosti v kódu (neopraveno): bot.js – po posunu čekajícího limitu se nepřepíše mtfSigT (vzácně možný druhý vstup ze stejného signálu po BE);
  plnění limitu + SL ve stejné svíčce bere SL bez gapu (bslip místo bstop). paper.json drží starý blok edge z režimu skóre (neškodí).
**6. 12. 19:10 – LIKVIDITA: skluz + sweep (SW pythia-v31, Libor „ano a ověř to“, výsledky v EDGE_VYSLEDKY.md):**
- SKLUZ: slipPx / stopPx v analysis.js; tržní vstup a stop o slipPct % hůř, gap přes stop = plnění na open, limit a cíle bez skluzu.
  MTF.bt, DON.bt i BOT.slipPct = 0,05 %. Bot (bot.js) totéž na 15min svíčkách. Ověřeno na datech (GitHub Actions): Hierarchie PF 2,01 → 1,95,
  Donchian 1,91 → 1,79 (0,1 % → 1,68). MTF.expect a DON.expect přepočteny (karta Bot porovnává se skluzem).
- SWEEP LIKVIDITY: událost „Sweep minima/maxima 60“ (PAR[tf].sw, imp 3, jen seznam + karta Edge, ne značka v grafu).
  Otočku nepotvrzuje; na 1D po sweepu minima cena spíš dál klesá. Do skóre / hierarchie / bota NEpřidáno.
- tools/liq-lab.mjs = laboratoř (spouštět přes GitHub Actions, prostředí Claude Binance nevidí). DRY_RUN bota OK, n8n přegenerováno.
- Neřešeno (zvážit později): likvidace z Binance Futures (forceOrder WebSocket – z GitHub Actions USA nejspíš 451), order book.

**6. 12. 18:55 – OPRAVA: „Potvrdit obchod“ nic nedělal (SW pythia-v30, Libor poslal video):**
- Příčina: riziko „Kelly“ + plán „bez edge – nevstupovat“ → velikost 0 BTC. Validace pak hlásila chybně „stop-loss musí být nad vstupem“,
  a to jen do nadpisu formuláře, který byl mimo obrazovku → vypadalo to, že tlačítko nefunguje.
- Oprava (app.js): každá chyba má vlastní hlášku (vstup/SL chybí · SL na špatné straně, u tržního vstupu proti tržní ceně · velikost 0)
  a ukáže se i jako toast. Při velikosti 0 se formulář otevře s prázdnou velikostí + toast „Kelly: bez edge“; ručně zadaná velikost
  se při změně vstupu/SL nepřepisuje (resize jen když draft.risk > 0). Riziko obchodu se počítá z ručně zadané velikosti.

**6. 12. 17:30 – DONCHIAN PRŮRAZ 4H = 3. PAPÍROVÁ STRATEGIE, RYCHLÁ 1H VYPNUTA (SW pythia-v29, Libor „ano“):**
- config: STRATS = „mtf“ Hierarchie (paper.json) + „don4h“ Donchian průraz 4H (type 'donchian', paper-don.json, vlastní účet 1 000 $,
  bot.cooldownH 0 – po SL se nečeká, backtest pauzu nemá). Rychlá 1H zakomentovaná (paper-1h.json v pythia-data zůstává jako archiv).
  Parametry DON { n 20, exitN 10, slAtr 2, dEma 50 } + DON.expect (34 %, Ø +0,44 R, PF 1,89, 44,6/rok, sdR 2,9, minN 15).
- analysis.js: donPrepare / donAt / donTrail / donBacktest (čisté funkce, v @n8n bloku → n8n přegenerováno).
  Ověřeno na 2017–2026: 410 obchodů (44/rok), 34 %, Ø +0,45 R, ΣR +185, PF 1,92 (do 2023 1,94 / od 2023 1,90), propad 10 %.
- bot.js: obchody bez cíle (tp1 null) – trailing od vstupu, důvod zavření „trailing stop“ vs. „stop-loss“ podle sl0.
- paper-bot.mjs: runDon – signál na uzavřené 4H svíčce, vstup tržně, trailing = min/max posledních 10 svíček 4H.
- Appka: karta Signály → „Strategie“ (přepínač; Donchian ukazuje 1D filtr, kanál a vstup + vlastní backtest), Bot → popis, porovnání.
- Kontrola: po ~15 obchodech (≈ 4 měsíce) porovnat Bot vs. backtest; počítat se sériemi 10+ ztrát za sebou (je to normální).

**6. 12. 17:00 – RŠERŠE metod z literatury + test (tools/strategy-lab.mjs, poplatky 0,04 %/strana, bez skluzu):**
- Literatura: BTC hodinově spíš mean-reverts (De Nicola, Ledger 2021) → trend-pullback na 1H bojuje proti tomu (vysvětluje slabou Rychlou 1H);
  trend following funguje (time-series momentum; Donchian ensemble – Zarattini, Pagani, Barbon 2025); hodinové/kalendářní anomálie nejsou trvalé (Baur et al. 2019).
- A) 1H návrat po velkém pohybu (fade 2,5–4 ATR, ve směru 1D): všechny varianty PF 0,3–0,7 → ZAMÍTNUTO (po poplatcích prodělává).
- B) **4H Donchian průraz** (close nad max./pod min. N svíček, jen ve směru 1D close vs. EMA50, SL 2 ATR, trailing za opačný kanál N/2):
  N=20: 44,6 obchodů/rok, 34 %, ΣR +179, PF 1,89 (půlky 1,94 / 1,84), 9 z 10 let kladných, max. propad 10 R, nejdelší série ztrát 13, bez 5 nejlepších +96 R.
  N=40: 29/rok, PF 2,17; N=60: 24/rok, PF 2,38. Robustní napříč N i obdobími. → KANDIDÁT na 3. strategii (papír), návrh nahradit Rychlou 1H.
  Pozor: bez skluzu u průrazů a gapů přes stop; nízká úspěšnost (34 %) = dlouhé série ztrát.

**6. 12. 16:50 – úpravy Rychlé 1H (backtest 1H 2022–2026, půlky = do / od 7/2024):** dnes 35/rok PF 1,04 (0,89 / 1,15).
EMA 50/200 PF 1,20 (0,84 / 1,47) · trailing 1 ATR 1,16 (0,98 / 1,27) · seance 7–21 UTC 1,17 (0,98 / 1,31) · pullBars 12 + EMA 50/200 1,25 (0,70 / 1,69) ·
jen Long PF 0,83 (Longy na 1H prodělávají). Kombinace se nesčítají. Žádná varianta není kladná v první půlce → závislé na režimu trhu,
riziko přeučení. Přidána volba MTF.h4.hours (časové okno vstupu), výchozí vypnutá. Rozhodnutí o úpravě čeká na Libora.

**6. 12. 2026 16:40 – VÍCE STRATEGIÍ (SW pythia-v28):** Libor chce častější strategii a strategie oddělené pro porovnání.
- config STRATS: „mtf“ Hierarchie 1W → 1D → 4H (paper.json) + „mtf1h“ Rychlá 1W → 1D → 1H (paper-1h.json, vlastní účet 1 000 $).
  Parametry = MTF + over (mtfMerge v analysis.js); engine obecný přes M.dur / M.lbl (mtfDur, mtfLbl) – výsledky 4H beze změny.
- Backtest 1H (data 2022–2026): 1D → 4H → 1H prodělává (PF 0,91) → zamítnuto. 1W → 1D → 1H: 35 obchodů/rok, 40 %, Ø +0,03 R, PF 1,04,
  propad 26 % (Long −0,12 R, Short +0,45 R) ≈ nula → běží jen jako EXPERIMENT na papíře. Pro srovnání 4H stejné období: 17/rok, PF 1,77.
- Bot (GitHub Actions) projde všechny STRATS, každá svůj stav; zprávy na Telegram s [názvem strategie].
- Appka: Signály → Hierarchie má přepínač strategie (1H svíčky se dočtou, backtest 1H ~26 tis. svíček); Bot → tabulka „Porovnání
  strategií“ (obchody, úspěšnost, Ø R vs. backtest, kapitál) + přepínač detailu. Ověřeno: DRY_RUN obou strategií, headless karta.

**6. 12. 2026 16:05 – ROZHODNUTÍ: sbírat paper výsledky (fáze 1).** Libor chce, aby bot časem obchodoval sám naostro.
Plán: 1) papír do ≥ 20–30 obchodů a Ø R v normě a > 0 (karta Bot → Backtest vs. realita) · 2) Binance Futures testnet
(příkazy SL/TP na burze; nutný EU server nebo PC – GitHub Actions jsou v USA a burzy USA blokují) · 3) ostrý malý účet s limity.
Do té doby neměnit parametry hierarchie (MTF). Kontrola: týdně karta Bot, měsíčně porovnání s backtestem.
**16:15 – VÝJIMKA (bot zatím 0 obchodů, srovnání se nic neztratí): Libor chtěl vyšší frekvenci → MTF.d.adxTrend 25 → 20 (adxRange 15).**
Backtest: 16,8 obchodů/rok (dřív 12,8), +84,2 R (+47,0), PF 2,02 (1,72), propad 10 % (12 %); do 2022 PF 2,25, od 2023 +26,2 R PF 1,73.
Robustní: ADX 15/18/20/22 všechny lepší než 25. Odmítnuto: slabý trend ×0,5 (29,7/rok, ale od 2023 PF 1,00), boční trh (PF 1,52).
MTF.expect přepočteno (49 %, Ø +0,55 R, sdR 2,32). Další zvýšení frekvence = druhá strategie o patro níž (1D → 4H → 1H) – zvážit později.

**6. 12. 2026 16:10 (SW pythia-v26):**
- Karta Bot → „Backtest vs. realita“ (od MTF.expect.since = 6. 12.): obchodů vs. čekaných (12,8/rok), úspěšnost a Ø R proti backtestu
  (46 %, +0,40 R) s pásmem „norma“ = ±2 směrodatné chyby (sdR 1,97 R); do 10 obchodů „málo dat“. Hodnoty v MTF.expect.
- Zprávy: Bitcoin Magazine RSS funguje, jen o víkendu nemá titulky za 24 h → když je titulků < 15, okno 48 h (NEWS.lookMaxH);
  dekódování číselných HTML entit (&#8217; apod.) v titulcích.

**6. 12. 2026 15:50 – NASAZOVÁNÍ PŘÍMO Z CLAUDA:** Claude GitHub App nainstalovaná na pythia + pythia-data. Claude teď commituje a pushuje
přímo do repa (bez nahrat.bat a bez zapnutého PC). Na PC před vlastní úpravou vždy nejdřív git pull (nahrat.bat to dělá).

### ▶ ODPOLEDNÍ NASAZENÍ 6. 12. 2026 – checklist (Libor)
14:05: soubory zapsal Claude přímo do C:\Users\libkr\Documents\pythia (v3 + odpolední doplňky níže).
1. Spustit nahrat.bat (nahraje i tools/paper-bot.yml s checkout@v5 z rána).
2. Za 1–2 min otevřít appku na iPhonu (případně zavřít a znovu otevřít – nový service worker pythia-v20).
   Zkontrolovat: karta „Hierarchie 1W → 1D → 4H“ ukazuje 1W / 1D / pravidlo / 4H (teď nejspíš „Extrémní volatilita – neobchodovat“).
3. V kartě ťuknout „Backtest na celé historii“ → mělo by vyjít ~117 obchodů, ~+47 R, PF ~1,72 (drobné rozdíly = novější svíčky).
4. GitHub → repo pythia → Actions → Pythia paper bot → Run workflow. V logu řádek „cena … | 1W … · 1D … | … | → …“, běh zelený.
5. Karta Paper bot v appce: „● běží“, důvod z hierarchie, nové řádky „Long · Ø R“ a „Short · Ø R“.
6. Volitelně: Telegram secrets (TELEGRAM_TOKEN, TELEGRAM_CHAT_ID) – bez nich bot obchoduje, ale nehlásí.
7. Kdyby cokoli selhalo: v js/config.js BOT.mode = 'score' vrátí bota na původní logiku (appka zůstane s novou kartou).

### Odpoledne 6. 12. (14:00–15:30) – doplněno
- PLÁN OBCHODU bere preferovanou stranu z hierarchie (PLAN.biasFrom = 'mtf'; 'score' = jako dřív). Když hierarchie čeká,
  žádný plán není „Preferovaný“ (štítek „Hierarchie: čekat“), druhá strana „Proti hierarchii“. computePlan(…, bias, src) v plan.js.
- FUNDING v botovi: Binance → záloha OKX (BTC-USDT-SWAP, /api/v5/public/funding-rate-history, 8h sazba). st.last.fundSrc;
  karta Paper bot ukazuje „funding Binance / OKX / ne“. Dostupnost OKX z GitHub Actions ověří první běh.
- FILTR FUNDINGU (MTF.fund, vypnutý): Short se neotevře při 7denním průměru fundingu < 0 (přeplněné shorty), Long volitelně při > maxLong.
  Backtest v appce ukáže řádky „Bez / S filtrem fundingu“ za období s historií fundingu (Binance ~4 roky, jen v telefonu).
  14:15 VÝSLEDEK (appka, funding Binance od 5. 11. 2022): bez filtru 50× +19,74 R PF 1,73 · s filtrem 45× +22,79 R PF 1,99
  → ZAPNUTO (MTF.fund.on = true). Vzorek malý (vyřazeno 5 shortů), ale shoduje se s edge fundingu (záporný funding → cena spíš roste).
- 14:06 NASAZENO (commit f3385d4), workflow zelený. 14:10 oprava: backtest v appce padal („Cannot access 'sg'“) → opraveno, SW pythia-v21.
  Appka ověřena živě: karta Hierarchie (1W Medvědí, 1D Extrémní volatilita → neobchodovat), backtest 117 obch. +46,15 R PF 1,71.
- Telegram: Libor odložil (bot jede bez zpráv).
- 14:20 oprava bota: stav se ukládá i při změně rozhodnutí (dřív jen při obchodu / à 4 h → karta ukazovala starý stav).
  Karta bota: nadpis „Paper bot · hierarchie 1W → 1D → 4H“, popis podle aktuálních pravidel (z configu).
- 14:22 OVĚŘENO ŽIVĚ: běh bota 14:20 – „1W Medvědí · 1D Extrémní volatilita ↓ · neobchodovat · funding OKX“.
  → OKX z GitHub Actions funguje, filtr fundingu má data. Checklist nasazení body 1–5 splněny, bod 6 (Telegram) odložen.
- Telegram: návod poslán (BotFather → token, getUpdates → chat id, GitHub secrets TELEGRAM_TOKEN / TELEGRAM_CHAT_ID).
- Ověřeno: backtest beze změny (117 obch., +47 R), test filtru na syntetickém fundingu (Shorty zablokovány), DRY_RUN bota (limit u EMA20),
  appka headless: plán „Preferovaný / Proti hierarchii“, karta hierarchie, bez chyb v konzoli. n8n přegenerováno.

### Graf – ovládání (6. 12. 15:25, SW pythia-v25; Libor 15:11)
- Tlačítka vlevo nahoře v grafu: + / − (přiblížit / oddálit kolem pravého okraje, CHART.zoomStep 0,7, min. CHART.minBars svíček),
  ⟲ výchozí výřez, ⇔ celá historie, ⤢ celá obrazovka (fixed přes celý displej, × zavře; v ní jde graf posouvat i svisle). Pinch prsty dál funguje.
- Zóny úrovní sytější (LEVELS.zoneAlpha 0,12 / 0,19 / 0,28 místo 0,06 / 0,10 / 0,15).
- Pravítko: ťuknutí do grafu ukáže v detailu 📏 cenu v místě ťuknutí, % od aktuální ceny a % od předchozího ťuknutí (dvě ťuknutí = změřit rozdíl).
- NEOVĚŘENO vizuálně (knihovna grafu v prostředí Claude nejde načíst) → Libor zkontroluje na iPhonu: tlačítka, fullscreen, zóny, pravítko.
  Případné úpravy: velikost/umístění tlačítek, v celé obrazovce i detail ťuknutí, landscape.

### Přehlednost appky (6. 12. 15:15, SW pythia-v24) – Libor: „ať to není jeden veliký guláš“
- ZÁLOŽKY dole (UI.tabs): 📈 Graf (graf, vrstvy, Co teď graf říká, Zaznamenané události) · 🧭 Signály (Pythia skóre, Hierarchie, Edge) ·
  💼 Obchod (Plán obchodu, Obchody + synchronizace) · 🤖 Bot (Paper bot) · 🌐 Trh (Co přichází, Deriváty, ETF, Zprávy) · ⚙️ Více (Upozornění).
  Sekce mají data-tab v index.html, goTab() v app.js; záložka se pamatuje. „Ukázat v grafu“ / ťuknutí na událost přepne na Graf, „Realizovat“ na Obchod.
- SBALITELNÉ KARTY: ťuknutí na nadpis sbalí / rozbalí (šipka), stav se pamatuje; poprvé sbalené UI.closedByDefault (Edge, Co přichází, Deriváty).
- Zaznamenané události: jen 15 nejnovějších + „Zobrazit starší“ (UI.eventsShown).
- OPRAVA upozornění: po dočtení ETF dat appka ohlásila celou historii ETF jako nová upozornění → teď jen události mladší než ALERTS.maxAgeDays (2 dny),
  historie upozornění se jednou pročistí od těchto hromadných ETF záznamů.
- Ověřeno headless (390 px): všechny záložky, sbalení karty, bez chyb v konzoli.

### Fáze 2 – ETF toky (6. 12. 14:55, čeká na nahrat.bat + Run workflow, SW pythia-v22)
- Zdroj: The Commoner Bitcoin ETF Tracker by TFTC – tftc.io/bitcoin-etf-flows/data.json (zdarma, CC BY 4.0, uvádět zdroj),
  denní čisté toky všech US spot BTC ETF od 11. 1. 2024 (USD), majetek ETF, close BTC. Ověřeno 6. 12.: data do 4. 12. 2026.
- Paper bot (GitHub Actions) jednou za 6 h (ETF.checkH) stáhne data a při novém dni uloží zeštíhlená do pythia-data/etf.json
  ({ source, updatedThrough, days: [{ d, f, a, p }] }); stav st.etfChecked / st.etfThrough v paper.json.
- analysis.js etfEvents(days, ETF): vrstva Fundament – velký den ≥ 500 mil. $ (max. 1 za 3 obchodní dny stejného směru),
  5denní součet ≥ 2 mld. $; čas značky = den PO obchodním dni (bez pohledu do budoucnosti). Jdou do grafu i do karty Edge (1D).
- Appka: karta „ETF toky“ (poslední den, 5 a 20 dní, série přílivu/odlivu, celkem od 1/2024, majetek ETF, zdroj). Čte přes synchronizaci.
- Ověřeno: etfEvents na syntetických datech, DRY_RUN bota (krok ETF), karta headless s mock daty. n8n přegenerováno.
- 14:38 OVĚŘENO ŽIVĚ: GitHub Actions stáhl data z TFTC, karta ETF v appce: poslední den 4. 12. −536 mil. $, 5 dní −1,80 mld. $,
  20 dní −6,71 mld. $, 2 dny odlivu, celkem od 1/2024 +49,45 mld. $, majetek 56,0 mld. $.
- 15:05 ZPRÁVY → CLAUDE SKÓRE (naprogramováno, SW pythia-v23):
  • Paper bot jednou denně po 6:00 UTC (NEWS.hourUTC) stáhne RSS CoinDesk, Cointelegraph, Bitcoin Magazine (titulky za 24 h, bez duplicit, max. 40),
    Claude (NEWS.model = claude-haiku-5-5, API přímo z GitHub Actions) vrátí JSON: skóre dne −2…+2, shrnutí česky, 5 nejdůležitějších titulků se skóre a důvodem.
  • Uloží do pythia-data/zpravy.json (historie 180 dní), st.newsDay / st.newsLast v paper.json; |skóre| ≥ 1,5 → zpráva na Telegram (až bude).
  • analysis.js newsEvents(): dny s |skóre| ≥ 1 = značky „Zprávy pozitivní ↑ / negativní ↓“ (vrstva Fundament) → graf + karta Edge.
  • Appka: karta „Zprávy · hodnocení Claude“ (dnes, průměr 7 dní, shrnutí, top titulky s odkazy).
  • Workflow předává secret ANTHROPIC_API_KEY (tools/paper-bot.yml); bez klíče se krok přeskočí.
  • 14:58 OVĚŘENO ŽIVĚ: secret ANTHROPIC_API_KEY (klíč „pythia“, Console Libora, zůstatek ~1,1 $ ≈ roky provozu), první hodnocení 6. 12.:
    8 titulků (CoinDesk + Cointelegraph; Bitcoin Magazine nic – sledovat), skóre +0,4, shrnutí česky, 5 titulků s důvody. Karta v appce OK.
  • Edge zpráv půjde vyhodnotit až po ~2–3 měsících sběru (historie zpětně není).
- Hotovo: klíč uložen, workflow s klíčem nasazen (commit 661a0a7).
- 14:42 EDGE ETF (karta Edge 1D, viz EDGE_VYSLEDKY.md): velký příliv 37× edge −0,35 %, velký odliv 24× +0,75 %, týdenní příliv 21× −1,61 %
  (spíš kontra), týdenní odliv 5× (málo dat). → ŽÁDNÝ EDGE, do skóre ani hierarchie NEPŘIDÁVAT; jen informace. Znovu za pár měsíců.

### Co je v nasazení (stav k 11:00)
**Hierarchie v3 = výchozí nastavení (MTF v config.js):**
- 1W směr → 1D jen silný trend (ADX ≥ 25) ve stejném směru → 4H limitní příkaz u EMA20 (MTF.h4.entry = 'limit'), riziko 1 %.
- Výstup: 50 % na 1,5 R, SL na vstup, zbytek trailing za 4H EMA20 − 0,5 ATR, bez cíle 2.
- Backtest 2018–2026: 117 obchodů (~13/rok), 46 %, Ø +0,40 R, +47,0 R, PF 1,72, propad 12,5 %;
  do 2022 +27,2 R (PF 1,69), od 2023 +19,8 R (PF 1,76). Long 77× Ø +0,59 R, Short 40× Ø +0,04 R. Trailing 0,25–1 ATR: +39 až +51 R (stabilní).
- Bot: limit = čekající příkaz, platí do další 4H svíčky (pak zrušen „plán zmizel“, případně nový podle nové EMA); když je cena už za limitem → tržně.
  Ověřeno simulací 6 dní běhů po 15 min (mock Binance + mock GitHub): limit → zrušení → vstup → SL, stav se ukládá.

**Vyhodnocená vylepšení (11:00):**
1. Vstup limitem u EMA20 – PŘIJATO (lepší v obou polovinách historie i ve walk-forward).
2. Filtr úrovní R1/S1 před cílem 1 (MTF.lvl) – naprogramováno, VYPNUTO: samostatně ubírá (−2 R), pomáhá jen v kombinaci s „jen Long“.
3. Funding filtr – 14:15 ZAPNUTO (MTF.fund.on) po backtestu v appce; bot má funding z Binance / OKX. OI: Binance dává jen 30 dní → zatím ne.
4. Shorty – PONECHÁNY (Ø +0,04 R, pokrývají medvědí trh); karta bota ukazuje Long/Short zvlášť; MTF.sides = 'long' je vypne.
   Rozhodnout po ~20 paper obchodech nebo 2 měsících.
5. Walk-forward – tools/mtf-walkforward.mjs (8 strukturálních variant, výběr podle předchozích 2 let): 2020–2026 +49,0 R (PF 2,15) vs. pevná výchozí +25,1 R;
   výběr nejčastěji „limit + úrovně + jen Long“ → kandidát na příští změnu, až ho potvrdí paper data. Spuštění: node tools/mtf-walkforward.mjs

**Po nasazení (další týdny):**
- Nechat bota běžet bez změn parametrů min. 4–8 týdnů / 20 obchodů, pak porovnat s backtestem (úspěšnost ~46 %, Ø R ~0,4).
- Funding filtr: sledovat v paper výsledcích (vzorek z backtestu jen 5 vyřazených shortů).
- Fáze 2: ETF toky hotové a ověřené; zprávy → Claude skóre naprogramované, čeká na API klíč. Po 2–3 měsících vyhodnotit edge zpráv.
- Rozhodnout o Shortech a filtru úrovní podle paper dat + walk-forward.

**6. 12. 2026 ~10:40 – VYLEPŠENÍ HIERARCHIE v2 (Libor: „ano, zanes to do plánu“; čeká na nahrat.bat, SW pythia-v20):**
- Trailing stop po cíli 1: 50 % na cíli 1 (1,5 R), SL na vstup, pak za 4H EMA20 − 0,5 ATR (jen ve směru zisku), bez pevného cíle 2
  (MTF.exit { trailAtr: 0.5, tp2: false }, mtfTrail v analysis.js; bot: m.trail, tp2 = null, důvod „trailing stop“ bez 24h pauzy).
- Jen plné situace: týden i den souhlasí + silný trend (ADX ≥ 25) → riziko 1 %; slabý trend / jeden TF bez směru → čekat (MTF.risk.half = 0).
- Backtest v2: 103 obchodů (~11/rok), 43 %, Ø +0,34 R, +34,8 R, PF 1,57, propad 12,9 %; do 2022 +24,5 R (PF 1,69), od 2023 +11,6 R (PF 1,49).
  Long 72× Ø +0,46 R, Short 31× Ø +0,05 R (slabé). Rok 2022 −9,2 R.
- Ověřeno: backtest v node i v appce (mock Binance, 390 px), unit test bota (vstup → cíl 1 → posun trailingu → výstup), DRY_RUN runneru.
- Pozor: ~20 variant testováno na stejné historii → i 2023+ je už „viděné“. Skutečný test = paper bot.

**6. 12. 2026 ~10:30 – HIERARCHIE TIMEFRAMŮ 1W → 1D → 4H (čeká na nahrat.bat, SW pythia-v20):**
- Libor (podle návrhu z ChatGPT): timeframy mají být provázané a určovat obchody, ne fungovat každý zvlášť. Detaily nechal na Claudovi.
- analysis.js (blok @n8n): ema, rsi, adx, bands, aggregate (4H → 1D / 1W), mtfPrepare, mtfAt, mtfBacktest, btStats. Prahy v config MTF.
  • 1W režim: close vs. EMA20 a EMA20 vs. EMA50 → Býčí / Medvědí / Neutrální = povolený směr.
  • 1D strategie: ADX ≥ 25 trend, ≤ 20 boční trh, mezi slabý trend; volatilita (ATR/cena) ≥ 95. percentil za rok = neobchodovat.
  • Pravidlo: týden i den souhlasí → riziko ×1 (slabý trend ×0,5); rozpor týden × den → čekat; jeden TF bez směru → ×0,5.
  • 4H vstup v trendu: návrat k EMA20 za posledních 6 svíček + potvrzující svíčka zpět, 4H EMA20 ve směru, RSI 40–70 (Long) / 30–60 (Short);
    SL za extrém + 0,5 ATR (1–4 ATR), cíle 1,5 R a 3 R. Boční trh (Bollinger) je naprogramovaný, ale vypnutý (MTF.risk.range = 0).
- BACKTEST 4H od 2017 (data Binance, 1D/1W složené ze 4H, poplatky 0,04 %, 50 % na cíli 1 + BE, SL má přednost):
  hierarchie 233 obchodů, 44 %, Ø +0,07 R, +17,3 R, PF 1,13, max. propad 11 %; do 2022 +19,7 R (PF 1,31), od 2023 −1,9 R (PF 0,97), 2026 −8,4 R.
  Srovnání – dosavadní logika bota (trend skóre + plán 1D, bez Kelly filtru): 157 obchodů, 27 %, −14,7 R, PF 0,87, propad 33 %; od 2023 −20,6 R.
  → hierarchie je výrazně lepší než skóre, ale od 2023 je zhruba na nule – edge není prokázaný, paper trading rozhodne.
  Varianty (bez ladění na výsledek): bez 4H align +22 R, maxBars trend 60 +23 R, tpR 2/4 horší; boční trh −1,3 R → vypnut.
- Appka: karta „Hierarchie 1W → 1D → 4H“ (semafor, kroky s důvodem, pravidlo, signál 4H + „Realizovat obchod“, riziko = BOT.maxRiskPct × násobek)
  a tlačítko „Backtest na celé historii“ (stáhne 4H od 2017, statistiky, do/od 2023, tabulka strana/strategie/rok). Ověřeno headless (390 px, mock Binance).
- Paper bot: BOT.mode = 'mtf' (výchozí) / 'score' (v1). V režimu mtf: tržní vstup na signál poslední uzavřené 4H svíčky, cíle posunuté o rozdíl ceny,
  riziko 1 % × násobek (bez Kellyho), 1 signál = 1 obchod (st.mtfSigT), stav ve st.last.mtf. Ověřeno DRY_RUN s mock daty (4 situace).
- n8n workflow přegenerováno (bot v n8n dál používá režim skóre – alternativa, neaktivní).
- PŘÍŠTĚ: po nahrání ověřit kartu naživo + Run workflow (zpráva v logu „1W … · 1D …“); sbírat paper výsledky hierarchie; zvážit Telegram secrets.

**6. 12. 2026 07:10 – bot přesunut na GitHub Actions (zdarma, Libor nemá placené n8n):**
- tools/paper-bot.mjs (importuje přímo js/analysis.js, plan.js, bot.js), .github/workflows/paper-bot.yml (cron */15, Run workflow ručně),
  package.json {"type":"module"}. Secrets v repu pythia: PYTHIA_DATA_TOKEN (povinný), TELEGRAM_TOKEN, TELEGRAM_CHAT_ID.
- Binance spot z GitHubu (USA) → 451, fallback data-api.binance.vision; funding (fapi) blokovaný → bot jede bez derivátových signálů (st.last.funding).
- Při chybě běhu pošle zprávu na Telegram. n8n workflow zůstává jako alternativa.

**Na řadě: přidat secrets v repu pythia + Run workflow (README → Papírový bot), ověřit první běh, pak sbírat výsledky min. 4–8 týdnů / 20+ obchodů.**
- 6. 12. 07:15 OVĚŘENO: GitHub Actions běh #1 zelený, paper.json vytvořen, karta v appce „● běží“ (skóre 37 Short, Kelly 0 – Průraz 60 ↓ bez edge → bez obchodu, správně).
  Secrets: PYTHIA_DATA_TOKEN nastaven, Telegram zatím ne. tools/paper-bot.yml přepnut na checkout@v5 / setup-node@v5 (čeká na nahrat.bat).
- PŘÍŠTĚ: do karty Paper bot doplnit „funding ano/ne“ (st.last.funding); když ne → funding z OKX. Případně Telegram secrets.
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
