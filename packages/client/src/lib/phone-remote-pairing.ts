import { REMOTE_COMMANDS } from './video-and-more';

export function phoneRemotePairing(now = Date.now(), seed = '') {
  let hash = 2166136261;
  for (const ch of `${seed}:${now}`) {
    hash ^= ch.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  const code = String(Math.abs(hash) % 1_000_000).padStart(6, '0');
  return {
    code,
    expiresAt: now + 5 * 60_000,
    commands: [...REMOTE_COMMANDS],
    transport: 'pending' as const,
  };
}
