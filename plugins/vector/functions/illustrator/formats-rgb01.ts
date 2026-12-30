export function rgb01(color: string): [number, number, number] {
  const match = color.match(/^#([0-9a-f]{6})$/i);
  if (!match) return [0, 0, 0];
  const value = Number.parseInt(match[1] ?? '0', 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}
