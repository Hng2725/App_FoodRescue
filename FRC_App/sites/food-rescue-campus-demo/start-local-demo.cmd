@echo off
cd /d "%~dp0"
start "FoodRescue Campus local server" /min node server.mjs --port 4173
timeout /t 1 /nobreak >nul
start "" http://localhost:4173
