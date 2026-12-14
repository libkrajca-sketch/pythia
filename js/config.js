// Pythia – konfigurace. Všechno, co se bude ladit, je tady.

export const APP = { name: 'Pythia', tagline: 'Věštírna pro Bitcoin', symbol: 'BTCUSDT' };

export const DUR = { '4h': 14400, '1d': 86400, '1w': 604800 };
export const LBL = { '4h': '4H', '1d': '1D', '1w': '1W' };

// Parametry detekce podle timeframe
// cl = tolerance shlukování úrovní, rng = max šířka konsolidace, neck = min hloubka dvojitého vrcholu/dna,
// flat = sklon „ploché“ hrany za svíčku, fit = max odchylka bodu od proložené hrany, view = počet svíček na obrazovce,
// swb = swingy pro plán obchodu: neprolomené vrcholy / dna za posledních tolik svíček (0 = vypnuto; tenká šedá čára „sw“ v grafu)
// sw = sweep likvidity za minimum / maximum tolika předchozích svíček (0 = vypnuto; jen karta Edge, viz analysis.js)
// rsi = RSI a jeho události (null = vypnuto): n = délka, ob / os = překoupení / přeprodání, div = vzdálenost dvou pivotů pro divergenci [min, max] svíček,
//   divMin = min. rozdíl RSI mezi pivoty, divZone = první pivot divergence musí mít RSI aspoň ob − divZone (medvědí) / nejvýš os + divZone (býčí), gap = min. svíček mezi stejnými událostmi
// fib = automatický Fibonacci z posledního pohybu (null = vypnuto): bars = okno, ve kterém se hledá maximum a minimum pohybu, minLegAtr = pohyb menší než tolik ATR se nekreslí,
//   ret = úrovně návratu, ext = extenze (cíle ve směru pohybu), tag = úroveň do tag × cl od fib návratu se označí „+fib“
// 12. 12. 2026 (tools/fib-rsi-lab.mjs, 2017–2026): RSI události ani fib návraty edge NEMAJÍ → jen informace v grafu a v kartě Edge, ne do skóre / hierarchie / bota.
//   RSI z překoupení ↓ na 1D: 44×, edge 7 d −1,9 %, 30 d −7,4 % (t −2,0) – po výstupu z překoupení cena spíš dál roste. Ostatní RSI kolem nuly.
//   Fib návraty drží HŮŘ než kontrolní poměry (1D 42 % vs. 47 %, 4H 46 % vs. 48 %; náhoda ~50 %), shoda s R/S nepomáhá → „+fib“ je jen popisek, zónu nezesiluje.
const RSIP = { n: 14, ob: 70, os: 30, div: [5, 60], divMin: 3, divZone: 10, gap: 10 };
const FIBP = { ret: [0.382, 0.5, 0.618, 0.786], ext: [1.272, 1.618], minLegAtr: 3, tag: 0.5 };
export const PAR = {
  '4h': { cl: 0.010, rng: 0.05, neck: 0.03, flat: 0.0004, fit: 0.012, view: 150, sw: 60, swb: 60, rsi: RSIP, fib: { ...FIBP, bars: 120 } },
  '1d': { cl: 0.018, rng: 0.09, neck: 0.05, flat: 0.0008, fit: 0.02,  view: 300, sw: 60, swb: 60, rsi: RSIP, fib: { ...FIBP, bars: 120 } },
  '1w': { cl: 0.030, rng: 0.18, neck: 0.10, flat: 0.003,  fit: 0.04,  view: 260, sw: 60, swb: 40, rsi: RSIP, fib: { ...FIBP, bars: 104 } }
};

