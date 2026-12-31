import type { DiscographyEntry } from './music-catalogue-depth';

export function discographyGroup(primaryType: string): DiscographyEntry['group'] {
  const folded = primaryType.toLowerCase();
  if (folded === 'album') return 'album';
  if (folded === 'single') return 'single';
  if (folded === 'ep') return 'ep';
  return 'other';
}
