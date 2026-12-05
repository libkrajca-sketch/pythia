@echo off
chcp 65001 >NUL
REM Pythia - stahne denik obchodu z GitHubu do slozky Dokumenty\pythia-data
cd /d "%~dp0.."
if not exist "pythia-data\.git" (
  echo Prvni spusteni: stahuji soukromy repozitar pythia-data...
  git clone https://github.com/libkrajca-sketch/pythia-data.git pythia-data
) else (
  git -C pythia-data pull --quiet
)
echo.
if exist "pythia-data\obchody.json" (echo Denik je v: %cd%\pythia-data\obchody.json) else (echo Zatim zadne obchody - soubor vznikne po prvni synchronizaci z appky.)
pause