// Plán obchodu (doladíme)
// capMode = 'equity' → velikost pozice z počátečního kapitálu + P&L deníku (dynamicky), 'fixed' → pevně z čísla v poli; capOpenRisk = odečíst riziko otevřených obchodů
// targetRR = vstup z ATR se SL za strukturou se posune limitem blíž ke struktuře, aby R:R k cíli 1 bylo aspoň tolik (jinak čekat)
// maxLevelAtr / maxLevelPct = úroveň dál než tolik ATR nebo procent od ceny se pro plán ignoruje (nereálný vstup/cíl)
// fallbackAtr = když nad/pod cenou chybí historická úroveň (nové maximum/minimum), cíle se vezmou jako cena ± násobek ATR
// biasFrom = odkud plán bere preferovanou stranu: 'mtf' (hierarchie 1W → 1D → 4H; čekat = žádný preferovaný) nebo 'score' (Pythia skóre)
// clickSnap = ťuknutí do grafu do této vzdálenosti od úrovně (podíl ceny) se přichytí k úrovni
// fibTarget = když v dosahu není úroveň, cíl se místo náhradního ATR vezme z Fibonacciho extenze (1,272 / 1,618) posledního pohybu, je-li rozumně daleko.
//   VYPNUTO (12. 12. 2026, tools/fib-rsi-lab.mjs): extenze nereagují jako cíl líp než jiné poměry (4H otočka 35,6 % vs. kontrola 35,9 %, n 225 / 504).
export const PLAN = { fibTarget: false, capMode: 'equity', capOpenRisk: true, biasFrom: 'mtf', clickSnap: 0.02, minRR: 1.5, targetRR: 2, zone: 0.015, slAtr: 0.6, fallbackAtr: [2, 3.5], maxLevelAtr: 3, maxLevelPct: 0.12, riskOptions: [0.5, 1, 2], defaultCap: 5000, defaultRisk: 1 };

// Značky v grafu: popisek jen u důležitých nebo čerstvých, ostatní jen symbol
// recentBars = kolik posledních svíček má popisky (imp >= recentMinImp), starší jen imp >= oldMinImp (6 = starší bez popisků)
// hidePivots = skrýt pomocné body dvojitého vrcholu/dna (V1, V2, D1, D2)
export const MARKERS = { recentBars: 90, recentMinImp: 4, oldMinImp: 6, hidePivots: true, fundAlwaysLabel: true };

// Graf: na úzké obrazovce (< 600 px) ukázat jen tento podíl svíček z PAR.view
// alarmColor = barva čar cenových alarmů, clickBars = do kolika svíček od kliknutí hledat značku
// zoomStep = násobek přiblížení tlačítkem, minBars = nejmenší počet svíček na obrazovce
export const CHART = { mobileViewFactor: 0.4, alarmColor: '#5b9bff', clickBars: 1, zoomStep: 0.7, minBars: 20 };

// Patterny v grafu (vlastní vykreslování):
// rgb = barva (bílá), width = tloušťka hran, fillAlpha = průhlednost výplně, recentBars = kreslit jen patterny končící v posledních N svíčkách,
// freshBars = hotové patterny starší než N svíček se zeslabí na fadedAlpha, targetBars = délka čáry cíle, maxTargets = u kolika nejnovějších průrazů kreslit cíl,
// showNames / showTargets = názvy a cíle
export const PATTERNS = { rgb: '232,236,243', width: 1.5, fillAlpha: 0.08, recentBars: 150, freshBars: 40, fadedAlpha: 0.4, fontPx: 11, targetBars: 12, maxTargets: 1, showNames: true, showTargets: true };

// Úrovně: barva čar; počet dotyků pro střední (2 px) a silnou (3 px) čáru
// zoneRgb / zoneAlpha = pásmo kolem úrovně (šířka = PAR[tf].cl), silnější úroveň = sytější pásmo
export const LEVELS = { swingColor: 'rgba(141,151,170,.75)', color: 'rgba(247,147,26,.85)', midTouches: 3, strongTouches: 4, roundStep: 5000, zoneRgb: '247,147,26', zoneAlpha: [0.12, 0.19, 0.28] };

