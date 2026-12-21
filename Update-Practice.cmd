@echo off
setlocal
cd /d "%~dp0"
title Lifelong LIMS - Update practice installation
echo Close the previous practice server before continuing.
node checks\update-practice.mjs "%~1"
if errorlevel 1 (
  echo Update stopped. The previous installation has been kept.
  pause
  exit /b 1
)
call Start-Practice.cmd
