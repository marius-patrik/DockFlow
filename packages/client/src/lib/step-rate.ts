import { clampRate } from './clamp-rate';

/** Fine rate step (±0.1, VLC [ ] behaviour), snapped to one decimal. */
export function stepRate(rate: number, direction: 1 | -1): number {
  return clampRate(Math.round((clampRate(rate) + direction * 0.1) * 10) / 10);
}
