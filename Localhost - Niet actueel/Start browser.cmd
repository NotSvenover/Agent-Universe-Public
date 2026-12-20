@echo off
cd /d "%~dp0.." || exit /b 1
if exist "runtime\node\node.exe" set "PATH=%CD%\runtime\node;%PATH%"
node universe.cjs
if errorlevel 1 pause
