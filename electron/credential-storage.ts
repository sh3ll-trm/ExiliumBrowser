import type { PasswordStorageStatus } from "./types.js";

export function classifyPasswordStorage(
  encryptionAvailable: boolean,
  backend: string,
  platform = process.platform
): PasswordStorageStatus {
  if (!encryptionAvailable) return { state: "unavailable", backend };
  if (platform === "linux" && backend === "basic_text") {
    return { state: "insecure", backend };
  }
  return { state: "secure", backend };
}
