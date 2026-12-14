# Pythia – vyhodnocení edge

## ⟳ Přepočet 14. 12. 2026 po opravě detekce (tools/edge-lab.mjs, GitHub Actions, větev lab-edge)
Detekce od 9. 12. čeká na potvrzení pivotu (bez pohledu do budoucnosti). Stejný výpočet jako karta Edge (horizont 7 svíček), navíc t-statistika
a půlky do / od 2023. 1D 3 406 svíček (8/2017 – 12/2026, náhodná svíčka +0,95 % za 7 dní), funding okno 1 500 dní, F&G od 2018.
**Tabulky níže z 5. 12. (první běh) platí pro starou detekci – patterny přeceňovaly.**

| 1D signál | Počet | Úsp. 7 d | Edge 7 d | t | Do 2023 | Od 2023 | Dřív (5. 12.) | Váha skóre |
|---|---|---|---|---|---|---|---|---|
| Dvojitý vrchol ↓ | 18 | 67 % | +3,22 % | 1,18 | +1,87 % | +4,58 % | +7,19 % | −3 → **−2** |
| Průlom 60 svíček ↑ | 53 | 55 % | +0,77 % | 0,56 | +0,31 % | +1,60 % | +0,74 % | 1 |
| Průraz 60 svíček ↓ | 19 | 42 % | −0,01 % | 0,00 | −2,72 % | +3,71 % | −2,07 % | 1 → **vyřazen** |
| Dvojité dno ↑ | 23 | 39 % | −0,76 % | −0,47 | +1,75 % | −4,03 % | −1,38 % | −1 → **vyřazeno** |
| Sweep minima 60 ↑ | 32 | 38 % | −5,74 % | −2,95 | −6,28 % | −4,84 % | – | **nově −1** (kontra) |
| Sweep maxima 60 ↓ | 62 | 40 % | −2,43 % | −1,81 | −2,72 % | −2,10 % | – | **nově +0,5** (kontra) |
| Záporný funding ↑ | 17 | 71 % | +1,43 % | 1,35 | – | +1,70 % | stejné | 0,5 |
| Vysoký funding ↑ | 15 | 73 % | +2,55 % | 1,29 | – | +2,55 % | stejné | 0,5 |
| Otočka sentimentu ↑ | 33 | 64 % | +1,75 % | 1,02 | +2,71 % | +0,09 % | – | ne (od 2023 nula) |
| RSI z překoupení ↓ | 44 | 41 % | −1,88 % | −1,51 | −2,48 % | −1,01 % | – | ne (viz RSI níže) |

Málo dat (< 15): Golden cross 9× edge −4,03 % (t −2,5), Death cross 10× +2,90 %, Konsolidace ↑ 7× +9,24 %, klíny a trojúhelníky 1–5×.
4H (5 000 svíček, 9/2024 – 12/2026): všechny signály v pásmu ±0,6 %, kromě RSI divergence ↓ (17×, −0,83 %, t −2,0) – bez edge, zůstávají jen jako potvrzení.
1W: vše < 15 výskytů.

Závěr: oprava detekce snížila edge Dvojitého vrcholu zhruba na polovinu a smazala „kontra“ efekt Průrazu 60 ↓ i Dvojitého dna.
Nejsilnější a v obou půlkách stabilní je sweep minima 60 na 1D (cena pak spíš dál klesá) → poprvé ve skóre. Sweepy na 1D tedy znamenají
pokračování, ne otočku. Skóre ovlivňuje jen kartu Pythia skóre (plán i bot jedou podle hierarchie), testovaných skupin je hodně → t ~ 3 je hranice, ne jistota.

---

## První běh 5. 12. 2026 (stará detekce s pohledem do budoucnosti)

Edge = průměrný výnos ve směru signálu po 7 svíčkách minus výnos náhodné svíčky.
Úspěšnost = podíl případů, kdy se cena za 7 svíček pohnula ve směru signálu.
Spolehlivé jsou jen řádky s ≥ 15 výskyty. Výsledky jsou in-sample a zatím bez rozdělení na trénink/test.

