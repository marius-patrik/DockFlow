import type { PaintOptions } from './PaintPanel';

export const defaultPaintOptions = (): PaintOptions => ({
  fillColor: '#e03131',
  gapSize: 'small',
  gap: 6,
  builderGap: 0,
  mergeSameFill: true,
});