// RSI pásmo pod svíčkami (vlastní osa 0–100): height = podíl výšky grafu, color = čára RSI, guide = čáry překoupení / přeprodání (PAR[tf].rsi.ob / os)
export const RSIV = { height: 0.2, color: '#e8ecf3', guide: 'rgba(141,151,170,.55)' };

// Fibonacci v grafu: rgb = barva čar, alpha = průhlednost úrovní návratu, extAlpha = extenzí, fontPx = popisky. Úroveň R/S do PAR[tf].cl × tag od fib návratu = popisek „+fib“ (jen informace).
export const FIB = { rgb: '244,114,182', alpha: 0.55, extAlpha: 0.4, fontPx: 10 };

// Volume profile (objem podle ceny) za viditelnou část grafu: bins = počet pásem, widthPct = max. šířka (podíl šířky grafu),
// alpha = průhlednost, poc = barva pásma s největším objemem (Point of Control)
export const VPROFILE = { bins: 48, widthPct: 0.22, alpha: 0.16, rgb: '141,151,170', poc: 'rgba(247,147,26,.45)' };

// Vzhled: barva velké ceny v hlavičce – 'change' (zelená/červená podle denní změny), 'orange', 'white'
// tabs = záložky dole (pořadí), closedByDefault = karty sbalené při prvním spuštění (začátek nadpisu), eventsShown = kolik událostí ukázat
export const UI = { priceColor: 'change', tabs: ['graf', 'signaly', 'obchod', 'bot', 'trh', 'vice'], closedByDefault: ['Edge signálů', 'Co přichází', 'Deriváty'], eventsShown: 15 };

// Deník obchodů: target = na kterém cíli se obchod uzavře ('tp1' | 'tp2'), feePct = poplatek za stranu v %,
// partialPct = kolik % pozice zavře tlačítko „Zavřít část“
export const TRADES = { target: 'tp1', feePct: 0.05, partialPct: 50 };   // 0,05 % = taker Binance USDⓈ-M (konzervativně, ruční obchody bývají tržní)

// Synchronizace deníku obchodů přes soukromý GitHub repozitář (iPhone ↔ PC ↔ složka Dokumenty\pythia-data)
export const SYNC = { owner: 'libkrajca-sketch', repo: 'pythia-data', path: 'obchody.json', paperPath: 'paper.json', branch: 'main', pullEverySec: 60 };

// Vyhodnocení edge: horizonty (svíčky), hlavní horizont pro řazení, min. počet výskytů pro důvěryhodnost, kolik svíček stáhnout
export const EDGE = { hz: [1, 3, 7, 30], mainH: 7, minN: 15, bars: { '4h': 5000, '1d': 3500, '1w': 1000 } };

// Pythia skóre (0–100): mix trendu na 4H/1D/1W, čerstvých signálů vážených podle edge (EDGE_VYSLEDKY.md) a Fear & Greed.
// tfWeight = váha timeframu v trendu, mix = poměr složek, recentBars = jak čerstvý signál se počítá,
// signals = body za skupinu signálu na 1D (4H poloviční, 1W se nepočítá); kladné = býčí, záporné = medvědí.
// Záporný edge = cena se po signálu spíš vracela → signál se počítá opačně (jako varování).
export const SCORE = {
  tfWeight: { '4h': 0.25, '1d': 0.45, '1w': 0.30 },
  mix: { trend: 0.6, signals: 0.3, fg: 0.1 },
  recentBars: { '4h': 12, '1d': 7, '1w': 3 },
  // 14. 12. 2026 přepočteno po opravě detekce (tools/edge-lab.mjs, EDGE_VYSLEDKY.md): Průraz 60 ↓ a Dvojité dno ↑ bez edge → vyřazeny;
  // sweepy 60 = pokračování (po sweepu minima cena spíš dál klesá, po sweepu maxima roste) → počítají se opačně.
  signals: { 'Dvojitý vrchol ↓': -2, 'Průlom 60 svíček ↑': 1, 'Sweep minima 60 ↑': -1, 'Sweep maxima 60 ↓': 0.5, 'Vysoký funding ↑': 0.5, 'Záporný funding ↑': 0.5 },
  long: 60, short: 40, fgLow: 20, fgHigh: 80
};