## 1D (3 398 svíček, 17. 8. 2017 – 5. 12. 2026; náhodná svíčka +0,97 % za 7 dní, růst v 52 %)

| Signál | Počet | Úspěšnost 7 d | Ø 7 d | Edge 7 d |
| --- | --- | --- | --- | --- |
| Dvojitý vrchol ↓ | 18 | 72 % | +6,22 % | **+7,19 %** |
| Průlom 60 svíček ↑ | 52 | 54 % | +1,71 % | +0,74 % |
| Dvojité dno ↑ | 23 | 39 % | −0,41 % | −1,38 % |
| Průraz 60 svíček ↓ | 20 | 37 % | −3,04 % | −2,07 % |

Málo dat (< 15), jen orientačně: Death cross 10× / 67 % / +3,50 %, Golden cross 9× / 22 % / −4,05 %, Konsolidace ↑ 7× / +9,21 %.

## 4H (5 000 svíček, 24. 8. 2024 – 5. 12. 2026; náhodná svíčka −0,02 % za 7 svíček)

| Signál | Počet | Úspěšnost 7 sv. | Edge 7 sv. |
| --- | --- | --- | --- |
| Dvojitý vrchol ↓ | 40 | 50 % | +0,46 % |
| Konsolidace ↑ | 39 | 56 % | +0,11 % |
| Konsolidace ↓ | 42 | 50 % | +0,10 % |
| Death cross | 15 | 47 % | +0,09 % |
| Průraz 60 svíček ↓ | 26 | 42 % | +0,09 % |
| Průlom 60 svíček ↑ | 34 | 32 % | −0,25 % |
| Dvojité dno ↑ | 37 | 46 % | −0,28 % |

## 1W (486 svíček) – všechny signály < 15 výskytů, nevyhodnocovat.

## Závěry pro další krok (Pythia skóre)
- Na 1D je jediný výrazný kladný edge **Dvojitý vrchol ↓** (shorty po prolomení neckline).
- **Průraz 60 svíček ↓** a **Dvojité dno ↑** mají na 1D záporný edge – cena se po nich spíš vracela. Nebrat je jako vstupní signál, spíš jako varování.
- **Průlom 60 svíček ↑** má na 1D mírně kladný edge s nejvíce daty (52×).
- 4H signály jsou kolem nuly – samostatně bez edge, použít jen jako potvrzení 1D.

## Funding (Binance Futures, 1D, 10/2022–12/2026, prahy 0,02 % / −0,005 % na 8 h)
- Záporný funding ↑: 17×, úspěšnost 7 sv. 71 %, Ø 7 sv. +2,38 %, Ø 30 sv. +3,56 % → kontra signál funguje.
- Vysoký funding: 15×, jako signál ↓ jen 27 % (cena rostla, Ø +3,5 % za 7 sv.) → přeznačeno na „Vysoký funding ↑“.
- Přeplněné longy (L/S): 3× (Binance dává jen 30 dní) – zatím nehodnotit.

## ETF toky (6. 12. 2026, 1D, data TFTC od 1/2024, horizont 7 svíček)
Značka = den PO obchodním dni (bez pohledu do budoucnosti). Náhodná svíčka: za 7 dní Ø +0,96 %, růst v 52 %.

| Signál | Počet | Úspěšnost 7 sv. | Edge 7 sv. |
|---|---|---|---|
| ETF velký příliv ↑ (den ≥ 500 mil. $) | 37 | 59 % | −0,35 % |
| ETF velký odliv ↓ (den ≥ 500 mil. $) | 24 | 57 % | +0,75 % |
| ETF týdenní příliv ↑ (5 dní ≥ 2 mld. $) | 21 | 38 % | −1,61 % |
| ETF týdenní odliv ↓ (5 dní ≥ 2 mld. $) | 5 | 60 % | −0,20 % (málo dat) |

