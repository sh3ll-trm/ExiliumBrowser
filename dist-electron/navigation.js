const INTERNAL_URLS = new Set(["exilium://newtab", "exilium://private"]);
export function isLocalhost(hostname) {
    const normalized = hostname.toLowerCase();
    return normalized === "localhost" ||
        normalized.endsWith(".localhost") ||
        normalized === "::1" ||
        normalized.startsWith("127.");
}
export function upgradeToHttps(url, httpsOnly) {
    if (!httpsOnly)
        return url;
    try {
        const parsed = new URL(url);
        if (parsed.protocol === "http:" && !isLocalhost(parsed.hostname)) {
            parsed.protocol = "https:";
            return parsed.toString();
        }
    }
    catch {
        return url;
    }
    return url;
}
export function isAllowedInternalUrl(url) {
    return INTERNAL_URLS.has(url);
}
export function isWebUrl(url) {
    try {
        return ["http:", "https:"].includes(new URL(url).protocol);
    }
    catch {
        return false;
    }
}
