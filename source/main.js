// Cam Grid desktop app: the window, per-tile sound, the live check and link handling.
const { app, BrowserWindow, ipcMain, webContents, session, shell, net, Menu, screen, dialog } = require("electron");
const path = require("path");
const fs = require("fs");
const { pathToFileURL } = require("url");
const { createHash } = require("crypto");
const { spawn } = require("child_process");

// Let streams play with sound without a click first (sound is then controlled per tile).
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
app.setAppUserModelId("com.camgrid.app");          // needed for Windows notifications

const EMBED_RE = /^https:\/\/chaturbate\.com\/embed\//;
const API_PREFIX = "https://chaturbate.com/api/public/affiliates/onlinerooms/";
const STREAMS = "persist:streams";                  // storage shared by all tiles
// Each tile loads this small holder page, which shows the stream in a frame inside it.
const PLAYER_URL = pathToFileURL(path.join(__dirname, "app", "player.html")).href;
const isPlayer = url => typeof url === "string" && url.startsWith(PLAYER_URL);

/* ---------- which grid page to load ---------- */
// What this main.js + preload.js provide to the grid page. Raise it whenever they change
// in a way the page depends on; a downloaded page that needs more is never loaded.
const BRIDGE = 12;
const BUNDLED_UI = path.join(__dirname, "app", "index.html");
const downloadedUi = () => path.join(app.getPath("userData"), "ui", "index.html");
// Versions look like 0.0.3. Returns >0 if a is newer than b, <0 if older, 0 if the same.
const VERSION_RE = /^\d+\.\d+\.\d+$/;
function cmpVersion(a, b) {
  const x = a.split(".").map(Number), y = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}
// Reads the version a grid page declares, and the app level it needs.
function uiInfo(text) {
  const v = (/const UI_VERSION = "(\d+\.\d+\.\d+)"/.exec(text) || [])[1];
  const b = Number((/const NEEDS_BRIDGE = (\d+)/.exec(text) || [])[1]);
  return v && b > 0 ? { version: v, bridge: b } : null;
}
const uiInfoOf = file => { try { return uiInfo(fs.readFileSync(file, "utf8")); } catch { return null; } };
// The newest page this app can run: a downloaded update if it's newer than the one installed with the app.
function currentUi() {
  const bundled = uiInfoOf(BUNDLED_UI), dl = uiInfoOf(downloadedUi());
  return dl && dl.bridge <= BRIDGE && (!bundled || cmpVersion(dl.version, bundled.version) > 0)
    ? { file: downloadedUi(), ...dl } : { file: BUNDLED_UI, ...bundled };
}

// Only one copy of the app at a time; a second launch just brings the window forward.
if (!app.requestSingleInstanceLock()) app.quit();


// The main window ("") and an optional second one ("2"), each with its own grid.
const wins = new Map();
let quitting = false;
app.on("before-quit", () => { quitting = true; });
const allWindows = () => [...wins.values()].filter(w => !w.isDestroyed());
const tellAll = (channel, ...args) => allWindows().forEach(w => w.webContents.send(channel, ...args));
// Loads the grid page (it reads ?w= to know which window it is). The page reports in when its script has run;
// if it hasn't 5 seconds after loading, it's broken (as in 1.20.1) and can't update itself, so the app steps in.
const loads = new WeakMap();                       // window -> its latest load
function loadUi(win, id) {
  const load = { ready: false };
  loads.set(win, load);
  win.loadFile(currentUi().file, { query: { w: id } }).then(() => setTimeout(() => {
    if (!load.ready && !win.isDestroyed() && loads.get(win) === load) rescuePage();
  }, 5000), () => {});
}
ipcMain.on("page-ready", e => { const load = loads.get(BrowserWindow.fromWebContents(e.sender)); if (load) load.ready = true; });

