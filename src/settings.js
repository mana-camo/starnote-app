const fs = require("node:fs");
const path = require("node:path");
const { app } = require("electron");
const { DEFAULT_SETTINGS } = require("./constants");

function getSettingsPath() {
  return path.join(app.getPath("userData"), "settings.json");
}

function mergeSettings(base, incoming) {
  const next = { ...base };
  if (incoming && typeof incoming === "object") {
    if (typeof incoming.minimizeToTray === "boolean") next.minimizeToTray = incoming.minimizeToTray;
    if (typeof incoming.launchAtLogin === "boolean") next.launchAtLogin = incoming.launchAtLogin;
    if (typeof incoming.globalShortcutEnabled === "boolean") {
      next.globalShortcutEnabled = incoming.globalShortcutEnabled;
    }
    if (typeof incoming.globalShortcut === "string" && incoming.globalShortcut.trim()) {
      next.globalShortcut = incoming.globalShortcut.trim();
    }
    if (typeof incoming.notificationsEnabled === "boolean") {
      next.notificationsEnabled = incoming.notificationsEnabled;
    }
    if (typeof incoming.desktopOnboardingCompleted === "boolean") {
      next.desktopOnboardingCompleted = incoming.desktopOnboardingCompleted;
    }
    if (typeof incoming.lastSeenChangelogVersion === "string") {
      next.lastSeenChangelogVersion = incoming.lastSeenChangelogVersion;
    }
    if (incoming.windowBounds && typeof incoming.windowBounds === "object") {
      next.windowBounds = {
        ...base.windowBounds,
        ...incoming.windowBounds,
      };
    }
  }
  return next;
}

function loadSettings() {
  try {
    const file = getSettingsPath();
    if (!fs.existsSync(file)) return { ...DEFAULT_SETTINGS, windowBounds: { ...DEFAULT_SETTINGS.windowBounds } };
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    return mergeSettings(DEFAULT_SETTINGS, raw);
  } catch {
    return { ...DEFAULT_SETTINGS, windowBounds: { ...DEFAULT_SETTINGS.windowBounds } };
  }
}

function saveSettings(settings) {
  try {
    const file = getSettingsPath();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(settings, null, 2), "utf8");
  } catch (err) {
    console.error("[StarNote Desktop] Failed to save settings:", err);
  }
}

module.exports = {
  loadSettings,
  saveSettings,
  mergeSettings,
};
