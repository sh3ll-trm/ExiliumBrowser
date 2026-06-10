import { contextBridge, ipcRenderer } from "electron";

import type {
  AppSettings,
  BrowserCommand,
  BrowserState,
  BrowserTab,
  ExtensionInfo,
  Note,
  PanelName,
  PasswordStorageStatus,
  PermissionDecision,
  PermissionEntry,
  PermissionKind,
  PermissionPrompt,
  ReaderArticle,
  ViewBounds
} from "./types.js";

const api = {
  browser: {
    getState: (): Promise<BrowserState> => ipcRenderer.invoke("browser:get-state"),
    createTab: (url?: string, options?: { private?: boolean }): Promise<BrowserTab> =>
      ipcRenderer.invoke("browser:create-tab", url, options),
    closeTab: (id: string) => ipcRenderer.invoke("browser:close-tab", id),
    activateTab: (id: string) => ipcRenderer.invoke("browser:activate-tab", id),
    navigate: (id: string, input: string) => ipcRenderer.invoke("browser:navigate", id, input),
    command: (action: BrowserCommand) => ipcRenderer.invoke("browser:command", action),
    setBounds: (bounds: ViewBounds, visible = true) =>
      ipcRenderer.send("browser:set-bounds", bounds, visible),
    find: (text: string, forward?: boolean) => ipcRenderer.invoke("browser:find", text, forward),
    togglePin: (id: string) => ipcRenderer.invoke("browser:toggle-pin", id),
    setGroup: (id: string, groupId?: string) => ipcRenderer.invoke("browser:set-group", id, groupId),
    toggleSplit: (id?: string) => ipcRenderer.invoke("browser:toggle-split", id),
    screenshot: (): Promise<string | null> => ipcRenderer.invoke("browser:screenshot"),
    reader: (): Promise<ReaderArticle | null> => ipcRenderer.invoke("browser:reader"),
    showTabContextMenu: (id: string) =>
      ipcRenderer.invoke("browser:show-tab-context-menu", id),
    onState: (callback: (state: BrowserState) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, state: BrowserState) => callback(state);
      ipcRenderer.on("browser:state", listener);
      return () => ipcRenderer.removeListener("browser:state", listener);
    },
    onFindResult: (callback: (result: unknown) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, result: unknown) => callback(result);
      ipcRenderer.on("browser:find-result", listener);
      return () => ipcRenderer.removeListener("browser:find-result", listener);
    },
    onOpenPanel: (callback: (panel: PanelName) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, panel: PanelName) => callback(panel);
      ipcRenderer.on("browser:open-panel", listener);
      return () => ipcRenderer.removeListener("browser:open-panel", listener);
    },
    onOpenReader: (callback: (article: ReaderArticle) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, article: ReaderArticle) =>
        callback(article);
      ipcRenderer.on("browser:open-reader", listener);
      return () => ipcRenderer.removeListener("browser:open-reader", listener);
    }
  },
  data: {
    listBookmarks: () => ipcRenderer.invoke("data:bookmarks:list"),
    addBookmark: (title: string, url: string, folder?: string) =>
      ipcRenderer.invoke("data:bookmarks:add", title, url, folder),
    removeBookmark: (id: number) => ipcRenderer.invoke("data:bookmarks:remove", id),
    listHistory: () => ipcRenderer.invoke("data:history:list"),
    clearHistory: () => ipcRenderer.invoke("data:history:clear"),
    listDownloads: () => ipcRenderer.invoke("data:downloads:list"),
    listNotes: () => ipcRenderer.invoke("data:notes:list"),
    saveNote: (note: Partial<Note>) => ipcRenderer.invoke("data:notes:save", note),
    deleteNote: (id: number) => ipcRenderer.invoke("data:notes:delete", id),
    listReadingList: () => ipcRenderer.invoke("data:reading:list"),
    addReadingItem: (title: string, url: string) =>
      ipcRenderer.invoke("data:reading:add", title, url),
    toggleReadingItem: (id: number) => ipcRenderer.invoke("data:reading:toggle", id),
    removeReadingItem: (id: number) => ipcRenderer.invoke("data:reading:remove", id),
    listProfiles: () => ipcRenderer.invoke("data:profiles:list"),
    createProfile: (name: string, color: string) =>
      ipcRenderer.invoke("data:profiles:create", name, color),
    switchProfile: (id: string) => ipcRenderer.invoke("data:profiles:switch", id),
    listWorkspaces: () => ipcRenderer.invoke("data:workspaces:list"),
    security: () => ipcRenderer.invoke("data:security"),
    listPermissions: (): Promise<PermissionEntry[]> =>
      ipcRenderer.invoke("data:permissions:list"),
    respondPermission: (id: string, decision: PermissionDecision) =>
      ipcRenderer.invoke("data:permissions:respond", id, decision),
    revokePermission: (origin: string, permission: PermissionKind) =>
      ipcRenderer.invoke("data:permissions:revoke", origin, permission),
    passwordStorageStatus: (): Promise<PasswordStorageStatus> =>
      ipcRenderer.invoke("data:passwords:status"),
    listPasswords: () => ipcRenderer.invoke("data:passwords:list"),
    savePassword: (origin: string, username: string, password: string) =>
      ipcRenderer.invoke("data:passwords:save", origin, username, password),
    deletePassword: (id: number) => ipcRenderer.invoke("data:passwords:delete", id),
    listExtensions: (): Promise<ExtensionInfo[]> => ipcRenderer.invoke("data:extensions:list"),
    setExtensionEnabled: (id: string, enabled: boolean): Promise<ExtensionInfo[]> =>
      ipcRenderer.invoke("data:extensions:set-enabled", id, enabled),
    onDownloadsUpdated: (callback: () => void) => {
      ipcRenderer.on("downloads:updated", callback);
      return () => ipcRenderer.removeListener("downloads:updated", callback);
    },
    onPermissionPrompt: (callback: (prompt: PermissionPrompt) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, prompt: PermissionPrompt) =>
        callback(prompt);
      ipcRenderer.on("permissions:prompt", listener);
      return () => ipcRenderer.removeListener("permissions:prompt", listener);
    },
    onPermissionCancelled: (callback: (id: string) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, id: string) => callback(id);
      ipcRenderer.on("permissions:cancelled", listener);
      return () => ipcRenderer.removeListener("permissions:cancelled", listener);
    }
  },
  settings: {
    get: (): Promise<AppSettings> => ipcRenderer.invoke("settings:get"),
    set: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) =>
      ipcRenderer.invoke("settings:set", key, value)
  },
  window: {
    minimize: () => ipcRenderer.send("window:minimize"),
    maximize: () => ipcRenderer.send("window:maximize"),
    close: () => ipcRenderer.send("window:close")
  }
};

contextBridge.exposeInMainWorld("exilium", api);
export type ExiliumApi = typeof api;
