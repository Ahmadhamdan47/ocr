const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  processPdf: (filePath, mode) => ipcRenderer.invoke('process-pdf', filePath, mode),
  saveText: (defaultName, content) => ipcRenderer.invoke('save-text', defaultName, content),
  resolveAsset: (relPath) => ipcRenderer.invoke('resolve-asset', relPath),
  openFile: () => ipcRenderer.invoke('open-file'),
  saveDocx: (payload) => ipcRenderer.invoke('save-docx', payload)
});
