@echo off
chcp 65001 >nul
title Alipay AI Demo - Backend (Port 8531)
cd /d "%~dp0backend"
if not exist node_modules (
  echo Installing dependencies, please wait...
  call npm install
)
echo Starting server: http://localhost:8531
node app.js
pause
