@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist "node_modules" (
  echo Fuggosegek telepitese...
  call npm install
)
if not exist "dist\index.html" (
  echo Frontend buildelese...
  call npm run build
)
echo.
echo Ifi Foglalo inditasa...
start "" "http://localhost:3000/host"
node server/index.js
pause
