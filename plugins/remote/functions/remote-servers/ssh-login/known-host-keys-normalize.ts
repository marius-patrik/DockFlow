import { FINGERPRINT, type KnownHostKey, MAX_KNOWN_HOST_KEYS } from './known-host-keys';

export function normalize(value: unknown): KnownHostKey[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const keys: KnownHostKey[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const { serverId, fingerprint, target, trustedAt } = record;
    if (typeof serverId !== 'string' || !serverId || serverId.length > 128) continue;
    if (typeof fingerprint !== 'string' || !FINGERPRINT.test(fingerprint)) continue;
    if (seen.has(serverId)) continue;
    seen.add(serverId);
    keys.push({
      serverId,
      fingerprint,
      target: typeof target === 'string' && target.length <= 256 ? target : null,
      trustedAt:
        typeof trustedAt === 'number' && Number.isFinite(trustedAt) && trustedAt > 0
          ? trustedAt
          : 0,
    });
    if (keys.length >= MAX_KNOWN_HOST_KEYS) break;
  }
  return keys;
}
