import type { Direction, VisualModel } from './types';

export function emptyModel(direction: Direction = 'TD'): VisualModel {
  return { direction, nodes: [], edges: [], extraLines: [] };
}
