// --- WCAG contrast -------------------------------------------------------

export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) {
    const short = /^#?([0-9a-f]{3})$/i.exec(hex.trim());
    if (!short) return null;
    const [r, g, b] = [...(short[1] as string)].map((c) => parseInt(c + c, 16));
    return { r: r as number, g: g as number, b: b as number };
  }
  const value = parseInt(match[1] as string, 16);
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}
