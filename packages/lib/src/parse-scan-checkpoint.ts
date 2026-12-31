import type { ScanCheckpoint } from '@dockflow/lib/music-performance';

/** Junk-tolerant checkpoint parse (localStorage resume state). */
export function parseScanCheckpoint(raw: unknown): ScanCheckpoint | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if (typeof value.path !== 'string' || !value.path) return null;
  const offset = Math.floor(Number(value.offset));
  const total = Math.floor(Number(value.total));
  if (!Number.isFinite(offset) || offset < 0) return null;
  return { path: value.path, offset, total: Number.isFinite(total) && total > 0 ? total : 0 };
}
