import { app, type Session } from "electron";
import { promises as fs } from "node:fs";
import path from "node:path";
import type { BrowserDatabase } from "./database.js";
import type { ExtensionInfo } from "./types.js";
import { validateExtensionManifest } from "./extension-manifest.js";

const MAX_MANIFEST_BYTES = 1024 * 1024;
const MAX_EXTENSION_ENTRIES = 10000;
const EXTENSION_ID_PATTERN = /^[a-z0-9._-]{1,128}$/i;

async function validateExtensionTree(
  rootRealPath: string,
  extensionPath: string
): Promise<void> {
  const pending = [extensionPath];
  let entryCount = 0;
  while (pending.length > 0) {
    const current = pending.pop()!;
    const entries = await fs.readdir(current);
    for (const name of entries) {
      entryCount += 1;
      if (entryCount > MAX_EXTENSION_ENTRIES) {
        throw new Error("Extension contains too many files.");
      }
      const candidate = path.join(current, name);
      const stats = await fs.lstat(candidate);
      if (stats.isSymbolicLink()) {
        throw new Error("Extension files cannot be symbolic links.");
      }
      if (stats.isDirectory()) {
        const realPath = await fs.realpath(candidate);
        if (!realPath.startsWith(`${rootRealPath}${path.sep}`)) {
          throw new Error("Extension path escapes the extension directory.");
        }
        pending.push(realPath);
      } else if (!stats.isFile()) {
        throw new Error("Extension contains an unsupported file type.");
      }
    }
  }
}

export class ExtensionService {
  private readonly root = path.join(app.getPath("userData"), "extensions");
  private readonly loadedIds = new Map<string, string>();
  private readonly loadErrors = new Map<string, string>();

  constructor(private readonly database: BrowserDatabase) {}

  async list(profileId: string): Promise<ExtensionInfo[]> {
    await fs.mkdir(this.root, { recursive: true });
    const rootRealPath = await fs.realpath(this.root);
    const entries = await fs.readdir(this.root, { withFileTypes: true });
    const extensions: ExtensionInfo[] = [];
    for (const entry of entries) {
      if (!EXTENSION_ID_PATTERN.test(entry.name)) continue;
      const extensionPath = path.join(this.root, entry.name);
      const profileEnabled = this.database.isExtensionEnabled(profileId, entry.name);
      const key = this.key(profileId, entry.name);
      try {
        const stats = await fs.lstat(extensionPath);
        if (stats.isSymbolicLink() || !stats.isDirectory()) {
          throw new Error("Extension folders cannot be symbolic links.");
        }
        const realPath = await fs.realpath(extensionPath);
        if (!realPath.startsWith(`${rootRealPath}${path.sep}`)) {
          throw new Error("Extension path escapes the extension directory.");
        }
        await validateExtensionTree(rootRealPath, realPath);
        const manifestPath = path.join(realPath, "manifest.json");
        const manifestStats = await fs.lstat(manifestPath);
        if (!manifestStats.isFile() || manifestStats.size > MAX_MANIFEST_BYTES) {
          throw new Error("Extension manifest is missing or too large.");
        }
        const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8")) as unknown;
        const info = validateExtensionManifest(entry.name, realPath, manifest);
        extensions.push({
          ...info,
          enabled: this.loadedIds.has(key),
          profileEnabled,
          loadError: this.loadErrors.get(key)
        });
      } catch (error) {
        extensions.push({
          id: entry.name,
          name: entry.name,
          version: "0.0.0",
          path: extensionPath,
          enabled: false,
          profileEnabled,
          permissions: [],
          manifestVersion: null,
          loadError: error instanceof Error ? error.message : "Extension validation failed."
        });
      }
    }
    return extensions;
  }

  async loadEnabled(browserSession: Session, profileId: string): Promise<ExtensionInfo[]> {
    const extensions = await this.list(profileId);
    for (const extension of extensions) {
      if (!extension.profileEnabled || extension.loadError) continue;
      await this.load(browserSession, profileId, extension);
    }
    return this.list(profileId);
  }

  async setEnabled(
    browserSession: Session,
    profileId: string,
    extensionId: string,
    enabled: boolean
  ): Promise<ExtensionInfo[]> {
    const extension = (await this.list(profileId)).find((item) => item.id === extensionId);
    if (!extension) throw new Error("Extension not found.");
    if (enabled && extension.loadError) throw new Error(extension.loadError);
    this.database.setExtensionEnabled(profileId, extensionId, enabled);
    if (enabled) {
      await this.load(browserSession, profileId, extension);
    } else {
      const key = this.key(profileId, extensionId);
      const loadedId = this.loadedIds.get(key);
      if (loadedId) {
        await browserSession.extensions.removeExtension(loadedId);
        this.loadedIds.delete(key);
      }
      this.loadErrors.delete(key);
    }
    return this.list(profileId);
  }

  private async load(
    browserSession: Session,
    profileId: string,
    extension: ExtensionInfo
  ): Promise<void> {
    const key = this.key(profileId, extension.id);
    if (this.loadedIds.has(key)) return;
    try {
      const loaded = await browserSession.extensions.loadExtension(extension.path, {
        allowFileAccess: false
      });
      this.loadedIds.set(key, loaded.id);
      this.loadErrors.delete(key);
    } catch (error) {
      this.loadErrors.set(
        key,
        error instanceof Error ? error.message : "Electron rejected the extension."
      );
    }
  }

  private key(profileId: string, extensionId: string): string {
    return `${profileId}\n${extensionId}`;
  }
}
