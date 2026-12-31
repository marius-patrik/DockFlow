/** Part 3 of 3 — split from ../symbol-library.ts; entry re-exports all parts. */
import { atom } from '@dockflow/lib/pcb/atom';
import { formatNumber } from '@dockflow/lib/pcb/format-number';
import { list } from '@dockflow/lib/pcb/list';
import type { SList } from '@dockflow/lib/pcb/sexpr';
import { str } from '@dockflow/lib/pcb/str';
import type { SymbolGraphic } from '@dockflow/lib/pcb/symbol-library/symbol-library-types';

export function graphicToSexpr(graphic: SymbolGraphic): SList {
  const stroke = list(
    atom('stroke'),
    list(atom('width'), atom(0)),
    list(atom('type'), atom('default')),
  );
  const fill = list(atom('fill'), list(atom('type'), atom('none')));
  switch (graphic.type) {
    case 'rectangle':
      return list(
        atom('rectangle'),
        list(atom('start'), atom(formatNumber(graphic.x1)), atom(formatNumber(graphic.y1))),
        list(atom('end'), atom(formatNumber(graphic.x2)), atom(formatNumber(graphic.y2))),
        stroke,
        fill,
      );
    case 'line':
      return list(
        atom('polyline'),
        list(
          atom('pts'),
          ...graphic.points.map(([x, y]) =>
            list(atom('xy'), atom(formatNumber(x)), atom(formatNumber(y))),
          ),
        ),
        stroke,
        fill,
      );
    case 'circle':
      return list(
        atom('circle'),
        list(atom('center'), atom(formatNumber(graphic.x)), atom(formatNumber(graphic.y))),
        list(atom('radius'), atom(formatNumber(graphic.radius))),
        stroke,
        fill,
      );
    case 'arc': {
      const start: [number, number] = [
        graphic.x + graphic.radius * Math.cos((graphic.startAngle * Math.PI) / 180),
        graphic.y + graphic.radius * Math.sin((graphic.startAngle * Math.PI) / 180),
      ];
      const midAngle = ((graphic.startAngle + graphic.endAngle) / 2) * (Math.PI / 180);
      const mid: [number, number] = [
        graphic.x + graphic.radius * Math.cos(midAngle),
        graphic.y + graphic.radius * Math.sin(midAngle),
      ];
      const end: [number, number] = [
        graphic.x + graphic.radius * Math.cos((graphic.endAngle * Math.PI) / 180),
        graphic.y + graphic.radius * Math.sin((graphic.endAngle * Math.PI) / 180),
      ];
      const xy = (name: string, [x, y]: [number, number]) =>
        list(atom(name), atom(formatNumber(x)), atom(formatNumber(y)));
      return list(atom('arc'), xy('start', start), xy('mid', mid), xy('end', end), stroke, fill);
    }
    case 'text':
      return list(
        atom('text'),
        str(graphic.text),
        list(atom('at'), atom(formatNumber(graphic.x)), atom(formatNumber(graphic.y)), atom(0)),
        list(
          atom('effects'),
          list(
            atom('font'),
            list(atom('size'), atom(formatNumber(graphic.size)), atom(formatNumber(graphic.size))),
          ),
        ),
      );
  }
}
