/**
 * Per-layer vector plots + assembly/fabrication drawings (slice 15):
 * SVG/DXF/HPGL/PostScript/PDF layer plots with scale/mirror/colour, and
 * assembly (per side, DNP-aware) + fabrication (dimensions, stackup,
 * drill table) drawings. Pure functions over the board model.
 */
import { type Board, LAYER_COLOURS, padPosition } from './board';
import { expandGraphicForPlot } from './board-graphics';
import { boardBounds, type OutputFile } from './manufacturing';

const esc = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const f3 = (value: number) => Number(value.toFixed(3)).toString();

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
