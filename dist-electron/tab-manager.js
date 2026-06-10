import { app, clipboard, WebContentsView, dialog, Menu } from "electron";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { isSafeDataFavicon, readResponseBodyLimited } from "./favicon.js";
import { isYouTubePage, youtubePlayerShieldScript } from "./content-blocker.js";
import { upgradeToHttps } from "./navigation.js";
import { configureSession, releasePrivateSession } from "./privacy.js";
const SEARCH_ENGINES = {
    duckduckgo: "https://duckduckgo.com/?q=",
    google: "https://www.google.com/search?q=",
    brave: "https://search.brave.com/search?q=",
    bing: "https://www.bing.com/search?q=",
    startpage: "https://www.startpage.com/do/search?q="
};
export class TabManager {
    window;
    database;
    permissions;
    profileId;
    tabs = new Map();
    attachedViews = new Set();
    activeTabId = null;
    splitTabId = null;
    bounds = { x: 0, y: 138, width: 1280, height: 700 };
    contentVisible = false;
    blockedRequests = 0;
    blockedStateTimer = null;
    stateTimer = null;
    sessionTimer = null;
    constructor(window, database, permissions, profileId = "default") {
        this.window = window;
        this.database = database;
        this.permissions = permissions;
        this.profileId = profileId;
    }
    initialize() {
        const settings = this.database.getSettings(this.profileId);
        const sessionTabs = settings.restoreSession ? this.database.restoreSession(this.profileId) : [];
        if (sessionTabs.length > 0) {
            for (const tab of sessionTabs) {
                this.create(tab.url, {
                    activate: false,
                    pinned: tab.pinned,
                    groupId: tab.groupId
                });
            }
            this.activate([...this.tabs.keys()][0]);
        }
        else {
            this.create("exilium://newtab");
        }
    }
    getState() {
        return {
            tabs: [...this.tabs.values()].map((tab) => tab.state),
            activeTabId: this.activeTabId,
            splitTabId: this.splitTabId,
            profileId: this.profileId,
            blockedRequests: this.blockedRequests
        };
    }
    getActiveTab() {
        return this.activeTabId ? this.tabs.get(this.activeTabId)?.state : undefined;
    }
    emitState() {
        if (this.stateTimer)
            return;
        this.stateTimer = setTimeout(() => {
            this.stateTimer = null;
            if (!this.window.isDestroyed()) {
                this.window.webContents.send("browser:state", this.getState());
            }
        }, 16);
    }
    emitDownloads() {
        if (!this.window.isDestroyed()) {
            this.window.webContents.send("downloads:updated");
        }
    }
    createView(id, isPrivate) {
        const partition = isPrivate ? `exilium-private-${id}` : `persist:exilium-${this.profileId}`;
        const browserSession = configureSession(partition, this.profileId, isPrivate, this.database, this.permissions, () => this.recordBlockedRequest(), () => this.emitDownloads());
        const view = new WebContentsView({
            webPreferences: {
                session: browserSession,
                nodeIntegration: false,
                contextIsolation: true,
                sandbox: true,
                webSecurity: true,
                allowRunningInsecureContent: false,
                autoplayPolicy: "document-user-activation-required",
                spellcheck: true,
                webviewTag: false
            }
        });
        view.setBackgroundColor("#0b0f18");
        const viewContents = view.webContents;
        const webContentsId = viewContents.id;
        this.bindViewEvents(id, viewContents);
        viewContents.once("destroyed", () => {
            this.attachedViews.delete(view);
            this.permissions.cancelForWebContents(webContentsId);
            const managed = this.tabs.get(id);
            if (managed?.view === view)
                managed.view = null;
        });
        return { view, partition };
    }
    create(url = "exilium://newtab", options = {}) {
        const id = randomUUID();
        const resolvedUrl = this.resolveInput(url);
        const isPrivate = options.private || resolvedUrl === "exilium://private";
        const state = {
            id,
            title: isPrivate ? "Private window" : "New tab",
            url: isPrivate ? "exilium://private" : resolvedUrl,
            loading: false,
            canGoBack: false,
            canGoForward: false,
            private: Boolean(isPrivate),
            pinned: Boolean(options.pinned),
            muted: false,
            groupId: options.groupId
        };
        this.tabs.set(id, { state, view: null });
        if (!resolvedUrl.startsWith("exilium://")) {
            const managed = this.tabs.get(id);
            const created = this.createView(id, state.private);
            managed.view = created.view;
            managed.partition = created.partition;
            void this.loadUrl(managed, resolvedUrl);
        }
        if (options.activate !== false)
            this.activate(id);
        this.emitState();
        return state;
    }
    close(id) {
        const managed = this.tabs.get(id);
        if (!managed)
            return;
        if (managed.view) {
            this.detachView(managed.view);
            managed.view.webContents.close();
        }
        if (managed.state.private && managed.partition) {
            void releasePrivateSession(managed.partition);
        }
        if (this.splitTabId === id)
            this.splitTabId = null;
        const ids = [...this.tabs.keys()];
        const closedIndex = ids.indexOf(id);
        this.tabs.delete(id);
        if (this.activeTabId === id) {
            const nextId = this.splitTabId || ids[closedIndex + 1] || ids[closedIndex - 1];
            this.splitTabId = null;
            this.activeTabId = null;
            if (nextId && this.tabs.has(nextId))
                this.activate(nextId);
            else
                this.create("exilium://newtab");
        }
        else {
            this.layoutViews();
        }
        this.persistSession();
        this.emitState();
    }
    activate(id) {
        const next = this.tabs.get(id);
        if (!next)
            return;
        if (id === this.splitTabId) {
            const previousActive = this.activeTabId;
            this.activeTabId = id;
            this.splitTabId = previousActive && this.tabs.get(previousActive)?.view
                ? previousActive
                : null;
        }
        else {
            this.activeTabId = id;
        }
        this.layoutViews();
        this.emitState();
    }
    navigate(id, input) {
        const managed = this.tabs.get(id);
        if (!managed)
            return;
        const url = this.resolveInput(input);
        if (url.startsWith("exilium://")) {
            if (managed.view) {
                this.detachView(managed.view);
                managed.view.webContents.close();
                managed.view = null;
            }
            if (managed.state.private && managed.partition) {
                void releasePrivateSession(managed.partition);
                managed.partition = undefined;
            }
            const privateMode = managed.state.private || url === "exilium://private";
            managed.state.url = privateMode ? "exilium://private" : url;
            managed.state.title = privateMode ? "Private window" : "New tab";
            managed.state.private = privateMode;
            managed.state.loading = false;
            managed.state.canGoBack = false;
            managed.state.canGoForward = false;
            managed.state.favicon = undefined;
            managed.state.loadError = undefined;
            this.layoutViews();
            this.emitState();
            return;
        }
        if (!managed.view) {
            const created = this.createView(id, managed.state.private);
            managed.view = created.view;
            managed.partition = created.partition;
            if (id === this.activeTabId || id === this.splitTabId) {
                this.layoutViews();
            }
        }
        managed.state.url = url;
        managed.state.loading = true;
        managed.state.title = "Loading…";
        managed.state.loadError = undefined;
        this.emitState();
        void this.loadUrl(managed, url);
    }
    async loadUrl(managed, url) {
        const view = managed.view;
        const webContents = view?.webContents;
        if (!view || !webContents || webContents.isDestroyed())
            return;
        try {
            await webContents.loadURL(url);
        }
        catch (error) {
            if (webContents.isDestroyed() || managed.view !== view)
                return;
            const errorCode = typeof error === "object" && error && "errno" in error
                ? Number(error.errno)
                : undefined;
            const errorName = error instanceof Error ? error.message : String(error);
            if (errorCode === -3 || errorName.includes("ERR_ABORTED"))
                return;
            managed.state.loading = false;
            managed.state.title = "Page unavailable";
            managed.state.loadError = {
                code: errorCode,
                url,
                description: error instanceof Error ? error.message : "The page could not be loaded."
            };
            this.emitState();
        }
    }
    resolveInput(input) {
        const value = input.trim();
        if (!value)
            return "exilium://newtab";
        if (value === "exilium://newtab" || value === "exilium://private")
            return value;
        const hasProtocol = /^[a-z][a-z0-9+.-]*:\/\//i.test(value);
        if (hasProtocol) {
            let parsed;
            try {
                parsed = new URL(value);
            }
            catch {
                return this.search(value);
            }
            if (!["http:", "https:"].includes(parsed.protocol)) {
                return this.search(value);
            }
            return upgradeToHttps(parsed.toString(), this.database.getSettings(this.profileId).httpsOnly);
        }
        const looksLikeHost = /^([\w-]+\.)+[\w-]{2,}(\/.*)?$/.test(value) ||
            /^(localhost|127\.0\.0\.1)(:\d+)?(\/.*)?$/.test(value);
        if (looksLikeHost) {
            const local = value.startsWith("localhost") || value.startsWith("127.0.0.1");
            return `${local ? "http" : "https"}://${value}`;
        }
        return this.search(value);
    }
    search(query) {
        const setting = this.database.getSettings(this.profileId).searchEngine;
        return `${SEARCH_ENGINES[setting] || SEARCH_ENGINES.duckduckgo}${encodeURIComponent(query)}`;
    }
    bindViewEvents(id, webContents) {
        const update = () => {
            const managed = this.tabs.get(id);
            if (!managed || webContents.isDestroyed())
                return;
            const url = webContents.getURL();
            managed.state.url = url || managed.state.url;
            managed.state.title = webContents.getTitle() || managed.state.title;
            managed.state.loading = webContents.isLoading();
            managed.state.canGoBack = webContents.navigationHistory.canGoBack();
            managed.state.canGoForward = webContents.navigationHistory.canGoForward();
            managed.state.muted = webContents.isAudioMuted();
            this.emitState();
        };
        webContents.on("did-start-loading", () => {
            const managed = this.tabs.get(id);
            if (managed)
                managed.state.loadError = undefined;
            update();
        });
        webContents.on("dom-ready", () => {
            void this.updateContentBlockingFor(webContents);
        });
        webContents.on("did-stop-loading", () => {
            update();
            const managed = this.tabs.get(id);
            if (!managed || managed.state.private || managed.state.loadError)
                return;
            this.database.addHistory(this.profileId, managed.state.title, managed.state.url);
            this.database.recordSecurityEvent(this.profileId, managed.state.url.startsWith("https://") ? "secure_visit" : "insecure_visit", managed.state.url);
            this.persistSession();
        });
        webContents.on("did-fail-load", (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
            if (!isMainFrame || errorCode === -3)
                return;
            const managed = this.tabs.get(id);
            if (!managed || webContents.isDestroyed())
                return;
            managed.state.loading = false;
            managed.state.title = "Page unavailable";
            managed.state.loadError = {
                code: errorCode,
                description: errorDescription || "The page could not be loaded.",
                url: validatedURL || managed.state.url
            };
            this.emitState();
        });
        webContents.on("page-title-updated", update);
        webContents.on("did-navigate", update);
        webContents.on("did-navigate-in-page", () => {
            update();
            void this.updateContentBlockingFor(webContents);
        });
        webContents.on("page-favicon-updated", (_event, favicons) => {
            const faviconUrl = favicons.find((favicon) => favicon.startsWith("data:") || favicon.startsWith("https://"));
            if (!faviconUrl)
                return;
            if (faviconUrl.startsWith("data:")) {
                const managed = this.tabs.get(id);
                if (managed && isSafeDataFavicon(faviconUrl)) {
                    managed.state.favicon = faviconUrl;
                    this.emitState();
                }
                return;
            }
            void webContents.session.fetch(faviconUrl).then(async (response) => {
                if (!response.ok)
                    return;
                const contentType = response.headers.get("content-type") || "";
                if (!contentType.startsWith("image/") || contentType.includes("svg"))
                    return;
                const bytes = await readResponseBodyLimited(response);
                if (!bytes)
                    return;
                const managed = this.tabs.get(id);
                if (!managed || webContents.isDestroyed())
                    return;
                managed.state.favicon = `data:${contentType};base64,${bytes.toString("base64")}`;
                this.emitState();
            }).catch(() => undefined);
        });
        webContents.on("found-in-page", (_event, result) => {
            this.window.webContents.send("browser:find-result", result);
        });
        webContents.on("context-menu", (_event, params) => {
            const managed = this.tabs.get(id);
            if (!managed)
                return;
            const template = [];
            const addSeparator = () => {
                if (template.length > 0 && template.at(-1)?.type !== "separator") {
                    template.push({ type: "separator" });
                }
            };
            if (params.isEditable) {
                template.push({ label: "Undo", role: "undo", enabled: params.editFlags.canUndo }, { label: "Redo", role: "redo", enabled: params.editFlags.canRedo }, { type: "separator" }, { label: "Cut", role: "cut", enabled: params.editFlags.canCut }, { label: "Copy", role: "copy", enabled: params.editFlags.canCopy }, { label: "Paste", role: "paste", enabled: params.editFlags.canPaste }, { label: "Select All", role: "selectAll" });
            }
            else if (params.selectionText.trim()) {
                const selection = params.selectionText.trim();
                template.push({ label: "Copy", role: "copy" }, {
                    label: `Search for "${selection.slice(0, 42)}${selection.length > 42 ? "…" : ""}"`,
                    click: () => this.create(selection)
                });
            }
            if (params.linkURL) {
                addSeparator();
                template.push({
                    label: "Open Link in New Tab",
                    click: () => this.create(params.linkURL)
                }, {
                    label: "Open Link in Split View",
                    click: () => {
                        const tab = this.create(params.linkURL, { activate: false });
                        this.toggleSplit(tab.id);
                    }
                }, {
                    label: "Copy Link Address",
                    click: () => clipboard.writeText(params.linkURL)
                }, {
                    label: "Download Link",
                    click: () => webContents.downloadURL(params.linkURL)
                });
            }
            if (params.mediaType === "image" && params.srcURL) {
                addSeparator();
                template.push({
                    label: "Open Image in New Tab",
                    click: () => this.create(params.srcURL)
                }, {
                    label: "Copy Image Address",
                    click: () => clipboard.writeText(params.srcURL)
                }, {
                    label: "Download Image",
                    click: () => webContents.downloadURL(params.srcURL)
                });
            }
            addSeparator();
            template.push({
                label: "Back",
                enabled: managed.state.canGoBack,
                click: () => {
                    if (webContents.navigationHistory.canGoBack()) {
                        webContents.navigationHistory.goBack();
                    }
                }
            }, {
                label: "Forward",
                enabled: managed.state.canGoForward,
                click: () => {
                    if (webContents.navigationHistory.canGoForward()) {
                        webContents.navigationHistory.goForward();
                    }
                }
            }, {
                label: "Reload",
                click: () => webContents.reload()
            }, {
                label: "Bookmark Page",
                enabled: !managed.state.private,
                click: () => this.database.addBookmark(this.profileId, managed.state.title, managed.state.url)
            }, {
                label: "Open in Reader Mode",
                click: () => void this.readerArticleFor(id).then((article) => {
                    if (article && !this.window.isDestroyed()) {
                        this.window.webContents.send("browser:open-reader", article);
                    }
                })
            }, {
                label: "Capture Page",
                click: () => void this.screenshotFor(id)
            }, {
                label: "Print Page",
                click: () => webContents.print()
            }, { type: "separator" }, {
                label: "Inspect Element",
                click: () => {
                    webContents.openDevTools({ mode: "detach" });
                    webContents.inspectElement(params.x, params.y);
                }
            });
            Menu.buildFromTemplate(template).popup({ window: this.window });
        });
        webContents.setWindowOpenHandler(({ url }) => {
            if (url.startsWith("http://") || url.startsWith("https://"))
                this.create(url);
            return { action: "deny" };
        });
        webContents.on("will-attach-webview", (event) => event.preventDefault());
        webContents.on("will-navigate", (event) => {
            try {
                const parsed = new URL(event.url);
                if (!["http:", "https:"].includes(parsed.protocol)) {
                    event.preventDefault();
                    return;
                }
                const upgraded = upgradeToHttps(parsed.toString(), this.database.getSettings(this.profileId).httpsOnly);
                if (upgraded !== parsed.toString()) {
                    event.preventDefault();
                    void webContents.loadURL(upgraded);
                }
            }
            catch {
                event.preventDefault();
            }
        });
        webContents.on("render-process-gone", () => {
            const managed = this.tabs.get(id);
            if (!managed)
                return;
            managed.state.loading = false;
            managed.state.title = "Page crashed";
            managed.state.loadError = {
                url: managed.state.url,
                description: "The page process stopped unexpectedly."
            };
            this.emitState();
        });
    }
    recordBlockedRequest() {
        this.blockedRequests += 1;
        if (this.blockedStateTimer)
            return;
        this.blockedStateTimer = setTimeout(() => {
            this.blockedStateTimer = null;
            this.emitState();
        }, 100);
    }
    async updateContentBlockingFor(webContents) {
        if (webContents.isDestroyed())
            return;
        const url = webContents.getURL();
        const enableYouTubeShield = this.database.getSettings(this.profileId).adBlock &&
            isYouTubePage(url);
        if (!enableYouTubeShield && !isYouTubePage(url))
            return;
        try {
            await webContents.executeJavaScript(youtubePlayerShieldScript(enableYouTubeShield), true);
        }
        catch {
            return;
        }
    }
    updateContentBlocking() {
        for (const tab of this.tabs.values()) {
            const webContents = tab.view?.webContents;
            if (webContents && !webContents.isDestroyed()) {
                void this.updateContentBlockingFor(webContents);
            }
        }
    }
    setBounds(bounds, visible = true) {
        this.bounds = {
            x: Math.max(0, Math.round(bounds.x)),
            y: Math.max(0, Math.round(bounds.y)),
            width: Math.max(0, Math.round(bounds.width)),
            height: Math.max(0, Math.round(bounds.height))
        };
        this.contentVisible = visible && this.bounds.width > 0 && this.bounds.height > 0;
        this.layoutViews();
    }
    layoutViews() {
        const active = this.activeTabId ? this.tabs.get(this.activeTabId) : undefined;
        const split = this.splitTabId ? this.tabs.get(this.splitTabId) : undefined;
        const desired = new Set();
        if (this.contentVisible && active?.view && !active.view.webContents.isDestroyed()) {
            desired.add(active.view);
            if (split?.view && split !== active && !split.view.webContents.isDestroyed()) {
                desired.add(split.view);
            }
        }
        for (const view of [...this.attachedViews]) {
            if (!desired.has(view))
                this.detachView(view);
        }
        for (const view of desired) {
            if (!this.attachedViews.has(view)) {
                this.window.contentView.addChildView(view);
                this.attachedViews.add(view);
            }
        }
        if (!desired.has(active?.view))
            return;
        if (split?.view && desired.has(split.view)) {
            const gap = 4;
            const leftWidth = Math.max(0, Math.floor((this.bounds.width - gap) / 2));
            active.view.setBounds({ ...this.bounds, width: leftWidth });
            split.view.setBounds({
                x: this.bounds.x + leftWidth + gap,
                y: this.bounds.y,
                width: Math.max(0, this.bounds.width - leftWidth - gap),
                height: this.bounds.height
            });
        }
        else {
            active.view.setBounds(this.bounds);
        }
    }
    detachView(view) {
        if (!this.attachedViews.has(view))
            return;
        if (!this.window.isDestroyed())
            this.window.contentView.removeChildView(view);
        this.attachedViews.delete(view);
    }
    toggleSplit(id) {
        if (this.splitTabId) {
            this.splitTabId = null;
            this.layoutViews();
            this.emitState();
            return;
        }
        let target = id ? this.tabs.get(id) : undefined;
        if (!target || target.state.id === this.activeTabId || !target.view) {
            target = [...this.tabs.values()].find((tab) => tab.state.id !== this.activeTabId && Boolean(tab.view));
        }
        if (!target) {
            const created = this.create("https://duckduckgo.com", { activate: false });
            target = this.tabs.get(created.id);
        }
        this.splitTabId = target?.state.id || null;
        this.layoutViews();
        this.emitState();
    }
    command(action) {
        const managed = this.activeTabId ? this.tabs.get(this.activeTabId) : undefined;
        const webContents = managed?.view?.webContents;
        switch (action) {
            case "back":
                if (webContents?.navigationHistory.canGoBack())
                    webContents.navigationHistory.goBack();
                break;
            case "forward":
                if (webContents?.navigationHistory.canGoForward())
                    webContents.navigationHistory.goForward();
                break;
            case "reload":
                webContents?.reload();
                break;
            case "stop":
                webContents?.stop();
                break;
            case "home":
                if (managed)
                    this.navigate(managed.state.id, this.database.getSettings(this.profileId).homepage);
                break;
            case "devtools":
                webContents?.openDevTools({ mode: "detach" });
                break;
            case "mute":
                if (webContents)
                    webContents.setAudioMuted(!webContents.isAudioMuted());
                break;
            case "fullscreen":
                this.window.setFullScreen(!this.window.isFullScreen());
                break;
            case "zoom-in":
                if (webContents)
                    webContents.setZoomFactor(Math.min(3, webContents.getZoomFactor() + 0.1));
                break;
            case "zoom-out":
                if (webContents)
                    webContents.setZoomFactor(Math.max(0.25, webContents.getZoomFactor() - 0.1));
                break;
            case "zoom-reset":
                webContents?.setZoomFactor(1);
                break;
        }
        this.emitState();
    }
    find(text, forward = true) {
        const webContents = this.activeTabId ? this.tabs.get(this.activeTabId)?.view?.webContents : undefined;
        if (!webContents)
            return;
        if (!text)
            webContents.stopFindInPage("clearSelection");
        else
            webContents.findInPage(text, { forward, findNext: true });
    }
    togglePin(id) {
        const tab = this.tabs.get(id);
        if (!tab)
            return;
        tab.state.pinned = !tab.state.pinned;
        this.persistSession();
        this.emitState();
    }
    showTabContextMenu(id) {
        const tab = this.tabs.get(id);
        if (!tab)
            return;
        const ids = [...this.tabs.keys()];
        const index = ids.indexOf(id);
        const hasWebPage = Boolean(tab.view && !tab.view.webContents.isDestroyed());
        const template = [
            {
                label: "New Tab",
                click: () => this.create()
            },
            {
                label: "Duplicate Tab",
                click: () => this.create(tab.state.url, {
                    private: tab.state.private,
                    groupId: tab.state.groupId
                })
            },
            { type: "separator" },
            {
                label: "Reload",
                enabled: hasWebPage,
                click: () => tab.view?.webContents.reload()
            },
            {
                label: tab.state.pinned ? "Unpin Tab" : "Pin Tab",
                click: () => this.togglePin(id)
            },
            {
                label: tab.state.muted ? "Unmute Tab" : "Mute Tab",
                enabled: hasWebPage,
                click: () => {
                    const contents = tab.view?.webContents;
                    if (!contents)
                        return;
                    contents.setAudioMuted(!contents.isAudioMuted());
                    tab.state.muted = contents.isAudioMuted();
                    this.emitState();
                }
            },
            {
                label: tab.state.groupId ? "Remove from Focus Group" : "Add to Focus Group",
                click: () => this.setGroup(id, tab.state.groupId ? undefined : "focus")
            },
            {
                label: this.splitTabId === id ? "Close Split View" : "Open in Split View",
                click: () => this.toggleSplit(id)
            },
            { type: "separator" },
            {
                label: "Close Tab",
                click: () => this.close(id)
            },
            {
                label: "Close Other Tabs",
                enabled: this.tabs.size > 1,
                click: () => {
                    if (this.activeTabId !== id)
                        this.activate(id);
                    for (const otherId of [...this.tabs.keys()]) {
                        if (otherId !== id)
                            this.close(otherId);
                    }
                }
            },
            {
                label: "Close Tabs to the Right",
                enabled: index >= 0 && index < ids.length - 1,
                click: () => {
                    for (const otherId of ids.slice(index + 1).reverse())
                        this.close(otherId);
                }
            }
        ];
        Menu.buildFromTemplate(template).popup({ window: this.window });
    }
    setGroup(id, groupId) {
        const tab = this.tabs.get(id);
        if (!tab)
            return;
        tab.state.groupId = groupId;
        this.persistSession();
        this.emitState();
    }
    async screenshot() {
        return this.activeTabId ? this.screenshotFor(this.activeTabId) : null;
    }
    async screenshotFor(id) {
        const tab = this.tabs.get(id);
        if (!tab?.view)
            return null;
        const image = await tab.view.webContents.capturePage();
        const result = await dialog.showSaveDialog(this.window, {
            title: "Save page capture",
            defaultPath: path.join(app.getPath("pictures"), `exilium-capture-${Date.now()}.png`),
            filters: [{ name: "PNG image", extensions: ["png"] }]
        });
        if (result.canceled || !result.filePath)
            return null;
        const { writeFile } = await import("node:fs/promises");
        await writeFile(result.filePath, image.toPNG());
        return result.filePath;
    }
    async readerArticle() {
        return this.activeTabId ? this.readerArticleFor(this.activeTabId) : null;
    }
    async readerArticleFor(id) {
        const tab = this.tabs.get(id);
        if (!tab?.view || tab.view.webContents.isDestroyed())
            return null;
        try {
            return await tab.view.webContents.executeJavaScript(`
        (() => {
          const root = document.querySelector('article, main, [role="main"]') || document.body;
          const clone = root.cloneNode(true);
          clone.querySelectorAll('script, style, nav, aside, footer, form, button, iframe, object, embed, link, meta, base, svg, canvas, video, audio, img').forEach((el) => el.remove());
          clone.querySelectorAll('*').forEach((el) => {
            [...el.attributes].forEach((attr) => {
              const allowed = ['href', 'title', 'alt', 'colspan', 'rowspan'];
              if (!allowed.includes(attr.name)) el.removeAttribute(attr.name);
            });
            const href = el.getAttribute('href');
            if (href) {
              try {
                const url = new URL(href, location.href);
                if (!['http:', 'https:', 'mailto:'].includes(url.protocol)) el.removeAttribute('href');
                else el.setAttribute('href', url.href);
              } catch {
                el.removeAttribute('href');
              }
            }
          });
          return {
            title: document.title,
            byline: document.querySelector('[rel="author"], .author, [class*="byline"]')?.textContent?.trim() || '',
            content: clone.innerHTML.slice(0, 250000),
            source: location.href
          };
        })()
      `, true);
        }
        catch {
            return null;
        }
    }
    switchProfile(profileId) {
        this.flushSession();
        for (const tab of this.tabs.values()) {
            if (tab.view) {
                this.detachView(tab.view);
                tab.view.webContents.close();
            }
            if (tab.state.private && tab.partition) {
                void releasePrivateSession(tab.partition);
            }
        }
        this.tabs.clear();
        this.activeTabId = null;
        this.splitTabId = null;
        this.profileId = profileId;
        this.blockedRequests = 0;
        if (this.blockedStateTimer) {
            clearTimeout(this.blockedStateTimer);
            this.blockedStateTimer = null;
        }
        if (this.stateTimer) {
            clearTimeout(this.stateTimer);
            this.stateTimer = null;
        }
        this.initialize();
    }
    getViewDebugState() {
        const attachedTabIds = [...this.tabs.values()]
            .filter((tab) => tab.view && this.attachedViews.has(tab.view))
            .map((tab) => tab.state.id);
        return {
            activeTabId: this.activeTabId,
            splitTabId: this.splitTabId,
            attachedTabIds,
            contentVisible: this.contentVisible
        };
    }
    persistSession() {
        if (this.sessionTimer)
            clearTimeout(this.sessionTimer);
        this.sessionTimer = setTimeout(() => {
            this.sessionTimer = null;
            this.flushSession();
        }, 250);
    }
    flushSession() {
        if (this.sessionTimer) {
            clearTimeout(this.sessionTimer);
            this.sessionTimer = null;
        }
        const tabs = [...this.tabs.values()]
            .filter((tab) => !tab.state.private)
            .map((tab) => ({
            url: tab.state.url,
            title: tab.state.title,
            pinned: tab.state.pinned,
            groupId: tab.state.groupId
        }));
        this.database.saveSession(this.profileId, tabs);
    }
}
