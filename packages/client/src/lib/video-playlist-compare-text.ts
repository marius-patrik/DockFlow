import { fold } from './video-playlist-fold';

export function compareText(a: string | null, b: string | null): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1; // unknowns last in either direction base order
  if (b === null) return -1;
  return fold(a).localeCompare(fold(b));
}
