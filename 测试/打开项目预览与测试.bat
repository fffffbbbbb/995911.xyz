@echo off
setlocal
chcp 65001 >nul
set "LAUNCHER=%~dp0启动整站预览.ps1"

if not exist "%LAUNCHER%" (
  echo Required preview launcher is missing.
  echo.
  pause
  exit /b 1
)

powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%LAUNCHER%"
if errorlevel 1 (
  echo.
  echo Preview launch failed. The error above explains why.
  pause
  exit /b 1
)

endlocal