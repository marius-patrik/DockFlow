import { RECENT_SYMBOL_LIMIT } from './symbol-model';

export function normalizeRecentSymbols(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string' || !entry || [...entry].length > 4) continue;
    if (seen.has(entry)) continue;
    seen.add(entry);
    out.push(entry);
    if (out.length >= RECENT_SYMBOL_LIMIT) break;
  }
  return out;
}
