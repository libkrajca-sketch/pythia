@echo off
chcp 65001 >nul
REM Pythia - nahraje vsechny zmeny na GitHub
cd /d "%~dp0"
REM workflow papiroveho bota: tools\paper-bot.yml -> .github\workflows (GitHub Actions)
if not exist ".github\workflows" mkdir ".github\workflows"
copy /y "tools\paper-bot.yml" ".github\workflows\paper-bot.yml" >nul
git add -A
git commit -m "Aktualizace %date% %time:~0,5%"
git pull --rebase
git push
if exist "..\pythia-data\.git" git -C "..\pythia-data" pull --quiet
echo.
echo Nahrano. Web se obnovi za 1-2 minuty. Denik obchodu je v Dokumenty\pythia-data.
pause
