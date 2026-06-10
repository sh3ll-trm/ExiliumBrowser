import {
  ipcMain,
  nativeTheme,
  safeStorage,
  session,
  type BrowserWindow,
  type IpcMainEvent,
  type IpcMainInvokeEvent
} from "electron";
import type { BrowserDatabase } from "./database.js";
import type { ExtensionService } from "./extensions.js";
import { isTrustedShellUrl } from "./shell-security.js";
import type { PermissionService } from "./permissions.js";
import type { TabManager } from "./tab-manager.js";
import type { AppSettings, PasswordStorageStatus } from "./types.js";
import { classifyPasswordStorage } from "./credential-storage.js";
import {
  optionalString,
  requireBoolean,
  requireBrowserCommand,
  requireColor,
  requireGroupId,
  requireId,
  requireInteger,
  requireNavigationInput,
  requireNote,
  requireOrigin,
  requirePermissionDecision,
  requirePermissionKind,
  requireSetting,
  requireStoredUrl,
  requireString,
  requireViewBounds
} from "./validation.js";

interface IpcContext {
  getWindow(): BrowserWindow | null;
  getDatabase(): BrowserDatabase;
  getTabs(): TabManager;
  getProfileId(): string;
  setProfileId(profileId: string): void;
  getExtensionService(): ExtensionService;
  getPermissionService(): PermissionService;
  developmentUrl?: string;
  sendSettings(): void;
  suppressShellContextMenu(): void;
}

let context: IpcContext | null = null;
let registered = false;

function current(): IpcContext {
  if (!context) throw new Error("IPC is unavailable.");
  return context;
}

export function isTrustedIpcSender(
  event: IpcMainEvent | IpcMainInvokeEvent,
  window: BrowserWindow,
  developmentUrl?: string
): boolean {
  return event.sender === window.webContents &&
    event.senderFrame === window.webContents.mainFrame &&
    isTrustedShellUrl(event.senderFrame.url, developmentUrl);
}

function assertTrusted(event: IpcMainEvent | IpcMainInvokeEvent): void {
  const value = current();
  const window = value.getWindow();
  if (!window || window.isDestroyed() || !isTrustedIpcSender(event, window, value.developmentUrl)) {
    throw new Error("Untrusted IPC sender.");
  }
}

