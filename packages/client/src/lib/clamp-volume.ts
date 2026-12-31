export function clampVolume(volume: number): number {
  return Math.max(0, Math.min(1, volume));
}
