export type ThemeName = "light" | "dark" | "exilium";
export type BrowserCommand =
  | "back"
  | "forward"
  | "reload"
  | "stop"
  | "home"
  | "devtools"
  | "mute"
  | "fullscreen"
  | "zoom-in"
  | "zoom-out"
  | "zoom-reset";
export type PanelName =
  | "bookmarks"
  | "history"
  | "downloads"
  | "notes"
  | "reading"
  | "security"
  | "settings"
  | "profiles"
  | "extensions"
  | "startup"
  | null;

export interface BrowserLoadError {
  code?: number;
  description: string;
  url: string;
}

export interface BrowserTab {
  id: string;
  title: string;
  url: string;
  favicon?: string;
  loading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  private: boolean;
  pinned: boolean;
  muted: boolean;
  groupId?: string;
  loadError?: BrowserLoadError;
}

export interface BrowserState {
  tabs: BrowserTab[];
  activeTabId: string | null;
  splitTabId: string | null;
  profileId: string;
  blockedRequests: number;
}

export interface ViewBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Bookmark {
  id: number;
  title: string;
  url: string;
  folder: string;
  createdAt: string;
}

export interface HistoryEntry {
  id: number;
  title: string;
  url: string;
  visitedAt: string;
}

export interface DownloadEntry {
  id: number;
  filename: string;
  url: string;
  path: string;
  state: string;
  receivedBytes: number;
  totalBytes: number;
  createdAt: string;
}

export interface Note {
  id: number;
  title: string;
  body: string;
  url: string | null;
  updatedAt: string;
}

export interface ReadingEntry {
  id: number;
  title: string;
  url: string;
  read: boolean;
  createdAt: string;
}

export interface Profile {
  id: string;
  name: string;
  color: string;
  createdAt: string;
}

export interface Workspace {
  id: string;
  name: string;
  color: string;
  createdAt: string;
}

export interface ReaderArticle {
  title: string;
  byline: string;
  content: string;
  source: string;
}

export interface SecuritySnapshot {
  blockedRequests: number;
  secureVisits: number;
  insecureVisits: number;
  savedPasswords: number;
  permissions: number;
  httpsOnly: boolean;
  trackerBlocking: boolean;
}

export type PermissionKind =
  | "camera"
  | "microphone"
  | "geolocation"
  | "notifications";
export type PermissionDecision = "allow" | "deny";

export interface PermissionPrompt {
  id: string;
  origin: string;
  permissions: PermissionKind[];
  private: boolean;
}

export interface PermissionEntry {
  origin: string;
  permission: PermissionKind;
  decision: PermissionDecision;
  updatedAt: string;
}

export interface ExtensionInfo {
  id: string;
  name: string;
  version: string;
  path: string;
  enabled: boolean;
  profileEnabled: boolean;
  permissions: string[];
  manifestVersion: number | null;
  loadError?: string;
}

export interface PasswordStorageStatus {
  state: "secure" | "unavailable" | "insecure";
  backend: string;
}

export interface AppSettings {
  theme: ThemeName;
  searchEngine: string;
  homepage: string;
  verticalTabs: boolean;
  restoreSession: boolean;
  httpsOnly: boolean;
  adBlock: boolean;
  trackerBlock: boolean;
  dohEnabled: boolean;
  dohProvider: string;
  onboardingComplete: boolean;
}
