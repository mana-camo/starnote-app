const path = require("node:path");
const {
  app,
  BrowserWindow,
  Menu,
  Tray,
  Notification,
  globalShortcut,
  ipcMain,
  shell,
  nativeImage,
} = require("electron");
const {
  APP_URL,
  APP_ORIGIN,
  PROTOCOL_SCHEME,
  RELEASES_URL,
  LATEST_RELEASE_API,
  UPDATE_CHECK_INTERVAL_MS,
} = require("./constants");
const { loadSettings, saveSettings, mergeSettings } = require("./settings");

let autoUpdater = null;
try {
  ({ autoUpdater } = require("electron-updater"));
} catch {
  autoUpdater = null;
}

let mainWindow = null;
let authWindow = null;
let tray = null;
let isQuitting = false;
let settings = null;
let pendingProtocolUrl = null;
let registeredShortcut = null;

function isAllowedOrigin(rawUrl) {
  try {
    return new URL(rawUrl).origin === APP_ORIGIN;
  } catch {
    return false;
  }
}

function isSafeExternalUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

function sanitizeReturnPath(rawPath) {
  if (typeof rawPath !== "string" || !rawPath.startsWith("/") || rawPath.startsWith("//")) {
    return "/";
  }
  return rawPath;
}

function getTrayIcon() {
  const iconName = process.platform === "darwin" ? "tray@2x.png" : "tray.png";
  const img = nativeImage.createFromPath(path.join(__dirname, "../assets", iconName));
  if (process.platform === "darwin") {
    return img.resize({ width: 18, height: 18 });
  }
  return img;
}

function getAppIconPath() {
  if (process.platform === "win32") return path.join(__dirname, "../assets/icon.ico");
  return path.join(__dirname, "../assets/icon.png");
}

function buildDesktopUserAgent(baseUa) {
  const version = app.getVersion();
  if (baseUa.includes("StarNoteDesktop/")) return baseUa;
  return `${baseUa} StarNoteDesktop/${version}`;
}

const INTRO_AWAY_THRESHOLD_MS = 10 * 60 * 1000; // 10 minutes
let lastRestoreBroadcastAt = 0;
let lastHiddenAt = null;

function markWindowHidden() {
  if (lastHiddenAt === null) {
    lastHiddenAt = Date.now();
  }
}

let isReloadingOnRestore = false;



function emitWindowRestored(reason) {
  const now = Date.now();
  if (now - lastRestoreBroadcastAt < 600) return;
  lastRestoreBroadcastAt = now;
  const awayMs = lastHiddenAt !== null ? Math.max(0, now - lastHiddenAt) : 0;
  lastHiddenAt = null;
  const shouldPlayIntro = awayMs >= INTRO_AWAY_THRESHOLD_MS;
  broadcast("starnote:window-restored", {
    reason,
    timestamp: now,
    awayMs,
    shouldPlayIntro,
  });

  // 10分以上の非表示・最小化から復帰した際、起動アニメーションとあわせて裏で再読み込み（Ctrl+R 相当）を実行
  if (shouldPlayIntro && mainWindow && !mainWindow.isDestroyed() && !isReloadingOnRestore) {
    const currentUrl = mainWindow.webContents.getURL();
    if (isAllowedOrigin(currentUrl)) {
      isReloadingOnRestore = true;
      setTimeout(() => {
        try {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.reloadIgnoringCache();
          }
        } finally {
          setTimeout(() => {
            isReloadingOnRestore = false;
          }, 1500);
        }
      }, 220);
    }
  }
}

function showMainWindow(reason = "tray") {
  if (!mainWindow) {
    createMainWindow();
    return;
  }
  const wasMinimized = mainWindow.isMinimized();
  const wasHidden = !mainWindow.isVisible();
  if (wasMinimized) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  if (wasMinimized || wasHidden) {
    emitWindowRestored(wasMinimized ? "minimize" : reason);
  }
}

function toggleMainWindow() {
  if (!mainWindow) {
    createMainWindow();
    return;
  }
  if (mainWindow.isVisible() && mainWindow.isFocused()) {
    markWindowHidden();
    mainWindow.hide();
  } else {
    showMainWindow("shortcut");
  }
}

