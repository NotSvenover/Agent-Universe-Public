@echo off
cd /d "%~dp0"
node src/core/desktop-start.cjs
if errorlevel 1 pause
