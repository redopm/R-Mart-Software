@echo off
title ChhotaShop Local Launcher
echo Starting ChhotaShop Backend (port 8000) and Frontend (port 5173)...

start "ChhotaShop Backend" cmd /k "cd /d ""%~dp0backend"" && ""..\.venv\Scripts\python.exe"" -m uvicorn main:app --reload --port 8000"
start "ChhotaShop Frontend" cmd /k "cd /d ""%~dp0frontend"" && npm.cmd run dev"

echo.
echo   Frontend POS : http://localhost:5173
echo   Backend API  : http://localhost:8000/api/health
echo   Swagger Docs : http://localhost:8000/docs
echo.
pause
