@echo off
cd /d "%~dp0" || exit /b 1
node universe.cjs
if errorlevel 1 pause
