import type { SmokeBlocker } from './client-smoke-plan';

/** Dedupe identical blockers (same surface + detail) keeping first. */
export function dedupeBlockers(blockers: SmokeBlocker[]): SmokeBlocker[] {
  const seen = new Set<string>();
  return blockers.filter((blocker) => {
    const key = `${blocker.where}\n${blocker.kind}\n${blocker.detail}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
