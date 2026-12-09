@echo off
chcp 65001 >nul
REM Pythia - nahraje vsechny zmeny na GitHub
cd /d "%~dp0"
REM workflowy jsou primo v .github\workflows (jedina kopie)
git add -A
git commit -m "Aktualizace %date% %time:~0,5%"
git pull --rebase
git push
if exist "..\pythia-data\.git" git -C "..\pythia-data" pull --quiet
echo.
echo Nahrano. Web se obnovi za 1-2 minuty. Denik obchodu je v Dokumenty\pythia-data.
pause
