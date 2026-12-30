import type { BlenderLattice, Vec3 } from './scene-types';

/** Rest-grid position of control point (u, v, w): the identity grid. */
export function latticeRestPoint(
  lattice: Pick<BlenderLattice, 'resolutionU' | 'resolutionV' | 'resolutionW'>,
  u: number,
  v: number,
  w: number,
): Vec3 {
  const at = (index: number, count: number) => (count <= 1 ? 0 : index / (count - 1) - 0.5);
  return [at(u, lattice.resolutionU), at(v, lattice.resolutionV), at(w, lattice.resolutionW)];
}
