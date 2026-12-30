import type { VideoRating } from './video-privacy';

/** Normalise free-form rating text (PG-13, TV-MA, 18, …) to the ladder. */
export function normaliseRating(input: string | null | undefined): VideoRating | null {
  if (!input) return null;
  const value = input
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '');
  if (value === 'g' || value === 'u' || value === '0' || value === 'tv y' || value === 'tvy') {
    return 'g';
  }
  if (value === 'pg' || value === 'tvpg' || value === '7' || value === '12a') return 'pg';
  if (value === 'pg13' || value === 'tv14' || value === '12' || value === '13') return 'pg13';
  if (value === 'r' || value === 'tvma' || value === '15' || value === '16' || value === '18') {
    return 'r';
  }
  if (value === 'nc17' || value === 'x' || value === 'adult') return 'nc17';
  return null;
}
