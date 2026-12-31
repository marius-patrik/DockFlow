export function clampTtl(ttl: number | null | undefined): number | null {
  if (ttl === null || ttl === undefined || !Number.isFinite(ttl)) return null;
  return Math.min(255, Math.max(1, Math.round(ttl)));
}
