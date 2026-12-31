import type { InkPoint, InkTool } from '@dockflow/plugin-slide/functions/slide-ink';
import { makeSlideShape, type SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import { inkBounds } from './ink-bounds';
import { simplifyInk } from './simplify-ink';

export function makeInkShape(
  points: InkPoint[],
  pen: { tool: InkTool; color: string; widthPt: number; opacity: number },
  closed = false,
): SlideShape {
  const simplified = simplifyInk(points);
  const b = inkBounds(simplified);
  return makeSlideShape({
    kind: 'ink',
    name: pen.tool === 'highlighter' ? 'Highlight' : 'Ink',
    ...b,
    inkTool: pen.tool,
    inkWidthPt: pen.widthPt,
    inkPoints: simplified,
    inkClosed: closed,
    lineColor: pen.color,
    color: pen.color,
    opacity: pen.opacity,
    fill: 'transparent',
    fillType: 'none',
    lineCap: 'round',
    lineJoin: 'round',
  });
}
