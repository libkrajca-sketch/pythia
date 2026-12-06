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
