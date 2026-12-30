import type { GridDensity } from './music-browsing-depth';

export function parseGridDensity(value: unknown): { density: GridDensity; artworkPx: number } {
  const density: GridDensity = value === 'compact' || value === 'large' ? value : 'comfortable';
  return { density, artworkPx: density === 'compact' ? 96 : density === 'large' ? 192 : 144 };
}