Závěr: ETF toky na 7 dní nepředpovídají – žádný edge. Silný týdenní příliv je spíš krátkodobě kontra (po 7 dnech cena spíš níž,
po 30 dnech výš). Do skóre ani hierarchie se nepřidávají; zůstávají jako informace (karta ETF + značky v grafu).
Znovu vyhodnotit, až bude víc dat (hlavně odlivy).

## Likvidita – skluz a sweep (6. 12. 2026, tools/liq-lab.mjs, Binance 4H 2017-08 – 2026-12, 1D složené ze 4H)

### Skluz (tržní vstup a stop o X % hůř, gap přes stop = plnění na open)
| Strategie | Skluz | PF | Ø R | Σ R | do 2023 / od 2023 PF |
|---|---|---|---|---|---|
| Hierarchie 4H | 0 % | 2,01 | +0,54 | +83,3 | 2,25 / 1,71 |
| Hierarchie 4H | 0,05 % | 1,95 | +0,52 | +80,4 | 2,20 / 1,64 |
| Hierarchie 4H | 0,1 % | 1,90 | +0,50 | +77,5 | 2,15 / 1,59 |
| Donchian 4H | 0 % | 1,91 | +0,45 | +183,4 | 1,94 / 1,89 |
| Donchian 4H | 0,05 % | 1,79 | +0,40 | +163,6 | 1,83 / 1,75 |
| Donchian 4H | 0,1 % | 1,68 | +0,35 | +144,8 | 1,73 / 1,62 |

Hierarchie vstupuje limitem → skluz ji skoro nebolí. Donchian (tržní vstup na průrazu + široký stop) ztrácí víc, ale i při 0,1 % zůstává PF 1,68.
Výchozí model teď: slipPct 0,05 % (MTF.bt, DON.bt, BOT) – expect v configu přepočteno.

### Sweep likvidity (knot pod minimum / nad maximum N svíček a close zpět)
Testováno 7 variant (N 20/60, pivoty, min. knot 0,3 ATR, tělo svíčky) × Long/Short × 1D/4H, obchod 2 R se skluzem 0,05 % a poplatky.
- Jako signál otočky **nefunguje**: obchod 2R ve směru otočky PF 0,5–1,1 téměř všude, i s 1D filtrem trendu.
- 1D, sweep minima 60 svíček (ze shluku jen první): 7 sv. **−5,8 %** proti průměru (t −3,1, n 34), záporné v obou půlkách
  → po „vybrání stopek“ pod minimem cena spíš **pokračuje dolů**. Obrácený obchod (short) PF 1,69, ale jen 31 obchodů a výběr až po pohledu na data → nepoužívat.
- 4H: vše kolem nuly (|t| < 2,5 při ~50 testech = šum).
Závěr: sweep je v appce jen jako informace (událost imp 3, karta Edge měří dál), do skóre, hierarchie ani bota nejde.


## 8. 12. 2026 – Donchian soubor a velikost podle volatility (tools/ens-lab.mjs, GitHub Actions)
Data Binance 4H 17. 8. 2017 – 8. 12. 2026, skluz 0,05 %, poplatek 0,04 %/strana. Výnos bez složeného úročení (eq = 1 + Σ R × riziko), PF v půlkách do / od 1. 1. 2023.

| Varianta | obch./rok | výnos/rok | propad | PF | PF do 2023 / od 2023 | nejhorší rok |
|---|---|---|---|---|---|---|
| Donchian N 20, riziko 1 % (papír „Don“) | 44,7 | 17,8 % | 4,7 % | 1,79 | 1,83 / 1,74 | −2,8 % |
| N 40, 1 % | 29,3 | 19,1 % | 6,8 % | 2,07 | 2,29 / 1,84 | −7,3 % |
| N 60, 1 % | 24,3 | 20,6 % | 5,9 % | 2,29 | 2,82 / 1,71 | −7,2 % |
| Soubor 20+40+60, každý 1/3 % | 98,3 | 19,2 % | 5,0 % | 2,02 | 2,25 / 1,77 | −4,1 % |
| N 20 + velikost podle volatility | 44,7 | 23,3 % | 6,0 % | 1,97 | 1,92 / 2,03 | −1,6 % |
| **Soubor + velikost podle volatility** | 98,3 | **25,6 %** | **4,4 %** | **2,28** | **2,44 / 2,10** | −3,7 % |
| Soubor, opačně (víc rizika při vysoké vol.) | 98,3 | 13,5 % | 9,2 % | 1,74 | 2,05 / 1,39 | −4,6 % |
| Hierarchie 1 % | 16,8 | 8,7 % | 7,0 % | 1,95 | 2,20 / 1,63 | −2,3 % |
| Hierarchie + velikost podle volatility | 16,8 | 9,4 % | 7,8 % | 2,00 | 2,32 / 1,61 | −5,6 % |

