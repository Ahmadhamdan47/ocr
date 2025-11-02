param(
  [string]$TesseractSource = "C:\\Program Files\\Tesseract-OCR",
  [string]$VendorDest = "$PSScriptRoot\..\vendor\tesseract"
)

Write-Host "Preparing portable Tesseract..."
if (!(Test-Path $TesseractSource)) {
  Write-Error "Tesseract source not found at $TesseractSource. Update -TesseractSource param."
  exit 1
}

New-Item -ItemType Directory -Force -Path $VendorDest | Out-Null

Write-Host "Copying binaries and data..."
robocopy "$TesseractSource" "$VendorDest" *.* /E /NFL /NDL /NJH /NJS /NC /NS | Out-Null

$trainedData = Join-Path $TesseractSource "tessdata\ara.traineddata"
$vendorTessdata = Join-Path $VendorDest "tessdata"
if (Test-Path $trainedData) {
  New-Item -ItemType Directory -Force -Path $vendorTessdata | Out-Null
  Copy-Item -Force $trainedData $vendorTessdata
  Write-Host "Ensured Arabic model copied to vendor/tesseract/tessdata/ara.traineddata"
}

Write-Host "Done. Portable Tesseract prepared at $VendorDest"
