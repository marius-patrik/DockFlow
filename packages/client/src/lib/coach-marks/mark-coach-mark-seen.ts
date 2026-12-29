import { COACH_MARK_IDS } from './coach-mark-registry';

/** Add ids to the seen set, returned deduped in canonical order. */
export function markCoachMarkSeen(seen: string[], ...ids: string[]): string[] {
  const next = new Set([...seen, ...ids]);
  return COACH_MARK_IDS.filter((id) => next.has(id));
}
