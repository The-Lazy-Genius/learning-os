@echo off
title Learning OS
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 goto nonode

if exist "node_modules\next" goto run
echo Installing dependencies - first run only, takes a few minutes...
call npm install
if errorlevel 1 goto installfail

:run
echo.
echo Make sure the Ollama app is open.
echo Learning OS will open at http://localhost:3000
echo Keep this window open while you use the app.
echo.
start "" cmd /c "timeout /t 8 >nul & start http://localhost:3000"
call npm run dev
echo.
echo Learning OS stopped.
pause
exit /b

:nonode
echo.
echo Node.js is not installed or not on PATH.
echo Install the LTS version from https://nodejs.org then run this file again.
echo.
pause
exit /b

:installfail
echo.
echo npm install failed. Copy the red error text above and send it to Claude.
echo.
pause
exit /b
