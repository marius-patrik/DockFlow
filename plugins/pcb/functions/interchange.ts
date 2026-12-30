import type { Board } from './board';
import type { ConversionReport } from './import-export';

/* ------------------------------------------------------------------ */
export const DXF_UNIT_MM: Record<number, number> = {
  1: 25.4, // inch
  2: 304.8, // feet
  4: 1, // mm
  5: 10, // cm
  6: 1000, // m
  8: 0.0254, // mil
  9: 0.001, // micron
};

export interface DxfImportOptions {
  /** Target KiCad layer for every entity (default: map DXF layer names). */
  layer?: string | undefined;
  /** Extra scale factor on top of unit conversion. */
  scale?: number | undefined;
  origin?: [number, number] | undefined;
}

/* ------------------------------------------------------------------ */
export interface Box3 {
  name: string;
  min: [number, number, number];
  max: [number, number, number];
}

/* ------------------------------------------------------------------ */
export interface ImageImport {
  format: 'png' | 'jpeg' | 'gif' | 'bmp';
  widthPx: number;
  heightPx: number;
  widthMm: number;
  heightMm: number;
  graphics: Board['graphics'];
  report: ConversionReport;
}
