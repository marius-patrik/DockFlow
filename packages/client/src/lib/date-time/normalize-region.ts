/** ISO 3166 alpha-2 or UN M49 numeric region, upper-cased; else null. */
export function normalizeRegion(region: unknown): string | null {
  if (typeof region !== 'string') return null;
  const value = region.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(value) || /^\d{3}$/.test(value) ? value : null;
}
