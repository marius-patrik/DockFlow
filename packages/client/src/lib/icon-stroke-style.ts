import type { CSSProperties } from 'react';

/**
 * Stroke width for animated icons (UX §14, TODO row 49). The static
 * lucide glyph honours the caller's `strokeWidth`, but lucide-animated
 * hard-codes stroke width 2 — so an icon changed weight when the
 * animated set loaded and swapped in. The wrapper carries the width
 * as a CSS variable and `[&_svg]:[stroke-width:var(--icon-stroke-width)]`
 * overrides the presentation attribute, keeping both glyphs identical.
 * Absent or unusable widths resolve to undefined: the pack default (2)
 * stands, matching the static glyph's own default.
 */
export function iconStrokeStyle(
  strokeWidth: number | string | undefined,
): CSSProperties | undefined {
  if (strokeWidth === undefined) return undefined;
  const width =
    typeof strokeWidth === 'number'
      ? strokeWidth
      : strokeWidth.trim() === ''
        ? Number.NaN
        : Number(strokeWidth.trim());
  if (!Number.isFinite(width) || width < 0) return undefined;
  return { '--icon-stroke-width': String(width) } as CSSProperties;
}
