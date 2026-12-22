@echo off
setlocal
cd /d "%~dp0"
if exist "Lifelong LIMS.exe" if exist current.txt (
  start "" "Lifelong LIMS.exe"
  exit /b 0
)
title Lifelong LIMS - Practice only
echo Training only. Use fictional records. Keep this window open.
node -e "if(+process.versions.node.split('.')[0]<24)process.exit(1)" || goto version
node checks/reopen.mjs
if errorlevel 2 goto fail
if not errorlevel 1 (
  start "" "http://127.0.0.1:43127/"
  exit /b 0
)
if not exist node_modules\.bin\vite.cmd (
  call npm.cmd ci --no-audit --no-fund
  if errorlevel 1 goto fail
)
call npm.cmd run build -- --configLoader native
if errorlevel 1 goto fail
node --test
if errorlevel 1 goto fail
set "PORT=43127"
set "LIMS_PRACTICE=1"
set "LIMS_OPEN=1"
set "LIMS_SMOKE=0"
node server\index.js
if errorlevel 1 goto fail
exit /b 0
:version
echo Node.js 24 or newer is required.
:fail
echo Could not start. Review the error above.
pause
exit /b 1
