import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
/** Frecency record for one palette entry. */
export interface PaletteUsageEntry {
  count: number;
  lastUsedAt: number;
}

export type PaletteUsage = Record<string, PaletteUsageEntry>;

const STORAGE_KEY = 'dockflow.paletteUsage.v1';
const MAX_ENTRIES = 200;

export function loadPaletteUsage(): PaletteUsage {
  try {
    const raw = readScopedMirror(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as PaletteUsage;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    // Storage unavailable or corrupt (private mode): frecency is best-effort.
    return {};
  }
}

export function recordPaletteUse(id: string, now: number = Date.now()): void {
  try {
    const usage = loadPaletteUsage();
    const existing = usage[id];
    usage[id] = { count: (existing?.count ?? 0) + 1, lastUsedAt: now };
    const entries = Object.entries(usage)
      .sort((a, b) => b[1].lastUsedAt - a[1].lastUsedAt)
      .slice(0, MAX_ENTRIES);
    writeScopedMirror(STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Storage unavailable (private mode): frecency is best-effort.
  }
}

/**
 * Ranking boost from frecency: frequency counts logarithmically, recency
 * decays with a one-week half-life. Bounded so a strong fuzzy match always
 * beats a weak-but-frequent one.
 */
export function frecencyBoost(
  entry: PaletteUsageEntry | undefined,
  now: number = Date.now(),
): number {
  if (!entry) return 0;
  const ageMs = Math.max(now - entry.lastUsedAt, 0);
  const recency = 0.5 ** (ageMs / (7 * 24 * 60 * 60 * 1000));
  return Math.min(Math.log2(entry.count + 1) * 12, 48) * (0.35 + 0.65 * recency);
}
