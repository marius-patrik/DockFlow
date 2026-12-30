import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
/** Stored per-site zoom map, keeping only sane origin → factor entries. */
export function parseSiteZoom(raw: string | null): Record<string, number> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const entries = Object.entries(parsed).filter(
      (entry): entry is [string, number] =>
        typeof entry[1] === 'number' && entry[1] >= 0.25 && entry[1] <= 3,
    );
    return Object.fromEntries(entries);
  } catch (error) {
    ignoreCaughtError(
      'parse site zoom',
      error,
      'junk persisted zoom overrides read as no overrides',
    );
    return {};
  }
}
