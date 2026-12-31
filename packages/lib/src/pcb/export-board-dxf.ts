import type { Board } from '@dockflow/lib/pcb/board';
import { f3 } from '@dockflow/lib/pcb/interchange-f3';
import type { OutputFile } from '@dockflow/lib/pcb/manufacturing';
import { plotLayerDxf } from '@dockflow/lib/pcb/plot-layer-dxf';

/** DXF export of board layers with units + origin header. */
export function exportBoardDxf(
  board: Board,
  options: {
    layers?: string[] | undefined;
    units?: 'mm' | 'inch' | undefined;
    origin?: [number, number] | undefined;
  } = {},
): OutputFile[] {
  const layers = options.layers ?? ['Edge.Cuts', 'F.Cu', 'B.Cu', 'F.SilkS', 'B.SilkS'];
  const unitScale = options.units === 'inch' ? 1 / 25.4 : 1;
  const insunits = options.units === 'inch' ? 1 : 4;
  const [ox, oy] = options.origin ?? [0, 0];
  return layers.map((layer) => {
    const plotted = plotLayerDxf(board, layer, { scale: unitScale });
    // Shift coordinates by origin and add a HEADER with $INSUNITS.
    const shifted = plotted.content
      .split('\n')
      .map((line, index, all) => {
        const code = all[index - 1]?.trim();
        const value = Number(line);
        if (!Number.isFinite(value)) return line;
        if (code === '10' || code === '11') return f3(value - ox * unitScale);
        if (code === '20' || code === '21') return f3(value + oy * unitScale);
        return line;
      })
      .join('\n');
    const header = [
      '0',
      'SECTION',
      '2',
      'HEADER',
      '9',
      '$INSUNITS',
      '70',
      String(insunits),
      '0',
      'ENDSEC',
      '',
    ].join('\n');
    return { filename: plotted.filename, content: header + shifted };
  });
}
