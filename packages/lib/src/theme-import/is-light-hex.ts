/** True when a `#rrggbb` colour reads as a light surface (WCAG luminance). */
export function isLightHex(hex: string): boolean {
  const match = /^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/i.exec(hex.trim());
  if (!match) return false;
  const channel = (index: number) => {
    const value = Number.parseInt((match[1] ?? '').slice(index, index + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
  return luminance > 0.35;
}
