export function clampScale(scale: number): number {
  return Math.min(8, Math.max(0.1, scale));
}
