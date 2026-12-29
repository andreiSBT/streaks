// Exposes a small, fixed API to the app (see src/desktop.ts). Nothing else
// from Electron or Node reaches the page.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('streaksDesktop', {
  show: () => ipcRenderer.send('streaks:show'),
  getOpenAtLogin: () => ipcRenderer.invoke('streaks:get-open-at-login'),
  setOpenAtLogin: (open) => ipcRenderer.invoke('streaks:set-open-at-login', Boolean(open)),
});
