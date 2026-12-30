import type { CadFeature } from '../../cad-types';

export const primitive = (
  shape: 'box' | 'cylinder' | 'sphere' | 'cone' | 'torus',
  size: [number, number, number],
  origin: [number, number, number] = [0, 0, 0],
): CadFeature => ({
  id: shape,
  kind: 'primitive',
  name: shape,
  shape,
  size,
  origin,
  operation: 'new',
});
