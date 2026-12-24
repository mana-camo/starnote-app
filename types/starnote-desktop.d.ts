export interface StarNoteDesktopSettings {
  minimizeToTray: boolean;
  launchAtLogin: boolean;
  globalShortcutEnabled: boolean;
  globalShortcut: string;
  notificationsEnabled: boolean;
  desktopOnboardingCompleted: boolean;
  windowBounds: {
    x?: number;
    y?: number;
    width: number;
    height: number;
    isMaximized: boolean;
  };
  lastSeenChangelogVersion: string;
}

export interface StarNoteUpdateResult {
  updateAvailable: boolean;
  currentVersion: string;
  latestVersion?: string;
  url?: string;
  mandatory?: boolean;
  error?: string;
}

export interface StarNoteDesktopAPI {
  readonly isDesktop: true;
  readonly platform: "win32" | "darwin" | "linux" | string;
  getVersion(): Promise<string>;
  getSettings(): Promise<StarNoteDesktopSettings>;
  updateSettings(partial: Partial<StarNoteDesktopSettings>): Promise<StarNoteDesktopSettings>;
  startExternalAuth(returnPath?: string): Promise<{ ok: boolean }>;
  startInAppAuth(returnPath?: string): Promise<{ ok: boolean }>;
  openExternal(url: string): Promise<{ ok: boolean }>;
  showNotification(payload: { title: string; body: string; path?: string }): Promise<{ ok: boolean }>;
  checkForUpdates(): Promise<StarNoteUpdateResult>;
  openReleases(): Promise<{ ok: boolean }>;
  installUpdate(): Promise<{ ok: boolean; mode?: string }>;
  hideToTray(): Promise<{ ok: boolean }>;
  quitApp(): Promise<{ ok: boolean }>;
  onAuthResult(cb: (result: { ok: boolean; returnPath?: string; error?: string }) => void): () => void;
  onUpdateAvailable(cb: (info: { version: string; url: string; mandatory?: boolean }) => void): () => void;
  onSettingsChanged(cb: (settings: StarNoteDesktopSettings) => void): () => void;
  onWindowRestored(cb: (info: { reason: "minimize" | "tray" | "shortcut" | string; timestamp: number; awayMs?: number; shouldPlayIntro?: boolean }) => void): () => void;
}

declare global {
  interface Window {
    starnoteDesktop?: StarNoteDesktopAPI;
  }
}

export {};
