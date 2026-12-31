import { normalizeFileState } from './normalize-file-state';
import { stateKeyFor } from './state-key-for';
import { type FileState, MAX_FILE_STATES } from './video-session';

/** Insert/update one per-file state, LRU-pruning to the cap. */
export function upsertFileState(
  states: Record<string, unknown>,
  source: string,
  patch: Partial<FileState>,
  now: number,
): Record<string, FileState> {
  const next: Record<string, FileState> = {};
  for (const [key, value] of Object.entries(states ?? {})) next[key] = normalizeFileState(value);
  const key = stateKeyFor(source);
  next[key] = normalizeFileState({ ...next[key], ...patch, updatedAt: now });
  const keys = Object.keys(next).sort(
    (a, b) => (next[b]?.updatedAt ?? 0) - (next[a]?.updatedAt ?? 0),
  );
  const pruned: Record<string, FileState> = {};
  for (const k of keys.slice(0, MAX_FILE_STATES)) pruned[k]! = next[k]!;
  return pruned;
}
