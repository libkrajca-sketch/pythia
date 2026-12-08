# Pythia – vyhodnocení edge (první běh 5. 12. 2026)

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