/* ---------- log (shown in Settings; kept in a file so it survives a restart) ---------- */
const LOG_FILE = () => path.join(app.getPath("userData"), "cam-grid.log");
const readLog = () => { try { return fs.readFileSync(LOG_FILE(), "utf8").split("\n").slice(-301).join("\n"); } catch { return ""; } };
let lastLog = { msg: "", at: 0 };
function log(msg) {
  msg = String(msg).replace(/\s+/g, " ").slice(0, 500);
  if (msg === lastLog.msg && Date.now() - lastLog.at < 5000) return;      // an error loop shouldn't flood the file
  lastLog = { msg, at: Date.now() };
  const line = `${new Date().toLocaleString("sv-SE")} ${msg}`;
  try { fs.appendFileSync(LOG_FILE(), line + "\n"); } catch {}
  tellAll("log", line);
}
ipcMain.on("log", (_e, msg) => { if (typeof msg === "string") log("page: " + msg); });
ipcMain.handle("log-read", readLog);
ipcMain.handle("log-clear", () => { try { fs.writeFileSync(LOG_FILE(), ""); } catch {} });
app.on("render-process-gone", (_e, wc, d) => log(`${wc.getType()} process gone: ${d.reason} (exit ${d.exitCode})`));
app.on("child-process-gone", (_e, d) => log(`${d.type} process gone: ${d.reason} (exit ${d.exitCode})`));

/* ---------- remember window size and position (the second window's file also means "open it next time") ---------- */
const stateFile = id => path.join(app.getPath("userData"), id ? `window${id}.json` : "window.json");
function loadBounds(id) {
  try { return JSON.parse(fs.readFileSync(stateFile(id), "utf8")); } catch { return { width: 1400, height: 850 }; }
}
function saveBounds(win, id) {
  if (win.isDestroyed()) return;
  const b = win.getNormalBounds();
  try { fs.writeFileSync(stateFile(id), JSON.stringify({ ...b, maximized: win.isMaximized() })); } catch {}
}

// True if a good part (100 px each way) of this rectangle is on a monitor that is connected now.
const onScreen = b => screen.getAllDisplays().some(({ workArea: w }) =>
  Math.min(b.x + b.width, w.x + w.width) - Math.max(b.x, w.x) >= 100 && Math.min(b.y + b.height, w.y + w.height) - Math.max(b.y, w.y) >= 100);

// A monitor was switched off or unplugged: bring the window onto the main one.
function rescueWindow(win) {
  if (win.isMinimized() || win.isMaximized() || win.isFullScreen() || onScreen(win.getBounds())) return;
  const w = screen.getPrimaryDisplay().workArea, width = Math.min(win.getBounds().width, w.width), height = Math.min(win.getBounds().height, w.height);
  win.setBounds({ x: w.x + Math.round((w.width - width) / 2), y: w.y + Math.round((w.height - height) / 2), width, height });
}

// While a window is fullscreen, keep a clear 2x2 window over its bottom-right corner. Windows draws an uncovered
// fullscreen window by a direct route that made the video stutter here; anything on top (even Task Manager) avoids it.
function watchFullscreen(win) {
  let dot = null;
  const drop = () => { if (dot && !dot.isDestroyed()) dot.destroy(); dot = null; };
  const sync = () => {
    if (!win.isFullScreen()) return drop();
    if (dot) return;
    const b = win.getBounds();
    dot = new BrowserWindow({ x: b.x + b.width - 2, y: b.y + b.height - 2, width: 2, height: 2, transparent: true, frame: false,
      focusable: false, skipTaskbar: true, alwaysOnTop: true, resizable: false, show: false });
    dot.setIgnoreMouseEvents(true);
    dot.showInactive();
  };
  for (const ev of ["enter-full-screen", "leave-full-screen", "enter-html-full-screen", "leave-html-full-screen"]) win.on(ev, sync);
  win.on("closed", drop);
}