// Kelly: f = W − (1 − W) / R; fraction = část Kellyho (0,25 = čtvrt-Kelly, konzervativní), maxPct = strop rizika na obchod v %,
// minTrades = od kolika uzavřených obchodů v deníku brát úspěšnost z deníku místo z edge,
// shrinkN = zmenšení důvěry u malých vzorků: úspěšnost se táhne k 50 % a zisk/ztráta k 1 váhou n / (n + shrinkN)
export const KELLY = { fraction: 0.25, maxPct: 3, minTrades: 10, shrinkN: 20 };

// Deriváty (Binance Futures): funding za 8 h jako zlomek (0.0005 = 0,05 %), skok OI za den, extrémy poměru long/short účtů,
// fundDays = kolik dní historie fundingu stáhnout (pro graf a edge)
export const DERIV = { fundHigh: 0.0002, fundLow: -0.00005, oiJump: 0.08, lsHigh: 2.5, lsLow: 0.8, fundDays: 1500 };

// Náklady obchodu – Binance USDⓈ-M futures, běžný uživatel (ověřeno 9. 12. 2026): maker 0,02 %, taker 0,05 % z hodnoty pozice.
// maker = limitní příkaz (vstup limitem, cíl limitem), taker = tržní vstup, stop (stop-market), výstup časem / ručně.
// fund = funding při držení pozice: v každém vypořádání (0 / 8 / 16 UTC) Long platí 8h sazbu × hodnota pozice, Short ji dostává (záporná sazba naopak).
// fundDefault = 8h sazba, když data chybí (Binance má historii od 9/2019; 0,01 % = základní úrok Binance).
export const COST = { maker: 0.02, taker: 0.05, fund: true, fundDefault: 0.0001 };

// Papírový bot (běží na GitHub Actions každých 15 min – tools/paper-bot.mjs, stav v pythia-data/paper.json, appka ho jen zobrazuje).
// enabled = kill-switch (false → nové vstupy stop, čekající příkazy se zruší), cap = počáteční papírový kapitál v USD, tf = timeframe plánu,
// maxRiskPct = strop rizika na obchod (Kelly ¼ ho nepřekročí), maxLev = max. hodnota pozice / kapitál, maxOpen = max. současných pozic,
// partialPct = kolik % zavřít na cíli 1 (pak SL na vstup, zbytek na cíl 2), cooldownH = pauza po stop-lossu,
// dayLossPct / weekLossPct = limit ztráty za 24 h / 7 dní (z počátečního kapitálu; 0 = vypnuto), maxDDPct = ztráta proti počátečnímu kapitálu, kdy se bot zastaví úplně (kill-switch),
// mode = 'mtf' (hierarchie 1W → 1D → 4H, riziko = maxRiskPct × MTF.risk, bez Kellyho) nebo 'score' (Pythia skóre + plán 1D + Kelly ¼, verze v1),
// heartbeatH = jak často uložit stav i bez změny, cost = poplatky maker/taker + funding (COST), slipPct = skluz v % na tržní vstup a stop (gap přes stop = open), maxHistory / maxLog = kolik obchodů / záznamů držet
export const BOT = { enabled: true, mode: 'mtf', cap: 1000, tf: '1d', maxRiskPct: 1, maxLev: 3, maxOpen: 1, partialPct: 50, cooldownH: 24,
  dayLossPct: 2, weekLossPct: 5, maxDDPct: 20, heartbeatH: 4, cost: COST, slipPct: 0.05, maxHistory: 500, maxLog: 200 };

