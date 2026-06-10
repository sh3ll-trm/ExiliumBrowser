export const SHELL_ORIGIN = "app://shell";
export function isTrustedShellUrl(url, developmentUrl) {
    if (url === `${SHELL_ORIGIN}/` || url.startsWith(`${SHELL_ORIGIN}/`))
        return true;
    if (!developmentUrl)
        return false;
    try {
        return new URL(url).origin === new URL(developmentUrl).origin;
    }
    catch {
        return false;
    }
}
