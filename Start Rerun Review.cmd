@echo off
setlocal
cd /d "%~dp0"
where.exe npm.cmd >nul 2>&1
if errorlevel 1 (
  echo Install Node.js with npm, then reopen this launcher. See README.md.
  pause
  exit /b 1
)
if not exist "node_modules" (
  echo Setting up the locked dependencies for the first run...
  call npm.cmd ci --ignore-scripts --no-audit --no-fund
  if errorlevel 1 goto failed
)
echo Opening Rerun Review AI locally. Keep this window open while using the app.
call npm.cmd run dev -- --open
if errorlevel 1 goto failed
exit /b 0
:failed
echo Could not start the app. See README.md for troubleshooting.
pause
exit /b 1