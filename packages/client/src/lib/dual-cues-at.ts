import { activeCue } from './active-cue';
import type { Cue } from './video-more';

/** Dual subtitles: the cue pair showing at a position, primary + secondary. */
export function dualCuesAt(
  primary: Cue[],
  secondary: Cue[],
  positionSec: number,
): { primary: Cue | null; secondary: Cue | null } {
  return { primary: activeCue(primary, positionSec), secondary: activeCue(secondary, positionSec) };
}
