/** 0–255 channels (+ optional 0–1 alpha) to `#rrggbb` / `#rrggbbaa`. */
export function rgbToHex(r: number, g: number, b: number, alpha = 1): string {
  const byte = (value: number) =>
    Math.round(Math.min(255, Math.max(0, value)))
      .toString(16)
      .padStart(2, '0');
  const hex = `#${byte(r)}${byte(g)}${byte(b)}`;
  return alpha < 1 ? `${hex}${byte(alpha * 255)}` : hex;
}
