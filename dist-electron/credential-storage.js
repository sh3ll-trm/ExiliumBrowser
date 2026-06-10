export function classifyPasswordStorage(encryptionAvailable, backend, platform = process.platform) {
    if (!encryptionAvailable)
        return { state: "unavailable", backend };
    if (platform === "linux" && backend === "basic_text") {
        return { state: "insecure", backend };
    }
    return { state: "secure", backend };
}
