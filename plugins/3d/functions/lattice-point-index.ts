import type { BlenderLattice } from './scene-types';

export function latticePointIndex(
  lattice: Pick<BlenderLattice, 'resolutionU' | 'resolutionV'>,
  u: number,
  v: number,
  w: number,
): number {
  return (w * lattice.resolutionV + v) * lattice.resolutionU + u;
}
