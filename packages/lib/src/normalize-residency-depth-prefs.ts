import {
  RESIDENCY_DEPTH_PREF_DEFAULTS,
  type ResidencyDepthPrefs,
} from '@dockflow/lib/music-residency-depth';

export function normalizeResidencyDepthPrefs(raw: unknown): ResidencyDepthPrefs {
  const record = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const clamp = (value: unknown, fallback: number, min: number, max: number) => {
    const n = typeof value === 'number' ? Math.round(value) : Number.NaN;
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };
  return {
    autoRescanOnOpen: record.autoRescanOnOpen === true,
    markMissingOnRescan: record.markMissingOnRescan !== false,
    maxFiles: clamp(record.maxFiles, RESIDENCY_DEPTH_PREF_DEFAULTS.maxFiles, 50, 20000),
    maxDepth: clamp(record.maxDepth, RESIDENCY_DEPTH_PREF_DEFAULTS.maxDepth, 1, 32),
  };
}
