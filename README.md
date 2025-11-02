# OCR Electron App (Windows)

Drag and drop a PDF to preview; extract text if it's a text PDF; otherwise OCR with the bundled Python script for Arabic. Includes an editor with RTL/LTR controls and export to .txt or .docx.

## Features
- Drag & drop PDF preview (pdf.js)
- Extraction modes: Auto, Convert (Text), OCR (Python)
- OCR uses Tesseract with Arabic model; post-processing cleans common issues
- Rich text editor (RTL/LTR, font, size, basic formatting)
- Save as .txt or .docx (Word)

## Requirements (Dev)
- Node.js 18+ and npm
- Python 3.10+ with pip
- Poppler for Windows (this repo includes `poppler-23.08.0`)
- Tesseract OCR for best OCR results
  - Option A: Installed system-wide (easiest)
  - Option B: Bundle a portable Tesseract inside the installer (see Packaging > Bundle Tesseract)

Install Node deps:
```powershell
cd app
npm install
```

Install Python deps:
```powershell
cd ..
pip install -r requirements.txt
```

Run the app:
```powershell
cd app
npm run dev
```

## Usage
1. Drag a PDF or click to choose.
2. Pick a Method: Auto / Convert (Text) / OCR (Python).
3. Click Extract. If OCR is used, the Python script runs with Poppler and Tesseract.
4. Edit in the right-side editor; save as .txt or .docx.

## Packaging (One Setup)
We use electron-builder to generate a Windows NSIS installer.

```powershell
cd app
npm run dist
```

By default, the installer includes:
- Your Python script: `arabic_pdf_ocr_enhanced.py`
- Poppler binaries: `poppler-23.08.0/Library/bin`

At runtime, the app will:
- Use the bundled Poppler
- Try to find Python via `python`/`py` launchers
- Use system Tesseract if found; otherwise you can bundle Tesseract (below)

### Bundle Tesseract (Optional)
To ship Tesseract inside the installer (so users don’t need to install it):
1. Create `vendor/tesseract/` in the root of this repo.
2. Copy a portable Tesseract build into that folder, e.g.:
   - `vendor/tesseract/tesseract.exe`
   - `vendor/tesseract/tessdata/ara.traineddata` (Arabic model)
3. Rebuild the installer:
```powershell
cd app
npm run dist
```
The app will detect the bundled Tesseract executable and set `TESSDATA_PREFIX` to the bundled tessdata folder automatically.

Notes on licensing:
- Tesseract is Apache 2.0 (check your distribution)
- Traineddata files may have different licenses—verify before distributing
- Poppler is GPL; ensure license compliance when redistributing binaries

## Troubleshooting
- If OCR fails with a Python error in the app but works in a terminal:
  - The app tries multiple Python launchers and sets UTF-8 for output.
  - It passes Poppler path and optional Tesseract path; logs will show details.
- If logs mention Tesseract not found or Arabic model missing:
  - Install Tesseract system-wide OR bundle as above and rebuild.
- If pdf preview fails:
  - Ensure the path renders to `file:///C:/...` format; this is handled by the app.

## Build config
`app/package.json` includes electron-builder config:
- `extraResources` packs:
  - `../arabic_pdf_ocr_enhanced.py`
  - `../poppler-23.08.0/Library/bin` → `poppler`
  - `../vendor/tesseract/**` (if you created it)

At runtime, the app resolves resources from `process.resourcesPath` when packaged.

## Roadmap
- Diagnostics UI: Check Python, Tesseract, Arabic model, Poppler availability
- Mixed-mode per page: Text where available, OCR only for empty pages
- Progress bar during OCR for large PDFs
