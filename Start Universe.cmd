@echo off
cd /d "%~dp0"
if exist "runtime\node\node.exe" set "PATH=%CD%\runtime\node;%PATH%"
echo Agent Universe wordt gestart. De eerste keer wordt de desktopsoftware opgehaald.
node src/core/desktop-start.cjs
if errorlevel 1 pause