function notifyUser({ title, body, path: targetPath }) {
  if (!settings?.notificationsEnabled) return false;
  if (!Notification.isSupported()) return false;
  const notification = new Notification({
    title: String(title || "StellaNote"),
    body: String(body || ""),
    icon: getAppIconPath(),
  });
  notification.on("click", () => {
    showMainWindow();
    if (typeof targetPath === "string" && targetPath.startsWith("/")) {
      mainWindow?.loadURL(`${APP_ORIGIN}${sanitizeReturnPath(targetPath)}`);
    }
  });
  notification.show();
  return true;
}

function applyLaunchAtLogin() {
  if (process.platform === "win32" || process.platform === "darwin") {
    try {
      app.setLoginItemSettings({
        openAtLogin: Boolean(settings.launchAtLogin),
        openAsHidden: true,
      });
    } catch (err) {
      console.warn("[StarNote Desktop] setLoginItemSettings failed:", err.message);
    }
  }
}

function applyGlobalShortcut() {
  if (registeredShortcut) {
    try {
      globalShortcut.unregister(registeredShortcut);
    } catch {
      // ignore
    }
    registeredShortcut = null;
  }
  if (!settings.globalShortcutEnabled || !settings.globalShortcut) return;
  try {
    const ok = globalShortcut.register(settings.globalShortcut, toggleMainWindow);
    if (ok) {
      registeredShortcut = settings.globalShortcut;
    } else {
      console.warn("[StarNote Desktop] Could not register shortcut:", settings.globalShortcut);
    }
  } catch (err) {
    console.warn("[StarNote Desktop] Invalid shortcut:", err.message);
  }
}

function persistWindowBounds() {
  if (!mainWindow) return;
  const isMaximized = mainWindow.isMaximized();
  const bounds = isMaximized ? mainWindow.getNormalBounds() : mainWindow.getBounds();
  settings.windowBounds = {
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    isMaximized,
  };
  saveSettings(settings);
}

