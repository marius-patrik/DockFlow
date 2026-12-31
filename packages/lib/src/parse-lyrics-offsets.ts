import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

/** Lyrics offset (ms) remembered per track key in a JSON record. */
export function parseLyricsOffsets(raw: string | null | undefined): Record<string, number> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, number> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === 'number' && Number.isFinite(value))
        out[key] = Math.min(30_000, Math.max(-30_000, Math.round(value)));
    }
    return out;
  } catch (error) {
    ignoreCaughtError(
      'parse lyrics offsets',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return {};
  }
}
