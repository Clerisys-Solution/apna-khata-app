const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopAPI', {
  exitApp: () => ipcRenderer.send('app:exit'),
  reloadApp: () => ipcRenderer.send('app:reload'),
  uninstallApp: () => ipcRenderer.invoke('app:uninstall'),
});
