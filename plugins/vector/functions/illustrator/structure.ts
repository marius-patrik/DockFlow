import type { LayerDef } from './model';

export type { Rect } from './artboard-view';

export const MAX_ARTBOARDS = 1000;

/** Built-in artboard presets (points; screen presets are px = pt). */
export const ARTBOARD_PRESETS: [
  { name: string; width: number; height: number },
  ...{ name: string; width: number; height: number }[],
] = [
  { name: 'A5', width: 420, height: 595 },
  { name: 'A4', width: 595, height: 842 },
  { name: 'A3', width: 842, height: 1191 },
  { name: 'Letter', width: 612, height: 792 },
  { name: 'Legal', width: 612, height: 1008 },
  { name: 'Tabloid', width: 792, height: 1224 },
  { name: 'HD 1080p', width: 1920, height: 1080 },
  { name: 'HD 720p', width: 1280, height: 720 },
  { name: 'iPhone', width: 390, height: 844 },
  { name: 'iPhone Max', width: 430, height: 932 },
  { name: 'iPad', width: 820, height: 1180 },
  { name: 'Square', width: 1080, height: 1080 },
];

export interface LayerTreeRow {
  layer: LayerDef;
  depth: number;
  nodeCount: number;
  selectedCount: number;
}

export const LAYER_COLORS: [string, ...string[]] = [
  '#4f8ff7',
  '#e03131',
  '#2f9e44',
  '#f08c00',
  '#7048e8',
  '#e64980',
  '#0ca678',
];
export { boundsOf } from './bounds-of';
export { effectiveLayerState } from './effective-layer-state';
