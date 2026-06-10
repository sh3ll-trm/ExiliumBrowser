import { app, BrowserWindow, clipboard, Menu, nativeTheme, session, WebContentsView } from "electron";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import { BrowserDatabase } from "./database.js";
import { TabManager } from "./tab-manager.js";
import { ExtensionService } from "./extensions.js";
import { PermissionService } from "./permissions.js";
import { registerIpc } from "./ipc.js";
import { registerAppProtocol } from "./app-protocol.js";
import { isTrustedShellUrl, SHELL_ORIGIN } from "./shell-security.js";
import { getPrivateSessionContextCount } from "./privacy.js";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
let mainWindow = null;
let database;
let tabs;
let activeProfileId = "default";
let suppressShellContextMenuUntil = 0;
let extensionService;
let permissionService;
let protocolRegistered = false;
if (process.env.EXILIUM_SMOKE_CAPTURE ||
    process.env.EXILIUM_VIEW_SMOKE ||
    process.env.EXILIUM_RENDERER_SMOKE ||
    process.env.EXILIUM_SECURITY_SMOKE) {
    app.setPath("userData", path.join(app.getPath("temp"), `exilium-browser-smoke-${process.pid}`));
}
if (process.env.EXILIUM_SMOKE_REDUCED_MOTION) {
    app.commandLine.appendSwitch("force-prefers-reduced-motion");
}
function readStartupDnsSettings() {
    const fallback = {
        enabled: true,
        provider: "https://cloudflare-dns.com/dns-query"
    };
    const databasePath = path.join(app.getPath("userData"), "exilium.sqlite");
    if (!existsSync(databasePath))
        return fallback;
    try {
        const startupDatabase = new DatabaseSync(databasePath, { readOnly: true });
        const activeProfile = startupDatabase.prepare(`
      SELECT value FROM app_state WHERE key = 'active_profile_id'
    `).get();
        const profileId = activeProfile?.value || "default";
        const rows = startupDatabase.prepare(`
      SELECT key, value FROM settings
      WHERE profile_id = ? AND key IN ('dohEnabled', 'dohProvider')
    `).all(profileId);
        startupDatabase.close();
        const values = Object.fromEntries(rows.map((row) => {
            try {
                return [row.key, JSON.parse(row.value)];
            }
            catch {
                return [row.key, undefined];
            }
        }));
        return {
            enabled: typeof values.dohEnabled === "boolean" ? values.dohEnabled : fallback.enabled,
            provider: typeof values.dohProvider === "string" &&
                values.dohProvider.startsWith("https://")
                ? values.dohProvider
                : fallback.provider
        };
    }
    catch {
        return fallback;
    }
}
app.commandLine.appendSwitch("enable-features", "WebRTCPipeWireCapturer");
const startupDns = readStartupDnsSettings();
if (startupDns.enabled) {
    app.commandLine.appendSwitch("secure-dns-mode", "secure");
    app.commandLine.appendSwitch("secure-dns-servers", startupDns.provider);
}
app.enableSandbox();
function sendSettings() {
    mainWindow?.webContents.send("settings:updated", database.getSettings(activeProfileId));
}
function showShellContextMenu(params) {
    if (!mainWindow)
        return;
    const template = [];
    const addSeparator = () => {
        if (template.length > 0 && template.at(-1)?.type !== "separator") {
            template.push({ type: "separator" });
        }
    };
    const openPanel = (panel) => mainWindow?.webContents.send("browser:open-panel", panel);
    if (params.isEditable) {
        template.push({ label: "Undo", role: "undo", enabled: params.editFlags.canUndo }, { label: "Redo", role: "redo", enabled: params.editFlags.canRedo }, { type: "separator" }, { label: "Cut", role: "cut", enabled: params.editFlags.canCut }, { label: "Copy", role: "copy", enabled: params.editFlags.canCopy }, { label: "Paste", role: "paste", enabled: params.editFlags.canPaste }, { label: "Select All", role: "selectAll" });
    }
    else if (params.selectionText.trim()) {
        const selection = params.selectionText.trim();
        template.push({ label: "Copy", role: "copy" }, {
            label: `Search for "${selection.slice(0, 42)}${selection.length > 42 ? "…" : ""}"`,
            click: () => tabs.create(selection)
        });
    }
    if (params.linkURL) {
        addSeparator();
        template.push({
            label: "Open Link in New Tab",
            click: () => tabs.create(params.linkURL)
        }, {
            label: "Open Link in Split View",
            click: () => {
                const tab = tabs.create(params.linkURL, { activate: false });
                tabs.toggleSplit(tab.id);
            }
        }, {
            label: "Copy Link Address",
            click: () => clipboard.writeText(params.linkURL)
        });
    }
    addSeparator();
    const active = tabs.getActiveTab();
    const hasWebPage = Boolean(active && !active.url.startsWith("exilium://"));
    template.push({ label: "New Tab", click: () => tabs.create() }, {
        label: "New Private Tab",
        click: () => tabs.create("exilium://private", { private: true })
    }, { type: "separator" }, {
        label: "Back",
        enabled: Boolean(active?.canGoBack),
        click: () => tabs.command("back")
    }, {
        label: "Forward",
        enabled: Boolean(active?.canGoForward),
        click: () => tabs.command("forward")
    }, {
        label: "Reload",
        enabled: hasWebPage,
        click: () => tabs.command("reload")
    }, { type: "separator" }, {
        label: "Local Tools",
        submenu: [
            { label: "Bookmarks", click: () => openPanel("bookmarks") },
            { label: "History", click: () => openPanel("history") },
            { label: "Downloads", click: () => openPanel("downloads") },
            { type: "separator" },
            { label: "Notes", click: () => openPanel("notes") },
            { label: "Reading List", click: () => openPanel("reading") },
            { label: "Privacy Center", click: () => openPanel("security") }
        ]
    }, { label: "Profiles", click: () => openPanel("profiles") }, { label: "Settings", click: () => openPanel("settings") });
    Menu.buildFromTemplate(template).popup({ window: mainWindow });
}
async function runViewLifecycleSmoke(outputPath) {
    const viewport = { x: 56, y: 136, width: 1200, height: 700 };
    tabs.setBounds(viewport, true);
    assert.deepEqual(tabs.getViewDebugState().attachedTabIds, []);
    const first = tabs.create("https://first-view.invalid");
    assert.deepEqual(tabs.getViewDebugState().attachedTabIds, [first.id]);
    tabs.create("exilium://newtab");
    assert.deepEqual(tabs.getViewDebugState().attachedTabIds, []);
    const second = tabs.create("https://second-view.invalid");
    assert.deepEqual(tabs.getViewDebugState().attachedTabIds, [second.id]);
    tabs.activate(first.id);
    assert.deepEqual(tabs.getViewDebugState().attachedTabIds, [first.id]);
    tabs.setBounds(viewport, false);
    assert.deepEqual(tabs.getViewDebugState().attachedTabIds, []);
    const privateTab = tabs.create("exilium://private", { private: true });
    tabs.navigate(privateTab.id, "exilium://newtab");
    tabs.navigate(privateTab.id, "https://private-view.invalid");
    const privateState = tabs.getState().tabs.find((tab) => tab.id === privateTab.id);
    assert.equal(privateState?.private, true);
    await writeFile(outputPath, JSON.stringify({
        ok: true,
        state: tabs.getViewDebugState()
    }, null, 2));
}
const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
async function runRendererMotionSmoke(outputPath) {
    if (!mainWindow)
        throw new Error("Renderer window is unavailable.");
    const reduced = Boolean(process.env.EXILIUM_SMOKE_REDUCED_MOTION);
    const tabSelector = process.env.EXILIUM_SMOKE_VERTICAL_TABS
        ? ".vertical-tabs__new"
        : ".new-tab-button";
    const closeSelector = process.env.EXILIUM_SMOKE_VERTICAL_TABS
        ? ".vertical-tabs__list > div.active .vertical-tabs__close"
        : ".tab--active .tab__close";
    await wait(350);
    const initialCount = tabs.getState().tabs.length;
    await mainWindow.webContents.executeJavaScript(`document.querySelector(${JSON.stringify(tabSelector)})?.click()`);
    await wait(30);
    assert.equal(tabs.getState().tabs.length, initialCount + 1);
    const entering = await mainWindow.webContents.executeJavaScript(`Boolean(document.querySelector(".tab--entering"))`);
    assert.equal(entering, !reduced);
    await mainWindow.webContents.executeJavaScript(`
    document.querySelector(${JSON.stringify(closeSelector)})?.click();
    document.querySelector(${JSON.stringify(closeSelector)})?.click();
  `);
    await wait(30);
    assert.equal(tabs.getState().tabs.length, reduced ? initialCount : initialCount + 1);
    if (!reduced) {
        const closing = await mainWindow.webContents.executeJavaScript(`Boolean(document.querySelector(".tab--closing"))`);
        assert.equal(closing, true);
        await wait(150);
        assert.equal(tabs.getState().tabs.length, initialCount);
    }
    await mainWindow.webContents.executeJavaScript(`
    window.dispatchEvent(new KeyboardEvent("keydown", {
      key: "t",
      ctrlKey: true,
      bubbles: true
    }))
  `);
    await wait(reduced ? 20 : 40);
    assert.equal(tabs.getState().tabs.length, initialCount + 1);
    const pinnedId = tabs.getState().activeTabId;
    assert.ok(pinnedId);
    tabs.togglePin(pinnedId);
    await mainWindow.webContents.executeJavaScript(`
    window.dispatchEvent(new KeyboardEvent("keydown", {
      key: "w",
      ctrlKey: true,
      bubbles: true
    }))
  `);
    await wait(reduced ? 30 : 180);
    assert.equal(tabs.getState().tabs.length, initialCount);
    tabs.toggleSplit();
    await wait(40);
    assert.ok(tabs.getState().splitTabId);
    assert.equal(tabs.getState().tabs.length, initialCount + 1);
    const splitCloseSelector = process.env.EXILIUM_SMOKE_VERTICAL_TABS
        ? ".vertical-tabs__list > div:not(.active) .vertical-tabs__close"
        : ".tab:not(.tab--active) .tab__close";
    await mainWindow.webContents.executeJavaScript(`document.querySelector(${JSON.stringify(splitCloseSelector)})?.click()`);
    await wait(reduced ? 30 : 180);
    assert.equal(tabs.getState().splitTabId, null);
    assert.equal(tabs.getState().tabs.length, initialCount);
    const tabContextSelector = process.env.EXILIUM_SMOKE_VERTICAL_TABS
        ? ".vertical-tabs__list > div.active"
        : ".tab--active";
    await mainWindow.webContents.executeJavaScript(`
    document.querySelector(${JSON.stringify(tabContextSelector)})?.dispatchEvent(
      new MouseEvent("mousedown", { button: 2, bubbles: true })
    )
  `);
    await wait(40);
    mainWindow.webContents.sendInputEvent({ type: "keyDown", keyCode: "Escape" });
    mainWindow.webContents.sendInputEvent({ type: "keyUp", keyCode: "Escape" });
    for (const [label, heading] of [
        ["Notes", "Notes"],
        ["Reading list", "Reading list"],
        ["History", "History"]
    ]) {
        await mainWindow.webContents.executeJavaScript(`
      [...document.querySelectorAll(".collection-stack button")]
        .find((button) => button.textContent?.includes(${JSON.stringify(label)}))
        ?.click()
    `);
        await wait(reduced ? 20 : 180);
        const panelHeading = await mainWindow.webContents.executeJavaScript(`document.querySelector(".panel-header h1")?.textContent`);
        assert.equal(panelHeading, heading);
        await mainWindow.webContents.executeJavaScript(`document.querySelector(".panel-close")?.click()`);
        await wait(reduced ? 20 : 180);
    }
    await writeFile(outputPath, JSON.stringify({
        ok: true,
        reducedMotion: reduced,
        verticalTabs: Boolean(process.env.EXILIUM_SMOKE_VERTICAL_TABS),
        duplicateCloseIgnored: true,
        keyboardOpenClose: true,
        pinnedKeyboardClose: true,
        splitTabClose: true,
        tabContextMenu: true,
        homeTools: true
    }, null, 2));
}
async function runSecuritySmoke(outputPath) {
    if (!mainWindow)
        throw new Error("Renderer window is unavailable.");
    assert.equal(isTrustedShellUrl(mainWindow.webContents.getURL()), true);
    const popupDenied = await mainWindow.webContents.executeJavaScript(`window.open("https://example.com") === null`);
    assert.equal(popupDenied, true);
    await mainWindow.webContents.executeJavaScript(`location.href = "https://example.com"; true`).catch(() => undefined);
    await wait(100);
    assert.equal(isTrustedShellUrl(mainWindow.webContents.getURL()), true);
    const remote = new WebContentsView({
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
            webSecurity: true,
            webviewTag: false
        }
    });
    await remote.webContents.loadURL("data:text/html;charset=utf-8,<main>remote security fixture</main>");
    const exposure = await remote.webContents.executeJavaScript(`({
    bridge: typeof window.exilium,
    require: typeof window.require,
    process: typeof window.process
  })`);
    assert.deepEqual(exposure, {
        bridge: "undefined",
        require: "undefined",
        process: "undefined"
    });
    remote.webContents.close();
    const loadErrorTab = tabs.create("http://127.0.0.1:9");
    await wait(250);
    const failedState = tabs.getState().tabs.find((tab) => tab.id === loadErrorTab.id);
    assert.ok(failedState?.loadError);
    tabs.navigate(loadErrorTab.id, "exilium://newtab");
    const recoveredState = tabs.getState().tabs.find((tab) => tab.id === loadErrorTab.id);
    assert.equal(recoveredState?.loadError, undefined);
    tabs.close(loadErrorTab.id);
    const extensionId = "security-smoke";
    const extensionPath = path.join(app.getPath("userData"), "extensions", extensionId);
    await mkdir(extensionPath, { recursive: true });
    await writeFile(path.join(extensionPath, "manifest.json"), JSON.stringify({
        manifest_version: 3,
        name: "Security Smoke",
        version: "1.0.0"
    }));
    const beforeEnable = await extensionService.list(activeProfileId);
    assert.equal(beforeEnable.find((extension) => extension.id === extensionId)?.profileEnabled, false);
    const enabled = await extensionService.setEnabled(session.fromPartition(`persist:exilium-${activeProfileId}`), activeProfileId, extensionId, true);
    assert.equal(enabled.find((extension) => extension.id === extensionId)?.enabled, true);
    const isolatedProfile = database.createProfile("Extension isolation", "#a78bfa");
    const isolated = await extensionService.list(isolatedProfile.id);
    assert.equal(isolated.find((extension) => extension.id === extensionId)?.profileEnabled, false);
    await extensionService.setEnabled(session.fromPartition(`persist:exilium-${activeProfileId}`), activeProfileId, extensionId, false);
    const flushTab = tabs.create("exilium://newtab", { activate: false });
    tabs.setGroup(flushTab.id, "flush-test");
    tabs.switchProfile(isolatedProfile.id);
    assert.equal(database.restoreSession(activeProfileId).some((tab) => tab.groupId === "flush-test"), true);
    tabs.switchProfile(activeProfileId);
    const privateTab = tabs.create("exilium://private", { private: true });
    tabs.navigate(privateTab.id, "http://127.0.0.1:9");
    assert.equal(getPrivateSessionContextCount(), 1);
    tabs.close(privateTab.id);
    await wait(50);
    assert.equal(getPrivateSessionContextCount(), 0);
    await writeFile(outputPath, JSON.stringify({
        ok: true,
        shellUrl: mainWindow.webContents.getURL(),
        popupDenied,
        remoteBridgeBlocked: true,
        privateSessionReleased: true,
        extensionOptInIsolated: true,
        loadErrorRecovered: true,
        profileSwitchFlushedSession: true
    }, null, 2));
}
async function createWindow() {
    database = new BrowserDatabase();
    extensionService = new ExtensionService(database);
    activeProfileId = database.getActiveProfileId();
    if (process.env.EXILIUM_SMOKE_SKIP_ONBOARDING) {
        database.setSetting(activeProfileId, "onboardingComplete", true);
    }
    if (process.env.EXILIUM_SMOKE_VERTICAL_TABS) {
        database.setSetting(activeProfileId, "verticalTabs", true);
    }
    const smokeTheme = process.env.EXILIUM_SMOKE_THEME;
    if (smokeTheme && ["light", "dark", "exilium"].includes(smokeTheme)) {
        database.setSetting(activeProfileId, "theme", smokeTheme);
    }
    const settings = database.getSettings(activeProfileId);
    nativeTheme.themeSource = settings.theme === "exilium" ? "dark" : settings.theme;
    mainWindow = new BrowserWindow({
        width: 1480,
        height: 940,
        minWidth: 980,
        minHeight: 680,
        frame: false,
        titleBarStyle: "hidden",
        backgroundColor: "#171815",
        show: false,
        webPreferences: {
            preload: path.join(__dirname, "preload.cjs"),
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
            webSecurity: true,
            webviewTag: false
        }
    });
    permissionService = new PermissionService(mainWindow, database);
    tabs = new TabManager(mainWindow, database, permissionService, activeProfileId);
    registerIpc({
        getWindow: () => mainWindow,
        getDatabase: () => database,
        getTabs: () => tabs,
        getProfileId: () => activeProfileId,
        setProfileId: (profileId) => {
            activeProfileId = profileId;
        },
        getExtensionService: () => extensionService,
        getPermissionService: () => permissionService,
        developmentUrl: process.env.VITE_DEV_SERVER_URL,
        sendSettings,
        suppressShellContextMenu: () => {
            suppressShellContextMenuUntil = Date.now() + 250;
        }
    });
    mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    mainWindow.webContents.on("will-attach-webview", (event) => event.preventDefault());
    mainWindow.webContents.on("will-frame-navigate", (event) => {
        if (!isTrustedShellUrl(event.url, process.env.VITE_DEV_SERVER_URL)) {
            event.preventDefault();
        }
    });
    mainWindow.webContents.on("will-navigate", (event) => {
        if (!isTrustedShellUrl(event.url, process.env.VITE_DEV_SERVER_URL)) {
            event.preventDefault();
        }
    });
    mainWindow.webContents.on("context-menu", (_event, params) => {
        if (Date.now() < suppressShellContextMenuUntil)
            return;
        showShellContextMenu(params);
    });
    const initializeWindow = () => {
        mainWindow?.show();
        tabs.initialize();
        const securitySmokePath = process.env.EXILIUM_SECURITY_SMOKE;
        if (securitySmokePath) {
            void runSecuritySmoke(securitySmokePath)
                .then(() => app.quit())
                .catch(async (error) => {
                await writeFile(securitySmokePath, JSON.stringify({
                    ok: false,
                    error: error instanceof Error ? error.stack : String(error)
                }, null, 2));
                app.exit(1);
            });
            return;
        }
        const rendererSmokePath = process.env.EXILIUM_RENDERER_SMOKE;
        if (rendererSmokePath) {
            void runRendererMotionSmoke(rendererSmokePath)
                .then(() => app.quit())
                .catch(async (error) => {
                await writeFile(rendererSmokePath, JSON.stringify({
                    ok: false,
                    error: error instanceof Error ? error.stack : String(error)
                }, null, 2));
                app.exit(1);
            });
            return;
        }
        const viewSmokePath = process.env.EXILIUM_VIEW_SMOKE;
        if (viewSmokePath) {
            void runViewLifecycleSmoke(viewSmokePath)
                .then(() => app.quit())
                .catch(async (error) => {
                await writeFile(viewSmokePath, JSON.stringify({
                    ok: false,
                    error: error instanceof Error ? error.stack : String(error)
                }, null, 2));
                app.exit(1);
            });
            return;
        }
        const capturePath = process.env.EXILIUM_SMOKE_CAPTURE;
        if (capturePath) {
            const smokeView = process.env.EXILIUM_SMOKE_VIEW;
            if (smokeView === "settings") {
                setTimeout(() => {
                    void mainWindow?.webContents.executeJavaScript(`
            [...document.querySelectorAll(".rail-button")]
              .find((button) => button.getAttribute("title") === "Settings")
              ?.click()
          `);
                }, 450);
            }
            else if (smokeView === "menu") {
                setTimeout(() => {
                    void mainWindow?.webContents.executeJavaScript(`document.querySelector(".menu-anchor > button")?.click()`);
                }, 450);
            }
            else if (smokeView === "command") {
                setTimeout(() => {
                    void mainWindow?.webContents.executeJavaScript(`document.querySelector('button[title="Quick commands"]')?.click()`);
                }, 450);
            }
            else if (smokeView === "tab-search") {
                setTimeout(() => {
                    void mainWindow?.webContents.executeJavaScript(`document.querySelector('button[title="Search tabs"]')?.click()`);
                }, 450);
            }
            else if (smokeView === "reader" && process.env.EXILIUM_SMOKE_READER_URL) {
                const activeId = tabs.getState().activeTabId;
                if (activeId)
                    tabs.navigate(activeId, process.env.EXILIUM_SMOKE_READER_URL);
                setTimeout(() => {
                    void mainWindow?.webContents.executeJavaScript(`
            document.querySelector(".menu-anchor > button")?.click();
            setTimeout(() => {
              [...document.querySelectorAll(".browser-menu > button")]
                .find((button) => button.textContent?.includes("Reader mode"))
                ?.click();
            }, 180);
          `);
                }, 900);
            }
            setTimeout(async () => {
                if (!mainWindow)
                    return;
                const image = await mainWindow.webContents.capturePage();
                await writeFile(capturePath, image.toPNG());
                app.quit();
            }, smokeView === "reader" ? 2500 : 1800);
        }
    };
    if (process.env.VITE_DEV_SERVER_URL) {
        await mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
    }
    else {
        if (!protocolRegistered) {
            registerAppProtocol(path.join(__dirname, "../dist"));
            protocolRegistered = true;
        }
        await mainWindow.loadURL(`${SHELL_ORIGIN}/`);
    }
    initializeWindow();
    mainWindow.on("close", () => tabs.flushSession());
    mainWindow.on("closed", () => {
        mainWindow = null;
    });
    const profileSession = session.fromPartition(`persist:exilium-${activeProfileId}`);
    void extensionService.loadEnabled(profileSession, activeProfileId);
}
app.whenReady().then(async () => {
    await createWindow();
    app.on("activate", () => {
        if (BrowserWindow.getAllWindows().length === 0)
            void createWindow();
    });
});
app.on("window-all-closed", () => {
    if (process.platform !== "darwin")
        app.quit();
});
