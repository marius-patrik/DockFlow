import { RECENT_ENTITIES_CAP, type RecentEntity } from './recent-entity';

/** Record one entity use: newest first, deduped by kind+id, capped. */
export function mergeRecentEntity(
  current: readonly RecentEntity[],
  entry: RecentEntity,
  cap: number = RECENT_ENTITIES_CAP,
): RecentEntity[] {
  return [
    entry,
    ...current.filter((item) => !(item.kind === entry.kind && item.id === entry.id)),
  ].slice(0, cap);
}
