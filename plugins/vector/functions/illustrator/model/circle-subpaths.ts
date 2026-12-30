import { defaultAppearance } from './default-appearance';
import type { Subpath } from './model-types';
import { shapeToSubpaths } from './shape-to-subpaths';

export const circleSubpaths = (cx: number, cy: number, r: number): Subpath[] =>
  shapeToSubpaths({
    kind: 'shape',
    id: 'tmp',
    name: 'circle',
    shape: 'ellipse',
    x: cx - r,
    y: cy - r,
    width: r * 2,
    height: r * 2,
    appearance: defaultAppearance(),
    visible: true,
    locked: false,
  });
