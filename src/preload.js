const { contextBridge, ipcRenderer } = require("electron");

function subscribe(channel, callback) {
  if (typeof callback !== "function") return () => {};
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld("starnoteDesktop", {
  isDesktop: true,
  platform: process.platform,
  getVersion: () => ipcRenderer.invoke("starnote:get-version"),
  getSettings: () => ipcRenderer.invoke("starnote:get-settings"),
  updateSettings: (partial) => ipcRenderer.invoke("starnote:update-settings", partial),
  startExternalAuth: (returnPath) => ipcRenderer.invoke("starnote:auth-external", returnPath),
  startInAppAuth: (returnPath) => ipcRenderer.invoke("starnote:auth-in-app", returnPath),
  openExternal: (url) => ipcRenderer.invoke("starnote:open-external", url),
  showNotification: (payload) => ipcRenderer.invoke("starnote:notify", payload),
  checkForUpdates: () => ipcRenderer.invoke("starnote:check-updates"),
  openReleases: () => ipcRenderer.invoke("starnote:open-releases"),
  installUpdate: () => ipcRenderer.invoke("starnote:install-update"),
  hideToTray: () => ipcRenderer.invoke("starnote:hide-to-tray"),
  quitApp: () => ipcRenderer.invoke("starnote:quit"),
  onAuthResult: (cb) => subscribe("starnote:auth-result", cb),
  onUpdateAvailable: (cb) => subscribe("starnote:update-available", cb),
  onSettingsChanged: (cb) => subscribe("starnote:settings-changed", cb),
  onWindowRestored: (cb) => subscribe("starnote:window-restored", cb),
});
