import type { BiomeIgnoreEntry } from './biome-ignore-allowlist';
import { BIOME_IGNORE_RE } from './ratchets';

export function parseBiomeIgnores(file: string, text: string): BiomeIgnoreEntry[] {
  return [...text.matchAll(BIOME_IGNORE_RE)].map((m) => ({
    file,
    rule: m[1] ?? '',
    reason: (m[2] ?? '').trim(),
  }));
}
