@echo off
setlocal

REM Clickable wrapper to run the PowerShell installer for Python + OCR deps.
REM This will invoke scripts\install_python_and_deps.ps1 with elevation.

set "SCRIPT_DIR=%~dp0"
set "PS1=%SCRIPT_DIR%install_python_and_deps.ps1"

if not exist "%PS1%" (
  echo [ERROR] Missing: %PS1%
  echo Make sure you did not move or rename the scripts folder.
  pause
  exit /b 1
)

REM Use PowerShell to run the script (the script self-elevates with UAC)
powershell -NoProfile -ExecutionPolicy Bypass -File "%PS1%"
set "ERR=%ERRORLEVEL%"

if not "%ERR%"=="0" (
  echo.
  echo [ERROR] Installer exited with code %ERR%.
  echo If this persists, right-click this .bat and choose "Run as administrator".
  pause
  exit /b %ERR%
)

echo.
echo [OK] Python and required OCR packages installed successfully.
pause
