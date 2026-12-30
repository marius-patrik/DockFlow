import type { Board } from './board';
import type { OutputFile } from './manufacturing';
import type { PlotFormat, PlotOptions } from './manufacturing-plots';
import { plotLayerDxf } from './plot-layer-dxf';
import { plotLayerHpgl } from './plot-layer-hpgl';
import { plotLayerPdf } from './plot-layer-pdf';
import { plotLayerPostScript } from './plot-layer-post-script';
import { plotLayerSvg } from './plot-layer-svg';

export function plotLayer(
  board: Board,
  layer: string,
  format: PlotFormat,
  options: PlotOptions = {},
): OutputFile {
  if (format === 'dxf') return plotLayerDxf(board, layer, options);
  if (format === 'hpgl') return plotLayerHpgl(board, layer, options);
  if (format === 'ps') return plotLayerPostScript(board, layer, options);
  if (format === 'pdf') return plotLayerPdf(board, layer, options);
  return plotLayerSvg(board, layer, options);
}
