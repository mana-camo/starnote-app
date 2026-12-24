const APP_URL = process.env.STARNOTE_APP_URL || "https://starnote-83w.pages.dev";
const APP_ORIGIN = new URL(APP_URL).origin;
const PROTOCOL_SCHEME = "starnote";
const GITHUB_REPO = "mana-camo/starnote-desktop";
const RELEASES_URL = `https://github.com/${GITHUB_REPO}/releases`;
const LATEST_RELEASE_API = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
const UPDATE_CHECK_INTERVAL_MS = 1000 * 60 * 60 * 6; // 6 hours
const CHANGELOG_CHECK_INTERVAL_MS = 1000 * 60 * 30; // 30 minutes

const DEFAULT_SETTINGS = {
  minimizeToTray: true,
  launchAtLogin: false,
  globalShortcutEnabled: true,
  globalShortcut: "CommandOrControl+Shift+S",
  notificationsEnabled: true,
  desktopOnboardingCompleted: false,
  windowBounds: {
    width: 1280,
    height: 820,
    isMaximized: false,
  },
  lastSeenChangelogVersion: "",
};

module.exports = {
  APP_URL,
  APP_ORIGIN,
  PROTOCOL_SCHEME,
  GITHUB_REPO,
  RELEASES_URL,
  LATEST_RELEASE_API,
  UPDATE_CHECK_INTERVAL_MS,
  CHANGELOG_CHECK_INTERVAL_MS,
  DEFAULT_SETTINGS,
};