function handle(
  channel: string,
  listener: (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown
): void {
  ipcMain.handle(channel, (event, ...args) => {
    assertTrusted(event);
    return listener(event, ...args);
  });
}

function on(channel: string, listener: (event: IpcMainEvent, ...args: unknown[]) => void): void {
  ipcMain.on(channel, (event, ...args) => {
    const value = current();
    const window = value.getWindow();
    if (!window || window.isDestroyed() ||
      !isTrustedIpcSender(event, window, value.developmentUrl)) return;
    listener(event, ...args);
  });
}

function passwordStorageStatus(): PasswordStorageStatus {
  const backend = safeStorage.getSelectedStorageBackend();
  return classifyPasswordStorage(safeStorage.isEncryptionAvailable(), backend);
}

export function registerIpc(nextContext: IpcContext): void {
  context = nextContext;
  if (registered) return;
  registered = true;

  handle("browser:get-state", () => current().getTabs().getState());
  handle("browser:create-tab", (_event, urlValue, optionsValue) => {
    const url = urlValue === undefined
      ? undefined
      : requireNavigationInput(urlValue);
    let options: { private?: boolean } | undefined;
    if (optionsValue !== undefined) {
      if (!optionsValue || typeof optionsValue !== "object" || Array.isArray(optionsValue)) {
        throw new Error("Tab options are invalid.");
      }
      const privateValue = (optionsValue as Record<string, unknown>).private;
      options = privateValue === undefined
        ? {}
        : { private: requireBoolean(privateValue, "Private tab") };
    }
    return current().getTabs().create(url, options);
  });
  handle("browser:close-tab", (_event, id) => current().getTabs().close(requireId(id)));
  handle("browser:activate-tab", (_event, id) => current().getTabs().activate(requireId(id)));
  handle("browser:navigate", (_event, id, input) =>
    current().getTabs().navigate(requireId(id), requireNavigationInput(input))
  );
  handle("browser:command", (_event, action) =>
    current().getTabs().command(requireBrowserCommand(action))
  );
  on("browser:set-bounds", (_event, bounds, visible) =>
    current().getTabs().setBounds(
      requireViewBounds(bounds),
      visible === undefined ? true : requireBoolean(visible, "View visibility")
    )
  );
  handle("browser:find", (_event, text, forward) =>
    current().getTabs().find(
      requireString(text, "Find text", 500, true),
      forward === undefined ? true : requireBoolean(forward, "Find direction")
    )
  );
  handle("browser:toggle-pin", (_event, id) =>
    current().getTabs().togglePin(requireId(id))
  );
  handle("browser:set-group", (_event, id, groupId) =>
    current().getTabs().setGroup(requireId(id), requireGroupId(groupId))
  );
  handle("browser:toggle-split", (_event, id) =>
    current().getTabs().toggleSplit(id === undefined ? undefined : requireId(id))
  );
  handle("browser:screenshot", () => current().getTabs().screenshot());
  handle("browser:reader", () => current().getTabs().readerArticle());
  handle("browser:show-tab-context-menu", (_event, id) => {
    current().suppressShellContextMenu();
    current().getTabs().showTabContextMenu(requireId(id));
  });

  handle("data:bookmarks:list", () =>
    current().getDatabase().listBookmarks(current().getProfileId())
  );
  handle("data:bookmarks:add", (_event, title, url, folder) =>
    current().getDatabase().addBookmark(
      current().getProfileId(),
      requireString(title, "Bookmark title", 500),
      requireStoredUrl(url),
      optionalString(folder, "Bookmark folder", 100)
    )
  );
  handle("data:bookmarks:remove", (_event, id) =>
    current().getDatabase().removeBookmark(current().getProfileId(), requireInteger(id, "Bookmark ID"))
  );
  handle("data:history:list", () =>
    current().getDatabase().listHistory(current().getProfileId())
  );
  handle("data:history:clear", () =>
    current().getDatabase().clearHistory(current().getProfileId())
  );
  handle("data:downloads:list", () =>
    current().getDatabase().listDownloads(current().getProfileId())
  );
  handle("data:notes:list", () =>
    current().getDatabase().listNotes(current().getProfileId())
  );
  handle("data:notes:save", (_event, note) =>
    current().getDatabase().saveNote(current().getProfileId(), requireNote(note))
  );
  handle("data:notes:delete", (_event, id) =>
    current().getDatabase().deleteNote(current().getProfileId(), requireInteger(id, "Note ID"))
  );
  handle("data:reading:list", () =>
    current().getDatabase().listReadingList(current().getProfileId())
  );
  handle("data:reading:add", (_event, title, url) =>
    current().getDatabase().addReadingItem(
      current().getProfileId(),
      requireString(title, "Reading list title", 500),
      requireStoredUrl(url)
    )
  );
  handle("data:reading:toggle", (_event, id) =>
    current().getDatabase().toggleReadingItem(
      current().getProfileId(),
      requireInteger(id, "Reading list ID")
    )
  );
  handle("data:reading:remove", (_event, id) =>
    current().getDatabase().removeReadingItem(
      current().getProfileId(),
      requireInteger(id, "Reading list ID")
    )
  );
  handle("data:profiles:list", () => current().getDatabase().listProfiles());
  handle("data:profiles:create", (_event, name, color) =>
    current().getDatabase().createProfile(
      requireString(name, "Profile name", 80),
      requireColor(color)
    )
  );
  handle("data:profiles:switch", async (_event, profileIdValue) => {
    const value = current();
    const profileId = requireId(profileIdValue, "Profile ID");
    if (!value.getDatabase().hasProfile(profileId)) throw new Error("Profile not found.");
    value.getTabs().flushSession();
    value.setProfileId(profileId);
    value.getDatabase().setActiveProfileId(profileId);
    value.getTabs().switchProfile(profileId);
    await value.getExtensionService().loadEnabled(
      session.fromPartition(`persist:exilium-${profileId}`),
      profileId
    );
    return value.getDatabase().getSettings(profileId);
  });
  handle("data:workspaces:list", () =>
    current().getDatabase().listWorkspaces(current().getProfileId())
  );
  handle("data:security", () =>
    current().getDatabase().securitySnapshot(
      current().getProfileId(),
      current().getTabs().getState().blockedRequests
    )
  );
  handle("data:permissions:list", () =>
    current().getDatabase().listPermissions(current().getProfileId())
  );
  handle("data:permissions:respond", (_event, id, decision) =>
    current().getPermissionService().respond(
      requireId(id, "Permission request ID"),
      requirePermissionDecision(decision)
    )
  );
  handle("data:permissions:revoke", (_event, origin, permission) =>
    current().getDatabase().revokePermission(
      current().getProfileId(),
      requireOrigin(origin),
      requirePermissionKind(permission)
    )
  );
  handle("data:passwords:status", () => passwordStorageStatus());
  handle("data:passwords:list", () =>
    current().getDatabase().listPasswords(current().getProfileId())
  );
  handle("data:passwords:save", (_event, originValue, usernameValue, passwordValue) => {
    const status = passwordStorageStatus();
    if (status.state !== "secure") {
      throw new Error(
        status.state === "insecure"
          ? "Credential saving is disabled because Linux is using the basic_text backend."
          : "The operating system encryption service is unavailable."
      );
    }
    const originInput = requireString(originValue, "Website", 4096);
    const origin = requireOrigin(
      originInput.includes("://") ? originInput : `https://${originInput}`
    );
    const username = requireString(usernameValue, "Username", 320, true);
    const password = requireString(passwordValue, "Password", 4096);
    const encrypted = safeStorage.encryptString(password).toString("base64");
    current().getDatabase().savePassword(
      current().getProfileId(),
      origin,
      username,
      encrypted
    );
  });
  handle("data:passwords:delete", (_event, id) =>
    current().getDatabase().deletePassword(
      current().getProfileId(),
      requireInteger(id, "Password ID")
    )
  );
  handle("data:extensions:list", () =>
    current().getExtensionService().list(current().getProfileId())
  );
  handle("data:extensions:set-enabled", (_event, id, enabled) =>
    current().getExtensionService().setEnabled(
      session.fromPartition(`persist:exilium-${current().getProfileId()}`),
      current().getProfileId(),
      requireString(id, "Extension ID", 128),
      requireBoolean(enabled, "Extension state")
    )
  );

  handle("settings:get", () =>
    current().getDatabase().getSettings(current().getProfileId())
  );
  handle("settings:set", (_event, keyValue, settingValue) => {
    const value = current();
    const setting = requireSetting<keyof AppSettings>(keyValue, settingValue);
    const settings = value.getDatabase().setSetting(
      value.getProfileId(),
      setting.key,
      setting.value
    );
    nativeTheme.themeSource = settings.theme === "exilium" ? "dark" : settings.theme;
    if (setting.key === "adBlock" || setting.key === "trackerBlock") {
      value.getTabs().updateContentBlocking();
    }
    value.sendSettings();
    return settings;
  });

  on("window:minimize", () => current().getWindow()?.minimize());
  on("window:maximize", () => {
    const window = current().getWindow();
    if (window?.isMaximized()) window.unmaximize();
    else window?.maximize();
  });
  on("window:close", () => current().getWindow()?.close());
}
