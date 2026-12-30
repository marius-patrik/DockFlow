import type { GraphicStyle } from './model';

export function filterGraphicStyles(styles: GraphicStyle[], query: string): GraphicStyle[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return styles;
  return styles.filter(
    (style) =>
      style.name.toLowerCase().includes(needle) ||
      (style.library ?? '').toLowerCase().includes(needle),
  );
}
