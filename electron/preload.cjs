const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  if (typeof callback !== 'function') return () => {};
  const listener = (_event, payload) => {
    try {
      callback(payload);
    } catch (err) {
      console.error(`SizeTree listener for "${channel}" failed:`, err);
    }
  };
  ipcRenderer.on(channel, listener);
  return () => {
    ipcRenderer.removeListener(channel, listener);
  };
}

contextBridge.exposeInMainWorld('sizeTree', {
  getSystemInfo: () => ipcRenderer.invoke('app:get-system-info'),
  pickFolder: (defaultPath) => ipcRenderer.invoke('app:pick-folder', defaultPath),
  startScan: (targetPath) => ipcRenderer.invoke('scan:start', targetPath),
  cancelScan: () => ipcRenderer.invoke('scan:cancel'),
  onScanProgress: (callback) => subscribe('scan:progress', callback),
  onScanComplete: (callback) => subscribe('scan:complete', callback),
  onScanError: (callback) => subscribe('scan:error', callback),
  onScanCancelled: (callback) => subscribe('scan:cancelled', callback),
  onNewScan: (callback) => subscribe('app:new-scan', callback),
  copyText: (text) => ipcRenderer.invoke('app:copy-text', text),
  openPath: (targetPath) => ipcRenderer.invoke('shell:open', targetPath),
  revealItem: (targetPath) => ipcRenderer.invoke('shell:reveal', targetPath),
  trashItem: (targetPath) => ipcRenderer.invoke('shell:trash', targetPath),
  setTitleBarTheme: (theme) => ipcRenderer.send('window:set-titlebar-theme', theme),
});