// Hierarchie timeframů 1W → 1D → 4H (mtfAt / mtfBacktest v analysis.js).
// w: týdenní režim – close vs. EMA[0] a EMA[0] vs. EMA[1] → Býčí / Medvědí / Neutrální (povolený směr).
// d: denní strategie (6. 12. 16:10 ADX 25 → 20: 12,8 → 16,8 obchodů/rok, +47 → +84 R, PF 1,72 → 2,02, lepší v obou polovinách;
//    trend je monotónní – ADX 15–22 vše lepší než 25) – ADX ≥ adxTrend = trend, ≤ adxRange = boční trh, mezi = slabý trend; volatilita (ATR/cena) v percentilu ≥ volExtreme
//    za posledních volLook dní = neobchodovat. Směr dne = close a EMA[0] vůči EMA[1].
// h4: vstup v trendu = návrat k EMA[0] (touch = tolerance) za posledních pullBars svíček + potvrzující svíčka zpět ve směru,
//    align = 4H EMA[0] musí být ve směru obchodu, RSI v pásmu; SL za extrém + slAtr × ATR (min minSlAtr, max maxSlAtr), cíle tpR × riziko.
// range: boční trh = návrat do Bollingerových pásem (bb, bbK) s RSI ≤ rsiLong / ≥ rsiShort, cíl 1 = střed pásma, cíl 2 = protější hrana.
// risk: násobek rizika – full (týden i den souhlasí v trendu), half (slabý trend / jeden TF bez směru; 0 = jen plné situace – od 6. 12. 2026,
//    jediná varianta kladná i od 2023: PF 1,49), range (boční trh; 0 = vypnuto –
//    backtest 2018–2026: −1,3 R za 36 obchodů, proto zatím jen čekat; 0.5 = zapnout návraty od hran pásma).
// h4.hours = [od, do) UTC hodiny, kdy smí vzniknout vstupní signál (např. [7, 21] = EU + US seance); bez klíče = kdykoli.
// h4.entry: 'confirm' = vstup po potvrzující svíčce (tržně), 'limit' = limitní příkaz u EMA[0] + touch, platí do další 4H svíčky
//    (od 6. 12. 2026 'limit': backtest +47 R / PF 1,72 místo +35 R / 1,57, lepší v obou polovinách historie i ve walk-forward).
//    Laboratoř (tools/fib-rsi-lab.mjs): 'fib' = limit na Fibonacciho návratu h4.fib.r posledního 4H pohybu (h4.fib.bars svíček, musí být ve směru obchodu),
//    'emafib' = limit u EMA[0] jen když EMA leží ve fib zóně h4.fib.zone (± tol). Výchozí zůstává 'limit'.
//    12. 12. 2026 (náklady + funding + zpoždění 1 h): limit u EMA20 PF 1,59 · fib 0,382 0,85 · fib 0,5 0,98 · fib 0,618 1,30 · EMA20 ve fib zóně 1,21
//    (do 2023 0,77 / od 2023 2,17 – nestabilní) → fib vstup ZAMÍTNUT.
// sides: 'long' = Short vypnutý (Short v backtestu Ø +0,04 R – zatím ponechán, rozhodnou paper výsledky).
// lvl: filtr úrovní – on = nevstupovat, když denní úroveň (analyze, posledních bars dní) leží mezi vstupem a cílem 1 (backtest: bez přínosu → vypnuto).
// fund: filtr fundingu (8h sazba, průměr za days dní) – Short se neotevře, když je průměr < minShort (přeplněné shorty → squeeze;
//    edge 2022–2026: záporný funding 17×, cena pak rostla v 71 %), Long když > maxLong (null = nikdy). Zapnuto 6. 12. 2026: backtest v appce
//    od 11/2022: bez filtru 50× +19,7 R PF 1,73, s filtrem 45× +22,8 R PF 1,99 (vyřadil 5 shortů, malý vzorek – souhlasí s edge fundingu).
//    Bez dat fundingu (bot: Binance i OKX nedostupné) se filtr neuplatní.
// exit: po cíli 1 se SL posouvá za 4H EMA[0] − trailAtr × ATR (jen ve směru zisku); tp2 = false → žádný pevný cíl 2, zbytek jede trailingem
//    (backtest 2018–2026: +45 R místo +16 R, stabilní pro trailAtr 0,25–1). trailAtr = 0 → vypnuto, cíl 2 = tpR[1].
// bt: backtest – riskPct = riziko na obchod při násobku 1, cost = poplatky maker/taker + funding (COST), slipPct = skluz v % na tržní vstup a stop (limit a cíle bez skluzu), partial = podíl na cíli 1, maxBars = časový limit (4H svíčky, 0 = bez limitu), coolBars = pauza po SL.
export const MTF = {
  sides: 'both',
  w: { ema: [20, 50] },
  d: { ema: [20, 50], adxTrend: 20, adxRange: 15, volExtreme: 0.95, volLook: 365 },
  h4: { entry: 'limit', ema: [20, 50], touch: 0.003, pullBars: 6, align: true, rsiLong: [40, 70], rsiShort: [30, 60], slAtr: 0.5, minSlAtr: 1, maxSlAtr: 4, tpR: [1.5, 3], minRR: 1,
    fib: { bars: 60, r: 0.5, zone: [0.382, 0.618], tol: 0.003, minLegAtr: 3, ret: [0.382, 0.5, 0.618, 0.786], ext: [1.272, 1.618] } },
  range: { bb: 20, bbK: 2, rsiLong: 40, rsiShort: 60 },
  risk: { full: 1, half: 0, range: 0 },
  exit: { trailAtr: 0.5, tp2: false },
  lvl: { on: false, bars: 500, par: PAR['1d'] },
  fund: { on: true, days: 7, minShort: 0, maxLong: null },
  // expect = co čekat od paper bota podle backtestu (2018–2026, 154 obchodů, ADX 20) – karta Bot porovnává s realitou;
  // sdR = směrodatná odchylka R jednoho obchodu (pro pásmo „ještě v normě“ = průměr ± 2 · sdR / √n), since = od kdy bot jede podle hierarchie
  // 9. 12. 2026 (audit, tools/cost-lab.mjs): realistické náklady (maker/taker + funding) a vstup o 1 h později (GitHub cron), jen období od 2023
  // (na starší historii se ladilo). Dřív 2018–2026 bez fundingu: 49 %, Ø +0,52 R, PF 1,95. Celá historie D: Ø +0,37 R, PF 1,59.
  expect: { win: 0.44, avgR: 0.38, pf: 1.62, perYear: 15.0, mdd: 0.094, sdR: 2.20, since: '2026-12-06', minN: 10 },
  bt: { riskPct: 1, cost: COST, slipPct: 0.05, maxLev: 3, partial: 0.5, maxBars: { trend: 0, range: 30 }, coolBars: 6 }
};