function createWindow(id = "") {
  const b = loadBounds(id), main = wins.get("");
  const at = onScreen(b) ? b : main && { x: main.getBounds().x + 40, y: main.getBounds().y + 40 };   // else: a new second window sits next to the main one
  const win = new BrowserWindow({
    ...(at ? { x: at.x, y: at.y } : {}),             // a saved spot on a monitor that's gone: let Windows place it
    width: b.width || 1400, height: b.height || 850,
    minWidth: 700, minHeight: 450,
    backgroundColor: "#0b0b0d",
    title: "Cam Grid",
    icon: path.join(__dirname, "build", "icon.png"),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true                              // each tile is a <webview>, so it can be muted on its own
    }
  });
  wins.set(id, win);
  watchFullscreen(win);
  if (b.maximized) win.maximize();
  loadUi(win, id);

  // Links the grid opens (↗ buttons, alerts) go to your normal browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", e => e.preventDefault());   // the grid never navigates away

  // Right-click menu for text boxes and selected text (Electron has none of its own).
  win.webContents.on("context-menu", (_e, p) => {
    const items = p.isEditable
      ? [...p.dictionarySuggestions.map(w => ({ label: w, click: () => win.webContents.replaceMisspelling(w) })),
         ...(p.dictionarySuggestions.length ? [{ type: "separator" }] : []),
         { role: "undo" }, { role: "redo" }, { type: "separator" },
         { role: "cut" }, { role: "copy" }, { role: "paste" }, { type: "separator" }, { role: "selectAll" }]
      : p.selectionText.trim() ? [{ role: "copy" }] : [];
    if (items.length) Menu.buildFromTemplate(items).popup({ window: win });
  });

  // F12 or Ctrl+Shift+I: open the inspector (for troubleshooting).
  win.webContents.on("before-input-event", (e, input) => {
    if (input.type !== "keyDown") return;
    if (input.key === "F12" || (input.control && input.shift && input.key.toLowerCase() === "i")) {
      win.webContents.toggleDevTools(); e.preventDefault();
    }
  });

  // Tiles may only show Chaturbate embeds, and never get extra powers.
  win.on("unresponsive", () => log("the window stopped responding"));
  win.on("responsive", () => log("the window is responding again"));
  win.webContents.on("will-attach-webview", (e, prefs, params) => {
    delete prefs.preload;
    prefs.nodeIntegration = false;
    prefs.contextIsolation = true;
    const src = params.src || "";
    if (src && src !== "about:blank" && !isPlayer(src)) { log("tile refused to open " + src); e.preventDefault(); }
  });

  for (const ev of ["resize", "move", "maximize", "unmaximize", "close"]) win.on(ev, () => saveBounds(win, id));
  win.on("closed", () => {
    wins.delete(id);
    if (!id) app.quit();                                           // closing the main window closes the app
    else if (!quitting) fs.rmSync(stateFile(id), { force: true });  // a second window you closed yourself isn't reopened next time
  });
  // Tell the grid when the window is minimized or brought back (it can pause the streams).
  // The real state is sent on every change, so a missed "restore" can't leave the streams stopped.
  for (const ev of ["minimize", "restore", "show", "focus", "maximize", "unmaximize"]) win.on(ev, () => win.webContents.send("minimized", win.isMinimized()));
}

/* ---------- the tiles ---------- */
app.on("web-contents-created", (_e, contents) => {
  if (contents.getType() !== "webview") return;
  // Clicks inside a stream can't open windows or take the tile to another page
  // (the same as the click blocker in the browser version).
  contents.setWindowOpenHandler(({ url }) => { log("tile pop-up blocked " + url); return { action: "deny" }; });
  // Clicks inside a stream can't take the tile (or the stream's frame) to another page.
  contents.on("will-navigate", (e, url) => {
    if (!isPlayer(url)) { log("tile click-through blocked " + url); e.preventDefault(); }
  });
  contents.on("will-frame-navigate", e => {
    // Only the stream's own frame (directly inside the holder page) is watched; the player's
    // inner workings are left alone.
    if (e.isMainFrame || !e.frame || e.frame.parent !== contents.mainFrame) return;
    if (!EMBED_RE.test(e.url)) { log("tile click-through blocked " + e.url); e.preventDefault(); }
  });
  // Keys pressed while a stream has focus still reach the grid's hotkeys.
  contents.on("before-input-event", (_e, i) => {
    if (i.type === "keyDown" && !i.isAutoRepeat) contents.hostWebContents?.send("key", { key: i.key, ctrl: i.control, shift: i.shift, alt: i.alt });   // to the window this tile is in
  });
  contents.on("did-fail-load", (_e, code, desc, url, isMain) => {
    if (isMain && code !== -3) log(`tile failed to load (${code} ${desc}) ${url}`);
  });
  contents.on("unresponsive", () => log("a tile stopped responding"));
  contents.on("responsive", () => log("a tile is responding again"));
});

