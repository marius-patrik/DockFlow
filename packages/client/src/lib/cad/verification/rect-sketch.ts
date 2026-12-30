import type { CadFeature } from '../../cad-types';

export const rectSketch = (id: string, width: number, height: number): CadFeature => ({
  id,
  kind: 'sketch',
  name: id,
  plane: 'XY',
  entities: [
    { type: 'line', x1: -width / 2, y1: -height / 2, x2: width / 2, y2: -height / 2 },
    { type: 'line', x1: width / 2, y1: -height / 2, x2: width / 2, y2: height / 2 },
    { type: 'line', x1: width / 2, y1: height / 2, x2: -width / 2, y2: height / 2 },
    { type: 'line', x1: -width / 2, y1: height / 2, x2: -width / 2, y2: -height / 2 },
  ],
});
