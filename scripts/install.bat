@echo off
title J.A.R.V.I.S. - Installation
echo ============================================
echo   J.A.R.V.I.S. - Installation
echo   Just A Rather Very Intelligent System
echo ============================================
echo.

:: Check Node.js
echo Checking Node.js...
node --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js is not installed or not in PATH.
    echo Please install Node.js 18+ from https://nodejs.org
    pause
    exit /b 1
)
echo   Node.js: OK
node --version

:: Install dependencies
echo.
echo Installing dependencies...
cd /d "%~dp0.."
call npm install
if errorlevel 1 (
    echo [ERROR] npm install failed.
    pause
    exit /b 1
)

:: Compile Electron TypeScript
echo.
echo Compiling Electron files...
call npx tsc -p tsconfig.electron.json

echo.
echo ============================================
echo   Installation Complete!
echo.
echo   To start J.A.R.V.I.S., run:
echo     scripts\start-dev.bat
echo.
echo   Or from the project root:
echo     npm start
echo ============================================
pause
