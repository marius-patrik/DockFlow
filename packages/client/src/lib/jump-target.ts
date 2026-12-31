import { clampSeek } from './clamp-seek';

export function jumpTarget(positionSec: number, deltaSec: number, durationSec: number): number {
  return clampSeek(positionSec + deltaSec, durationSec);
}
