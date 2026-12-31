import type { Board } from '@dockflow/lib/pcb/board';
import type { OutputFile } from '@dockflow/lib/pcb/manufacturing';
import type { PlotOptions } from '@dockflow/lib/pcb/manufacturing-plots';
import { f3 } from '@dockflow/lib/pcb/manufacturing-plots-f3';
import { layerItems } from '@dockflow/lib/pcb/manufacturing-plots-layer-items';
import { transform } from '@dockflow/lib/pcb/manufacturing-plots-transform';

export function plotLayerPostScript(
  board: Board,
  layer: string,
  options: PlotOptions = {},
): OutputFile {
  const t = transform(board, options);
  const pt = 72 / 25.4;
  const lines = [
    '%!PS-Adobe-3.0',
    `%%Title: ${layer}`,
    '%%Creator: Dockflow',
    `%%BoundingBox: 0 0 ${Math.ceil(t.bounds.width * t.scale * pt)} ${Math.ceil(t.bounds.height * t.scale * pt)}`,
    '%%EndComments',
    `${pt} ${pt} scale`,
    `${f3(-t.bounds.minX * t.scale)} ${f3((t.bounds.minY + t.bounds.height) * t.scale)} translate`,
    '1 -1 scale',
    options.colour === false ? '0 setgray' : '0.2 0.2 0.8 setrgbcolor',
  ];
  for (const item of layerItems(board, layer)) {
    if (item.kind === 'line') {
      const [a, b] = item.points as [[number, number], [number, number]];
      lines.push(
        `${f3(item.width * t.scale)} setlinewidth`,
        'newpath',
        `${f3(t.x(a[0]))} ${f3(t.y(a[1]))} moveto`,
        `${f3(t.x(b[0]))} ${f3(t.y(b[1]))} lineto`,
        'stroke',
      );
    } else if (item.kind === 'rect') {
      const [a, b] = item.points as [[number, number], [number, number]];
      lines.push(
        `${f3(Math.min(t.x(a[0]), t.x(b[0])))} ${f3(t.y(a[1]))} ${f3(Math.abs(b[0] - a[0]) * t.scale)} ${f3(Math.abs(b[1] - a[1]) * t.scale)} rectfill`,
      );
    } else if (item.kind === 'circle') {
      const [c] = item.points as [[number, number]];
      lines.push(
        'newpath',
        `${f3(t.x(c[0]))} ${f3(t.y(c[1]))} ${f3((item.width / 2) * t.scale)} 0 360 arc`,
        item.filled ? 'fill' : 'stroke',
      );
    } else if (item.kind === 'text') {
      const [p] = item.points as [[number, number]];
      lines.push(
        '/Helvetica findfont 1.5 scalefont setfont',
        `${f3(t.x(p[0]))} ${f3(t.y(p[1]))} moveto`,
        `(${(item.text ?? '').replaceAll(/[()\\]/g, '')}) show`,
      );
    }
  }
  lines.push('showpage', '%%EOF', '');
  return { filename: `${layer.replaceAll('.', '_')}.ps`, content: lines.join('\n') };
}
