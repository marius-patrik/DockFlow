import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { loadRecentEntities, RECENT_ENTITIES_KEY } from './load-recent-entities';
import { pushRecentEntity } from './push-recent-entity';
import type { RecentEntity } from './recent-entity-key';

/**
 * Record a closed-entity use from any open funnel (palette, location
 * switcher, panel-internal selection, browser tab open). Best-effort:
 * storage failure never blocks opening the entity.
 */
export function recordRecentEntity(entity: Omit<RecentEntity, 'at'> & { at?: number }): void {
  try {
    const next = pushRecentEntity(loadRecentEntities(), { ...entity, at: entity.at ?? Date.now() });
    writeScopedMirror(RECENT_ENTITIES_KEY, JSON.stringify(next));
  } catch {
    // Storage unavailable (private mode): recents are best-effort.
  }
}