- Velikost podle volatility: k = medián(vol30 za 365 dní) / vol30, omezeno 0,5–1,5 (Ø k u obchodů 1,06). Parametry zvolené předem, NELADĚNÉ.
  U Donchianu zlepšuje PF v obou půlkách (PF nezávisí na celkové výši rizika → zlepšení není jen „víc rizika“); opačná varianta horší → logika sedí.
  U hierarchie bez přínosu (MAR 1,25 → 1,20) → NEPOUŽITO.
- Soubor: lepší než N 20 v obou půlkách, ale souběh pozic je vysoký (24 % času všechny 3 → obchody nejsou nezávislé; skutečný „počet obchodů“ je menší).
  N 60 samotný má lepší PF, ale slábne (2,82 → 1,71) → soubor je robustnější volba než výběr nejlepšího N.
- ensBacktest (analysis.js) ověřen proti labu: 902 obchodů, 97/rok, 32 %, Ø +0,58 R, sdR 3,59, PF 2,02 (nevážené R), výnos 25,3 %/rok, propad 4,4 %.
- → nová papírová strategie „donens“ (Donchian soubor 20/40/60 + volatilita), vlastní účet 1 000 $; stávající „Don“ (N 20) běží dál beze změny jako kontrola.


## 8. 12. 2026 – Donchian na 1H (tools/don1h-lab.mjs, GitHub Actions, 1H 81 485 svíček 2017-08 – 2026-12)
Stejná pravidla jako DON (1D EMA50 filtr, SL 2 ATR, trailing N/2), skluz 0,05 %, poplatek 0,04 %/strana. Simulátor ověřen proti donBacktest (shodné R).
| Varianta | obch./rok | výnos/rok | propad | PF | do 2023 / od 2023 |
|---|---|---|---|---|---|
| 4H N 20 (papír Don) | 44 | 17,6 % | 4,7 % | 1,79 | 1,83 / 1,74 |
| 1H N 20 | 150 | 19,7 % | 15,2 % | 1,24 | 1,32 / 1,14 |
| 1H N 40 | 93 | 22,4 % | 11,9 % | 1,36 | 1,65 / 1,10 |
| 1H N 80 (≈ časově 4H N 20) | 57 | 31,6 % | 7,1 % | 1,75 | 1,89 / 1,60 |
| 1H N 120 | 43 | 32,0 % | 7,5 % | 1,99 | 2,11 / 1,83 |
| 1H N 80 se zpožděním 1 h (bot na GitHubu) | 55 | 17,0 % | 13,6 % | 1,42 | 1,63 / 1,18 |
| 1H N 80, skluz 0,1 % | 57 | 26,4 % | 7,7 % | 1,61 | 1,76 / 1,44 |
| 1H soubor 80/160/240 | 124 | 32,9 % | 7,8 % | 2,03 | 2,25 / 1,77 |
| 4H soubor 20/40/60 | 97 | 18,7 % | 5,0 % | 2,01 | 2,25 / 1,73 |

Závěr – 1H ZATÍM NEPŘIDÁVAT:
- Krátké kanály na 1H (N 20–40) slabé (PF 1,2–1,4, od 2023 ~1,1, propad 12–15 %) → zamítnuto (sedí s literaturou: BTC hodinově spíš mean-reverts).
- Dlouhé kanály 1H (N 80–240) = časově stejná strategie jako 4H 20–60: korelace měsíčních R 4H N 20 vs. 1H N 80 = 0,90, PF souboru stejný (2,03 vs. 2,01, půlky shodné).
  Vyšší výnos jen díky těsnějšímu stopu (2 ATR z 1H) = větší pozice na stejné riziko, ne novému edge. Portfolio 4H N 20 + 1H N 80 = jen dvojnásobné riziko (propad 9 %).
