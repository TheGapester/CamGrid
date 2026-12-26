// Build check, run as "electron scripts/smoke.js": the grid page must start in the real app's browser,
// under its own content policy. Exits 0 when the page reports in, 1 if it hasn't after 30 seconds.
const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("path");
const os = require("os");
const fs = require("fs");

app.setPath("userData", fs.mkdtempSync(path.join(os.tmpdir(), "cam-grid-smoke-")));
ipcMain.on("app-info", e => { e.returnValue = { playerUrl: "file:///player.html", bridge: 999, version: "0.0.0" }; });
ipcMain.on("page-ready", () => { console.log("The grid page started."); app.exit(0); });
app.whenReady().then(() => {
  const win = new BrowserWindow({ show: false, webPreferences: { preload: path.join(__dirname, "..", "preload.js"), contextIsolation: true, nodeIntegration: false, webviewTag: true } });
  win.webContents.on("console-message", e => console.log("page:", e.message));
  win.loadFile(path.join(__dirname, "..", "app", "index.html"));
  setTimeout(() => { console.error("The grid page did not start."); app.exit(1); }, 30000);
});
