@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js from https://nodejs.org/ and reopen this file.
  pause
  exit /b 1
)
call npm install
if errorlevel 1 goto failed
call npm run setup
if errorlevel 1 goto failed
call npm start
if errorlevel 1 goto failed
exit /b 0
:failed
echo.
echo Posture Pal could not start. Review the error above.
pause