// ETF toky (US spot Bitcoin ETF). Zdroj: The Commoner Bitcoin ETF Tracker by TFTC (tftc.io/bitcoin-etf-flows), CC BY 4.0 – nutno uvádět.
// Paper bot (GitHub Actions) data jednou za checkH hodin stáhne a uloží zeštíhlená do pythia-data/<path>; appka je čte přes synchronizaci.
// gap = velký den stejného směru nejdřív po tolika obchodních dnech (série se nepočítá víckrát), bigDay = den s přílivem / odlivem ≥ tolik USD je značka v grafu (vrstva Fundament), week = součet za weekDays obchodních dní ≥ tolik = silnější značka.
// Značka se dává na den PO obchodním dni (data vycházejí po zavření US trhu) – edge tak nepočítá s budoucností.
export const ETF = { path: 'etf.json', src: 'https://www.tftc.io/bitcoin-etf-flows/data.json', checkH: 6, bigDay: 500e6, gap: 3, week: 2e9, weekDays: 5,
  credit: 'Zdroj: The Commoner Bitcoin ETF Tracker by TFTC (tftc.io/bitcoin-etf-flows), CC BY 4.0' };

// Zprávy → Claude skóre. Paper bot jednou denně (po hourUTC) stáhne titulky z RSS (feeds) za lookH hodin (když jich je < minItems, za lookMaxH), Claude (model) je ohodnotí
// od −2 (silně negativní pro cenu BTC) do +2 (silně pozitivní) a uloží do pythia-data/<path> (historie keepDays dní).
// Potřebuje GitHub secret ANTHROPIC_API_KEY; bez něj se krok přeskočí. Značka v grafu (vrstva Fundament) při |skóre| ≥ minAbs.
export const NEWS = { path: 'zpravy.json', model: 'claude-haiku-5-5', hourUTC: 6, maxItems: 40, lookH: 24, lookMaxH: 48, minItems: 15, keepDays: 180, minAbs: 1,
  feeds: ['https://www.coindesk.com/arc/outboundfeeds/rss/', 'https://cointelegraph.com/rss', 'https://bitcoinmagazine.com/feed'] };

