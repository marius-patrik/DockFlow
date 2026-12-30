export type SculptStrokeMethod = 'space' | 'airbrush' | 'anchored' | 'line' | 'curve';

export const SCULPT_STROKE_METHODS: SculptStrokeMethod[] = [
  'space',
  'airbrush',
  'anchored',
  'line',
  'curve',
];
export { collapseShortEdges } from './collapse-short-edges';
export { lazyMousePoints } from './lazy-mouse-points';
export { pointInLasso } from './point-in-lasso';
export { strokeDabs } from './stroke-dabs';
