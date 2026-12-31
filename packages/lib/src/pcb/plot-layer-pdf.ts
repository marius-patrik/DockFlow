import type { Board } from '@dockflow/lib/pcb/board';
import type { OutputFile } from '@dockflow/lib/pcb/manufacturing';
import type { PlotOptions } from '@dockflow/lib/pcb/manufacturing-plots';
import { layerItems } from '@dockflow/lib/pcb/manufacturing-plots-layer-items';
import { transform } from '@dockflow/lib/pcb/manufacturing-plots-transform';
import { pdfFromDrawItems } from '@dockflow/lib/pcb/pdf-from-draw-items';

export function plotLayerPdf(board: Board, layer: string, options: PlotOptions = {}): OutputFile {
  const t = transform(board, options);
  const items = layerItems(board, layer);
  const content = pdfFromDrawItems(
    layer,
    Math.max(t.bounds.width * t.scale, 10),
    Math.max(t.bounds.height * t.scale, 10),
    (api) => {
      for (const item of items) {
        if (item.kind === 'line') {
          const [a, b] = item.points as [[number, number], [number, number]];
          api.line(
            t.x(a[0]) - t.bounds.minX * t.scale,
            t.y(a[1]) - t.bounds.minY * t.scale,
            t.x(b[0]) - t.bounds.minX * t.scale,
            t.y(b[1]) - t.bounds.minY * t.scale,
            item.width * t.scale,
          );
        } else if (item.kind === 'rect') {
          const [a, b] = item.points as [[number, number], [number, number]];
          api.rect(
            Math.min(t.x(a[0]), t.x(b[0])) - t.bounds.minX * t.scale,
            t.y(a[1]) - t.bounds.minY * t.scale,
            Math.abs(b[0] - a[0]) * t.scale,
            Math.abs(b[1] - a[1]) * t.scale,
            true,
          );
        } else if (item.kind === 'circle') {
          const [c] = item.points as [[number, number]];
          api.circle(
            t.x(c[0]) - t.bounds.minX * t.scale,
            t.y(c[1]) - t.bounds.minY * t.scale,
            (item.width / 2) * t.scale,
            !!item.filled,
          );
        } else if (item.kind === 'text') {
          const [p] = item.points as [[number, number]];
          api.text(
            t.x(p[0]) - t.bounds.minX * t.scale,
            t.y(p[1]) - t.bounds.minY * t.scale,
            1.5,
            item.text ?? '',
          );
        }
      }
    },
  );
  return { filename: `${layer.replaceAll('.', '_')}.pdf`, content };
}
