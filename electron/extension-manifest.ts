import type { ExtensionInfo } from "./types.js";

interface ExtensionManifest {
  manifest_version?: unknown;
  name?: unknown;
  version?: unknown;
  permissions?: unknown;
  host_permissions?: unknown;
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .filter((item) => item.length <= 2048)
    .slice(0, 256);
}

export function validateExtensionManifest(
  id: string,
  extensionPath: string,
  manifest: unknown
): ExtensionInfo {
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    throw new Error("Manifest must be a JSON object.");
  }
  const value = manifest as ExtensionManifest;
  if (value.manifest_version !== 2 && value.manifest_version !== 3) {
    throw new Error("Manifest version must be 2 or 3.");
  }
  if (typeof value.name !== "string" || !value.name.trim() || value.name.length > 200) {
    throw new Error("Manifest name is invalid.");
  }
  if (typeof value.version !== "string" || !/^\d+(?:\.\d+){0,3}$/.test(value.version)) {
    throw new Error("Manifest version string is invalid.");
  }
  const permissions = [
    ...stringArray(value.permissions),
    ...stringArray(value.host_permissions)
  ];
  return {
    id,
    name: value.name,
    version: value.version,
    path: extensionPath,
    enabled: false,
    profileEnabled: false,
    permissions: [...new Set(permissions)],
    manifestVersion: value.manifest_version
  };
}
