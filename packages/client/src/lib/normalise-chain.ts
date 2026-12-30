import { EFFECT_BY_ID, type VideoChainEntry } from './video-effects';

/** Junk-tolerant: unknown ids dropped, duplicates keep first. */
export function normaliseChain(input: unknown): VideoChainEntry[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const entries: VideoChainEntry[] = [];
  for (const raw of input) {
    const id =
      typeof raw === 'string'
        ? raw
        : raw && typeof raw === 'object' && typeof (raw as { id?: unknown }).id === 'string'
          ? (raw as { id: string }).id
          : null;
    if (!id || !EFFECT_BY_ID.has(id) || seen.has(id)) continue;
    seen.add(id);
    entries.push({
      id,
      bypassed:
        raw !== null &&
        typeof raw === 'object' &&
        (raw as { bypassed?: unknown }).bypassed === true,
    });
  }
  return entries;
}
