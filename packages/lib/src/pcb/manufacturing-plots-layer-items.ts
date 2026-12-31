import { type Board, padPosition } from '@dockflow/lib/pcb/board';
import { expandGraphicForPlot } from '@dockflow/lib/pcb/board-graphics';
import type { DrawItem } from '@dockflow/lib/pcb/manufacturing-plots';

export function layerItems(board: Board, layer: string): DrawItem[] {
  const items: DrawItem[] = [];
  const side = layer.startsWith('B.') ? 'B.Cu' : 'F.Cu';
  for (const fp of board.footprints) {
    for (const pad of fp.pads) {
      const onLayer = layer.endsWith('.Cu')
        ? pad.type === 'thru_hole' || fp.layer === layer
        : fp.layer === side && pad.layers.includes(layer);
      if (!onLayer) continue;
      const [x, y] = padPosition(fp, pad);
      items.push(
        pad.shape === 'circle'
          ? { kind: 'circle', points: [[x, y]], width: pad.width, filled: true }
          : {
              kind: 'rect',
              points: [
                [x - pad.width / 2, y - pad.height / 2],
                [x + pad.width / 2, y + pad.height / 2],
              ],
              width: 0.05,
              filled: true,
            },
      );
    }
  }
  if (layer.endsWith('.Cu')) {
    for (const track of board.tracks.filter((t) => t.layer === layer)) {
      items.push({ kind: 'line', points: [track.start, track.end], width: track.width });
    }
    for (const via of board.vias) {
      items.push({ kind: 'circle', points: [[via.x, via.y]], width: via.size, filled: true });
    }
    for (const zone of board.zones) {
      const filled = (zone.filledPolygons ?? []).filter((entry) => entry.layer === layer);
      if (filled.length)
        for (const entry of filled)
          items.push({ kind: 'polygon', points: entry.polygon, width: 0.05, filled: true });
      else if ((zone.layers ?? [zone.layer]).includes(layer) && !zone.keepout?.copperPour)
        items.push({ kind: 'polygon', points: zone.polygon, width: 0.05, filled: true });
    }
  }
  for (const graphic of board.graphics
    .filter((g) => g.layer === layer)
    .flatMap(expandGraphicForPlot)) {
    if (graphic.kind === 'polygon' && graphic.polygon?.length) {
      items.push({
        kind: 'polygon',
        points: graphic.polygon,
        width: graphic.width,
        filled: graphic.filled,
      });
    } else if (graphic.kind === 'text') {
      items.push({
        kind: 'text',
        points: [graphic.start],
        width: graphic.width,
        text: graphic.text,
      });
    } else if (graphic.kind === 'circle') {
      items.push({
        kind: 'circle',
        points: [graphic.start],
        width: Math.abs(graphic.end[0] - graphic.start[0]) * 2,
      });
    } else {
      items.push({
        kind: graphic.kind as DrawItem['kind'],
        points: [graphic.start, graphic.end],
        width: graphic.width,
      });
    }
  }
  return items;
}
