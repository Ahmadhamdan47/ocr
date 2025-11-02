# OCR Electron App

Drag & drop a PDF to preview, extract text if selectable, or OCR with your Python script if scanned.

## Run (Development)

1. Install Node.js (LTS) and Python 3.
2. From this folder:

```powershell
npm install
npm run dev
```

3. In the app, drag a PDF into the left panel, then click "Extract Text".
4. Click "Save .txt" to save results.

## OCR Requirements (Python)
- Python packages (install at workspace root):

```powershell
pip install -r ..\requirements.txt
```

- Tesseract OCR installed on Windows (e.g., `C:\Program Files\Tesseract-OCR\tesseract.exe`).
- Poppler for Windows present (this repo includes `poppler-23.08.0`).

The Python script `arabic_pdf_ocr_enhanced.py` is called with:

```powershell
python ..\arabic_pdf_ocr_enhanced.py --input <your.pdf> --stdout
```

If Tesseract or Python dependencies are missing, OCR fallback will fail and the app will show an error.

## Packaging

```powershell
npm run dist
```

This builds a Windows installer with electron-builder.