- Citlivé na provedení: zpoždění 1 h (dnešní GitHub cron) srazí N 80 na PF 1,42 (od 2023 1,18), skluz 0,1 % na 1,61.
- Znovu zvážit až s botem na serveru (kontrola à 1 min): 1H soubor 80/160/240 jako možná náhrada 4H souboru – na papíře proti 4H.


## Náklady a zpoždění (9. 12. 2026, tools/cost-lab.mjs, GitHub Actions)
Data 4H 2017-08 – 2026-12, 1H pro zpoždění, funding Binance od 1/2020 (Ø 0,0106 % / 8 h, dřív 0,01 %). A = dřívější model (0,04 %/strana, bez fundingu),
B = maker 0,02 % / taker 0,05 %, C = B + funding, D = C + vstup o 1 h později (GitHub cron). Skluz 0,05 % ve všech.

| Strategie | A PF / Ø R | B | C | D | D od 2023 (→ expect) |
|---|---|---|---|---|---|
| Hierarchie 4H | 1,95 / 0,52 | 1,97 / 0,53 | 1,89 / 0,50 | **1,59 / 0,37** | 44 %, Ø 0,38 R, PF 1,62, 15/rok, sdR 2,20 |
| Donchian 4H | 1,79 / 0,40 | 1,77 / 0,39 | 1,72 / 0,37 | 1,70 / 0,36 | 29 %, Ø 0,41 R, PF 1,72, 44/rok, sdR 2,92 |
| Donchian soubor | 2,02 / 0,58 | 2,00 / 0,58 | 1,92 / 0,54 | 1,99 / 0,58 | 29 %, Ø 0,49 R, PF 1,77, 100/rok, sdR 3,44 |

Závěr: poplatky maker/taker skoro nic nemění, funding stojí 0,01–0,035 R na obchod. Hierarchii výrazně škodí hodinové zpoždění (limit u EMA20 nestihne první dotyk),
hlavně v historii do 2023 (Ø R 0,56 → 0,36); od 2023 je dopad malý. Donchianu zpoždění skoro nevadí. Rychlejší spouštění bota (cron-job.org) by pomohlo hlavně hierarchii.
Pozn.: detekce patternů od 9. 12. čeká na potvrzení pivotu → edge tabulky výše jsou ze starší verze (s pohledem do budoucnosti), přepočítat.

## RSI a Fibonacci (12. 12. 2026, tools/fib-rsi-lab.mjs, GitHub Actions, větev lab-fib)
Data Binance 4H 17. 8. 2017 – 12. 12. 2026 (20 410 svíček), 1D a 1W složené ze 4H, 1H pro zpoždění, funding od 2019. Výstup: lab-results/fib-rsi-lab.txt ve větvi lab-fib.

### A) RSI(14) události (analyze, PAR[tf].rsi) – edge = výnos ve směru signálu minus náhodná svíčka, t = t-statistika
| TF | Signál | n | Úspěšnost 7 sv. | Edge 7 sv. (t) | Edge 30 sv. (t) | Edge 7 do 2023 / od 2023 |
|---|---|---|---|---|---|---|
| 1D | RSI z překoupení ↓ | 44 | 41 % | −1,9 % (−1,5) | −7,4 % (−2,0) | −2,5 % / −1,0 % |
| 1D | RSI z přeprodání ↑ | 27 | 50 % | +0,3 % (0,2) | −1,9 % | −0,6 % / +1,9 % |
| 1D | RSI divergence ↓ | 11 | 45 % | −1,5 % | −19 % (−2,3) | málo dat |
| 1D | RSI divergence ↑ | 11 | 45 % | −0,7 % | −3,7 % | málo dat |
| 4H | RSI z přeprodání ↑ | 177 | 50 % | +0,2 % (0,5) | 0,0 % | +0,2 % / +0,2 % |
| 4H | RSI z překoupení ↓ | 228 | 45 % | −0,4 % (−1,5) | −0,2 % | −0,5 % / −0,2 % |
| 4H | RSI divergence ↓ | 86 | 50 % | +0,1 % | −0,5 % | +0,6 % / −0,5 % |
| 4H | RSI divergence ↑ | 67 | 60 % | −0,2 % | −1,5 % (−1,6) | −0,4 % / +0,2 % |
1W: všechny < 15 výskytů → nevyhodnocovat.

