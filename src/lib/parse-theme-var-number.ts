/**
 * Numeric theme variable value for canvas consumers (Monaco, xterm):
 * parses the leading number of a computed CSS value (`10px`, `0.75`,
 * `1.55`), falls back when unparseable, and clamps into [min, max] so a
 * hand-edited profile layer can never push an editor option out of range.
 */
export function parseThemeVarNumber(
  value: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const parsed = Number.parseFloat(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}