// Strategie (každá má vlastní papírový účet v pythia-data → porovnání v kartě Bot). over = změny proti MTF (hloubkové sloučení).
// type 'donchian' = jiná logika (DON níže); bez type = hierarchie (MTF + over). bot = změny proti BOT pro papírový účet strategie
// (9. 12. 2026: Donchian bez denního / týdenního limitu ztráty – backtest je nemá a série 10+ ztrát je u něj normální; kill-switch maxDDPct platí dál).
export const STRATS = [
  { id: 'mtf', name: 'Hierarchie 1W → 1D → 4H', short: '4H', path: 'paper.json', lo: '4h', over: {} },
  { id: 'don4h', type: 'donchian', name: 'Donchian průraz 4H', short: 'Don', path: 'paper-don.json', lo: '4h', bot: { cooldownH: 0, dayLossPct: 0, weekLossPct: 0 } },
  // 8. 12. 2026: Donchian soubor – kanály 20 / 40 / 60 (exit N/2), každý vlastní pozice s 1/3 rizika (celkem max. 1 %), riziko × k podle volatility
  // (vol = směrodatná odchylka denních výnosů za look dní, k = medián vol za medDays dní / vol, omezeno min–max). Vlastní účet 1 000 $ (3 × 333 $).
  // Lab tools/ens-lab.mjs (2017–2026, skluz 0,05 %): N 20 samotný 17,8 %/rok PF 1,79 (1,83 / 1,74) · soubor 19,2 % PF 2,02 (2,25 / 1,77) ·
  // soubor + volatilita 25,6 % PF 2,28 (2,44 / 2,10), propad 4,4 % (bez složeného úročení). Parametry zvolené předem, neladěné.
  { id: 'donens', type: 'donchian', name: 'Donchian soubor 20/40/60', short: 'Ens', path: 'paper-ens.json', lo: '4h', bot: { cooldownH: 0, dayLossPct: 0, weekLossPct: 0 },
    over: { ens: [20, 40, 60], vol: { look: 30, medDays: 365, min: 0.5, max: 1.5 },
      // 9. 12. 2026 (tools/cost-lab.mjs): taker + funding + zpoždění 1 h, od 2023 (dřív celá historie: 32 %, Ø +0,58 R, PF 2,02)
      expect: { win: 0.29, avgR: 0.49, pf: 1.77, perYear: 100.5, mdd: 0.093, sdR: 3.44, since: '2026-12-08', minN: 20 } } }
  // Vyřazeno 6. 12. 2026 (backtest ≈ nula): { id: 'mtf1h', name: 'Rychlá 1W → 1D → 1H', path: 'paper-1h.json', lo: '1h', over: { dur: {…, lo: 3600} } }
];
// Donchian průraz 4H (literatura: trend following / Donchian – Zarattini, Pagani, Barbon 2025). n = délka kanálu, exitN = trailing kanál,
// slAtr = počáteční SL v ATR, dEma = 1D filtr trendu. Backtest 2017–2026 (n 20): 44,6 obchodů/rok, 34 %, PF 1,89, 9 z 10 let kladných.
export const DON = { n: 20, exitN: 10, slAtr: 2, dEma: 50,
  bt: { riskPct: 1, cost: COST, slipPct: 0.05, maxLev: 3 },
  // se skluzem 0,05 % (6. 12. 2026): PF 1,91 → 1,79, Ø +0,45 → +0,40 R; skluz 0,1 % → PF 1,68
  // 9. 12. 2026 (tools/cost-lab.mjs): taker 0,05 % + funding + vstup o 1 h později, od 2023 (dřív: 33 %, Ø +0,40 R, PF 1,79 na celé historii)
  expect: { win: 0.29, avgR: 0.41, pf: 1.72, perYear: 43.9, mdd: 0.112, sdR: 2.92, since: '2026-12-06', minN: 15 } };

