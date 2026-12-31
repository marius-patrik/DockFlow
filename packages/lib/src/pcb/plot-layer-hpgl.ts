import type { Board } from '@dockflow/lib/pcb/board';
import type { OutputFile } from '@dockflow/lib/pcb/manufacturing';
import type { PlotOptions } from '@dockflow/lib/pcb/manufacturing-plots';
import { layerItems } from '@dockflow/lib/pcb/manufacturing-plots-layer-items';
import { transform } from '@dockflow/lib/pcb/manufacturing-plots-transform';

export function plotLayerHpgl(board: Board, layer: string, options: PlotOptions = {}): OutputFile {
  const t = transform(board, options);
  const unit = 40 * t.scale; // HPGL plotter units per mm
  const commands = ['IN;', 'SP1;'];
  for (const item of layerItems(board, layer)) {
    if (item.kind === 'line') {
      const [a, b] = item.points as [[number, number], [number, number]];
      commands.push(`PU${Math.round(t.x(a[0]) * unit)},${Math.round(-t.y(a[1]) * unit)};`);
      commands.push(`PD${Math.round(t.x(b[0]) * unit)},${Math.round(-t.y(b[1]) * unit)};`);
    } else if (item.kind === 'circle') {
      const [c] = item.points as [[number, number]];
      commands.push(`PU${Math.round(t.x(c[0]) * unit)},${Math.round(-t.y(c[1]) * unit)};`);
      commands.push(`CI${Math.round((item.width / 2) * unit)};`);
    } else if (item.kind === 'text') {
      const [p] = item.points as [[number, number]];
      commands.push(`PU${Math.round(t.x(p[0]) * unit)},${Math.round(-t.y(p[1]) * unit)};`);
      commands.push(`LB${(item.text ?? '').replaceAll(';', '')}\x03`);
    }
  }
  commands.push('PU;', 'SP0;', '');
  return { filename: `${layer.replaceAll('.', '_')}.hpgl`, content: commands.join('\n') };
}
