import type { LockPresence } from './project-lifecycle';

/** Lock file / single-writer presence (`~<file>.lck` JSON contents). */
export function lockPresence(
  path: string,
  lockText: string | null,
  self: string,
  now: number,
  staleAfterMs = 5 * 60_000,
): LockPresence {
  if (!lockText) return { path, owner: '', lockedByOther: false, stale: false };
  let owner = '';
  let heartbeat = 0;
  try {
    const parsed: unknown = JSON.parse(lockText);
    if (typeof parsed === 'object' && parsed !== null) {
      const record = parsed as Record<string, unknown>;
      if (typeof record.owner === 'string') owner = record.owner;
      if (typeof record.heartbeat === 'number') heartbeat = record.heartbeat;
    }
  } catch {
    owner = lockText.trim().slice(0, 100);
  }
  const stale = heartbeat > 0 && now - heartbeat > staleAfterMs;
  return { path, owner, lockedByOther: owner !== '' && owner !== self && !stale, stale };
}
