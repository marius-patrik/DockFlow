import { type Board, LAYER_COLOURS } from '@dockflow/lib/pcb/board';
import type { OutputFile } from '@dockflow/lib/pcb/manufacturing';
import type { PlotOptions } from '@dockflow/lib/pcb/manufacturing-plots';
import { esc } from '@dockflow/lib/pcb/manufacturing-plots-esc';
import { f3 } from '@dockflow/lib/pcb/manufacturing-plots-f3';
import { layerItems } from '@dockflow/lib/pcb/manufacturing-plots-layer-items';
import { transform } from '@dockflow/lib/pcb/manufacturing-plots-transform';

export function plotLayerSvg(board: Board, layer: string, options: PlotOptions = {}): OutputFile {
  const t = transform(board, options);
  const colour = options.colour === false ? '#000000' : (LAYER_COLOURS[layer] ?? '#333333');
  const body = layerItems(board, layer)
    .map((item) => {
      if (item.kind === 'line') {
        const [a, b] = item.points as [[number, number], [number, number]];
        return `<line x1="${f3(t.x(a[0]))}" y1="${f3(t.y(a[1]))}" x2="${f3(t.x(b[0]))}" y2="${f3(t.y(b[1]))}" stroke="${colour}" stroke-width="${f3(item.width * t.scale)}" stroke-linecap="round"/>`;
      }
      if (item.kind === 'rect') {
        const [a, b] = item.points as [[number, number], [number, number]];
        return `<rect x="${f3(Math.min(t.x(a[0]), t.x(b[0])))}" y="${f3(t.y(a[1]))}" width="${f3(Math.abs(b[0] - a[0]) * t.scale)}" height="${f3(Math.abs(b[1] - a[1]) * t.scale)}" fill="${colour}"/>`;
      }
      if (item.kind === 'circle') {
        const [c] = item.points as [[number, number]];
        return `<circle cx="${f3(t.x(c[0]))}" cy="${f3(t.y(c[1]))}" r="${f3((item.width / 2) * t.scale)}" fill="${item.filled ? colour : 'none'}" stroke="${colour}" stroke-width="0.1"/>`;
      }
      if (item.kind === 'polygon') {
        const pts = item.points.map(([x, y]) => `${f3(t.x(x))},${f3(t.y(y))}`).join(' ');
        return `<polygon points="${pts}" fill="${colour}" fill-opacity="0.6"/>`;
      }
      const [p] = item.points as [[number, number]];
      return `<text x="${f3(t.x(p[0]))}" y="${f3(t.y(p[1]))}" font-size="1.5" fill="${colour}">${esc(item.text ?? '')}</text>`;
    })
    .join('\n');
  const w = Math.max(t.bounds.width * t.scale, 1);
  const h = Math.max(t.bounds.height * t.scale, 1);
  return {
    filename: `${layer.replaceAll('.', '_')}.svg`,
    content: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f3(t.bounds.minX * t.scale)} ${f3(t.bounds.minY * t.scale)} ${f3(w)} ${f3(h)}" width="${f3(w)}mm" height="${f3(h)}mm">\n<title>${esc(layer)}</title>\n${body}\n</svg>\n`,
  };
}
