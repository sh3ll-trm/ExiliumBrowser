import { app } from "electron";
import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { requireColor, requireSetting, requireStoredUrl, requireString } from "./validation.js";
const DEFAULT_SETTINGS = {
    theme: "exilium",
    searchEngine: "duckduckgo",
    homepage: "exilium://newtab",
    verticalTabs: false,
    restoreSession: true,
    httpsOnly: true,
    adBlock: true,
    trackerBlock: true,
    dohEnabled: true,
    dohProvider: "https://cloudflare-dns.com/dns-query",
    onboardingComplete: false
};
export class BrowserDatabase {
    db;
    settingsCache = new Map();
    constructor() {
        const dbPath = path.join(app.getPath("userData"), "exilium.sqlite");
        this.db = new DatabaseSync(dbPath);
        this.db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
        this.migrate();
    }
    migrate() {
        this.db.exec(`
      CREATE TABLE IF NOT EXISTS profiles (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        color TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS app_state (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS settings (
        profile_id TEXT NOT NULL,
        key TEXT NOT NULL,
        value TEXT NOT NULL,
        PRIMARY KEY (profile_id, key)
      );
      CREATE TABLE IF NOT EXISTS bookmarks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        profile_id TEXT NOT NULL,
        title TEXT NOT NULL,
        url TEXT NOT NULL,
        folder TEXT NOT NULL DEFAULT 'Favorites',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        profile_id TEXT NOT NULL,
        title TEXT NOT NULL,
        url TEXT NOT NULL,
        visited_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_history_profile_date ON history(profile_id, visited_at DESC);
      CREATE TABLE IF NOT EXISTS downloads (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        profile_id TEXT NOT NULL,
        filename TEXT NOT NULL,
        url TEXT NOT NULL,
        path TEXT NOT NULL DEFAULT '',
        state TEXT NOT NULL,
        received_bytes INTEGER NOT NULL DEFAULT 0,
        total_bytes INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS notes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        profile_id TEXT NOT NULL,
        title TEXT NOT NULL,
        body TEXT NOT NULL DEFAULT '',
        url TEXT,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS reading_list (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        profile_id TEXT NOT NULL,
        title TEXT NOT NULL,
        url TEXT NOT NULL,
        read INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS permissions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        profile_id TEXT NOT NULL,
        origin TEXT NOT NULL,
        permission TEXT NOT NULL,
        decision TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(profile_id, origin, permission)
      );
      CREATE TABLE IF NOT EXISTS passwords (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        profile_id TEXT NOT NULL,
        origin TEXT NOT NULL,
        username TEXT NOT NULL,
        encrypted_password TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(profile_id, origin, username)
      );
      CREATE TABLE IF NOT EXISTS workspaces (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL,
        name TEXT NOT NULL,
        color TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS session_tabs (
        profile_id TEXT NOT NULL,
        position INTEGER NOT NULL,
        url TEXT NOT NULL,
        title TEXT NOT NULL,
        pinned INTEGER NOT NULL DEFAULT 0,
        group_id TEXT,
        PRIMARY KEY(profile_id, position)
      );
      CREATE TABLE IF NOT EXISTS security_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        profile_id TEXT NOT NULL,
        event_type TEXT NOT NULL,
        url TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS profile_extensions (
        profile_id TEXT NOT NULL,
        extension_id TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY(profile_id, extension_id)
      );
    `);
        const count = this.db.prepare("SELECT COUNT(*) AS count FROM profiles").get();
        if (count.count === 0) {
            this.db.prepare("INSERT INTO profiles (id, name, color) VALUES (?, ?, ?)").run("default", "Local profile", "#66d9ff");
            this.db.prepare("INSERT INTO workspaces (id, profile_id, name, color) VALUES (?, ?, ?, ?)").run(randomUUID(), "default", "Default", "#66d9ff");
        }
        this.db.prepare(`
      INSERT OR IGNORE INTO app_state (key, value) VALUES ('active_profile_id', 'default')
    `).run();
        const permissionMigration = this.db.prepare(`
      SELECT value FROM app_state WHERE key = 'permission_consent_migration_v1'
    `).get();
        if (!permissionMigration) {
            this.db.exec("DELETE FROM permissions;");
            this.db.prepare(`
        INSERT INTO app_state (key, value) VALUES ('permission_consent_migration_v1', 'complete')
      `).run();
        }
    }
    getSettings(profileId) {
        const cached = this.settingsCache.get(profileId);
        if (cached)
            return { ...cached };
        const rows = this.db.prepare("SELECT key, value FROM settings WHERE profile_id = ?").all(profileId);
        const settings = { ...DEFAULT_SETTINGS };
        for (const row of rows) {
            try {
                const validated = requireSetting(row.key, JSON.parse(row.value));
                settings[validated.key] = validated.value;
            }
            catch {
                continue;
            }
        }
        this.settingsCache.set(profileId, settings);
        return { ...settings };
    }
    setSetting(profileId, key, value) {
        const validated = requireSetting(key, value);
        this.db.prepare(`
      INSERT INTO settings (profile_id, key, value) VALUES (?, ?, ?)
      ON CONFLICT(profile_id, key) DO UPDATE SET value = excluded.value
    `).run(profileId, validated.key, JSON.stringify(validated.value));
        this.settingsCache.delete(profileId);
        return this.getSettings(profileId);
    }
    listBookmarks(profileId) {
        return this.db.prepare(`
      SELECT id, title, url, folder, created_at AS createdAt
      FROM bookmarks WHERE profile_id = ? ORDER BY created_at DESC
    `).all(profileId);
    }
    addBookmark(profileId, title, url, folder = "Favorites") {
        const safeTitle = requireString(title || url, "Bookmark title", 500);
        const safeUrl = requireStoredUrl(url);
        const safeFolder = requireString(folder, "Bookmark folder", 100);
        const result = this.db.prepare("INSERT INTO bookmarks (profile_id, title, url, folder) VALUES (?, ?, ?, ?)").run(profileId, safeTitle, safeUrl, safeFolder);
        return this.db.prepare(`
      SELECT id, title, url, folder, created_at AS createdAt FROM bookmarks WHERE id = ?
    `).get(result.lastInsertRowid);
    }
    removeBookmark(profileId, id) {
        this.db.prepare("DELETE FROM bookmarks WHERE id = ? AND profile_id = ?").run(id, profileId);
    }
    addHistory(profileId, title, url) {
        try {
            if (!["http:", "https:"].includes(new URL(url).protocol))
                return;
        }
        catch {
            return;
        }
        this.db.prepare("INSERT INTO history (profile_id, title, url) VALUES (?, ?, ?)").run(profileId, (title || url).slice(0, 500), url.slice(0, 4096));
        this.db.prepare(`
      DELETE FROM history WHERE profile_id = ? AND id NOT IN (
        SELECT id FROM history WHERE profile_id = ? ORDER BY visited_at DESC LIMIT 5000
      )
    `).run(profileId, profileId);
    }
    listHistory(profileId, limit = 200) {
        return this.db.prepare(`
      SELECT id, title, url, visited_at AS visitedAt
      FROM history WHERE profile_id = ? ORDER BY visited_at DESC LIMIT ?
    `).all(profileId, limit);
    }
    clearHistory(profileId) {
        this.db.prepare("DELETE FROM history WHERE profile_id = ?").run(profileId);
    }
    createDownload(profileId, filename, url, totalBytes) {
        const result = this.db.prepare(`
      INSERT INTO downloads (profile_id, filename, url, state, total_bytes)
      VALUES (?, ?, ?, 'progressing', ?)
    `).run(profileId, filename.slice(0, 500), url.slice(0, 4096), Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, totalBytes || 0)));
        return Number(result.lastInsertRowid);
    }
    updateDownload(id, state, pathValue, receivedBytes) {
        this.db.prepare(`
      UPDATE downloads SET state = ?, path = ?, received_bytes = ? WHERE id = ?
    `).run(state.slice(0, 64), pathValue.slice(0, 4096), Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, receivedBytes || 0)), id);
    }
    listDownloads(profileId) {
        return this.db.prepare(`
      SELECT id, filename, url, path, state, received_bytes AS receivedBytes,
        total_bytes AS totalBytes, created_at AS createdAt
      FROM downloads WHERE profile_id = ? ORDER BY created_at DESC
    `).all(profileId);
    }
    listNotes(profileId) {
        return this.db.prepare(`
      SELECT id, title, body, url, updated_at AS updatedAt
      FROM notes WHERE profile_id = ? ORDER BY updated_at DESC
    `).all(profileId);
    }
    saveNote(profileId, note) {
        const title = requireString(note.title || "Untitled", "Note title", 200, true);
        const body = requireString(note.body || "", "Note body", 100000, true);
        const url = note.url ? requireStoredUrl(note.url, "Note URL") : null;
        if (note.id) {
            const result = this.db.prepare(`
        UPDATE notes SET title = ?, body = ?, url = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND profile_id = ?
      `).run(title || "Untitled", body, url, note.id, profileId);
            if (result.changes === 0)
                throw new Error("The note does not exist in this profile.");
            return this.getNote(profileId, note.id);
        }
        const result = this.db.prepare(`
      INSERT INTO notes (profile_id, title, body, url) VALUES (?, ?, ?, ?)
    `).run(profileId, title || "Untitled", body, url);
        return this.getNote(profileId, Number(result.lastInsertRowid));
    }
    getNote(profileId, id) {
        const note = this.db.prepare(`
      SELECT id, title, body, url, updated_at AS updatedAt
      FROM notes WHERE id = ? AND profile_id = ?
    `).get(id, profileId);
        if (!note)
            throw new Error("The note does not exist in this profile.");
        return note;
    }
    deleteNote(profileId, id) {
        this.db.prepare("DELETE FROM notes WHERE id = ? AND profile_id = ?").run(id, profileId);
    }
    listReadingList(profileId) {
        return this.db.prepare(`
      SELECT id, title, url, read, created_at AS createdAt
      FROM reading_list WHERE profile_id = ? ORDER BY created_at DESC
    `).all(profileId).map((row) => {
            const entry = row;
            return { ...entry, read: Boolean(entry.read) };
        });
    }
    addReadingItem(profileId, title, url) {
        const safeTitle = requireString(title || url, "Reading list title", 500);
        const safeUrl = requireStoredUrl(url);
        const result = this.db.prepare(`
      INSERT INTO reading_list (profile_id, title, url) VALUES (?, ?, ?)
    `).run(profileId, safeTitle, safeUrl);
        const row = this.db.prepare(`
      SELECT id, title, url, read, created_at AS createdAt FROM reading_list WHERE id = ?
    `).get(result.lastInsertRowid);
        return { ...row, read: Boolean(row.read) };
    }
    toggleReadingItem(profileId, id) {
        this.db.prepare(`
      UPDATE reading_list SET read = CASE read WHEN 0 THEN 1 ELSE 0 END
      WHERE id = ? AND profile_id = ?
    `).run(id, profileId);
    }
    removeReadingItem(profileId, id) {
        this.db.prepare("DELETE FROM reading_list WHERE id = ? AND profile_id = ?").run(id, profileId);
    }
    listProfiles() {
        return this.db.prepare(`
      SELECT id, name, color, created_at AS createdAt FROM profiles ORDER BY created_at
    `).all();
    }
    hasProfile(profileId) {
        return Boolean(this.db.prepare("SELECT 1 FROM profiles WHERE id = ?").get(profileId));
    }
    getActiveProfileId() {
        const row = this.db.prepare(`
      SELECT value FROM app_state WHERE key = 'active_profile_id'
    `).get();
        return row && this.hasProfile(row.value) ? row.value : "default";
    }
    setActiveProfileId(profileId) {
        if (!this.hasProfile(profileId))
            throw new Error("Profile not found.");
        this.db.prepare(`
      INSERT INTO app_state (key, value) VALUES ('active_profile_id', ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `).run(profileId);
    }
    createProfile(name, color) {
        const profileName = name.trim().slice(0, 80);
        if (!profileName)
            throw new Error("A profile name is required.");
        const safeColor = requireColor(color);
        const id = randomUUID();
        this.db.prepare("INSERT INTO profiles (id, name, color) VALUES (?, ?, ?)").run(id, profileName, safeColor);
        this.db.prepare("INSERT INTO workspaces (id, profile_id, name, color) VALUES (?, ?, ?, ?)").run(randomUUID(), id, "Default", safeColor);
        return this.db.prepare(`
      SELECT id, name, color, created_at AS createdAt FROM profiles WHERE id = ?
    `).get(id);
    }
    listWorkspaces(profileId) {
        return this.db.prepare(`
      SELECT id, name, color, created_at AS createdAt
      FROM workspaces WHERE profile_id = ? ORDER BY created_at
    `).all(profileId);
    }
    saveSession(profileId, tabs) {
        this.db.exec("BEGIN");
        try {
            this.db.prepare("DELETE FROM session_tabs WHERE profile_id = ?").run(profileId);
            const insert = this.db.prepare(`
        INSERT INTO session_tabs (profile_id, position, url, title, pinned, group_id)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
            tabs.forEach((tab, index) => {
                if (!tab.url.startsWith("exilium://private")) {
                    insert.run(profileId, index, tab.url.slice(0, 4096), tab.title.slice(0, 500), tab.pinned ? 1 : 0, tab.groupId?.slice(0, 64) || null);
                }
            });
            this.db.exec("COMMIT");
        }
        catch (error) {
            this.db.exec("ROLLBACK");
            throw error;
        }
    }
    restoreSession(profileId) {
        return this.db.prepare(`
      SELECT url, title, pinned, group_id AS groupId
      FROM session_tabs WHERE profile_id = ? ORDER BY position
    `).all(profileId).map((row) => {
            const tab = row;
            return { ...tab, pinned: Boolean(tab.pinned) };
        });
    }
    upsertPermission(profileId, origin, permission, decision) {
        this.db.prepare(`
      INSERT INTO permissions (profile_id, origin, permission, decision)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(profile_id, origin, permission)
      DO UPDATE SET decision = excluded.decision, updated_at = CURRENT_TIMESTAMP
    `).run(profileId, origin, permission, decision);
    }
    getPermission(profileId, origin, permission) {
        const row = this.db.prepare(`
      SELECT decision FROM permissions WHERE profile_id = ? AND origin = ? AND permission = ?
    `).get(profileId, origin, permission);
        return row?.decision === "allow" || row?.decision === "deny" ? row.decision : undefined;
    }
    listPermissions(profileId) {
        return this.db.prepare(`
      SELECT origin, permission, decision, updated_at AS updatedAt
      FROM permissions WHERE profile_id = ? ORDER BY updated_at DESC
    `).all(profileId);
    }
    revokePermission(profileId, origin, permission) {
        this.db.prepare(`
      DELETE FROM permissions
      WHERE profile_id = ? AND origin = ? AND permission = ?
    `).run(profileId, origin, permission);
    }
    isExtensionEnabled(profileId, extensionId) {
        const row = this.db.prepare(`
      SELECT enabled FROM profile_extensions
      WHERE profile_id = ? AND extension_id = ?
    `).get(profileId, extensionId);
        return Boolean(row?.enabled);
    }
    setExtensionEnabled(profileId, extensionId, enabled) {
        this.db.prepare(`
      INSERT INTO profile_extensions (profile_id, extension_id, enabled)
      VALUES (?, ?, ?)
      ON CONFLICT(profile_id, extension_id)
      DO UPDATE SET enabled = excluded.enabled, updated_at = CURRENT_TIMESTAMP
    `).run(profileId, extensionId, enabled ? 1 : 0);
    }
    savePassword(profileId, origin, username, encryptedPassword) {
        this.db.prepare(`
      INSERT INTO passwords (profile_id, origin, username, encrypted_password)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(profile_id, origin, username)
      DO UPDATE SET encrypted_password = excluded.encrypted_password
    `).run(profileId, origin, username, encryptedPassword);
    }
    listPasswords(profileId) {
        return this.db.prepare(`
      SELECT id, origin, username, created_at AS createdAt
      FROM passwords WHERE profile_id = ? ORDER BY created_at DESC
    `).all(profileId);
    }
    deletePassword(profileId, id) {
        this.db.prepare("DELETE FROM passwords WHERE profile_id = ? AND id = ?").run(profileId, id);
    }
    recordSecurityEvent(profileId, eventType, url) {
        this.db.prepare(`
      INSERT INTO security_events (profile_id, event_type, url) VALUES (?, ?, ?)
    `).run(profileId, eventType.slice(0, 64), url.slice(0, 4096));
    }
    securitySnapshot(profileId, blockedRequests) {
        const eventRows = this.db.prepare(`
      SELECT event_type AS type, COUNT(*) AS count
      FROM security_events WHERE profile_id = ? GROUP BY event_type
    `).all(profileId);
        const events = Object.fromEntries(eventRows.map((row) => [row.type, row.count]));
        const passwordCount = this.db.prepare("SELECT COUNT(*) AS count FROM passwords WHERE profile_id = ?").get(profileId);
        const permissionCount = this.db.prepare("SELECT COUNT(*) AS count FROM permissions WHERE profile_id = ?").get(profileId);
        const settings = this.getSettings(profileId);
        return {
            blockedRequests,
            secureVisits: events.secure_visit || 0,
            insecureVisits: events.insecure_visit || 0,
            savedPasswords: passwordCount.count,
            permissions: permissionCount.count,
            httpsOnly: settings.httpsOnly,
            trackerBlocking: settings.trackerBlock
        };
    }
}
