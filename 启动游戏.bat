@echo off
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-lan.ps1"
if errorlevel 1 pause
timeout /t 8 >nul
