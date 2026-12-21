@echo off
cd /d "%~dp0"
node src\core\desktop-start.cjs --chat-preview
if errorlevel 1 pause
