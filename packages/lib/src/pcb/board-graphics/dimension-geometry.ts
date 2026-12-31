import type { BoardGraphic } from '@dockflow/lib/pcb/board';
import {
  type DimensionGeometry,
  type Point,
  UNIT_FACTOR,
} from '@dockflow/lib/pcb/board-graphics/board-graphics-types';
import { normalizeDimension } from '@dockflow/lib/pcb/board-graphics/normalize-dimension';

/** Dimension value + drawing geometry for every dimension kind. */
export function dimensionGeometry(graphic: BoardGraphic): DimensionGeometry {
  const d = normalizeDimension(graphic.dimension);
  const { start, end } = graphic;
  const format = (mm: number) =>
    `${d.prefix ?? ''}${(mm * UNIT_FACTOR[d.units]).toFixed(d.precision)}${d.suffix ?? ''}`;
  if (d.kind === 'leader') {
    const shoulder: Point = [end[0] + 5, end[1]];
    return {
      value: Math.hypot(end[0] - start[0], end[1] - start[1]),
      text: graphic.text ?? '',
      lines: [
        [start, end],
        [end, shoulder],
      ],
      arrows: [{ tip: start, angle: Math.atan2(start[1] - end[1], start[0] - end[0]) }],
      textAt: [shoulder[0] + 1, shoulder[1]],
      textAngle: 0,
    };
  }
  if (d.kind === 'radial') {
    const radius = Math.hypot(end[0] - start[0], end[1] - start[1]);
    const angle = Math.atan2(end[1] - start[1], end[0] - start[0]);
    const outside: Point = [
      end[0] + Math.cos(angle) * d.height,
      end[1] + Math.sin(angle) * d.height,
    ];
    return {
      value: radius,
      text: `R${format(radius)}`,
      lines: [[start, outside]],
      arrows: [{ tip: end, angle }],
      textAt: outside,
      textAngle: 0,
    };
  }
  if (d.kind === 'angular') {
    const third = d.third ?? end;
    const a1 = Math.atan2(end[1] - start[1], end[0] - start[0]);
    const a2 = Math.atan2(third[1] - start[1], third[0] - start[0]);
    let sweep = a2 - a1;
    while (sweep <= -Math.PI) sweep += Math.PI * 2;
    while (sweep > Math.PI) sweep -= Math.PI * 2;
    const radius = Math.abs(d.height) || 10;
    const arc: Array<[Point, Point]> = [];
    for (let i = 0; i < 24; i += 1) {
      const t1 = a1 + (sweep * i) / 24;
      const t2 = a1 + (sweep * (i + 1)) / 24;
      arc.push([
        [start[0] + radius * Math.cos(t1), start[1] + radius * Math.sin(t1)],
        [start[0] + radius * Math.cos(t2), start[1] + radius * Math.sin(t2)],
      ]);
    }
    const midAngle = a1 + sweep / 2;
    return {
      value: Math.abs((sweep * 180) / Math.PI),
      text: `${d.prefix ?? ''}${Math.abs((sweep * 180) / Math.PI).toFixed(d.precision)}°${d.suffix ?? ''}`,
      lines: [[[start[0], start[1]], end], [[start[0], start[1]], third], ...arc],
      arrows: [
        {
          tip: [start[0] + radius * Math.cos(a2), start[1] + radius * Math.sin(a2)],
          angle: a2 + (sweep > 0 ? Math.PI / 2 : -Math.PI / 2),
        },
      ],
      textAt: [
        start[0] + (radius + 2) * Math.cos(midAngle),
        start[1] + (radius + 2) * Math.sin(midAngle),
      ],
      textAngle: 0,
    };
  }
  // Aligned / orthogonal share the offset dimension-line construction.
  const measured: [Point, Point] =
    d.kind === 'orthogonal'
      ? d.axis === 'y'
        ? [start, [start[0], end[1]]]
        : [start, [end[0], start[1]]]
      : [start, end];
  const [a, b] = measured;
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const dir: Point = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
  const normal: Point = [-dir[1], dir[0]];
  const a2: Point = [a[0] + normal[0] * d.height, a[1] + normal[1] * d.height];
  const b2: Point = [b[0] + normal[0] * d.height, b[1] + normal[1] * d.height];
  const textT = d.textPosition === 'start' ? 0 : d.textPosition === 'end' ? 1 : 0.5;
  return {
    value: length,
    text: format(length),
    lines: [
      [a, a2],
      [b, b2],
      [a2, b2],
    ],
    arrows: [
      { tip: a2, angle: Math.atan2(-dir[1], -dir[0]) },
      { tip: b2, angle: Math.atan2(dir[1], dir[0]) },
    ],
    textAt: [a2[0] + (b2[0] - a2[0]) * textT, a2[1] + (b2[1] - a2[1]) * textT],
    textAngle: (Math.atan2(dir[1], dir[0]) * 180) / Math.PI,
  };
}
