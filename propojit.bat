@echo off
chcp 65001 >nul
REM Pythia - jednorazove propojeni teto slozky s GitHubem
cd /d "%~dp0"
where git 1>NUL 2>NUL || (echo Git neni nainstalovany. Spust: winget install --id Git.Git -e  a pak tento soubor znovu. & pause & exit /b)
git init -b main
git remote remove origin 2>nul
git remote add origin https://github.com/libkrajca-sketch/pythia.git
git config user.name "libkrajca-sketch"
git config user.email "libkrajca-sketch@users.noreply.github.com"
git fetch origin
git reset origin/main
git branch --set-upstream-to=origin/main main
echo.
echo Hotovo. Ted staci spoustet nahrat.bat
pause