function broadcast(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function createAppMenu() {
  const isMac = process.platform === "darwin";
  const template = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: "about", label: "StellaNote について" },
              { type: "separator" },
              { role: "hide", label: "StellaNote を隠す" },
              { role: "hideOthers", label: "ほかを隠す" },
              { role: "unhide", label: "すべて表示" },
              { type: "separator" },
              {
                label: "StellaNote を終了",
                accelerator: "CmdOrCtrl+Q",
                click: () => {
                  isQuitting = true;
                  app.quit();
                },
              },
            ],
          },
        ]
      : []),
    {
      label: "編集",
      submenu: [
        { role: "undo", label: "元に戻す" },
        { role: "redo", label: "やり直す" },
        { type: "separator" },
        { role: "cut", label: "切り取り" },
        { role: "copy", label: "コピー" },
        { role: "paste", label: "貼り付け" },
        { role: "selectAll", label: "すべて選択" },
      ],
    },
    {
      label: "表示",
      submenu: [
        { role: "reload", label: "再読み込み" },
        { role: "forceReload", label: "強制再読み込み" },
        { type: "separator" },
        { role: "resetZoom", label: "実際のサイズ" },
        { role: "zoomIn", label: "拡大" },
        { role: "zoomOut", label: "縮小" },
        { type: "separator" },
        { role: "togglefullscreen", label: "フルスクリーン" },
      ],
    },
    {
      label: "ヘルプ",
      submenu: [
        {
          label: "更新を確認",
          click: () => checkForUpdates({ manual: true }),
        },
        {
          label: "リリースページを開く",
          click: () => shell.openExternal(RELEASES_URL),
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createTray() {
  if (tray) return;
  try {
    tray = new Tray(getTrayIcon());
    tray.setToolTip("StellaNote");
    const menu = Menu.buildFromTemplate([
      { label: "StellaNote を開く", click: () => showMainWindow() },
      { label: "Stella Rehearsal を開く", click: () => { showMainWindow(); if (mainWindow && !mainWindow.isDestroyed()) mainWindow.loadURL(`${APP_URL}/lab/rehearsal/`); } },
      {
        label: "再読み込み",
        click: () => {
          showMainWindow();
          mainWindow?.webContents.reload();
        },
      },
      { type: "separator" },
      {
        label: "更新を確認",
        click: () => checkForUpdates({ manual: true }),
      },
      { type: "separator" },
      {
        label: "終了",
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ]);
    tray.setContextMenu(menu);
    tray.on("click", () => {
      if (process.platform === "darwin") {
        showMainWindow();
      } else {
        toggleMainWindow();
      }
    });
  } catch (err) {
    console.warn("[StarNote Desktop] Failed to create tray:", err.message);
  }
}

function handleProtocolUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.startsWith(`${PROTOCOL_SCHEME}://`)) return;
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return;
  }

  showMainWindow();

  // starnote://auth?code=...&return=/...
  if (parsed.hostname === "auth") {
    const code = parsed.searchParams.get("code");
    const returnPath = sanitizeReturnPath(parsed.searchParams.get("return") || "/");
    if (code) {
      const target = `${APP_ORIGIN}/api/auth/desktop-callback?code=${encodeURIComponent(
        code
      )}&return=${encodeURIComponent(returnPath)}`;
      mainWindow?.loadURL(target);
      broadcast("starnote:auth-result", { ok: true, returnPath });
    } else {
      const error = parsed.searchParams.get("error") || "missing_code";
      broadcast("starnote:auth-result", { ok: false, error });
    }
    return;
  }

  // starnote://open?path=/wiki/...
  if (parsed.hostname === "open") {
    const targetPath = sanitizeReturnPath(parsed.searchParams.get("path") || "/");
    mainWindow?.loadURL(`${APP_ORIGIN}${targetPath}`);
  }
}

function startExternalAuth(returnPath = "/") {
  const safeReturn = sanitizeReturnPath(returnPath);
  const url = `${APP_ORIGIN}/api/auth/login?source=desktop&return=${encodeURIComponent(safeReturn)}`;
  return shell.openExternal(url);
}

function startInAppAuth(returnPath = "/") {
  const safeReturn = sanitizeReturnPath(returnPath);
  const authUrl = `${APP_ORIGIN}/api/auth/login?return=${encodeURIComponent(safeReturn)}`;

  if (authWindow && !authWindow.isDestroyed()) {
    authWindow.focus();
    return;
  }

  authWindow = new BrowserWindow({
    width: 520,
    height: 700,
    parent: mainWindow || undefined,
    modal: false,
    backgroundColor: "#111111",
    title: "StellaNote — Discord ログイン",
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  authWindow.loadURL(authUrl);

  const finishIfReturned = (_event, url) => {
    if (isAllowedOrigin(url) && !url.includes("/api/auth/login") && !url.includes("/api/auth/callback")) {
      const targetUrl = url;
      authWindow?.close();
      mainWindow?.loadURL(targetUrl);
      broadcast("starnote:auth-result", { ok: true, returnPath: safeReturn });
    }
  };

  authWindow.webContents.on("did-navigate", finishIfReturned);
  authWindow.webContents.on("did-redirect-navigation", finishIfReturned);
  authWindow.on("closed", () => {
    authWindow = null;
  });
}

function compareVersions(a, b) {
  const pa = String(a).replace(/^v/, "").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = String(b).replace(/^v/, "").split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function parseMandatoryFlag(bodyText, currentVersion) {
  const body = String(bodyText || "");
  if (/\[force-update\]|\[required\]/i.test(body)) return true;
  const minMatch = body.match(/min-version:\s*v?(\d+\.\d+\.\d+)/i);
  if (minMatch && compareVersions(minMatch[1], currentVersion) > 0) return true;
  return false;
}

async function checkForUpdates({ manual = false } = {}) {
  const currentVersion = app.getVersion();

  try {
    const res = await fetch(LATEST_RELEASE_API, {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": `StarNoteDesktop/${currentVersion}`,
      },
    });
    if (!res.ok) return { updateAvailable: false, currentVersion, error: `http_${res.status}` };
    const data = await res.json();
    const tag = String(data.tag_name || "").trim();
    const latest = tag.replace(/^v/, "");
    const htmlUrl = isSafeExternalUrl(data.html_url) ? data.html_url : RELEASES_URL;
    const mandatory = parseMandatoryFlag(data.body, currentVersion);

    if (latest && compareVersions(latest, currentVersion) > 0) {
      const payload = { version: latest, url: htmlUrl, mandatory };
      broadcast("starnote:update-available", payload);
      notifyUser({
        title: mandatory ? `StellaNote の必須アップデート（v${latest}）` : `StellaNote v${latest} が公開されています`,
        body: mandatory
          ? "引き続き利用するには最新版へ更新してください。"
          : "アプリ上部の「更新する」ボタンから更新できます。",
      });
      return { updateAvailable: true, currentVersion, latestVersion: latest, url: htmlUrl, mandatory };
    }
    if (manual) {
      notifyUser({ title: "StellaNote", body: `最新バージョン（v${currentVersion}）を利用中です。` });
    }
    return { updateAvailable: false, currentVersion, latestVersion: currentVersion, url: RELEASES_URL, mandatory: false };
  } catch (err) {
    return { updateAvailable: false, currentVersion, error: err.message };
  }
}

async function installUpdate() {
  if (process.platform === "win32" && app.isPackaged && autoUpdater) {
    try {
      autoUpdater.autoDownload = true;
      autoUpdater.once("update-downloaded", () => {
        isQuitting = true;
        autoUpdater.quitAndInstall(false, true);
      });
      await autoUpdater.checkForUpdates();
      return { ok: true, mode: "auto-updater" };
    } catch (err) {
      console.warn("[StarNote Desktop] autoUpdater failed, opening Releases:", err.message);
    }
  }
  await shell.openExternal(RELEASES_URL);
  return { ok: true, mode: "releases" };
}

function createMainWindow() {
  const wb = settings.windowBounds || {};
  mainWindow = new BrowserWindow({
    x: Number.isFinite(wb.x) ? wb.x : undefined,
    y: Number.isFinite(wb.y) ? wb.y : undefined,
    width: Number.isFinite(wb.width) && wb.width >= 480 ? wb.width : 1280,
    height: Number.isFinite(wb.height) && wb.height >= 420 ? wb.height : 820,
    minWidth: 420,
    minHeight: 420,
    backgroundColor: "#111111",
    show: false,
    icon: getAppIconPath(),
    title: "StellaNote",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setUserAgent(buildDesktopUserAgent(mainWindow.webContents.getUserAgent()));

  if (wb.isMaximized) {
    mainWindow.maximize();
  }

  let shown = false;
  const reveal = () => {
    if (shown || !mainWindow || mainWindow.isDestroyed()) return;
    shown = true;
    mainWindow.show();
  };

  mainWindow.once("ready-to-show", reveal);
  setTimeout(reveal, 2500);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedOrigin(url)) {
      return { action: "allow" };
    }
    if (isSafeExternalUrl(url)) {
      shell.openExternal(url);
    }
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (isAllowedOrigin(url) || url.startsWith("file://")) return;
    event.preventDefault();
    if (isSafeExternalUrl(url)) {
      shell.openExternal(url);
    }
  });

  mainWindow.webContents.on("did-fail-load", (_event, errorCode, _desc, validatedUrl, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return; // ignore aborted
    if (validatedUrl.startsWith("file://")) return;
    mainWindow?.loadFile(path.join(__dirname, "offline.html"));
  });

  mainWindow.on("minimize", () => {
    markWindowHidden();
  });

  mainWindow.on("hide", () => {
    markWindowHidden();
  });

  mainWindow.on("close", (event) => {
    persistWindowBounds();
    if (!isQuitting && settings.minimizeToTray) {
      event.preventDefault();
      markWindowHidden();
      mainWindow.hide();
    }
  });

  mainWindow.on("resize", () => {
    if (!mainWindow?.isMaximized()) persistWindowBounds();
  });

  mainWindow.on("move", () => {
    if (!mainWindow?.isMaximized()) persistWindowBounds();
  });

  mainWindow.on("restore", () => {
    emitWindowRestored("minimize");
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  mainWindow.loadURL(APP_URL);
}

function registerIpcHandlers() {
  const assertTrustedSender = (event) => {
    const url = event.senderFrame?.url || "";
    if (!isAllowedOrigin(url)) {
      throw new Error("Untrusted IPC sender");
    }
  };

  ipcMain.handle("starnote:get-version", (event) => {
    assertTrustedSender(event);
    return app.getVersion();
  });

  ipcMain.handle("starnote:get-settings", (event) => {
    assertTrustedSender(event);
    return { ...settings };
  });

  ipcMain.handle("starnote:update-settings", (event, partial) => {
    assertTrustedSender(event);
    settings = mergeSettings(settings, partial);
    saveSettings(settings);
    applyLaunchAtLogin();
    applyGlobalShortcut();
    broadcast("starnote:settings-changed", { ...settings });
    return { ...settings };
  });

  ipcMain.handle("starnote:auth-external", async (event, returnPath) => {
    assertTrustedSender(event);
    await startExternalAuth(returnPath);
    return { ok: true };
  });

  ipcMain.handle("starnote:auth-in-app", (event, returnPath) => {
    assertTrustedSender(event);
    startInAppAuth(returnPath);
    return { ok: true };
  });

  ipcMain.handle("starnote:open-external", async (event, url) => {
    assertTrustedSender(event);
    if (!isSafeExternalUrl(url)) return { ok: false };
    await shell.openExternal(url);
    return { ok: true };
  });

  ipcMain.handle("starnote:notify", (event, payload) => {
    assertTrustedSender(event);
    return { ok: notifyUser(payload || {}) };
  });

  ipcMain.handle("starnote:check-updates", async (event) => {
    assertTrustedSender(event);
    return checkForUpdates({ manual: true });
  });

  ipcMain.handle("starnote:open-releases", async (event) => {
    assertTrustedSender(event);
    await shell.openExternal(RELEASES_URL);
    return { ok: true };
  });

  ipcMain.handle("starnote:install-update", async (event) => {
    assertTrustedSender(event);
    return installUpdate();
  });

  ipcMain.handle("starnote:hide-to-tray", (event) => {
    assertTrustedSender(event);
    markWindowHidden();
    mainWindow?.hide();
    return { ok: true };
  });

  ipcMain.handle("starnote:quit", (event) => {
    assertTrustedSender(event);
    isQuitting = true;
    app.quit();
    return { ok: true };
  });
}

// Protocol registration
if (process.defaultApp) {
  if (process.argv.length >= 2) {
    app.setAsDefaultProtocolClient(PROTOCOL_SCHEME, process.execPath, [path.resolve(process.argv[1])]);
  }
} else {
  app.setAsDefaultProtocolClient(PROTOCOL_SCHEME);
}

// Single-instance lock
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", (_event, argv) => {
    const protocolUrl = argv.find((arg) => arg.startsWith(`${PROTOCOL_SCHEME}://`));
    if (protocolUrl) {
      handleProtocolUrl(protocolUrl);
    } else {
      showMainWindow();
    }
  });

  app.on("open-url", (event, url) => {
    event.preventDefault();
    if (app.isReady()) {
      handleProtocolUrl(url);
    } else {
      pendingProtocolUrl = url;
    }
  });

  app.whenReady().then(() => {
    settings = loadSettings();
    registerIpcHandlers();
    createAppMenu();
    createTray();
    createMainWindow();
    applyLaunchAtLogin();
    applyGlobalShortcut();

    const initialProtocolUrl =
      pendingProtocolUrl || process.argv.find((arg) => arg.startsWith(`${PROTOCOL_SCHEME}://`));
    if (initialProtocolUrl) {
      handleProtocolUrl(initialProtocolUrl);
    }

    // Periodic release check
    setTimeout(() => checkForUpdates({ manual: false }), 15000);
    setInterval(() => checkForUpdates({ manual: false }), UPDATE_CHECK_INTERVAL_MS);

    app.on("activate", () => {
      showMainWindow();
    });
  });

  app.on("before-quit", () => {
    isQuitting = true;
    persistWindowBounds();
  });

  app.on("will-quit", () => {
    globalShortcut.unregisterAll();
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin" && !settings?.minimizeToTray) {
      app.quit();
    }
  });
}
