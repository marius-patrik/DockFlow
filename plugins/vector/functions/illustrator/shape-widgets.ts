import type { Vec } from './model';
import { centre } from './shape-widgets-centre';
import { clamp } from './shape-widgets-clamp';
import { cornerPoint } from './shape-widgets-corner-point';
import { rad } from './shape-widgets-rad';
import type { ShapeNode } from './shapes';

export type ShapeWidgetKind =
  | 'corner'
  | 'pie-start'
  | 'pie-end'
  | 'polygon-sides'
  | 'polygon-radius'
  | 'star-inner'
  | 'line-start'
  | 'line-end'
  | 'transform';

export interface ShapeWidget {
  id: string;
  kind: ShapeWidgetKind;
  point: Vec;
  /** Corner index (corner) or handle name (transform: nw/n/ne/e/se/s/sw/w). */
  index?: number | undefined;
  handle?: string | undefined;
  label: string;
}

export interface ShapeWidgetDragOptions {
  alt?: boolean | undefined;
  shift?: boolean | undefined;
}

export const CORNERS = [
  { dx: 1, dy: 1, name: 'top-left' },
  { dx: -1, dy: 1, name: 'top-right' },
  { dx: -1, dy: -1, name: 'bottom-right' },
  { dx: 1, dy: -1, name: 'bottom-left' },
] as const;

function ellipsePoint(node: ShapeNode, deg: number): Vec {
  const c = centre(node);
  return {
    x: c.x + (node.width / 2) * Math.cos(rad(deg)),
    y: c.y + (node.height / 2) * Math.sin(rad(deg)),
  };
}

/** Every canvas widget for a live shape, in hit-test priority order. */
export function shapeWidgets(node: ShapeNode): ShapeWidget[] {
  const widgets: ShapeWidget[] = [];
  const c = centre(node);
  if (node.shape === 'rect') {
    const maxR = Math.min(node.width, node.height) / 2;
    CORNERS.forEach((corner, index) => {
      const origin = cornerPoint(node, index);
      const inset = clamp(node.live?.cornerRadii?.[index] ?? 0, 0, maxR);
      widgets.push({
        id: `corner-${index}`,
        kind: 'corner',
        index,
        point: {
          x: origin.x + corner.dx * Math.max(inset, 6),
          y: origin.y + corner.dy * Math.max(inset, 6),
        },
        label: `${corner.name} corner radius (drag; click cycles type)`,
      });
    });
  } else if (node.shape === 'ellipse') {
    const start = node.live?.pieStart ?? 0;
    const end = node.live?.pieEnd ?? 360;
    widgets.push(
      {
        id: 'pie-start',
        kind: 'pie-start',
        point: ellipsePoint(node, start),
        label: 'Pie start angle (Alt mirrors)',
      },
      {
        id: 'pie-end',
        kind: 'pie-end',
        point: ellipsePoint(node, end % 360),
        label: 'Pie end angle (Alt mirrors)',
      },
    );
  } else if (node.shape === 'polygon') {
    const sides = Math.max(3, Math.round(node.sides ?? 6));
    const top = { x: c.x, y: node.y };
    if (node.live?.starInnerRatio !== undefined) {
      const ratio = node.live.starInnerRatio;
      const angle = -Math.PI / 2 + Math.PI / sides;
      widgets.push({
        id: 'star-inner',
        kind: 'star-inner',
        point: {
          x: c.x + (node.width / 2) * ratio * Math.cos(angle),
          y: c.y + (node.height / 2) * ratio * Math.sin(angle),
        },
        label: 'Star inner radius (Alt straight sides)',
      });
    } else {
      widgets.push(
        {
          id: 'polygon-sides',
          kind: 'polygon-sides',
          point: { x: top.x, y: top.y - 14 },
          label: 'Polygon sides (drag up/down)',
        },
        {
          id: 'polygon-radius',
          kind: 'polygon-radius',
          point: {
            x: top.x,
            y: top.y + clamp(node.live?.cornerRadii?.[0] ?? 0, 0, node.height / 2),
          },
          label: 'Polygon corner radius',
        },
      );
    }
  } else if (node.shape === 'line') {
    widgets.push(
      {
        id: 'line-start',
        kind: 'line-start',
        point: { x: node.x, y: node.y },
        label: 'Line start (length/angle)',
      },
      {
        id: 'line-end',
        kind: 'line-end',
        point: { x: node.x + node.width, y: node.y + node.height },
        label: 'Line end (length/angle, Shift 45°)',
      },
    );
  }
  // Bounding-box transform widgets on every shape kind.
  const handles: Array<[string, number, number]> = [
    ['nw', node.x, node.y],
    ['n', c.x, node.y],
    ['ne', node.x + node.width, node.y],
    ['e', node.x + node.width, c.y],
    ['se', node.x + node.width, node.y + node.height],
    ['s', c.x, node.y + node.height],
    ['sw', node.x, node.y + node.height],
    ['w', node.x, c.y],
  ];
  for (const [handle, x, y] of handles) {
    widgets.push({
      id: `transform-${handle}`,
      kind: 'transform',
      handle,
      point: { x, y },
      label: `Transform ${handle} (Shift proportional, Alt from centre)`,
    });
  }
  return widgets;
}
