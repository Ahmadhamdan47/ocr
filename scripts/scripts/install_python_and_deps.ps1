# Requires -Version 5.1
# Installs Python and OCR dependencies (pytesseract, pdf2image, Pillow) on Windows.
# - Uses local vendor\installers\python-installer.exe if present
# - Otherwise downloads the official python.org installer for the specified version
# - Runs silent install with PATH + pip
# - Installs required pip packages from online
#
# Usage:
#   - Run this script as Administrator (it will self-elevate if needed)
#   - From PowerShell:
#       Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
#       c:\Users\pc\Downloads\ocr\scripts\install_python_and_deps.ps1

[CmdletBinding()]
param (
    [string]$PythonVersion = "3.11.9"
)

$ErrorActionPreference = 'Stop'

function Write-Info([string]$msg) { Write-Host "[install] $msg" -ForegroundColor Cyan }
function Write-Err([string]$msg) { Write-Host "[install][ERROR] $msg" -ForegroundColor Red }

# --- Ensure running as Administrator (self-elevate if not) ---
$currIdentity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = New-Object Security.Principal.WindowsPrincipal($currIdentity)
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Write-Info "Elevating to Administrator..."
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = (Get-Process -Id $PID).Path
    $psi.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -PythonVersion `"$PythonVersion`""
    $psi.Verb = 'runas'
    try {
        $proc = [System.Diagnostics.Process]::Start($psi)
        $proc.WaitForExit()
        exit $proc.ExitCode
    } catch {
        Write-Err "Elevation declined by user. Aborting."
        exit 1
    }
}

# --- Paths and config ---
$ScriptDir = Split-Path -Parent $PSCommandPath
$RepoRoot = Split-Path -Parent $ScriptDir
$InstallersDir = Join-Path $RepoRoot 'vendor\installers'
$LocalInstaller = Join-Path $InstallersDir 'python-installer.exe'
$InstallerName = "python-$PythonVersion-amd64.exe"
$DownloadUrl = "https://www.python.org/ftp/python/$PythonVersion/$InstallerName"
$TempInstaller = Join-Path $env:TEMP $InstallerName

# Ensure TLS 1.2 for downloads
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}

# --- Choose installer source ---
$InstallerToUse = $null
if (Test-Path $LocalInstaller) {
    Write-Info "Found local installer: $LocalInstaller"
    $InstallerToUse = $LocalInstaller
} else {
    Write-Info "Downloading Python $PythonVersion installer from python.org..."
    Invoke-WebRequest -UseBasicParsing -Uri $DownloadUrl -OutFile $TempInstaller
    $InstallerToUse = $TempInstaller
}

# --- Run Python installer silently ---
Write-Info "Running Python installer silently..."
# Silent flags: /quiet InstallAllUsers=1 PrependPath=1 Include_pip=1 Include_launcher=1
$arguments = @(
    '/quiet',
    'InstallAllUsers=1',
    'PrependPath=1',
    'Include_pip=1',
    'Include_launcher=1'
)
$exit = 0
try {
    $p = Start-Process -FilePath $InstallerToUse -ArgumentList $arguments -Wait -PassThru
    $exit = $p.ExitCode
} catch {
    Write-Err "Python installer threw an exception: $($_.Exception.Message)"
}

# Some Python installers may return non-zero even when successful; probe for python regardless
Start-Sleep -Seconds 5

# --- Locate Python ---
function Get-PythonCmd {
    # Prefer py launcher
    if (Get-Command py -ErrorAction SilentlyContinue) {
        try { py -3 -V | Out-Null; return @{Exe='py'; Args=@('-3')} } catch {}
    }
    # Fallback to python on PATH
    if (Get-Command python -ErrorAction SilentlyContinue) {
        try { python -V | Out-Null; return @{Exe='python'; Args=@()} } catch {}
    }
    # Probe common install paths
    $candidates = @(
        'C:\\Program Files\\Python312\\python.exe',
        'C:\\Program Files\\Python311\\python.exe',
        "$env:LOCALAPPDATA\\Programs\\Python\\Python312\\python.exe",
        "$env:LOCALAPPDATA\\Programs\\Python\\Python311\\python.exe"
    )
    foreach ($c in $candidates) { if (Test-Path $c) { return @{Exe=$c; Args=@()} } }
    return $null
}

$py = Get-PythonCmd
if (-not $py) {
    Write-Err "Python not found after installation. ExitCode=$exit"
    exit 1
}
Write-Info "Using Python: $($py.Exe) $($py.Args -join ' ')"

# --- Ensure pip and upgrade base tooling ---
Write-Info "Upgrading pip/setuptools/wheel..."
try { & $py.Exe @($py.Args) -m ensurepip --upgrade | Out-Null } catch {}
& $py.Exe @($py.Args) -m pip install --upgrade pip setuptools wheel

# --- Install required packages ---
Write-Info "Installing required packages: pytesseract, pdf2image, Pillow"
& $py.Exe @($py.Args) -m pip install pytesseract pdf2image Pillow

Write-Info "All done. Python and required packages are installed."
