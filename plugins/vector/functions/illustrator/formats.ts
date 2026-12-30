import { paintBaseColor } from './appearance';
import { evaluateDocument } from './evaluate';
import {
  createDocument,
  defaultAppearance,
  fillItem,
  flattenSubpath,
  newId,
  nodeSubpaths,
  type Subpath,
  solidPaint,
  strokeItem,
  type VectorDocument,
  type VectorNode,
} from './model';
import { type PrintSettings, printerMarks } from './prepress';
import { cmykForVectorExport, type VectorBlackExport } from './resolve-vector-black-export';
/** EPS + DXF codecs (slice 7, parity §26). Pure string transforms over
 * the evaluated artwork, so EPS/DXF export matches the renderer, SVG
 * and PDF output. Import returns an itemised conversion report —
 * approximations are named, never silent. */

export interface ImportReport {
  format: string;
  objects: number;
  conversions: string[];
}

export const ACI: [number, string][] = [
  [1, '#ff0000'],
  [2, '#ffff00'],
  [3, '#00ff00'],
  [4, '#00ffff'],
  [5, '#0000ff'],
  [6, '#ff00ff'],
  [7, '#ffffff'],
  [8, '#808080'],
  [9, '#c0c0c0'],
  [30, '#ff7f00'],
  [150, '#007fff'],
  [92, '#7fff00'],
];
export { exportEps } from './export-eps';
