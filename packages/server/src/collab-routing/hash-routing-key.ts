/**
 * Deterministic 32-bit hash for collaboration routing keys
 * (database.md §22 multi-instance routing): FNV-1a over UTF-8 with a
 * final avalanche, so every instance computes the same owner for a
 * document id with no coordination. Form follows function.
 */
export function hashRoutingKey(key: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i) & 0xff;
    hash = Math.imul(hash, 0x01000193);
    hash ^= key.charCodeAt(i) >> 8;
    hash = Math.imul(hash, 0x01000193);
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x45d9f3b);
  hash ^= hash >>> 16;
  return hash >>> 0;
}
