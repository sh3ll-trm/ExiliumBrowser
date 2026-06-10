import { protocol } from "electron";
import { readFile } from "node:fs/promises";
import path from "node:path";
const CONTENT_TYPES = {
    ".css": "text/css; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".ttf": "font/ttf",
    ".webp": "image/webp"
};
protocol.registerSchemesAsPrivileged([
    {
        scheme: "app",
        privileges: {
            standard: true,
            secure: true,
            supportFetchAPI: true,
            corsEnabled: false
        }
    }
]);
export function registerAppProtocol(rendererDirectory) {
    const root = path.resolve(rendererDirectory);
    protocol.handle("app", async (request) => {
        const requestUrl = new URL(request.url);
        if (requestUrl.host !== "shell")
            return new Response("Not found", { status: 404 });
        const pathname = decodeURIComponent(requestUrl.pathname);
        const relativePath = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
        const candidate = path.resolve(root, relativePath);
        if (candidate !== root && !candidate.startsWith(`${root}${path.sep}`)) {
            return new Response("Not found", { status: 404 });
        }
        try {
            const bytes = await readFile(candidate);
            return new Response(bytes, {
                headers: {
                    "Content-Type": CONTENT_TYPES[path.extname(candidate).toLowerCase()] ||
                        "application/octet-stream",
                    "Cache-Control": "no-store"
                }
            });
        }
        catch {
            return new Response("Not found", { status: 404 });
        }
    });
}
