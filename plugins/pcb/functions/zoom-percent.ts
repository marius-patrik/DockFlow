import { clampScale, type SchematicView } from './schematic-editor';

/** 100% = 1 mm at 96/25.4 px, matching the zoom-preset actual size. */
export function zoomPercent(view: SchematicView): number {
  return (clampScale(view.scale) / (96 / 25.4)) * 100;
}
