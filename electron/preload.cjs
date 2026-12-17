const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('powerhtml', {
  isDesktop: true,
  saveFile: (name, content, options = {}) => ipcRenderer.invoke('powerhtml:save-file', { name, content, ...options }),
  openTextFile: (filters) => ipcRenderer.invoke('powerhtml:open-text-file', { filters }),
  appInfo: () => ipcRenderer.invoke('powerhtml:app-info'),
});