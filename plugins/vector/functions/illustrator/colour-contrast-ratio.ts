import { parseCssColor } from '@dockflow/lib/color/parse-css-color';

/** WCAG contrast ratio between two colours (1..21). */
export function contrastRatio(first: string, second: string): number {
  const luminance = (color: string) => {
    const rgba = parseCssColor(color) ?? { r: 0, g: 0, b: 0, a: 1 };
    const [r = 0, g = 0, b = 0] = [rgba.r, rgba.g, rgba.b].map((v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const l1 = luminance(first);
  const l2 = luminance(second);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
