@echo off
rem Opens Fitnie on this PC: builds the app, then serves it at http://127.0.0.1:5174/  (close this window to stop)
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is not installed: https://nodejs.org & pause & exit /b 1)
if not exist node_modules call npm install
node tools\build.mjs || (pause & exit /b 1)
node tools\serve.mjs
pause
