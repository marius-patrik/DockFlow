import type { Schematic } from '@dockflow/lib/pcb/schematic';
import { normalizePageSetup } from '@dockflow/lib/pcb/schematic-graphics/normalize-page-setup';
import type {
  GraphicOp,
  SchematicGraphic,
} from '@dockflow/lib/pcb/schematic-graphics/schematic-graphics-types';

export function applyGraphicOp(schematic: Schematic, op: GraphicOp): Schematic {
  const next: Schematic = { ...schematic, graphics: [...schematic.graphics] };
  if (op.type === 'add') next.graphics.push(op.graphic);
  else if (op.type === 'delete') next.graphics = next.graphics.filter((g) => g.uuid !== op.uuid);
  else if (op.type === 'update') {
    next.graphics = next.graphics.map((g) =>
      g.uuid === op.uuid
        ? ({ ...g, ...op.patch, uuid: g.uuid, kind: g.kind } as SchematicGraphic)
        : g,
    );
  } else if (op.type === 'move') {
    next.graphics = next.graphics.map((g) => {
      if (g.uuid !== op.uuid) return g;
      if (g.kind === 'polyline' || g.kind === 'bezier')
        return { ...g, points: g.points.map(([x, y]): [number, number] => [x + op.dx, y + op.dy]) };
      if (g.kind === 'arc')
        return {
          ...g,
          start: [g.start[0] + op.dx, g.start[1] + op.dy],
          mid: [g.mid[0] + op.dx, g.mid[1] + op.dy],
          end: [g.end[0] + op.dx, g.end[1] + op.dy],
        };
      if (
        g.kind === 'text' ||
        g.kind === 'text_box' ||
        g.kind === 'rectangle' ||
        g.kind === 'circle' ||
        g.kind === 'image' ||
        g.kind === 'table'
      )
        return { ...g, x: g.x + op.dx, y: g.y + op.dy };
      return g;
    });
  } else if (op.type === 'tableCell') {
    next.graphics = next.graphics.map((g) =>
      g.kind === 'table' && g.uuid === op.uuid
        ? { ...g, cells: g.cells.map((c, i) => (i === op.index ? { ...c, text: op.text } : c)) }
        : g,
    );
  } else if (op.type === 'pageSetup') {
    next.pageSetup = normalizePageSetup({
      ...schematic.pageSetup,
      ...op.setup,
      titleBlock: { ...schematic.pageSetup.titleBlock, ...op.setup.titleBlock },
    });
    next.paper = next.pageSetup.paper;
  }
  return next;
}
