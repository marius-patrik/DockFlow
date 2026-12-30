import type { BiomeIgnoreEntry } from './biome-ignore-allowlist';
import type { BiomeIgnoreVerdict } from './ratchets';

export function judgeBiomeIgnores(
  found: BiomeIgnoreEntry[],
  allowlist: BiomeIgnoreEntry[],
): BiomeIgnoreVerdict {
  const key = (e: BiomeIgnoreEntry) => `${e.file}\0${e.rule}\0${e.reason}`;
  const remaining = new Map<string, BiomeIgnoreEntry[]>();
  for (const e of allowlist)
    remaining.set(key(e), [
      ...(remaining.get(key(e)) ?? []),
      ...Array.from({ length: e.count ?? 1 }, () => e),
    ]);
  const justified: BiomeIgnoreEntry[] = [];
  const unlisted: BiomeIgnoreEntry[] = [];
  for (const e of found) {
    const bucket = remaining.get(key(e));
    if (e.reason && bucket && bucket.length > 0) {
      bucket.pop();
      justified.push(e);
    } else {
      unlisted.push(e);
    }
  }
  return { justified, unlisted, stale: [...remaining.values()].flat() };
}
