@echo off
setlocal
cd /d "%~dp0.." || exit /b 1
if exist "runtime\node\node.exe" set "PATH=%CD%\runtime\node;%PATH%"
node src\learning\open-learning.cjs
if errorlevel 1 pause
