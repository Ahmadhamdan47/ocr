import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('api', {
  processPdf: (filePath) => ipcRenderer.invoke('process-pdf', filePath),
  saveText: (defaultName, content) => ipcRenderer.invoke('save-text', defaultName, content),
  resolveAsset: (relPath) => ipcRenderer.invoke('resolve-asset', relPath),
  openFile: () => ipcRenderer.invoke('open-file')
});
