@echo off
rem Double-click this file on Windows to play the copy on this computer.
title Moonado
cd /d "%~dp0"
if not exist tools\serve.mjs (
  echo Faltan archivos. Si descargaste un zip, extrae todo y abre play.cmd desde la carpeta nueva.
  echo Files are missing. If you downloaded a zip, extract all of it and open play.cmd from the new folder.
  pause
  exit /b 1
)
where node >nul 2>nul
if errorlevel 1 (
  echo Falta Node.js. Instala la version LTS de https://nodejs.org y vuelve a abrir este archivo.
  echo Node.js is missing. Install the LTS version from https://nodejs.org and open this file again.
  start "" https://nodejs.org
  pause
  exit /b 1
)
set OPEN=1
echo Para salir, cierra esta ventana. / Close this window to stop.
node tools\serve.mjs
pause
