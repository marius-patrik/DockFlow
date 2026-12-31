import { type Board, padPosition } from '@dockflow/lib/pcb/board';
import { expandGraphicForPlot } from '@dockflow/lib/pcb/board-graphics';
import {
  FAB_LAYERS,
  type GerberOptions,
  type GerberPlotOptions,
  GerberWriter,
  type OutputFile,
} from '@dockflow/lib/pcb/manufacturing';

function plotLayer(board: Board, layer: string, options: GerberPlotOptions = {}): string {
  const writer = new GerberWriter(options);
  const side = layer.startsWith('B.') ? 'B.Cu' : 'F.Cu';
  const isCopper = layer === 'F.Cu' || layer === 'B.Cu';
  const isMask = layer.endsWith('.Mask');
  const isPaste = layer.endsWith('.Paste');

  for (const footprint of board.footprints) {
    for (const pad of footprint.pads) {
      const padSide = pad.type === 'thru_hole' ? side : footprint.layer;
      const onLayer =
        (isCopper && (pad.type === 'thru_hole' || padSide === layer)) ||
        ((isMask || isPaste) &&
          padSide === side &&
          pad.layers.some((l) => l.endsWith(isMask ? '.Mask' : '.Paste')));
      if (!onLayer) continue;
      const [x, y] = padPosition(footprint, pad);
      const expansion = isMask ? 0.1 : 0;
      writer.flash(pad.shape, pad.width + expansion, pad.height + expansion, x, y);
    }
  }
  if (isCopper) {
    for (const track of board.tracks.filter((t) => t.layer === layer)) {
      writer.draw(track.start[0], track.start[1], track.end[0], track.end[1], track.width);
    }
    for (const via of board.vias) writer.flash('circle', via.size, via.size, via.x, via.y);
    for (const zone of board.zones) {
      const filled = (zone.filledPolygons ?? []).filter((entry) => entry.layer === layer);
      if (filled.length) for (const entry of filled) writer.region(entry.polygon);
      else if ((zone.layers ?? [zone.layer]).includes(layer) && !zone.keepout?.copperPour)
        writer.region(zone.polygon);
    }
  }
  for (const graphic of board.graphics
    .filter((g) => g.layer === layer)
    .flatMap(expandGraphicForPlot)) {
    if (graphic.kind === 'polygon' && graphic.polygon?.length) {
      if (graphic.filled) writer.region(graphic.polygon);
      else
        graphic.polygon.forEach((point, i) => {
          const next = graphic.polygon?.[(i + 1) % (graphic.polygon?.length ?? 1)] ?? point;
          writer.draw(point[0], point[1], next[0], next[1], graphic.width || 0.1);
        });
    } else if (graphic.kind === 'line') {
      writer.draw(
        graphic.start[0],
        graphic.start[1],
        graphic.end[0],
        graphic.end[1],
        graphic.width,
      );
    } else if (graphic.kind === 'rect') {
      const [x1, y1] = graphic.start;
      const [x2, y2] = graphic.end;
      writer.draw(x1, y1, x2, y1, graphic.width);
      writer.draw(x2, y1, x2, y2, graphic.width);
      writer.draw(x2, y2, x1, y2, graphic.width);
      writer.draw(x1, y2, x1, y1, graphic.width);
    } else if (graphic.kind === 'circle') {
      const radius = Math.abs(graphic.end[0] - graphic.start[0]);
      writer.circleOutline(graphic.start[0], graphic.start[1], radius, graphic.width);
    }
    // Text graphics carry no stroke geometry in the model; reference/value
    // silk text is a later slice (vector font), noted in the plan.
  }
  const meta = FAB_LAYERS.find((entry) => entry.layer === layer);
  return writer.render(meta?.fileFunction ?? 'Other');
}

/** One Gerber file per fabrication layer (KiCad naming: `<project>-<layer>.gbr`). */
export function plotGerbers(board: Board, options: GerberOptions = {}): OutputFile[] {
  const project = options.projectName ?? 'dockflow';
  const layers = FAB_LAYERS.filter(
    (entry) => !options.layers || options.layers.includes(entry.layer),
  );
  return layers.map((entry) => ({
    filename: `${project}-${entry.suffix}.gbr`,
    content: plotLayer(board, entry.layer, options),
  }));
}
