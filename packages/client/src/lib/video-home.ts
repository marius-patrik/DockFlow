/**
 * Video slice 29 (parity §32): continue-watching home row + storage
 * prune policies. Pure engine; server supplies library rows and
 * storage entries, panel renders.
 */
export interface HomeItem {
  id: number;
  path: string;
  title: string;
  season: number | null;
  episode: number | null;
  durationSec: number | null;
  positionSec: number;
  watched: boolean;
  missing: boolean;
  lastPlayedAt: string | null;
}

export interface ContinueEntry extends HomeItem {
  progressPct: number | null;
  remainingSec: number | null;
  nextUp: { id: number; path: string; title: string; season: number; episode: number } | null;
}

export interface PolicyEntry {
  path: string;
  kind: 'cache' | 'output';
  sizeBytes: number;
  modifiedMs: number;
}

export interface StoragePolicy {
  maxAgeDays: number | null;
  budgetBytes: number | null;
}
