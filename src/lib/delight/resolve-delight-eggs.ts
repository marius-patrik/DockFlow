/**
 * Delight eggs gate (UX §14, everything configurable): the seasonal
 * and profile lines on the empty workspace show only while
 * `general.delightEggs` is on (default). Turning it off removes both.
 */
export function resolveDelightEggs<T>(enabled: unknown, egg: T): T | null {
  return enabled === false ? null : egg;
}
