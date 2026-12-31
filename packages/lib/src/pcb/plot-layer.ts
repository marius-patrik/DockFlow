import type { Board } from '@dockflow/lib/pcb/board';
import type { OutputFile } from '@dockflow/lib/pcb/manufacturing';
import type { PlotFormat, PlotOptions } from '@dockflow/lib/pcb/manufacturing-plots';
import { plotLayerDxf } from '@dockflow/lib/pcb/plot-layer-dxf';
import { plotLayerHpgl } from '@dockflow/lib/pcb/plot-layer-hpgl';
import { plotLayerPdf } from '@dockflow/lib/pcb/plot-layer-pdf';
import { plotLayerPostScript } from '@dockflow/lib/pcb/plot-layer-post-script';
import { plotLayerSvg } from '@dockflow/lib/pcb/plot-layer-svg';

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
