import { session } from "electron";
import { shouldBlockRequest } from "./content-blocker.js";
import { upgradeToHttps } from "./navigation.js";
const sessionContexts = new Map();
function scheduleDownloadUpdate(context) {
    if (context.downloadTimer)
        return;
    context.downloadTimer = setTimeout(() => {
        context.downloadTimer = null;
        context.onDownloadUpdate();
    }, 100);
}
export function configureSession(partition, profileId, isPrivate, database, permissions, onBlocked, onDownloadUpdate) {
    const browserSession = session.fromPartition(partition);
    const existingContext = sessionContexts.get(partition);
    if (existingContext) {
        existingContext.profileId = profileId;
        existingContext.database = database;
        existingContext.permissions = permissions;
        existingContext.onBlocked = onBlocked;
        existingContext.onDownloadUpdate = onDownloadUpdate;
        permissions.configure(browserSession, { partition, profileId, private: isPrivate });
        return browserSession;
    }
    const context = {
        partition,
        profileId,
        private: isPrivate,
        database,
        permissions,
        onBlocked,
        onDownloadUpdate,
        downloadTimer: null
    };
    sessionContexts.set(partition, context);
    permissions.configure(browserSession, { partition, profileId, private: isPrivate });
    browserSession.webRequest.onBeforeRequest({ urls: ["*://*/*"] }, (details, callback) => {
        const settings = context.database.getSettings(context.profileId);
        if (details.resourceType === "mainFrame") {
            const upgraded = upgradeToHttps(details.url, settings.httpsOnly);
            if (upgraded !== details.url) {
                callback({ redirectURL: upgraded });
                return;
            }
        }
        const decision = shouldBlockRequest(details, settings);
        if (decision.blocked)
            context.onBlocked();
        callback({ cancel: decision.blocked });
    });
    browserSession.webRequest.onBeforeSendHeaders({ urls: ["*://*/*"] }, (details, callback) => {
        const settings = context.database.getSettings(context.profileId);
        if (!settings.trackerBlock) {
            callback({ requestHeaders: details.requestHeaders });
            return;
        }
        callback({
            requestHeaders: {
                ...details.requestHeaders,
                DNT: "1",
                "Sec-GPC": "1"
            }
        });
    });
    browserSession.on("will-download", (_event, item) => {
        const id = context.database.createDownload(context.profileId, item.getFilename(), item.getURL(), item.getTotalBytes());
        item.on("updated", () => {
            context.database.updateDownload(id, item.getState(), item.getSavePath(), item.getReceivedBytes());
            scheduleDownloadUpdate(context);
        });
        item.once("done", (_downloadEvent, state) => {
            context.database.updateDownload(id, state, item.getSavePath(), item.getReceivedBytes());
            scheduleDownloadUpdate(context);
        });
    });
    return browserSession;
}
export async function releasePrivateSession(partition) {
    const context = sessionContexts.get(partition);
    if (!context?.private)
        return;
    sessionContexts.delete(partition);
    if (context.downloadTimer)
        clearTimeout(context.downloadTimer);
    context.permissions.clearPrivatePartition(partition);
    const browserSession = session.fromPartition(partition);
    browserSession.setPermissionCheckHandler(null);
    browserSession.setPermissionRequestHandler(null);
    browserSession.webRequest.onBeforeRequest(null);
    browserSession.webRequest.onBeforeSendHeaders(null);
    await Promise.allSettled([
        browserSession.clearStorageData(),
        browserSession.clearCache(),
        browserSession.clearAuthCache()
    ]);
}
export function getSessionContextCount() {
    return sessionContexts.size;
}
export function getPrivateSessionContextCount() {
    return [...sessionContexts.values()].filter((context) => context.private).length;
}
