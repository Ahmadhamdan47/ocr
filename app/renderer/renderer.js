let pdfjsLib;
const editor = document.getElementById('editor');
const saveDocxBtn = document.getElementById('save-docx-btn');
const fontFamilySel = document.getElementById('font-family');
const fontSizeSel = document.getElementById('font-size');
const btnBold = document.getElementById('btn-bold');
const btnItalic = document.getElementById('btn-italic');
const btnUnderline = document.getElementById('btn-underline');
const alignLeft = document.getElementById('align-left');
const alignCenter = document.getElementById('align-center');
const alignRight = document.getElementById('align-right');
const dirLTR = document.getElementById('dir-ltr');
const dirRTL = document.getElementById('dir-rtl');

const dropArea = document.getElementById('drop-area');
const fileInput = document.getElementById('file-input');
const canvas = document.getElementById('pdf-canvas');
const ctx = canvas.getContext('2d');
const extractBtn = document.getElementById('extract-btn');
const saveBtn = document.getElementById('save-btn');
const result = document.getElementById('result');
const statusEl = document.getElementById('status');
const prevBtn = document.getElementById('prev-page');
const nextBtn = document.getElementById('next-page');
const pageInfo = document.getElementById('page-info');
const methodSelect = document.getElementById('method-select');

let currentPdf = null;
let currentPath = '';
let currentPage = 1;
let totalPages = 1;

// Keep editor (extracted text box) top aligned with preview canvas top
function syncEditorTop() {
  if (!editor || !canvas) return;
  // Reset before measuring to avoid compounding
  editor.style.marginTop = '0px';
  // Measure current positions
  const canvasRect = canvas.getBoundingClientRect();
  const editorRect = editor.getBoundingClientRect();
  const delta = Math.max(0, Math.round(canvasRect.top - editorRect.top));
  if (delta !== 0) {
    editor.style.marginTop = `${delta}px`;
  }
}

(async () => {
  // Load pdf.js dynamically from local node_modules using file:// URL
  const pdfModulePath = await window.api.resolveAsset('node_modules/pdfjs-dist/build/pdf.mjs');
  const workerPath = await window.api.resolveAsset('node_modules/pdfjs-dist/build/pdf.worker.min.mjs');
  const pdfModuleUrl = (pdfModulePath.startsWith('file://') ? pdfModulePath : 'file:///' + pdfModulePath.replace(/\\/g, '/'));
  const workerUrl = (workerPath.startsWith('file://') ? workerPath : 'file:///' + workerPath.replace(/\\/g, '/'));
  pdfjsLib = await import(pdfModuleUrl);
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
})();

function setStatus(msg) { statusEl.textContent = msg || ''; }
function clearStatus() { setStatus(''); }

function setPdfPath(p) {
  currentPath = p;
  extractBtn.disabled = !p;
}

async function renderPage(num) {
  if (!currentPdf) return;
  const page = await currentPdf.getPage(num);
  
  // Get canvas container size
  const containerRect = canvas.getBoundingClientRect();
  const containerWidth = containerRect.width;
  const containerHeight = containerRect.height;
  
  // Calculate scale to fit page in container while maintaining aspect ratio
  const viewport = page.getViewport({ scale: 1 });
  const scaleX = containerWidth / viewport.width;
  const scaleY = containerHeight / viewport.height;
  const scale = Math.min(scaleX, scaleY);
  
  // Apply scale and set canvas dimensions
  const scaledViewport = page.getViewport({ scale });
  canvas.width = scaledViewport.width;
  canvas.height = scaledViewport.height;
  
  const renderContext = { canvasContext: ctx, viewport: scaledViewport };
  await page.render(renderContext).promise;
  pageInfo.textContent = `Page ${currentPage} / ${totalPages}`;
  // After rendering, recalc alignment
  requestAnimationFrame(syncEditorTop);
}

async function loadPdf(filePath) {
  setStatus('Loading PDF preview...');
  try {
    const fileUrl = filePath.startsWith('file://')
      ? filePath
      : 'file:///' + filePath.replace(/\\/g, '/');
    const loadingTask = pdfjsLib.getDocument({ url: fileUrl });
    currentPdf = await loadingTask.promise;
    totalPages = currentPdf.numPages;
    currentPage = 1;
    await renderPage(currentPage);
    clearStatus();
    requestAnimationFrame(syncEditorTop);
  } catch (err) {
    setStatus(`Failed to load PDF preview: ${err?.message || err}`);
  }
}

async function handleFiles(files) {
  const file = files?.[0];
  if (!file) return;
  const filePath = file.path || file; // drag-and-drop gives path
  const lower = String(filePath).toLowerCase();
  const isPdf = lower.endsWith('.pdf');
  const isImage = /(\.png|\.jpe?g)$/.test(lower);
  if (!isPdf && !isImage) {
    setStatus('Unsupported file. Please choose a PDF or PNG/JPG image.');
    return;
  }
  setPdfPath(filePath);
  if (isPdf) {
    await loadPdf(filePath);
  } else {
    // Render image directly on canvas
    try {
      setStatus('Loading image preview...');
      const img = new Image();
      img.onload = () => {
        // Fit image into canvas while keeping aspect
        const containerRect = canvas.getBoundingClientRect();
        const scaleX = containerRect.width / img.width;
        const scaleY = containerRect.height / img.height;
        const scale = Math.min(scaleX, scaleY);
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        currentPdf = null; // reset PDF state
        totalPages = 1;
        currentPage = 1;
        pageInfo.textContent = 'Image 1 / 1';
        clearStatus();
        requestAnimationFrame(syncEditorTop);
      };
      img.onerror = () => setStatus('Failed to load image preview.');
      const fileUrl = filePath.startsWith('file://') ? filePath : 'file:///' + filePath.replace(/\\/g, '/');
      img.src = fileUrl;
    } catch (e) {
      setStatus('Failed to load image: ' + (e?.message || e));
    }
  }
}

