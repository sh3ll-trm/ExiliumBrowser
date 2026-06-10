"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
const api = {
    browser: {
        getState: () => electron_1.ipcRenderer.invoke("browser:get-state"),
        createTab: (url, options) => electron_1.ipcRenderer.invoke("browser:create-tab", url, options),
        closeTab: (id) => electron_1.ipcRenderer.invoke("browser:close-tab", id),
        activateTab: (id) => electron_1.ipcRenderer.invoke("browser:activate-tab", id),
        navigate: (id, input) => electron_1.ipcRenderer.invoke("browser:navigate", id, input),
        command: (action) => electron_1.ipcRenderer.invoke("browser:command", action),
        setBounds: (bounds, visible = true) => electron_1.ipcRenderer.send("browser:set-bounds", bounds, visible),
        find: (text, forward) => electron_1.ipcRenderer.invoke("browser:find", text, forward),
        togglePin: (id) => electron_1.ipcRenderer.invoke("browser:toggle-pin", id),
        setGroup: (id, groupId) => electron_1.ipcRenderer.invoke("browser:set-group", id, groupId),
        toggleSplit: (id) => electron_1.ipcRenderer.invoke("browser:toggle-split", id),
        screenshot: () => electron_1.ipcRenderer.invoke("browser:screenshot"),
        reader: () => electron_1.ipcRenderer.invoke("browser:reader"),
        showTabContextMenu: (id) => electron_1.ipcRenderer.invoke("browser:show-tab-context-menu", id),
        onState: (callback) => {
            const listener = (_event, state) => callback(state);
            electron_1.ipcRenderer.on("browser:state", listener);
            return () => electron_1.ipcRenderer.removeListener("browser:state", listener);
        },
        onFindResult: (callback) => {
            const listener = (_event, result) => callback(result);
            electron_1.ipcRenderer.on("browser:find-result", listener);
            return () => electron_1.ipcRenderer.removeListener("browser:find-result", listener);
        },
        onOpenPanel: (callback) => {
            const listener = (_event, panel) => callback(panel);
            electron_1.ipcRenderer.on("browser:open-panel", listener);
            return () => electron_1.ipcRenderer.removeListener("browser:open-panel", listener);
        },
        onOpenReader: (callback) => {
            const listener = (_event, article) => callback(article);
            electron_1.ipcRenderer.on("browser:open-reader", listener);
            return () => electron_1.ipcRenderer.removeListener("browser:open-reader", listener);
        }
    },
    data: {
        listBookmarks: () => electron_1.ipcRenderer.invoke("data:bookmarks:list"),
        addBookmark: (title, url, folder) => electron_1.ipcRenderer.invoke("data:bookmarks:add", title, url, folder),
        removeBookmark: (id) => electron_1.ipcRenderer.invoke("data:bookmarks:remove", id),
        listHistory: () => electron_1.ipcRenderer.invoke("data:history:list"),
        clearHistory: () => electron_1.ipcRenderer.invoke("data:history:clear"),
        listDownloads: () => electron_1.ipcRenderer.invoke("data:downloads:list"),
        listNotes: () => electron_1.ipcRenderer.invoke("data:notes:list"),
        saveNote: (note) => electron_1.ipcRenderer.invoke("data:notes:save", note),
        deleteNote: (id) => electron_1.ipcRenderer.invoke("data:notes:delete", id),
        listReadingList: () => electron_1.ipcRenderer.invoke("data:reading:list"),
        addReadingItem: (title, url) => electron_1.ipcRenderer.invoke("data:reading:add", title, url),
        toggleReadingItem: (id) => electron_1.ipcRenderer.invoke("data:reading:toggle", id),
        removeReadingItem: (id) => electron_1.ipcRenderer.invoke("data:reading:remove", id),
        listProfiles: () => electron_1.ipcRenderer.invoke("data:profiles:list"),
        createProfile: (name, color) => electron_1.ipcRenderer.invoke("data:profiles:create", name, color),
        switchProfile: (id) => electron_1.ipcRenderer.invoke("data:profiles:switch", id),
        listWorkspaces: () => electron_1.ipcRenderer.invoke("data:workspaces:list"),
        security: () => electron_1.ipcRenderer.invoke("data:security"),
        listPermissions: () => electron_1.ipcRenderer.invoke("data:permissions:list"),
        respondPermission: (id, decision) => electron_1.ipcRenderer.invoke("data:permissions:respond", id, decision),
        revokePermission: (origin, permission) => electron_1.ipcRenderer.invoke("data:permissions:revoke", origin, permission),
        passwordStorageStatus: () => electron_1.ipcRenderer.invoke("data:passwords:status"),
        listPasswords: () => electron_1.ipcRenderer.invoke("data:passwords:list"),
        savePassword: (origin, username, password) => electron_1.ipcRenderer.invoke("data:passwords:save", origin, username, password),
        deletePassword: (id) => electron_1.ipcRenderer.invoke("data:passwords:delete", id),
        listExtensions: () => electron_1.ipcRenderer.invoke("data:extensions:list"),
        setExtensionEnabled: (id, enabled) => electron_1.ipcRenderer.invoke("data:extensions:set-enabled", id, enabled),
        onDownloadsUpdated: (callback) => {
            electron_1.ipcRenderer.on("downloads:updated", callback);
            return () => electron_1.ipcRenderer.removeListener("downloads:updated", callback);
        },
        onPermissionPrompt: (callback) => {
            const listener = (_event, prompt) => callback(prompt);
            electron_1.ipcRenderer.on("permissions:prompt", listener);
            return () => electron_1.ipcRenderer.removeListener("permissions:prompt", listener);
        },
        onPermissionCancelled: (callback) => {
            const listener = (_event, id) => callback(id);
            electron_1.ipcRenderer.on("permissions:cancelled", listener);
            return () => electron_1.ipcRenderer.removeListener("permissions:cancelled", listener);
        }
    },
    settings: {
        get: () => electron_1.ipcRenderer.invoke("settings:get"),
        set: (key, value) => electron_1.ipcRenderer.invoke("settings:set", key, value)
    },
    window: {
        minimize: () => electron_1.ipcRenderer.send("window:minimize"),
        maximize: () => electron_1.ipcRenderer.send("window:maximize"),
        close: () => electron_1.ipcRenderer.send("window:close")
    }
};
electron_1.contextBridge.exposeInMainWorld("exilium", api);
