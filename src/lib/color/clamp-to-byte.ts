/** Clamp a colour channel to an integer byte (0-255). */
export function clampToByte(value: number): number {
  return Math.min(255, Math.max(0, Math.round(value)));
}
