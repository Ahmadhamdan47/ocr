import { app, BrowserWindow, ipcMain, dialog } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import pdfParse from 'pdf-parse';
import { spawn } from 'child_process';
import { Document, Packer, Paragraph, TextRun, AlignmentType } from 'docx';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit();
});

// Utility: heuristic to decide if text content is sufficient
function hasSufficientText(text, numPages = 1) {
  const cleaned = (text || '').replace(/\s+/g, '');
  if (!cleaned) return false;
  if (cleaned.length >= Math.max(200, 50 * numPages)) return true;
  // If Arabic letters present and density is good
  const arabicChars = cleaned.match(/[\u0600-\u06FF]/g) || [];
  return arabicChars.length >= Math.max(100, 25 * numPages);
}

async function extractTextWithPdfParse(pdfPath) {
  const data = await fs.promises.readFile(pdfPath);
  const result = await pdfParse(data);
  return { text: result.text || '', numPages: result.numpages || 1 };
}

async function findPython() {
  // Try common Python launchers in order
  const candidates = [
    { cmd: 'python', args: ['-c', 'import pytesseract, pdf2image, PIL; print(1)'], shell: false },
    { cmd: 'python3', args: ['-c', 'import pytesseract, pdf2image, PIL; print(1)'], shell: false },
    { cmd: 'py', args: ['-3', '-c', 'import pytesseract, pdf2image, PIL; print(1)'], shell: false },
    { cmd: 'py', args: ['-c', 'import pytesseract, pdf2image, PIL; print(1)'], shell: false }
  ];

  for (const c of candidates) {
    const ok = await new Promise((resolve) => {
      const p = spawn(c.cmd, c.args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, shell: c.shell });
      p.on('close', (code) => resolve(code === 0));
      p.on('error', () => resolve(false));
    });
    if (ok) return { cmd: c.cmd, shell: c.shell };
  }
  // Fallback to 'python'
  return { cmd: 'python', shell: false };
}

function resourcesRoot() {
  // In production, extraResources are placed under process.resourcesPath
  // In dev, use repo root (one level up from app dir)
  try {
    return app.isPackaged ? process.resourcesPath : path.resolve(__dirname, '..');
  } catch {
    return path.resolve(__dirname, '..');
  }
}

function resolvePackagedPath(...segments) {
  const base = resourcesRoot();
  return path.join(base, ...segments);
}

function runPythonOCR(inputPath) {
return new Promise((resolve, reject) => {
    const baseRoot = resourcesRoot();
    // Python script path: packaged under resources/python/, dev under repo root
    const scriptCandidates = [
      resolvePackagedPath('python', 'arabic_pdf_ocr_enhanced.py'),
      path.join(baseRoot, 'arabic_pdf_ocr_enhanced.py')
    ];
    const scriptPath = scriptCandidates.find((p) => fs.existsSync(p)) || path.join(baseRoot, 'arabic_pdf_ocr_enhanced.py');
    if (!fs.existsSync(scriptPath)) {
      return reject(new Error(`Python script not found at: ${scriptPath}`));
    }

    // Poppler bundled under resources/poppler
    const popplerCandidate = resolvePackagedPath('poppler');
    const popplerArg = fs.existsSync(popplerCandidate) ? ['--poppler-path', popplerCandidate] : [];

    // Optional bundled Tesseract under resources/vendor/tesseract or resources/tesseract
    const tessCandidates = [
      resolvePackagedPath('vendor', 'tesseract', 'tesseract.exe'),
      resolvePackagedPath('tesseract', 'tesseract.exe')
    ];
    const tessExe = tessCandidates.find((p) => fs.existsSync(p));
    const tessDataDir = tessExe ? path.join(path.dirname(tessExe), 'tessdata') : null;
    const tesseractArg = tessExe ? ['--tesseract-path', tessExe] : [];
    const envTessdata = tessDataDir && fs.existsSync(tessDataDir) ? { TESSDATA_PREFIX: tessDataDir } : {};
    (async () => {
      const { cmd, shell } = await findPython();
  const baseArgs = [scriptPath, '--input', inputPath, ...popplerArg, ...tesseractArg];
      // First try quiet mode for clean stdout capture
      let args = [...baseArgs, '--stdout'];
      let stdout = '';
      let stderr = '';
      let code = -1;

      await new Promise((res) => {
        const p = spawn(cmd, args, {
          stdio: ['ignore', 'pipe', 'pipe'],
          windowsHide: true,
          shell,
          cwd: baseRoot,
          env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1', ...envTessdata }
        });
        p.stdout.on('data', (d) => (stdout += d.toString()));
        p.stderr.on('data', (d) => (stderr += d.toString()));
        p.on('error', (err) => { stderr += `\nSpawn error: ${err.message}`; code = -1; res(); });
        p.on('close', (c) => { code = c; res(); });
      });

      if (code === 0) {
        return resolve(stdout);
      }

      // Retry without --stdout to collect verbose logs for diagnosis
      args = [...baseArgs];
      stdout = '';
      stderr = '';
      await new Promise((res) => {
        const p = spawn(cmd, args, {
          stdio: ['ignore', 'pipe', 'pipe'],
          windowsHide: true,
          shell,
          cwd: baseRoot,
          env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1', ...envTessdata }
        });
        p.stdout.on('data', (d) => (stdout += d.toString()));
        p.stderr.on('data', (d) => (stderr += d.toString()));
        p.on('error', (err) => { stderr += `\nSpawn error: ${err.message}`; code = -1; res(); });
        p.on('close', (c) => { code = c; res(); });
      });

      const details = (stderr || stdout || '').trim();
      reject(new Error(`Python OCR failed (code ${code}). Details:\n${details}`));
    })().catch((e) => reject(e));

  });
}

