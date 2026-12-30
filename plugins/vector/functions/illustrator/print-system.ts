import type { VectorNode } from './model';
import type { PrintPlacement, PrintSettings, ResolvedPrintSettings } from './prepress';

export const MEDIA_PRESETS: { id: string; label: string; width: number; height: number }[] = [
  { id: 'a5', label: 'A5', width: 420, height: 595 },
  { id: 'a4', label: 'A4', width: 595, height: 842 },
  { id: 'a3', label: 'A3', width: 842, height: 1191 },
  { id: 'letter', label: 'Letter', width: 612, height: 792 },
  { id: 'legal', label: 'Legal', width: 612, height: 1008 },
  { id: 'tabloid', label: 'Tabloid', width: 792, height: 1224 },
];

export const PLACEMENTS: PrintPlacement[] = [
  'top-left',
  'top-center',
  'top-right',
  'middle-left',
  'center',
  'middle-right',
  'bottom-left',
  'bottom-center',
  'bottom-right',
];

export interface ScreeningRow {
  plate: string;
  kind: 'process' | 'spot';
  frequencyLpi: number;
  angle: number;
  spotFunction: string;
  resolutionDpi: number;
  mode: 'host' | 'in-rip';
}

export const PROCESS_ANGLES: Record<string, number> = {
  Cyan: 15,
  Magenta: 75,
  Yellow: 0,
  Black: 45,
};

export interface FlattenerRegion {
  nodeId: string;
  name: string;
  reasons: string[];
  bounds: { x: number; y: number; width: number; height: number };
  /** 0..100 complexity from reasons + area share; drives the preview list. */
  complexity: number;
  /** Zoom that fits this region in a 320pt preview (Flattener Preview). */
  fitZoom: number;
}

export const FLATTENER_PPI: Record<PrintSettings['flattener'], number> = {
  low: 72,
  medium: 150,
  high: 300,
};

export interface PrintPreset {
  id: string;
  name: string;
  settings: ResolvedPrintSettings;
}

export const MAX_PRESETS = 100;

export interface ObjectAttributes {
  nodeId: string;
  name: string;
  kind: VectorNode['kind'];
  /** Per appearance item (fill/stroke rows), panel order. */
  items: { id: string; kind: 'fill' | 'stroke'; overprint: boolean }[];
  knockout: boolean;
  knockoutGroup: boolean;
  hyperlink: string;
  /** Image-map area derives from the hyperlink in web export (§22). */
  imageMap: boolean;
}

export interface AttributesPatch {
  /** Set overprint on every fill/stroke item, or one item by id. */
  overprint?: boolean | undefined;
  overprintItemId?: string | undefined;
  knockout?: boolean | undefined;
  knockoutGroup?: boolean | undefined;
  hyperlink?: string | undefined;
}
export { flattenerRegions } from './flattener-regions';
