@echo off
chcp 65001 >nul
title Map-Tycoon Server
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Für den Mehrspieler fehlt noch Node.js, das ist kostenlos.
  echo   Installiere die LTS-Version von https://nodejs.org und starte diese Datei noch einmal.
  echo.
  pause
  exit /b 1
)
start "" http://localhost:3000
node server.js
pause
