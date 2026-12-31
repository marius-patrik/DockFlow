const _esc = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const _f3 = (value: number) => Number(value.toFixed(3)).toString();

// --- Vector layer plots -------------------------------------------------------
export interface PlotOptions {
  scale?: number | undefined;
  mirror?: boolean | undefined;
  colour?: boolean | undefined;
  side?: 'top' | 'bottom' | undefined;
}

export interface DrawItem {
  kind: 'line' | 'rect' | 'circle' | 'text' | 'polygon';
  points: Array<[number, number]>;
  width: number;
  text?: string | undefined;
  filled?: boolean | undefined;
}

export type PlotFormat = 'svg' | 'dxf' | 'hpgl' | 'ps' | 'pdf';
export { assemblyDrawing } from './assembly-drawing';
export { fabricationDrawing } from './fabrication-drawing';
export { pdfFromDrawItems } from './pdf-from-draw-items';
export { plotLayer } from './plot-layer';
