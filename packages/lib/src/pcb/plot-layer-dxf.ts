import type { Board } from '@dockflow/lib/pcb/board';
import type { OutputFile } from '@dockflow/lib/pcb/manufacturing';
import type { PlotOptions } from '@dockflow/lib/pcb/manufacturing-plots';
import { f3 } from '@dockflow/lib/pcb/manufacturing-plots-f3';
import { layerItems } from '@dockflow/lib/pcb/manufacturing-plots-layer-items';
import { transform } from '@dockflow/lib/pcb/manufacturing-plots-transform';

export function plotLayerDxf(board: Board, layer: string, options: PlotOptions = {}): OutputFile {
  const t = transform(board, options);
  const lines = ['0', 'SECTION', '2', 'ENTITIES'];
  for (const item of layerItems(board, layer)) {
    if (item.kind === 'line' || item.kind === 'rect') {
      const [a, b] = item.points as [[number, number], [number, number]];
      const corners: Array<[[number, number], [number, number]]> =
        item.kind === 'line'
          ? [[a, b]]
          : [
              [a, [b[0], a[1]]],
              [[b[0], a[1]], b],
              [b, [a[0], b[1]]],
              [[a[0], b[1]], a],
            ];
      for (const [p, q] of corners) {
        lines.push(
          '0',
          'LINE',
          '8',
          layer,
          '10',
          f3(t.x(p[0])),
          '20',
          f3(-t.y(p[1])),
          '11',
          f3(t.x(q[0])),
          '21',
          f3(-t.y(q[1])),
        );
      }
    } else if (item.kind === 'circle') {
      const [c] = item.points as [[number, number]];
      lines.push(
        '0',
        'CIRCLE',
        '8',
        layer,
        '10',
        f3(t.x(c[0])),
        '20',
        f3(-t.y(c[1])),
        '40',
        f3((item.width / 2) * t.scale),
      );
    } else if (item.kind === 'text') {
      const [p] = item.points as [[number, number]];
      lines.push(
        '0',
        'TEXT',
        '8',
        layer,
        '10',
        f3(t.x(p[0])),
        '20',
        f3(-t.y(p[1])),
        '40',
        '1.5',
        '1',
        item.text ?? '',
      );
    }
  }
  lines.push('0', 'ENDSEC', '0', 'EOF', '');
  return { filename: `${layer.replaceAll('.', '_')}.dxf`, content: lines.join('\n') };
}
