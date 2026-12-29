import { RECENT_ENTITIES_KEY, type RecentEntity } from './recent-entity';

function isRecentEntity(value: unknown): value is RecentEntity {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Record<string, unknown>;
  return (
    (entry.kind === 'table' || entry.kind === 'site') &&
    typeof entry.id === 'string' &&
    entry.id.length > 0 &&
    typeof entry.label === 'string' &&
    typeof entry.at === 'number'
  );
}

/** Persisted table/site recents for the switcher; junk reads as empty. */
export function loadRecentEntities(): RecentEntity[] {
  try {
    const raw = localStorage.getItem(RECENT_ENTITIES_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter(isRecentEntity) : [];
  } catch {
    return [];
  }
}
