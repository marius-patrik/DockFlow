import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { loadPaletteUsage } from './load-palette-usage';
import { PALETTE_USAGE_STORAGE_KEY } from './palette-usage';

const MAX_ENTRIES = 200;

export function recordPaletteUse(id: string, now: number = Date.now()): void {
  try {
    const usage = loadPaletteUsage();
    const existing = usage[id];
    usage[id] = { count: (existing?.count ?? 0) + 1, lastUsedAt: now };
    const entries = Object.entries(usage)
      .sort((a, b) => b[1].lastUsedAt - a[1].lastUsedAt)
      .slice(0, MAX_ENTRIES);
    writeScopedMirror(PALETTE_USAGE_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Storage unavailable (private mode): frecency is best-effort.
  }
}
