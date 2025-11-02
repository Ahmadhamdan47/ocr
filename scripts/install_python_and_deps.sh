#!/usr/bin/env bash
# Installs Python (from python.org) and required OCR dependencies on Windows via Git Bash/MSYS.
# - Downloads python-X.Y.Z-amd64.exe if not provided at vendor/installers/python-installer.exe
# - Runs silent install with PATH + pip
# - Installs pip packages: pytesseract, pdf2image, Pillow
#
# Usage (run as Administrator):
#   1) Right-click Git Bash -> Run as administrator
#   2) cd /c/Users/pc/Downloads/ocr/scripts
#   3) ./install_python_and_deps.sh
set -euo pipefail

# --- Config ---
PYTHON_VERSION="${PYTHON_VERSION:-3.11.9}"
PYTHON_INSTALLER_NAME="python-${PYTHON_VERSION}-amd64.exe"
PYTHON_DOWNLOAD_URL="https://www.python.org/ftp/python/${PYTHON_VERSION}/${PYTHON_INSTALLER_NAME}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
INSTALLERS_DIR="${REPO_ROOT}/vendor/installers"
LOCAL_INSTALLER="${INSTALLERS_DIR}/python-installer.exe"
TMP_DIR="${TMPDIR:-${TEMP:-/tmp}}"
DOWNLOADED_INSTALLER="${TMP_DIR}/${PYTHON_INSTALLER_NAME}"

# --- Helpers ---
log() { printf "[install] %s\n" "$*"; }
err() { printf "[install][ERROR] %s\n" "$*" >&2; }

is_admin() {
  # On Git Bash, quick heuristic: check membership or use net session
  if net session &>/dev/null; then return 0; fi
  # Fallback: check if current user is in Administrators group
  if id -Gn | tr ' ' '\n' | grep -iq '^administrators$'; then return 0; fi
  return 1
}

find_python_cmd() {
  if command -v py >/dev/null 2>&1; then
    if py -3 -V >/dev/null 2>&1; then echo "py -3"; return 0; fi
  fi
  if command -v python >/dev/null 2>&1; then
    echo "python"; return 0;
  fi
  # Probe common locations
  local candidates=(
    "/c/Program Files/Python312/python.exe"
    "/c/Program Files/Python311/python.exe"
    "$LOCALAPPDATA/Programs/Python/Python312/python.exe"
    "$LOCALAPPDATA/Programs/Python/Python311/python.exe"
  )
  for c in "${candidates[@]}"; do
    if [ -f "$c" ]; then echo "$c"; return 0; fi
  done
  return 1
}

# --- Checks ---
if [[ "${OS:-}" != "Windows_NT" ]]; then
  err "This script is intended to run on Windows (Git Bash/MSYS)."
  exit 1
fi

if ! is_admin; then
  err "Please run Git Bash as Administrator and re-run this script."
  exit 1
fi

# --- Installer source ---
INSTALLER_TO_USE=""
if [ -f "$LOCAL_INSTALLER" ]; then
  log "Found local installer: $LOCAL_INSTALLER"
  INSTALLER_TO_USE="$LOCAL_INSTALLER"
else
  log "Downloading Python ${PYTHON_VERSION} installer..."
  if command -v curl >/dev/null 2>&1; then
    curl -L -o "$DOWNLOADED_INSTALLER" "$PYTHON_DOWNLOAD_URL"
  elif command -v wget >/dev/null 2>&1; then
    wget -O "$DOWNLOADED_INSTALLER" "$PYTHON_DOWNLOAD_URL"
  else
    err "Neither curl nor wget found. Please place the installer at: $LOCAL_INSTALLER"
    exit 1
  fi
  INSTALLER_TO_USE="$DOWNLOADED_INSTALLER"
fi

# --- Run Python installer silently ---
log "Running Python installer silently..."
# Silent flags: /quiet InstallAllUsers=1 PrependPath=1 Include_pip=1 Include_launcher=1
"$INSTALLER_TO_USE" /quiet InstallAllUsers=1 PrependPath=1 Include_pip=1 Include_launcher=1 || true

# Some installers return non-zero even if successful; give it a moment and then look for python
sleep 5

PY_CMD=""
if PY_CMD=$(find_python_cmd); then
  log "Using Python command: $PY_CMD"
else
  err "Python not found after installation."
  exit 1
}

# --- Ensure pip is available and upgrade base tooling ---
log "Upgrading pip/setuptools/wheel..."
$PY_CMD -m ensurepip --upgrade >/dev/null 2>&1 || true
$PY_CMD -m pip install --upgrade pip setuptools wheel

# --- Install required packages ---
log "Installing required packages: pytesseract, pdf2image, Pillow"
$PY_CMD -m pip install pytesseract pdf2image Pillow

log "All done. Python and required packages are installed."