function setupDragDrop() {
  // Prevent the entire window from navigating on drop
  document.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    dropArea.classList.add('dragover');
  });
  document.addEventListener('dragleave', (e) => {
    e.preventDefault();
    e.stopPropagation();
    dropArea.classList.remove('dragover');
  });
  document.addEventListener('drop', (e) => {
    e.preventDefault();
    e.stopPropagation();
    dropArea.classList.remove('dragover');
    const files = e.dataTransfer?.files;
    if (files && files.length) handleFiles(files);
  });

  // Prefer native dialog via main process for reliability
  dropArea.addEventListener('click', async () => {
    try {
      const res = await window.api.openFile();
      if (!res?.canceled && res.filePaths?.length) {
        const p = res.filePaths[0];
        await handleFiles([{ path: p }]);
      }
    } catch (e) {
      // Fallback to hidden input if dialog fails
      fileInput.click();
    }
  });
  fileInput.addEventListener('change', (e) => handleFiles(e.target.files));

  ['dragenter', 'dragover'].forEach((eventName) => {
    dropArea.addEventListener(eventName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropArea.classList.add('dragover');
    });
  });

  ;['dragleave', 'drop'].forEach((eventName) => {
    dropArea.addEventListener(eventName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropArea.classList.remove('dragover');
    });
  });

  dropArea.addEventListener('drop', (e) => {
    const files = e.dataTransfer.files;
    handleFiles(files);
  });
}

setupDragDrop();

prevBtn.addEventListener('click', async () => {
  if (!currentPdf || currentPage <= 1) return;
  currentPage -= 1;
  await renderPage(currentPage);
});

nextBtn.addEventListener('click', async () => {
  if (!currentPdf || currentPage >= totalPages) return;
  currentPage += 1;
  await renderPage(currentPage);
});

extractBtn.addEventListener('click', async () => {
  if (!currentPath) return;
  const lower = currentPath.toLowerCase();
  const isPdf = lower.endsWith('.pdf');
  setStatus(isPdf ? 'Processing PDF (text detection / OCR fallback)...' : 'Processing image (OCR)...');
  editor.innerHTML = '';
  extractBtn.disabled = true;
  saveBtn.disabled = true;
  saveDocxBtn.disabled = true;
  try {
    let mode = methodSelect?.value || 'auto';
    if (!isPdf && mode === 'text') {
      // Pure text mode only applies to PDFs; force OCR for images
      mode = 'ocr';
    }
    if (!isPdf && mode === 'auto') {
      mode = 'ocr';
    }
    const res = await window.api.processPdf(currentPath, mode);
    if (res.kind === 'error') throw new Error(res.message);
    const label = res.kind === 'text' ? 'Extracted text' : 'OCR text';
    setStatus(`${label} ready.`);
    const text = res.text || '';
    // Preserve paragraphs visually
    editor.innerHTML = text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\r\n|\r|\n/g, '<br>');
    const hasContent = text.length > 0;
    saveBtn.disabled = !hasContent;
    saveDocxBtn.disabled = !hasContent;
  } catch (err) {
    setStatus(`Failed: ${err?.message || err}`);
  } finally {
    extractBtn.disabled = !currentPath;
  }
});

saveBtn.addEventListener('click', async () => {
  const baseName = (currentPath.split(/\\|\//).pop() || 'extracted').replace(/\.(pdf|png|jpe?g)$/i, '') + '.txt';
  const plain = editor.innerText || '';
  const res = await window.api.saveText(baseName, plain);
  if (!res.canceled) setStatus(`Saved: ${res.filePath}`);
});

saveDocxBtn.addEventListener('click', async () => {
  const base = (currentPath.split(/\\|\//).pop() || 'extracted').replace(/\.(pdf|png|jpe?g)$/i, '') + '.docx';
  const payload = {
    fileName: base,
    html: editor.innerHTML || '',
    plain: editor.innerText || '',
    fontFamily: fontFamilySel.value,
    fontSize: Number(fontSizeSel.value) || 16,
    rtl: getComputedStyle(editor).direction === 'rtl'
  };
  const res = await window.api.saveDocx(payload);
  if (!res.canceled) setStatus(`Saved: ${res.filePath}`);
});

// Toolbar logic
function applyEditorStyles() {
  editor.style.fontFamily = fontFamilySel.value;
  editor.style.fontSize = `${Number(fontSizeSel.value) || 16}px`;
}
fontFamilySel.addEventListener('change', applyEditorStyles);
fontSizeSel.addEventListener('change', applyEditorStyles);
applyEditorStyles();

function exec(cmd) { document.execCommand(cmd, false, null); }
btnBold.addEventListener('click', () => exec('bold'));
btnItalic.addEventListener('click', () => exec('italic'));
btnUnderline.addEventListener('click', () => exec('underline'));
alignLeft.addEventListener('click', () => { editor.style.textAlign = 'left'; });
alignCenter.addEventListener('click', () => { editor.style.textAlign = 'center'; });
alignRight.addEventListener('click', () => { editor.style.textAlign = 'right'; });
dirLTR.addEventListener('click', () => { editor.style.direction = 'ltr'; });
dirRTL.addEventListener('click', () => { editor.style.direction = 'rtl'; });

// Initial alignment and on resize
window.addEventListener('resize', () => requestAnimationFrame(syncEditorTop));
window.addEventListener('load', () => requestAnimationFrame(syncEditorTop));
