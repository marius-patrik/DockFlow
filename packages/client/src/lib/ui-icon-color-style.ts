import type { IconTheme } from './icon-theme';

/** Colour style for a UI icon under the active colour mode. */
export function uiIconColorStyle(
  theme: IconTheme,
  mappingColor?: string,
): { color?: string; filter?: string } {
  if (mappingColor) return { color: mappingColor };
  if (theme.uiColorMode === 'tint') return { color: theme.uiTint };
  if (theme.uiColorMode === 'monochrome') return { filter: 'grayscale(1)' };
  return {};
}
