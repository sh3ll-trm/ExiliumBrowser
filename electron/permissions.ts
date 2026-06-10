import { randomUUID } from "node:crypto";
import type {
  BrowserWindow,
  PermissionCheckHandlerHandlerDetails,
  PermissionRequest,
  Session,
  WebContents
} from "electron";
import type { BrowserDatabase } from "./database.js";
import type {
  PermissionDecision,
  PermissionKind,
  PermissionPrompt
} from "./types.js";

interface PendingPermission {
  prompt: PermissionPrompt;
  partition: string;
  profileId: string;
  webContentsId: number;
  callback: (granted: boolean) => void;
  timeout: NodeJS.Timeout;
}

interface PermissionContext {
  partition: string;
  profileId: string;
  private: boolean;
}

function secureOrigin(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.origin : null;
  } catch {
    return null;
  }
}

function requestedPermissions(
  permission: string,
  details: PermissionRequest & { mediaTypes?: Array<"video" | "audio"> }
): PermissionKind[] {
  if (permission === "geolocation") return ["geolocation"];
  if (permission === "notifications") return ["notifications"];
  if (permission !== "media") return [];
  const kinds = new Set<PermissionKind>();
  for (const mediaType of details.mediaTypes || []) {
    if (mediaType === "video") kinds.add("camera");
    if (mediaType === "audio") kinds.add("microphone");
  }
  return [...kinds];
}

function checkedPermission(
  permission: string,
  details: PermissionCheckHandlerHandlerDetails
): PermissionKind | null {
  if (permission === "geolocation") return "geolocation";
  if (permission === "notifications") return "notifications";
  if (permission === "media" && details.mediaType === "video") return "camera";
  if (permission === "media" && details.mediaType === "audio") return "microphone";
  return null;
}

export class PermissionService {
  private readonly pending = new Map<string, PendingPermission>();
  private readonly privateDecisions = new PermissionMemoryStore();

  constructor(
    private readonly window: BrowserWindow,
    private readonly database: BrowserDatabase
  ) {}

  configure(session: Session, context: PermissionContext): void {
    session.setPermissionCheckHandler((webContents, permission, requestingOrigin, details) => {
      if (!webContents || !details.isMainFrame || details.embeddingOrigin) return false;
      const kind = checkedPermission(permission, details);
      const origin = secureOrigin(requestingOrigin);
      const pageOrigin = secureOrigin(webContents.getURL());
      if (!kind || !origin || pageOrigin !== origin) return false;
      return this.getDecision(context, origin, kind) === "allow";
    });

    session.setPermissionRequestHandler((webContents, permission, callback, details) => {
      const permissions = requestedPermissions(permission, details);
      const origin = secureOrigin(details.requestingUrl);
      const pageOrigin = secureOrigin(webContents.getURL());
      if (!details.isMainFrame || permissions.length === 0 || !origin || pageOrigin !== origin) {
        callback(false);
        return;
      }
      const decisions = permissions.map((kind) => this.getDecision(context, origin, kind));
      if (decisions.every((decision) => decision === "allow")) {
        callback(true);
        return;
      }
      if (decisions.some((decision) => decision === "deny")) {
        callback(false);
        return;
      }
      this.prompt(context, webContents, origin, permissions, callback);
    });
  }

  respond(id: string, decision: PermissionDecision): void {
    const pending = this.pending.get(id);
    if (!pending) return;
    this.pending.delete(id);
    clearTimeout(pending.timeout);
    const context = {
      partition: pending.partition,
      profileId: pending.profileId,
      private: pending.prompt.private
    };
    for (const permission of pending.prompt.permissions) {
      this.setDecision(context, pending.prompt.origin, permission, decision);
    }
    pending.callback(decision === "allow");
  }

  cancelForWebContents(webContentsId: number): void {
    for (const pending of this.pending.values()) {
      if (pending.webContentsId === webContentsId) this.cancel(pending.prompt.id);
    }
  }

  clearPrivatePartition(partition: string): void {
    this.privateDecisions.clear(partition);
    for (const pending of this.pending.values()) {
      if (pending.partition === partition) this.cancel(pending.prompt.id);
    }
  }

  private prompt(
    context: PermissionContext,
    webContents: WebContents,
    origin: string,
    permissions: PermissionKind[],
    callback: (granted: boolean) => void
  ): void {
    const prompt: PermissionPrompt = {
      id: randomUUID(),
      origin,
      permissions,
      private: context.private
    };
    const timeout = setTimeout(() => this.cancel(prompt.id), 30000);
    this.pending.set(prompt.id, {
      prompt,
      partition: context.partition,
      profileId: context.profileId,
      webContentsId: webContents.id,
      callback,
      timeout
    });
    this.window.webContents.send("permissions:prompt", prompt);
  }

  private cancel(id: string): void {
    const pending = this.pending.get(id);
    if (!pending) return;
    this.pending.delete(id);
    clearTimeout(pending.timeout);
    pending.callback(false);
    if (!this.window.isDestroyed()) {
      this.window.webContents.send("permissions:cancelled", id);
    }
  }

  private getDecision(
    context: PermissionContext,
    origin: string,
    permission: PermissionKind
  ): PermissionDecision | undefined {
    if (context.private) {
      return this.privateDecisions.get(context.partition, origin, permission);
    }
    return this.database.getPermission(context.profileId, origin, permission);
  }

  private setDecision(
    context: PermissionContext,
    origin: string,
    permission: PermissionKind,
    decision: PermissionDecision
  ): void {
    if (!context.private) {
      this.database.upsertPermission(context.profileId, origin, permission, decision);
      return;
    }
    this.privateDecisions.set(context.partition, origin, permission, decision);
  }
}

export class PermissionMemoryStore {
  private readonly decisions = new Map<string, Map<string, PermissionDecision>>();

  get(
    partition: string,
    origin: string,
    permission: PermissionKind
  ): PermissionDecision | undefined {
    return this.decisions.get(partition)?.get(`${origin}\n${permission}`);
  }

  set(
    partition: string,
    origin: string,
    permission: PermissionKind,
    decision: PermissionDecision
  ): void {
    const values = this.decisions.get(partition) || new Map();
    values.set(`${origin}\n${permission}`, decision);
    this.decisions.set(partition, values);
  }

  clear(partition: string): void {
    this.decisions.delete(partition);
  }
}
