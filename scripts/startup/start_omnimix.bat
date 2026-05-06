@echo off
echo Starting OmniMix...
:: Navigate to project root
cd %~dp0\..\..

:: Check if Python is available
python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo Python not found! Please install Python.
    pause
    exit /b
)

:: Check if Node is available
node --version >nul 2>&1
if %errorlevel% neq 0 (
    echo Node.js not found! Please install Node.js.
    pause
    exit /b
)

echo Starting ATEM Server (Python)...
start "OmniMix - ATEM Server" cmd /k "python backend/atem_server.py"

echo Starting Backend Proxy (Node)...
start "OmniMix - Backend Proxy" cmd /k "node server.mjs"

echo Starting Frontend (Vite)...
start "OmniMix - Frontend" cmd /k "npm run dev -- --port 5174"

echo.
echo All services are starting up...
echo You can close this window if you want, but keep the other 3 windows open.
echo.
pause
