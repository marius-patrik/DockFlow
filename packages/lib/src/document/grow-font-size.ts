import {
  FONT_SIZES_PT,
  MAX_FONT_SIZE_PT,
  MIN_FONT_SIZE_PT,
} from '@dockflow/lib/document/character-format';

/**
 * Word Grow/Shrink Font (Ctrl+] / Ctrl+[): step through the dropdown
 * sizes; outside the list, ±1pt below 8 and ±10pt above 72.
 */
export function growFontSize(currentPt: number, direction: 1 | -1): number {
  const sizes = FONT_SIZES_PT as readonly number[];
  if (direction === 1) {
    const next = sizes.find((size) => size > currentPt);
    return next ?? Math.min(MAX_FONT_SIZE_PT, currentPt + 10);
  }
  const prev = [...sizes].reverse().find((size) => size < currentPt);
  return prev ?? Math.max(MIN_FONT_SIZE_PT, currentPt - 1);
}