// Respect performers who turned embedding off: if Chaturbate says a stream may not be shown
// inside another page, the app doesn't show it either, and tells the grid so it can say why.
function watchEmbedding() {
  const s = session.fromPartition(STREAMS);
  // Embedded players get no camera, microphone, location, notifications etc. Only fullscreen.
  s.setPermissionRequestHandler((_wc, permission, cb) => cb(permission === "fullscreen"));
  s.setPermissionCheckHandler((_wc, permission) => permission === "fullscreen");
  s.webRequest.onHeadersReceived({ urls: ["https://chaturbate.com/embed/*"] }, (d, cb) => {
    if (d.resourceType !== "mainFrame" && d.resourceType !== "subFrame") return cb({});
    const h = {};
    for (const [k, v] of Object.entries(d.responseHeaders || {})) h[k.toLowerCase()] = [].concat(v).join(",");
    const xfo = (h["x-frame-options"] || "").trim();
    const fa = ((h["content-security-policy"] || "").match(/frame-ancestors([^;]*)/i) || [])[1];
    const blocked = !!xfo || (fa != null && !/(^|\s)\*(\s|$)/.test(fa.trim()));
    if (blocked) log(`embedding turned off by the performer: ${d.url} (${xfo ? "X-Frame-Options: " + xfo : "frame-ancestors:" + fa})`);
    tellAll("embed-status", d.url, !blocked);
    cb(blocked ? { cancel: true } : {});
  });
}

/* ---------- requests from the grid ---------- */
// A tile's stream, only if it belongs to the window asking.
function streamOf(e, id) {
  const wc = webContents.fromId(Number(id));
  return wc && wc.getType() === "webview" && wc.hostWebContents === e.sender ? wc : null;
}
// The Chaturbate frames inside a stream (where the video plays).
const CB_RE = /^https:\/\/([a-z0-9-]+\.)*chaturbate\.com\//;
const cbFrames = wc => wc.mainFrame.framesInSubtree.filter(f => CB_RE.test(f.url));

// Sets the volume of the video inside a tile's stream (0 to 1) and makes sure it isn't muted
// by the player itself (some players start muted).
const volumeJs = v => `(()=>{for(const m of document.querySelectorAll('video,audio')){m.muted=false;m.volume=${v};if(m.paused)m.play().catch(()=>{});}})()`;
ipcMain.handle("set-volume", (e, id, volume) => {
  const v = Number(volume);
  if (!(v >= 0 && v <= 1)) return;
  const wc = streamOf(e, id);
  if (wc) for (const f of cbFrames(wc)) f.executeJavaScript(volumeJs(v)).catch(() => {});
});

// Mute or unmute one tile.
ipcMain.handle("set-muted", (e, id, muted) => {
  const wc = streamOf(e, id);
  if (wc) wc.setAudioMuted(!!muted);
});

// Where a tile's video is: its playback time, or null when there's no video (yet).
// The grid compares this between checks to spot a stream that has stopped moving.
const videoJs = `(()=>{const v=document.querySelector('video');return v?{t:v.currentTime,paused:v.paused}:null})()`;
ipcMain.handle("video-state", async (e, id) => {
  const wc = streamOf(e, id);
  if (wc) for (const f of cbFrames(wc)) {
    const r = await f.executeJavaScript(videoJs).catch(() => null);
    if (r) return { t: Number(r.t) || 0, paused: !!r.paused };
  }
  return null;
});

// The live check: fetched here so the browser's cross-site rules don't get in the way.
// Only Chaturbate's online-rooms list can be fetched.
ipcMain.handle("fetch-text", async (_e, url) => {
  if (typeof url !== "string" || !url.startsWith(API_PREFIX)) throw new Error("Not allowed");
  const r = await net.fetch(url, { cache: "no-store" });
  return { ok: r.ok, status: r.status, text: await r.text() };
});

/* ---------- updates (from the public GitHub repo named in package.json) ---------- */
// The repo holds two small files, written by the publish scripts:
//   manifest.json { ui, bridge, sha256, commit }  the latest grid page (ui.html at that commit)
//   app.json      { version, url, sha256, size }   the latest app build (installer in the repo's Releases)
// Nothing else is accepted: only this repo, only files matching their published checksum.
const UPDATE_REPO = require("./package.json").updateRepo;
if (!/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(UPDATE_REPO || "")) throw new Error("package.json needs a valid updateRepo (<user>/<repo>)");
const RAW = `https://raw.githubusercontent.com/${UPDATE_REPO}/`;
const RELEASES = `https://github.com/${UPDATE_REPO}/releases/download/`;
const RELEASE_FILE_RE = /^[A-Za-z0-9_-][A-Za-z0-9._-]*\/[A-Za-z0-9_-][A-Za-z0-9._-]*\.exe$/;   // <tag>/<file>.exe
const MAX_INSTALLER = 400_000_000;

