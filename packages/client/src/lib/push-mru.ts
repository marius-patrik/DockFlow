import { MRU_CAP } from './mru-tabs';

/** Record a panel activation: most recent first, deduped, capped.
 * Null (no active panel) leaves the order untouched. */
export function pushMru(
  order: readonly string[],
  id: string | null,
  cap: number = MRU_CAP,
): string[] {
  if (!id) return [...order];
  return [id, ...order.filter((entry) => entry !== id)].slice(0, cap);
}
