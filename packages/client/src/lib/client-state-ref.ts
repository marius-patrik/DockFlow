import { CLIENT_STATE_REF_PROVIDER, type ClientStateRef } from './music-residency';
import { str } from './music-residency-str';

export function clientStateRef(externalRefs: unknown): ClientStateRef | null {
  if (!Array.isArray(externalRefs)) return null;
  for (const ref of externalRefs) {
    if (!ref || typeof ref !== 'object') continue;
    const entry = ref as Record<string, unknown>;
    if (entry.provider !== CLIENT_STATE_REF_PROVIDER) continue;
    return {
      state: entry.state === 'missing' ? 'missing' : 'present',
      deviceId: str(entry.deviceId, 128),
      deviceName: str(entry.deviceName, 128),
      sourceName: str(entry.sourceName, 200),
      lastSeenAt: typeof entry.lastSeenAt === 'string' ? entry.lastSeenAt : null,
    };
  }
  return null;
}