async function getText(url, maxBytes) {
  const r = await net.fetch(url + "?t=" + Date.now(), { cache: "no-store" });   // skip GitHub's cache
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`GitHub answered with error ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > maxBytes) throw new Error("the download is unexpectedly large");
  return buf.toString("utf8");
}
// One of the repo's info files, or null if it hasn't been published yet.
async function getInfo(name) {
  const text = await getText(RAW + "HEAD/" + name, 10_000);
  if (text === null) return null;
  try { return JSON.parse(text); } catch { throw new Error("the update info is malformed"); }
}

async function readManifest() {
  const m = await getInfo("manifest.json");
  if (m && !(VERSION_RE.test(m.ui || "") && Number.isInteger(m.bridge) && /^[0-9a-f]{64}$/.test(m.sha256 || "")
             && /^[0-9a-f]{40}$/.test(m.commit || ""))) throw new Error("the update info is malformed");
  return m;
}

const asResult = fn => async () => { try { return await fn(); } catch (e) { log("GitHub: " + e.message); return { error: e.message }; } };

ipcMain.handle("update-check", asResult(async () => {
  const m = await readManifest(), cur = currentUi();
  return { current: cur.version, latest: m?.ui ?? null, newer: !!m && cmpVersion(m.ui, cur.version) > 0, compatible: !!m && m.bridge <= BRIDGE };
}));

// The changelog published in the repo (plain text; the page shows it as text only).
ipcMain.handle("changelog", asResult(async () => ({ text: (await getText(RAW + "HEAD/CHANGELOG.md", 100_000)) ?? "" })));

ipcMain.handle("update-apply", asResult(async () => {
  const m = await readManifest();
  if (!m || cmpVersion(m.ui, currentUi().version) <= 0) throw new Error("you already have the latest version");
  if (m.bridge > BRIDGE) throw new Error("this update needs a newer app build; install the app update first");
  const html = await getText(RAW + m.commit + "/ui.html", 5_000_000);
  // The page must match the checksum published with it, and declare the same version and app level.
  if (html === null || createHash("sha256").update(html, "utf8").digest("hex") !== m.sha256) throw new Error("the download didn't match its checksum");
  const info = uiInfo(html);
  if (!info || info.version !== m.ui || info.bridge !== m.bridge) throw new Error("the downloaded page doesn't match its update info");
  const file = downloadedUi(), tmp = file + ".tmp";
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(tmp, html, "utf8");
  fs.renameSync(tmp, file);                                         // swap in one step
  setImmediate(() => wins.forEach((win, id) => !win.isDestroyed() && loadUi(win, id)));
  return { version: m.ui };
}));

async function readAppInfo() {
  const a = await getInfo("app.json");
  if (a && !(VERSION_RE.test(a.version || "") && /^[0-9a-f]{64}$/.test(a.sha256 || "") && a.size > 0 && a.size <= MAX_INSTALLER
             && typeof a.url === "string" && a.url.startsWith(RELEASES) && RELEASE_FILE_RE.test(a.url.slice(RELEASES.length))))
    throw new Error("the app update info is malformed");
  return a;
}

ipcMain.handle("app-update-check", asResult(async () => {
  const a = await readAppInfo();
  return { current: app.getVersion(), latest: a?.version ?? null, newer: !!a && cmpVersion(a.version, app.getVersion()) > 0 };
}));

// Downloads the installer (checking size and checksum as it arrives), then runs it silently with
// admin rights (Windows asks once). The installer closes this app, updates it and reopens it.
let installing = false;
const installAppUpdate = asResult(async () => {
  if (installing) throw new Error("an app update is already downloading");
  installing = true;
  const dir = path.join(app.getPath("temp"), "cam-grid-update");
  try {
    const a = await readAppInfo();
    if (!a || cmpVersion(a.version, app.getVersion()) <= 0) throw new Error("there's no newer app version");
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `CamGrid-Setup-${a.version}.exe`);
    const r = await net.fetch(a.url, { cache: "no-store" });
    if (!r.ok) throw new Error(`the download failed (error ${r.status})`);
    const hash = createHash("sha256"), out = fs.createWriteStream(file);
    let got = 0, shown = -1;
    try {
      for await (const chunk of r.body) {
        got += chunk.length;
        if (got > a.size) throw new Error("the download is larger than expected");
        hash.update(chunk);
        if (!out.write(chunk)) await new Promise(res => out.once("drain", res));
        const pct = Math.floor(got * 100 / a.size);
        if (pct !== shown) { shown = pct; tellAll("app-update-progress", pct); }
      }
    } finally { await new Promise(res => out.end(res)); }
    if (got !== a.size || hash.digest("hex") !== a.sha256) throw new Error("the download didn't match its checksum");

    const quoted = s => "'" + s.replace(/'/g, "''") + "'";            // PowerShell string
    const code = await new Promise(res => {
      const p = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
        `Start-Process -FilePath ${quoted(file)} -ArgumentList '/S','--force-run' -Verb RunAs`], { windowsHide: true });
      p.on("exit", res);
      p.on("error", () => res(-1));
    });
    if (code !== 0) throw new Error("Windows didn't start the installer (was the admin prompt declined?)");
    setTimeout(() => app.quit(), 500);                                // the installer takes over from here
    return { version: a.version };
  } catch (e) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw e;
  } finally { installing = false; }
});
ipcMain.handle("app-update-install", installAppUpdate);

// The grid page didn't start. A downloaded page is dropped for the one installed with the app; if that one
// is broken too, offer the newest app build (once per run), since Settings can't be reached.
let rescued = false;
async function rescuePage() {
  if (rescued) return;
  log("the grid page didn't start");
  if (currentUi().file === downloadedUi()) {
    fs.rmSync(downloadedUi(), { force: true });
    return wins.forEach((win, id) => !win.isDestroyed() && loadUi(win, id));
  }
  rescued = true;
  const { response } = await dialog.showMessageBox({ type: "warning", title: "Cam Grid", message: "Cam Grid didn't start properly",
    detail: "Your favorites and settings are not affected. Installing the latest version usually fixes this.",
    buttons: ["Install the latest version", "Close"], defaultId: 0, cancelId: 1 });
  if (response !== 0) return;
  const r = await installAppUpdate();
  if (!r.error) return;
  await dialog.showMessageBox({ type: "error", title: "Cam Grid", message: "The update couldn't be installed",
    detail: r.error + ". The download page will open in your browser." });
  shell.openExternal(`https://github.com/${UPDATE_REPO}/releases/latest`);
}

