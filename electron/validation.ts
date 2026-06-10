import type {
  AppSettings,
  BrowserCommand,
  Note,
  PanelName,
  PermissionDecision,
  PermissionKind,
  ViewBounds
} from "./types.js";
import { isAllowedInternalUrl, isWebUrl } from "./navigation.js";

const COMMANDS = new Set<BrowserCommand>([
  "back",
  "forward",
  "reload",
  "stop",
  "home",
  "devtools",
  "mute",
  "fullscreen",
  "zoom-in",
  "zoom-out",
  "zoom-reset"
]);
const PANELS = new Set<Exclude<PanelName, null>>([
  "bookmarks",
  "history",
  "downloads",
  "notes",
  "reading",
  "security",
  "settings",
  "profiles",
  "extensions",
  "startup"
]);
const SEARCH_ENGINES = new Set(["duckduckgo", "google", "brave", "bing", "startpage"]);
const THEMES = new Set(["light", "dark", "exilium"]);
const COLOR_PATTERN = /^#[0-9a-f]{6}$/i;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PERMISSIONS = new Set<PermissionKind>([
  "camera",
  "microphone",
  "geolocation",
  "notifications"
]);

export function requireString(
  value: unknown,
  name: string,
  maximumLength: number,
  allowEmpty = false
): string {
  if (typeof value !== "string") throw new Error(`${name} must be text.`);
  const normalized = value.trim();
  if (!allowEmpty && !normalized) throw new Error(`${name} is required.`);
  if (value.length > maximumLength) throw new Error(`${name} is too long.`);
  return value;
}

export function optionalString(
  value: unknown,
  name: string,
  maximumLength: number
): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  return requireString(value, name, maximumLength);
}

export function requireBoolean(value: unknown, name: string): boolean {
  if (typeof value !== "boolean") throw new Error(`${name} must be true or false.`);
  return value;
}

export function requireInteger(value: unknown, name: string): number {
  if (!Number.isSafeInteger(value) || Number(value) <= 0) {
    throw new Error(`${name} must be a positive integer.`);
  }
  return Number(value);
}

export function requireId(value: unknown, name = "ID"): string {
  const id = requireString(value, name, 128);
  if (id !== "default" && !UUID_PATTERN.test(id)) throw new Error(`${name} is invalid.`);
  return id;
}

export function requireGroupId(value: unknown): string | undefined {
  const groupId = optionalString(value, "Group ID", 64);
  if (groupId && !/^[a-z0-9_-]+$/i.test(groupId)) throw new Error("Group ID is invalid.");
  return groupId;
}

export function requireColor(value: unknown): string {
  const color = requireString(value, "Color", 7);
  if (!COLOR_PATTERN.test(color)) throw new Error("Color must be a six-digit hex value.");
  return color.toLowerCase();
}

export function requireNavigationInput(value: unknown): string {
  return requireString(value, "Address", 4096, true);
}

export function requireStoredUrl(value: unknown, name = "URL"): string {
  const url = requireString(value, name, 4096);
  if (!isWebUrl(url)) throw new Error(`${name} must be an HTTP or HTTPS URL.`);
  return new URL(url).toString();
}

export function requireOrigin(value: unknown): string {
  const url = requireStoredUrl(value, "Origin");
  return new URL(url).origin;
}

export function requireHomepage(value: unknown): string {
  const homepage = requireString(value, "Homepage", 4096);
  if (!isAllowedInternalUrl(homepage) && !isWebUrl(homepage)) {
    throw new Error("Homepage must be a web address or an Exilium start page.");
  }
  return homepage;
}

export function requireBrowserCommand(value: unknown): BrowserCommand {
  if (typeof value !== "string" || !COMMANDS.has(value as BrowserCommand)) {
    throw new Error("Unknown browser command.");
  }
  return value as BrowserCommand;
}

export function requirePanel(value: unknown): PanelName {
  if (value === null) return null;
  if (typeof value !== "string" || !PANELS.has(value as Exclude<PanelName, null>)) {
    throw new Error("Unknown panel.");
  }
  return value as PanelName;
}

export function requireViewBounds(value: unknown): ViewBounds {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("View bounds are invalid.");
  }
  const record = value as Record<string, unknown>;
  const read = (key: keyof ViewBounds) => {
    const number = record[key];
    if (typeof number !== "number" || !Number.isFinite(number) || Math.abs(number) > 100000) {
      throw new Error("View bounds are invalid.");
    }
    return number;
  };
  return {
    x: read("x"),
    y: read("y"),
    width: read("width"),
    height: read("height")
  };
}

export function requireNote(value: unknown): Partial<Note> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Note payload is invalid.");
  }
  const note = value as Record<string, unknown>;
  const id = note.id === undefined ? undefined : requireInteger(note.id, "Note ID");
  const title = note.title === undefined
    ? undefined
    : requireString(note.title, "Note title", 200, true);
  const body = note.body === undefined
    ? undefined
    : requireString(note.body, "Note body", 100000, true);
  const url = note.url === null || note.url === undefined || note.url === ""
    ? null
    : requireStoredUrl(note.url, "Note URL");
  return { id, title, body, url };
}

export function requirePermissionDecision(value: unknown): PermissionDecision {
  if (value !== "allow" && value !== "deny") throw new Error("Permission decision is invalid.");
  return value;
}

export function requirePermissionKind(value: unknown): PermissionKind {
  if (typeof value !== "string" || !PERMISSIONS.has(value as PermissionKind)) {
    throw new Error("Permission type is invalid.");
  }
  return value as PermissionKind;
}

export function requireSetting<K extends keyof AppSettings>(
  keyValue: unknown,
  value: unknown
): { key: K; value: AppSettings[K] } {
  if (typeof keyValue !== "string") throw new Error("Setting key is invalid.");
  const key = keyValue as keyof AppSettings;
  switch (key) {
    case "theme":
      if (typeof value !== "string" || !THEMES.has(value)) throw new Error("Theme is invalid.");
      break;
    case "searchEngine":
      if (typeof value !== "string" || !SEARCH_ENGINES.has(value)) {
        throw new Error("Search engine is invalid.");
      }
      break;
    case "homepage":
      value = requireHomepage(value);
      break;
    case "dohProvider": {
      const provider = requireString(value, "Secure DNS provider", 2048);
      try {
        if (new URL(provider).protocol !== "https:") throw new Error();
      } catch {
        throw new Error("Secure DNS providers must use a valid HTTPS URL.");
      }
      break;
    }
    case "verticalTabs":
    case "restoreSession":
    case "httpsOnly":
    case "adBlock":
    case "trackerBlock":
    case "dohEnabled":
    case "onboardingComplete":
      value = requireBoolean(value, key);
      break;
    default:
      throw new Error("Unknown setting.");
  }
  return { key: key as K, value: value as AppSettings[K] };
}
