import type { TraceOptions } from './trace';

export const defaultTraceOptions = (): TraceOptions => ({
  mode: 'color',
  colors: 16,
  paths: 50,
  corners: 50,
  noise: 10,
  method: 'abutting',
  ignoreWhite: false,
  snapCurvesToLines: false,
  createFills: true,
  createStrokes: false,
  palette: 'automatic',
  threshold: 128,
});