/* ---------- automatic backups (the page sends one a day; the last 7 are kept) ---------- */
const BACKUP_DIR = () => path.join(app.getPath("userData"), "backups");
const BACKUP_RE = /^cam-grid-backup-\d{4}-\d\d-\d\d\.json$/;
ipcMain.on("backup-save", (_e, text) => {
  try {
    if (typeof text !== "string" || text.length > 20_000_000 || JSON.parse(text).app !== "cam-grid") throw new Error("not a Cam Grid backup");
    const dir = BACKUP_DIR(), file = path.join(dir, `cam-grid-backup-${new Date().toLocaleDateString("sv-SE")}.json`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file + ".tmp", text);
    fs.renameSync(file + ".tmp", file);                               // swap in one step
    fs.readdirSync(dir).filter(f => BACKUP_RE.test(f)).sort().slice(0, -7).forEach(f => fs.rmSync(path.join(dir, f), { force: true }));
  } catch (e) { log("automatic backup failed: " + e.message); }
});
ipcMain.on("backup-open", () => { fs.mkdirSync(BACKUP_DIR(), { recursive: true }); shell.openPath(BACKUP_DIR()); });

// Fixed facts the grid page needs about this app.
ipcMain.on("app-info", e => { e.returnValue = { playerUrl: PLAYER_URL, bridge: BRIDGE, version: app.getVersion() }; });

/* ---------- start ---------- */
const bringForward = win => { if (win.isMinimized()) win.restore(); win.focus(); };
app.on("second-instance", () => { const main = wins.get(""); if (main) bringForward(main); });
ipcMain.on("open-window", () => { const w = wins.get("2"); if (w) bringForward(w); else createWindow("2"); });

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  try { if (fs.statSync(LOG_FILE()).size > 256_000) fs.writeFileSync(LOG_FILE(), readLog()); } catch {}   // keep the log small
  log(`Cam Grid ${app.getVersion()} started (Electron ${process.versions.electron}, Chromium ${process.versions.chrome})`);
  watchEmbedding();
  // Backups: ask where to save them.
  session.defaultSession.on("will-download", (_e, item) => {
    item.setSaveDialogOptions({ title: "Save Cam Grid backup", defaultPath: path.join(app.getPath("documents"), item.getFilename()) });
  });
  for (const ev of ["display-removed", "display-metrics-changed"]) screen.on(ev, () => allWindows().forEach(rescueWindow));
  createWindow();
  if (fs.existsSync(stateFile("2"))) createWindow("2");                // it was open last time
});

app.on("window-all-closed", () => app.quit());
