import type { CadFeature } from '../../cad-types';

export const box = (
  id: string,
  size: [number, number, number],
  origin: [number, number, number],
  operation: 'new' | 'join' = 'new',
): CadFeature => ({ id, kind: 'primitive', name: id, shape: 'box', size, origin, operation });
