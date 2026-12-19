@echo off
cd /d "%~dp0.." || exit /b 1
"providers\node_modules\@github\copilot-win32-x64\copilot.exe" login
pause
