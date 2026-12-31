@echo off
title ZellaJournal Launcher
cd /d "%~dp0"

echo ============================================
echo   ZellaJournal - Starting All Services
echo ============================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js is not installed or not in PATH.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [INFO] Installing dependencies first...
  call npm install
  if errorlevel 1 (
    echo [ERROR] npm install failed.
    pause
    exit /b 1
  )
)

if not exist ".env" (
  if exist ".env.example" (
    copy /y ".env.example" ".env" >nul
    echo [WARN] Created .env from .env.example. Please fill in DHAN_CLIENT_ID and DHAN_ACCESS_TOKEN.
  )
)

REM Start DhanHQ v2 Read-Only Proxy if port 8787 is free
powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort 8787 -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }"
if errorlevel 1 (
  echo [INFO] Starting DhanHQ v2 Proxy on http://127.0.0.1:8787 ...
  start "ZellaJournal - Dhan Proxy (8787)" /D "%~dp0" cmd /k "npm run dhan-proxy"
) else (
  echo [OK]   Dhan Proxy already running on port 8787.
)

REM Start Vite Web App if port 5173 is free
powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort 5173 -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }"
if errorlevel 1 (
  echo [INFO] Starting Web App on http://localhost:5173 ...
  start "ZellaJournal - Web App (5173)" /D "%~dp0" cmd /k "npm run dev -- --port 5173 --strictPort"
) else (
  echo [OK]   Web App already running on port 5173.
)

echo.
echo [INFO] Waiting for servers to be ready...
timeout /t 3 /nobreak >nul

echo [INFO] Opening http://localhost:5173/ in your browser...
start "" "http://localhost:5173/"

echo.
echo ============================================
echo   All services started!
echo   Keep the two server windows open while trading.
echo   Run stop-zellajournal.bat anytime to stop them.
echo ============================================
timeout /t 4 >nul