Závěr: RSI jako signál otočky edge nemá. Výstup z překoupení na 1D je spíš momentum (cena pak dál roste) – sedí s tím, že BTC v trendu drží RSI v extrému dlouho.
Medvědí divergence 1D 30 d −19 % je jen 11 případů. → RSI jen informace (pásmo v grafu, události, karta Edge), do skóre / hierarchie / bota NE.

### B) Drží fib návraty líp než jiné poměry? (první dotyk úrovně posledního pohybu, odraz o 1 ATR dřív než průraz o 1 ATR, náhoda ~50 %)
| TF | FIB 0,382 / 0,5 / 0,618 / 0,786 | Kontrola 0,3 / 0,45 / 0,55 / 0,7 / 0,85 | Rozdíl (z) |
|---|---|---|---|
| 1D | 41,9 % (n 148) | 47,2 % (n 231) | −5,3 p. b. (−1,0) |
| 4H | 45,7 % (n 1 222) | 47,5 % (n 1 610) | −1,8 p. b. (−1,0) |
1D se shodou s úrovní R/S: FIB 41,9 % (n 43) vs. kontrola 37,7 % (n 61); bez shody FIB 41,9 % vs. kontrola 50,6 %.
Závěr: fib úrovně nedrží líp než libovolné poměry (spíš hůř, ale v rámci šumu) a shoda s R/S nepomáhá.

### C) Fib extenze jako cíl (pohyb zmrazený při návratu na 0,382; otočka o 1 ATR dřív než pokračování o 1 ATR)
1D FIB 45,8 % (n 24) vs. kontrola 38,5 % (n 52), z 0,6 · 4H FIB 35,6 % (n 225) vs. kontrola 35,9 % (n 504). → extenze nejsou lepší cíl → PLAN.fibTarget = false.

### D) Hierarchie – vstup limitem (maker/taker + funding + zpoždění 1 h)
| Varianta | obch./rok | Úsp. | Ø R | PF | do 2023 PF | od 2023 PF |
|---|---|---|---|---|---|---|
| Limit u EMA20 (dnes) | 15,9 | 43 % | +0,37 | **1,59** | 1,57 | 1,62 |
| Fib 0,382 (pohyb 60 sv.) | 12,4 | 32 % | −0,11 | 0,85 | 0,84 | 0,87 |
| Fib 0,5 (60 sv.) | 9,8 | 40 % | −0,01 | 0,98 | 0,85 | 1,15 |
| Fib 0,618 (60 sv.) | 7,6 | 43 % | +0,19 | 1,30 | 1,38 | 1,22 |
| Fib 0,5 (30 sv.) | 13,6 | 41 % | −0,01 | 0,98 | 0,99 | 0,96 |
| EMA20 jen ve fib zóně 0,382–0,618 | 3,8 | 46 % | +0,13 | 1,21 | 0,77 | 2,17 |
| Totéž, pohyb 30 sv. | 9,5 | 38 % | +0,15 | 1,22 | 0,80 | 1,91 |
Závěr: všechny fib varianty jsou horší než dnešní limit u EMA20. „EMA20 ve fib zóně“ je od 2023 dobrá, ale před 2023 ztrátová → nestabilní, nepoužít.
Kontrola: dnešní varianta PF 1,59 = stejně jako cost-lab varianta D (9. 12.) → změny v kódu hierarchii nezměnily.
