import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { isTrustedShellUrl } from "../dist-electron/shell-security.js";
import { classifyPasswordStorage } from "../dist-electron/credential-storage.js";
import {
  isSafeDataFavicon,
  MAX_FAVICON_BYTES,
  readResponseBodyLimited
} from "../dist-electron/favicon.js";
import { validateExtensionManifest } from "../dist-electron/extension-manifest.js";
import { upgradeToHttps } from "../dist-electron/navigation.js";
import {
  PermissionMemoryStore,
  PermissionService
} from "../dist-electron/permissions.js";
import { sanitizeReaderHtml } from "../dist-electron/reader-sanitizer.js";
import {
  requireBrowserCommand,
  requireNote,
  requireSetting,
  requireViewBounds
} from "../dist-electron/validation.js";

assert.equal(upgradeToHttps("http://example.com/path", true), "https://example.com/path");
assert.equal(upgradeToHttps("http://localhost:8080/path", true), "http://localhost:8080/path");
assert.equal(upgradeToHttps("http://127.0.0.2/path", true), "http://127.0.0.2/path");
assert.equal(upgradeToHttps("http://example.com/path", false), "http://example.com/path");

assert.equal(isTrustedShellUrl("app://shell/"), true);
assert.equal(isTrustedShellUrl("app://shell/assets/index.js"), true);
assert.equal(isTrustedShellUrl("https://example.com"), false);
assert.equal(
  isTrustedShellUrl("http://127.0.0.1:5173/src/main.tsx", "http://127.0.0.1:5173"),
  true
);

assert.equal(requireBrowserCommand("reload"), "reload");
assert.throws(() => requireBrowserCommand("open-file"));
assert.throws(() => requireViewBounds({ x: 0, y: 0, width: Infinity, height: 10 }));
assert.throws(() => requireNote({ title: "x", body: "a".repeat(100001) }));
assert.throws(() => requireSetting("searchEngine", "untrusted"));

const safeFavicon = `data:image/png;base64,${Buffer.alloc(32).toString("base64")}`;
const oversizedFavicon = `data:image/png;base64,${Buffer.alloc(MAX_FAVICON_BYTES + 1).toString("base64")}`;
assert.equal(isSafeDataFavicon(safeFavicon), true);
assert.equal(isSafeDataFavicon(oversizedFavicon), false);
assert.equal(
  (await readResponseBodyLimited(new Response(Buffer.alloc(128))))?.length,
  128
);
assert.equal(
  await readResponseBodyLimited(new Response(Buffer.alloc(MAX_FAVICON_BYTES + 1))),
  null
);

const extension = validateExtensionManifest("sample", "/tmp/sample", {
  manifest_version: 3,
  name: "Sample",
  version: "1.2.3",
  permissions: ["storage"],
  host_permissions: ["https://example.com/*"]
});
assert.equal(extension.manifestVersion, 3);
assert.deepEqual(extension.permissions, ["storage", "https://example.com/*"]);
assert.throws(() => validateExtensionManifest("bad", "/tmp/bad", {
  manifest_version: 9,
  name: "Bad",
  version: "1"
}));

const dom = new JSDOM("");
const sanitized = sanitizeReaderHtml(dom.window, `
  <article onclick="alert(1)">
    <script>alert(1)</script>
    <img src=x onerror=alert(1)>
    <a href="javascript:alert(1)">bad</a>
    <a href="https://example.com/path">good</a>
    <iframe src="https://example.com"></iframe>
  </article>
`);
assert.doesNotMatch(sanitized, /script|onclick|onerror|javascript:|iframe|<img/i);
assert.match(sanitized, /https:\/\/example\.com\/path/);
assert.match(sanitized, /noreferrer noopener/);

assert.deepEqual(
  classifyPasswordStorage(true, "basic_text", "linux"),
  { state: "insecure", backend: "basic_text" }
);
assert.deepEqual(
  classifyPasswordStorage(false, "unknown", "linux"),
  { state: "unavailable", backend: "unknown" }
);
assert.equal(classifyPasswordStorage(true, "kwallet6", "linux").state, "secure");

const memory = new PermissionMemoryStore();
memory.set("private-a", "https://example.com", "camera", "allow");
assert.equal(memory.get("private-a", "https://example.com", "camera"), "allow");
assert.equal(memory.get("private-b", "https://example.com", "camera"), undefined);
memory.clear("private-a");
assert.equal(memory.get("private-a", "https://example.com", "camera"), undefined);

let requestHandler;
const sent = [];
const fakeSession = {
  setPermissionCheckHandler() {},
  setPermissionRequestHandler(handler) {
    requestHandler = handler;
  }
};
const fakeWindow = {
  isDestroyed: () => false,
  webContents: {
    send: (...args) => sent.push(args)
  }
};
const permissionRows = new Map();
const fakeDatabase = {
  getPermission: (_profileId, origin, permission) =>
    permissionRows.get(`${origin}\n${permission}`),
  upsertPermission: (_profileId, origin, permission, decision) => {
    permissionRows.set(`${origin}\n${permission}`, decision);
  }
};
const permissionService = new PermissionService(fakeWindow, fakeDatabase);
permissionService.configure(fakeSession, {
  partition: "private-test",
  profileId: "default",
  private: true
});
const fakeWebContents = {
  id: 42,
  getURL: () => "https://example.com/page"
};
let subframeDecision;
requestHandler(
  fakeWebContents,
  "geolocation",
  (granted) => {
    subframeDecision = granted;
  },
  { isMainFrame: false, requestingUrl: "https://example.com/page" }
);
assert.equal(subframeDecision, false);
assert.equal(sent.length, 0);

let cancelledDecision;
requestHandler(
  fakeWebContents,
  "geolocation",
  (granted) => {
    cancelledDecision = granted;
  },
  { isMainFrame: true, requestingUrl: "https://example.com/page" }
);
assert.equal(sent[0][0], "permissions:prompt");
permissionService.cancelForWebContents(42);
assert.equal(cancelledDecision, false);
assert.equal(sent.at(-1)[0], "permissions:cancelled");

const regularSent = [];
let regularRequestHandler;
const regularService = new PermissionService({
  isDestroyed: () => false,
  webContents: {
    send: (...args) => regularSent.push(args)
  }
}, fakeDatabase);
regularService.configure({
  setPermissionCheckHandler() {},
  setPermissionRequestHandler(handler) {
    regularRequestHandler = handler;
  }
}, {
  partition: "persist:exilium-default",
  profileId: "default",
  private: false
});
let firstDecision;
regularRequestHandler(
  fakeWebContents,
  "geolocation",
  (granted) => {
    firstDecision = granted;
  },
  { isMainFrame: true, requestingUrl: "https://example.com/page" }
);
const regularPrompt = regularSent[0][1];
regularService.respond(regularPrompt.id, "allow");
assert.equal(firstDecision, true);
let persistedDecision;
regularRequestHandler(
  fakeWebContents,
  "geolocation",
  (granted) => {
    persistedDecision = granted;
  },
  { isMainFrame: true, requestingUrl: "https://example.com/page" }
);
assert.equal(persistedDecision, true);
assert.equal(regularSent.length, 1);

console.log("Security regression tests passed.");
