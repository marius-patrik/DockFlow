/** Resolve expiry/max-views from per-share overrides over settings defaults. */
export function resolveShareLimits(input: {
  expiryHours?: number | undefined;
  maxViews?: number | undefined;
  defaultExpiryHours: number;
  defaultMaxViews: number;
  now: number;
}): { expiresAt: Date; maxViews: number } {
  const hours = Math.min(8760, Math.max(1, input.expiryHours ?? input.defaultExpiryHours));
  const maxViews = Math.min(1000, Math.max(0, Math.floor(input.maxViews ?? input.defaultMaxViews)));
  return { expiresAt: new Date(input.now + hours * 3_600_000), maxViews };
}
