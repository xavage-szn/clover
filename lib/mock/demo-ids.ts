/**
 * Stable UUIDs for the demo opportunities. The same key always gives the same id, so the demo
 * listings that are stored in the database line up with the copies used for fallback display.
 */
export function demoUuid(key: string) {
  // Two independent 32-bit hashes (cyrb-style) expanded into 128 bits.
  const words: number[] = [];
  for (let round = 0; round < 4; round += 1) {
    let h1 = 0xdeadbeef ^ round;
    let h2 = 0x41c6ce57 ^ round;
    for (let index = 0; index < key.length; index += 1) {
      const code = key.charCodeAt(index);
      h1 = Math.imul(h1 ^ code, 2654435761);
      h2 = Math.imul(h2 ^ code, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    words.push((h1 ^ h2) >>> 0);
  }
  const hex = words.map((word) => word.toString(16).padStart(8, "0")).join("");
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
