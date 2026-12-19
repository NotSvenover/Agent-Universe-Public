@echo off
setlocal
cd /d "%~dp0" || exit /b 1
node open-learning.cjs
if errorlevel 1 pause