// Upozornění – výchozí nastavení
// maxAgeDays = upozornit jen na události mladší než tolik dní (dřív se při dočtení ETF dat ohlásila celá historie)
export const ALERTS = { level: true, strong: true, forming: true, fund: true, minImp: 4, checkEverySec: 60, maxAgeDays: 2 };

export const COL = { tech: '#5b9bff', fund: '#e8c06a', sent: '#4fd1c5', der: '#c084fc' };

const tOf = s => Date.parse(s + 'T00:00:00Z') / 1000;

// Ověřitelné fundamentální události. (ETF toky a zprávy doplňuje papírový bot – etfEvents / newsEvents.)
export const FUND = [
  { d: '2024-04-20', dir: 1, imp: 4, short: 'Halving', title: 'Halving – odměna za blok klesla na 3,125 BTC', txt: 'Nabídka nových BTC se snížila na polovinu.' },
  { d: '2024-11-05', dir: 0, imp: 4, short: 'Volby USA', title: 'Prezidentské volby v USA', txt: 'Velká makro a regulační událost pro krypto.' },
  { d: '2024-12-30', dir: 0, imp: 3, short: 'MiCA', title: 'MiCA v EU plně účinná', txt: 'Jednotná pravidla pro poskytovatele kryptoslužeb v EU.' },
  { d: '2025-03-06', dir: 1, imp: 4, short: 'BTC rezerva', title: 'Výnos o Strategické bitcoinové rezervě USA', txt: 'Vláda USA drží zabavené BTC jako rezervu.' },
  { d: '2025-07-18', dir: 1, imp: 4, short: 'GENIUS Act', title: 'Podepsán zákon GENIUS Act (stablecoiny)', txt: 'První federální rámec pro stablecoiny v USA.' },
  { d: '2026-09-15', dir: -1, imp: 5, short: 'CLARITY ✗', title: 'Senát USA zablokoval CLARITY Act (49:50)', txt: 'Zákon o struktuře kryptotrhu neprošel, BTC spadl k ~76 000 $.', url: 'https://www.bit.com/knowledge-hub/regulation-compliance' },
  { d: '2026-09-16', dir: 1, imp: 3, short: 'Rezerva', title: 'Výbor Sněmovny posunul zákon o BTC rezervě', txt: 'Návrh zákona o strategické rezervě postoupil dál.', url: 'https://www.gibsondunn.com/wp-content/uploads/2026/11/digital-assets-recent-updates-september-and-october-2026.pdf' }
].map(f => ({ ...f, t: tOf(f.d), layer: 'fund' }));

export const NEXT = [
  'GENIUS Act (stablecoiny) nabývá účinnosti nejpozději ~18. 1. 2027 – 18 měsíců od podpisu, nebo dřív po schválení prováděcích pravidel.',
  'CLARITY Act: po zablokování v Senátu (15. 9. 2026) leží regulace trhu na SEC – sleduj její pravidla pro kryptoaktiva.'
];
