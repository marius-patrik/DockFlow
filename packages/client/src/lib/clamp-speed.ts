export function clampSpeed(speed: number): number {
  return Math.max(0.5, Math.min(3, speed));
}
