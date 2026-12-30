@echo off
title J.A.R.V.I.S. - Build
echo ============================================
echo   J.A.R.V.I.S. - Production Build
echo ============================================
echo.

cd /d "%~dp0.."

echo [1/3] Compiling Electron TypeScript...
call npx tsc -p tsconfig.electron.json

echo [2/3] Building frontend...
call npx vite build

echo [3/3] Packaging application...
call npx electron-builder --win

echo.
echo Build complete! Check the 'release' folder.
pause
