import { type RecentEntity, recentEntityKey } from './recent-entity-key';

/** Record one use: most recent first, deduped by kind+id, capped. */
export function pushRecentEntity(
  entities: readonly RecentEntity[],
  next: RecentEntity,
  cap = 40,
): RecentEntity[] {
  const key = recentEntityKey(next);
  return [next, ...entities.filter((entity) => recentEntityKey(entity) !== key)].slice(0, cap);
}
