import type { RecentEntity, RecentEntityKind } from './recent-entity-key';

const KINDS: readonly RecentEntityKind[] = ['file', 'chat', 'diagram', 'table', 'site'];

/**
 * Junk-tolerant parse of the persisted recent-entities list: unknown
 * kinds, missing handles and duplicate kind+id pairs drop out, order
 * (most recent first) is preserved, the list is capped.
 */
export function parseRecentEntities(raw: unknown, cap = 40): RecentEntity[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const entities: RecentEntity[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const { kind, id, label, detail, at } = entry as Record<string, unknown>;
    if (typeof kind !== 'string' || !(KINDS as readonly string[]).includes(kind)) continue;
    if (typeof id !== 'string' || !id.trim()) continue;
    const key = `${kind}:${id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    entities.push({
      kind: kind as RecentEntityKind,
      id,
      label: typeof label === 'string' && label.trim() ? label : id,
      ...(typeof detail === 'string' && detail ? { detail } : {}),
      at: typeof at === 'number' && Number.isFinite(at) ? at : 0,
    });
    if (entities.length >= cap) break;
  }
  return entities;
}
