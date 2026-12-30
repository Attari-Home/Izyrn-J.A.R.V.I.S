@echo off
title J.A.R.V.I.S. Development Server
echo ============================================
echo   J.A.R.V.I.S. - Development Startup
echo   Just A Rather Very Intelligent System
echo ============================================
echo.

:: Check Node.js
node --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js is not installed or not in PATH.
    echo Please install Node.js 18+ from https://nodejs.org
    pause
    exit /b 1
)

cd /d "%~dp0.."

:: Install dependencies if needed
if not exist "node_modules" (
    echo [1/3] Installing dependencies...
    call npm install
    if errorlevel 1 (
        echo [ERROR] Failed to install dependencies.
        pause
        exit /b 1
    )
) else (
    echo [1/3] Dependencies already installed.
)

:: Compile Electron TypeScript
echo [2/3] Compiling Electron files...
call npx tsc -p tsconfig.electron.json
if errorlevel 1 (
    echo [WARNING] Electron TypeScript compilation had errors.
)

:: Start everything
echo [3/3] Starting J.A.R.V.I.S...
echo.
echo   Frontend: http://localhost:5173
echo   Press Ctrl+C to stop.
echo.

call npx concurrently "npx vite" "npx wait-on http://localhost:5173 && npx electron ."
