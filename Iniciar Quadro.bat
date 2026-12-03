@echo off
chcp 65001 >nul
title Quadro - deixe esta janela aberta
cd /d "%~dp0"
start "" http://localhost:3000
node server.js
pause
