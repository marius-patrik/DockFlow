/**
 * Effective UI font size: appearance.fontSize raised to the
 * appearance.fontSizeFloor minimum, so text scaling (fontSize) and
 * its floor stay independent of whole-interface zoom
 * (appearance.uiScale). Junk resolves to the stock 14px / 11px floor
 * (the schema minimum, so the floor is a no-op until raised).
 */
export const FONT_SIZE_DEFAULT = 14;
export const FONT_SIZE_FLOOR_DEFAULT = 11;
export const FONT_SIZE_MAX = 24;

export function resolveFontSize(fontSize: unknown, floor: unknown): number {
  const size =
    typeof fontSize === 'number' && Number.isFinite(fontSize)
      ? Math.min(FONT_SIZE_MAX, Math.max(1, Math.round(fontSize)))
      : FONT_SIZE_DEFAULT;
  const minimum =
    typeof floor === 'number' && Number.isFinite(floor)
      ? Math.min(FONT_SIZE_MAX, Math.max(1, Math.round(floor)))
      : FONT_SIZE_FLOOR_DEFAULT;
  return Math.max(size, minimum);
}
