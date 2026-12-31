import type { Board, BoardGraphic } from '@dockflow/lib/pcb/board';
import { arcPoints } from '@dockflow/lib/pcb/board-graphics/arc-points';
import type { OutlineReport, Point } from '@dockflow/lib/pcb/board-graphics/board-graphics-types';
import { graphicEndpoints } from '@dockflow/lib/pcb/board-graphics/graphic-endpoints';
import { graphicLength } from '@dockflow/lib/pcb/board-graphics/graphic-length';

/** Analyse the Edge.Cuts outline: closed loops, area, perimeter, open ends. */
export function analyseOutline(board: Board): OutlineReport {
  const outline = board.graphics.filter(
    (g) => g.layer === 'Edge.Cuts' && ['line', 'arc', 'circle', 'rect', 'polygon'].includes(g.kind),
  );
  const key = (p: Point) => `${Math.round(p[0] * 1000)},${Math.round(p[1] * 1000)}`;
  const degree = new Map<string, { point: Point; count: number }>();
  let loops = 0;
  let area = 0;
  for (const graphic of outline) {
    if (graphic.kind === 'circle') {
      const r = Math.hypot(graphic.end[0] - graphic.start[0], graphic.end[1] - graphic.start[1]);
      loops += 1;
      area += Math.PI * r * r;
      continue;
    }
    const points = graphicEndpoints(graphic);
    if (graphic.kind === 'rect' || graphic.kind === 'polygon') {
      loops += 1;
      area += Math.abs(
        points.reduce((sum, p, i) => {
          const next = points[(i + 1) % points.length] as Point;
          return sum + p[0] * next[1] - next[0] * p[1];
        }, 0) / 2,
      );
      continue;
    }
    for (const endpoint of [graphic.start, graphic.end]) {
      const entry = degree.get(key(endpoint)) ?? { point: endpoint, count: 0 };
      entry.count += 1;
      degree.set(key(endpoint), entry);
    }
  }
  const openEnds = [...degree.values()].filter((e) => e.count % 2 === 1).map((e) => e.point);
  const chainItems = outline.filter((g) => g.kind === 'line' || g.kind === 'arc');
  if (chainItems.length > 0 && openEnds.length === 0) {
    loops += 1;
    // Order the chain for area when it is a single loop.
    const ordered: Point[] = [chainItems[0]?.start as Point];
    const used = new Set<number>();
    let current = chainItems[0]?.start as Point;
    for (let guard = 0; guard < chainItems.length; guard += 1) {
      const index = chainItems.findIndex(
        (g, i) => !used.has(i) && (key(g.start) === key(current) || key(g.end) === key(current)),
      );
      if (index < 0) break;
      used.add(index);
      const graphic = chainItems[index] as BoardGraphic;
      const forward = key(graphic.start) === key(current);
      const points = graphic.kind === 'arc' ? arcPoints(graphic, 32) : [graphic.start, graphic.end];
      const oriented = forward ? points : [...points].reverse();
      ordered.push(...oriented.slice(1));
      current = oriented[oriented.length - 1] as Point;
    }
    if (used.size === chainItems.length)
      area += Math.abs(
        ordered.reduce((sum, p, i) => {
          const next = ordered[(i + 1) % ordered.length] as Point;
          return sum + p[0] * next[1] - next[0] * p[1];
        }, 0) / 2,
      );
  }
  const perimeter = outline.reduce((sum, g) => sum + graphicLength(g), 0);
  const closed = outline.length > 0 && openEnds.length === 0;
  return {
    closed,
    loops,
    areaMm2: Math.round(area * 1000) / 1000,
    perimeterMm: Math.round(perimeter * 1000) / 1000,
    openEnds,
    items: outline.length,
    message:
      outline.length === 0
        ? 'No Edge.Cuts outline'
        : closed
          ? `Closed outline: ${loops} loop(s), ${area.toFixed(1)} mm², perimeter ${perimeter.toFixed(1)} mm`
          : `Outline open at ${openEnds.length} end(s)`,
  };
}
