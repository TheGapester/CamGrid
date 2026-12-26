// The small, fixed set of things the grid page may ask the app to do.
const { contextBridge, ipcRenderer } = require("electron");

const info = ipcRenderer.sendSync("app-info");

contextBridge.exposeInMainWorld("cg", {
  playerUrl: info.playerUrl,
  bridge: info.bridge,
  version: info.version,
  ready: () => ipcRenderer.send("page-ready"),
  openWindow: () => ipcRenderer.send("open-window"),
  backupSave: text => ipcRenderer.send("backup-save", text),
  backupOpen: () => ipcRenderer.send("backup-open"),
  setMuted: (webContentsId, muted) => ipcRenderer.invoke("set-muted", webContentsId, muted),
  setVolume: (webContentsId, volume) => ipcRenderer.invoke("set-volume", webContentsId, volume),
  videoState: webContentsId => ipcRenderer.invoke("video-state", webContentsId),
  fetchText: url => ipcRenderer.invoke("fetch-text", url),
  onEmbedStatus: cb => ipcRenderer.on("embed-status", (_e, url, ok) => cb(url, ok)),
  onKey: cb => ipcRenderer.on("key", (_e, k) => cb(k)),
  onMinimized: cb => ipcRenderer.on("minimized", (_e, minimized) => cb(!!minimized)),
  log: msg => ipcRenderer.send("log", String(msg)),
  logRead: () => ipcRenderer.invoke("log-read"),
  logClear: () => ipcRenderer.invoke("log-clear"),
  onLog: cb => ipcRenderer.on("log", (_e, line) => cb(line)),
  changelog: () => ipcRenderer.invoke("changelog"),
  updateCheck: () => ipcRenderer.invoke("update-check"),
  updateApply: () => ipcRenderer.invoke("update-apply"),
  appUpdateCheck: () => ipcRenderer.invoke("app-update-check"),
  appUpdateInstall: () => ipcRenderer.invoke("app-update-install"),
  onAppUpdateProgress: cb => ipcRenderer.on("app-update-progress", (_e, pct) => cb(pct))
});