ipcMain.handle('process-pdf', async (_evt, pdfPath, mode = 'auto') => {
  try {
    const ext = String(pdfPath || '').toLowerCase();
    const isPdf = ext.endsWith('.pdf');

    // For images, always OCR regardless of mode
    if (!isPdf) {
      const ocrText = await runPythonOCR(pdfPath);
      return { kind: 'ocr', text: ocrText };
    }

    if (mode === 'text') {
      const { text } = await extractTextWithPdfParse(pdfPath);
      return { kind: 'text', text };
    }
    if (mode === 'ocr') {
      const ocrText = await runPythonOCR(pdfPath);
      return { kind: 'ocr', text: ocrText };
    }
    // auto: Try text first, then OCR fallback
    const { text, numPages } = await extractTextWithPdfParse(pdfPath);
    if (hasSufficientText(text, numPages)) {
      return { kind: 'text', text };
    }
    const ocrText = await runPythonOCR(pdfPath);
    return { kind: 'ocr', text: ocrText };
  } catch (err) {
    return { kind: 'error', message: err?.message || String(err) };
  }
});

ipcMain.handle('save-text', async (_evt, defaultName, content) => {
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    title: 'Save extracted text',
    defaultPath: defaultName || 'extracted.txt',
    filters: [{ name: 'Text Files', extensions: ['txt'] }]
  });
  if (canceled || !filePath) return { canceled: true };
  await fs.promises.writeFile(filePath, content, 'utf-8');
  return { canceled: false, filePath };
});

ipcMain.handle('resolve-asset', async (_evt, relPath) => {
  // Resolve paths under app folder for renderer (e.g., to node_modules assets)
  return path.resolve(__dirname, relPath);
});

ipcMain.handle('open-file', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
    title: 'Choose a file (PDF or image)',
    filters: [
      { name: 'Supported', extensions: ['pdf', 'png', 'jpg', 'jpeg'] },
      { name: 'PDF Files', extensions: ['pdf'] },
      { name: 'Image Files', extensions: ['png', 'jpg', 'jpeg'] }
    ],
    properties: ['openFile']
  });
  return { canceled, filePaths };
});

function htmlToParagraphs({ html, plain, fontFamily, fontSize, rtl }) {
  // Simple block split: prefer HTML <br> and block tags, fallback to newline splitting
  let blocks = [];
  if (html && /<br\s*\/?>|<div|<p/i.test(html)) {
    // Replace <br> with \n, drop tags
    const tmp = html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/?(div|p)[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, '');
    blocks = tmp.split(/\r?\n/);
  } else {
    blocks = (plain || '').split(/\r?\n/);
  }
  blocks = blocks.map(b => b.trim());

  const paragraphs = [];
  for (const line of blocks) {
    if (line.length === 0) {
      paragraphs.push(new Paragraph({ text: '', rightToLeft: !!rtl }));
      continue;
    }
    const run = new TextRun({ text: line, font: fontFamily || 'Arial', size: Math.round((fontSize || 16) * 2) });
    paragraphs.push(new Paragraph({ children: [run], rightToLeft: !!rtl, alignment: rtl ? AlignmentType.RIGHT : AlignmentType.LEFT }));
  }
  return paragraphs;
}

ipcMain.handle('save-docx', async (_evt, payload) => {
  const { fileName, html, plain, fontFamily, fontSize, rtl } = payload || {};
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    title: 'Save as Word (.docx)',
    defaultPath: fileName || 'extracted.docx',
    filters: [{ name: 'Word Document', extensions: ['docx'] }]
  });
  if (canceled || !filePath) return { canceled: true };

  const paragraphs = htmlToParagraphs({ html, plain, fontFamily, fontSize, rtl });
  const doc = new Document({
    sections: [
      {
        properties: { rightToLeft: !!rtl },
        children: paragraphs
      }
    ],
  });

  const buffer = await Packer.toBuffer(doc);
  await fs.promises.writeFile(filePath, buffer);
  return { canceled: false, filePath };
});
