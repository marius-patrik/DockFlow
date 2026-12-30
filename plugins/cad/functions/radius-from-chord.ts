import { finite } from './dress-up-finite';
import { positive } from './dress-up-positive';

/** Chord between tangent points → radius for a dihedral angle. */
export function radiusFromChord(chordLength: number, dihedralDeg = 90): number {
  const chord = positive(chordLength, 0);
  const dihedral = Math.min(179, Math.max(1, finite(dihedralDeg, 90)));
  return chord / (2 * Math.cos((dihedral * Math.PI) / 360));
}
