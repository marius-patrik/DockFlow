import { type Board, padPosition } from './board';
import { boardBounds } from './board-bounds';
import type { OutputFile } from './manufacturing';
import { f3 } from './manufacturing-outputs-f3';

/** ODB++ archive structure as path/content files (server zips to .tgz/.zip). */
export function odbPlusFiles(board: Board, projectName = 'dockflow'): OutputFile[] {
  const bounds = boardBounds(board);
  const layerDir = (name: string) => `steps/pcb/layers/${name.toLowerCase().replaceAll('.', '_')}`;
  const features = (layer: string) => {
    const lines = [`# ODB++ features ${layer}`, 'UNITS=MM'];
    for (const track of board.tracks.filter((t) => t.layer === layer)) {
      lines.push(
        `L ${f3(track.start[0])} ${f3(-track.start[1])} ${f3(track.end[0])} ${f3(-track.end[1])} ${f3(track.width)} P 0`,
      );
    }
    for (const fp of board.footprints) {
      for (const pad of fp.pads) {
        if (pad.type !== 'thru_hole' && fp.layer !== layer) continue;
        const [x, y] = padPosition(fp, pad);
        lines.push(`P ${f3(x)} ${f3(-y)} ${f3(pad.width)} P 0`);
      }
    }
    for (const via of board.vias) lines.push(`P ${f3(via.x)} ${f3(-via.y)} ${f3(via.size)} P 0`);
    return `${lines.join('\n')}\n`;
  };
  const matrix = board.layers
    .map(
      (layer, index) =>
        `LAYER {\n  ROW=${index + 1}\n  CONTEXT=BOARD\n  TYPE=${layer.name.endsWith('.Cu') ? 'SIGNAL' : 'DOCUMENT'}\n  NAME=${layer.name.toLowerCase().replaceAll('.', '_')}\n}`,
    )
    .join('\n');
  const components = board.footprints
    .filter((fp) => !fp.reference.startsWith('#'))
    .map(
      (fp) =>
        `CMP ${fp.layer === 'B.Cu' ? 'B' : 'T'} ${f3(fp.x)} ${f3(-fp.y)} ${fp.angle} ${fp.reference} ${fp.value} ${fp.libId}`,
    )
    .join('\n');
  const netlist = board.nets
    .filter((net) => net.id !== 0)
    .map((net) => {
      const pins = board.footprints.flatMap((fp) =>
        fp.pads.filter((pad) => pad.netId === net.id).map((pad) => `${fp.reference}.${pad.number}`),
      );
      return `${net.name} ${pins.join(' ')}`;
    })
    .join('\n');
  return [
    { filename: 'misc/info', content: `JOB_NAME=${projectName}\nUNITS=MM\nGENERATOR=Dockflow\n` },
    { filename: 'matrix/matrix', content: `${matrix}\n` },
    {
      filename: 'steps/pcb/stephdr',
      content: `X_DATUM=0\nY_DATUM=0\nX_SIZE=${f3(bounds.width)}\nY_SIZE=${f3(bounds.height)}\nTHICKNESS=${board.thickness}\n`,
    },
    ...['F.Cu', 'B.Cu', 'F.Mask', 'B.Mask', 'F.SilkS', 'B.SilkS', 'Edge.Cuts'].map((layer) => ({
      filename: `${layerDir(layer)}/features`,
      content: features(layer),
    })),
    { filename: 'steps/pcb/components', content: `${components}\n` },
    { filename: 'steps/pcb/netlist/cadnet', content: `${netlist}\n` },
    {
      filename: 'steps/pcb/profile',
      content: `S P 0\nOS ${f3(bounds.minX)} ${f3(-bounds.minY)}\nOS ${f3(bounds.minX + bounds.width)} ${f3(-bounds.minY)}\nOS ${f3(bounds.minX + bounds.width)} ${f3(-(bounds.minY + bounds.height))}\nOS ${f3(bounds.minX)} ${f3(-(bounds.minY + bounds.height))}\nOE\nSE\n`,
    },
  ];
}
