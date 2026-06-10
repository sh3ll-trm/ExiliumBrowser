export const MAX_FAVICON_BYTES = 256 * 1024;
const MAX_DATA_URL_LENGTH = Math.ceil(MAX_FAVICON_BYTES * 4 / 3) + 128;
const SAFE_DATA_IMAGE = /^data:image\/(?:png|jpe?g|webp|gif|x-icon|vnd\.microsoft\.icon);base64,/i;
export function isSafeDataFavicon(value) {
    if (value.length > MAX_DATA_URL_LENGTH || !SAFE_DATA_IMAGE.test(value))
        return false;
    const payload = value.slice(value.indexOf(",") + 1);
    const padding = payload.endsWith("==") ? 2 : payload.endsWith("=") ? 1 : 0;
    return Math.floor(payload.length * 3 / 4) - padding <= MAX_FAVICON_BYTES;
}
export async function readResponseBodyLimited(response, maximumBytes = MAX_FAVICON_BYTES) {
    const length = Number(response.headers.get("content-length") || 0);
    if (length > maximumBytes)
        return null;
    if (!response.body)
        return null;
    const reader = response.body.getReader();
    const chunks = [];
    let total = 0;
    while (true) {
        const result = await reader.read();
        if (result.done)
            break;
        total += result.value.byteLength;
        if (total > maximumBytes) {
            await reader.cancel();
            return null;
        }
        chunks.push(result.value);
    }
    return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)), total);
}
