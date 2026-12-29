/**
 * Canvas Live Shape widgets (parity §4, slice 17). Pure descriptors,
 * hit-testing and drag application over the live shape node, shared
 * client/server: rectangle corner widgets (drag radius, click cycles
 * corner type), ellipse pie start/end (Alt mirrors symmetrically),
 * polygon side-count + corner-radius, star inner radius (Alt snaps
 * to straight sides), line endpoint length/angle, and bounding-box
 * transform widgets. Star-creation Ctrl/Alt maths lives here too.
 */
import type { Vec } from './model';
import { type ShapeNode, transformLiveShape, updateLiveShape } from './shapes';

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

const clamp = (n: number, lo: number, hi: number) =>
  Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo;
const rad = (deg: number) => (deg * Math.PI) / 180;
const degOf = (v: Vec) => ((Math.atan2(v.y, v.x) * 180) / Math.PI + 360) % 360;

/** Inner/outer ratio at which star sides run straight between points. */
export function starStraightSideRatio(points: number): number {
  return Math.cos(Math.PI / Math.max(3, Math.round(points)));
}

function centre(node: ShapeNode): Vec {
  return { x: node.x + node.width / 2, y: node.y + node.height / 2 };
}

function ellipsePoint(node: ShapeNode, deg: number): Vec {
  const c = centre(node);
  return {
    x: c.x + (node.width / 2) * Math.cos(rad(deg)),
    y: c.y + (node.height / 2) * Math.sin(rad(deg)),
  };
}

const CORNERS = [
  { dx: 1, dy: 1, name: 'top-left' },
  { dx: -1, dy: 1, name: 'top-right' },
  { dx: -1, dy: -1, name: 'bottom-right' },
  { dx: 1, dy: -1, name: 'bottom-left' },
] as const;

function cornerPoint(node: ShapeNode, index: number): Vec {
  const cx = index === 1 || index === 2 ? node.x + node.width : node.x;
  const cy = index >= 2 ? node.y + node.height : node.y;
  return { x: cx, y: cy };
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

/** Nearest widget within tolerance; live-shape widgets win ties. */
export function hitShapeWidget(
  node: ShapeNode,
  point: Vec,
  tolerance: number,
): ShapeWidget | undefined {
  let best: ShapeWidget | undefined;
  let bestDistance = tolerance;
  for (const widget of shapeWidgets(node)) {
    const distance = Math.hypot(widget.point.x - point.x, widget.point.y - point.y);
    if (distance <= bestDistance) {
      best = widget;
      bestDistance = distance;
    }
  }
  return best;
}

/** Clicking a corner widget cycles round → inverted → chamfer. */
export function cycleShapeCornerType(node: ShapeNode, index: number): ShapeNode {
  const types = [
    ...(node.live?.cornerTypes ?? ['round', 'round', 'round', 'round']),
  ] as NonNullable<ShapeNode['live']>['cornerTypes'];
  const order = ['round', 'inverted', 'chamfer'] as const;
  const current = types?.[index] ?? 'round';
  if (types) types[index] = order[(order.indexOf(current) + 1) % order.length] ?? 'round';
  const radii = node.live?.cornerRadii ?? [0, 0, 0, 0];
  return updateLiveShape(node, {
    cornerTypes: types,
    cornerRadii:
      (radii[index] ?? 0) > 0
        ? radii
        : (radii.map((r, i) =>
            i === index ? Math.min(node.width, node.height) / 8 : r,
          ) as typeof radii),
  });
}

function dragCorner(node: ShapeNode, index: number, point: Vec): ShapeNode {
  const corner = CORNERS[index] ?? CORNERS[0];
  const origin = cornerPoint(node, index);
  const maxR = Math.min(node.width, node.height) / 2;
  const radius = clamp(
    Math.max((point.x - origin.x) * corner.dx, (point.y - origin.y) * corner.dy),
    0,
    maxR,
  );
  const radii = [...(node.live?.cornerRadii ?? [0, 0, 0, 0])] as [number, number, number, number];
  radii[index] = radius;
  return updateLiveShape(node, { cornerRadii: radii });
}

function dragPie(
  node: ShapeNode,
  which: 'pie-start' | 'pie-end',
  point: Vec,
  options: ShapeWidgetDragOptions,
): ShapeNode {
  const c = centre(node);
  // Angle in ellipse parameter space so the widget tracks the pointer.
  const angle = degOf({
    x: (point.x - c.x) / Math.max(1, node.width / 2),
    y: (point.y - c.y) / Math.max(1, node.height / 2),
  });
  const start = node.live?.pieStart ?? 0;
  const end = node.live?.pieEnd ?? 360;
  if (options.alt) {
    // Symmetric wedge about the horizontal axis through the centre.
    return which === 'pie-end'
      ? updateLiveShape(node, { pieStart: (360 - angle) % 360, pieEnd: angle })
      : updateLiveShape(node, { pieStart: angle, pieEnd: (360 - angle) % 360 });
  }
  return which === 'pie-start'
    ? updateLiveShape(node, { pieStart: angle, pieEnd: end })
    : updateLiveShape(node, { pieStart: start, pieEnd: angle });
}

/** One axis of a transform-widget drag: scale + new origin. */
function transformAxis(
  handleSide: boolean,
  negativeSide: boolean,
  anchor: number,
  startHandle: number,
  point: number,
  size: number,
  origin: number,
  centreOrigin: number,
  fromCentre: boolean,
): { scale: number; origin: number; size: number } {
  const scale = handleSide ? (point - anchor) / (startHandle - anchor || 1) : 1;
  const nextSize = Math.max(0.01, size * Math.abs(scale));
  if (fromCentre) return { scale, origin: centreOrigin - nextSize / 2, size: nextSize };
  if (!handleSide) return { scale, origin, size: nextSize };
  // Anchor edge stays put; flipping past it mirrors the box across it.
  const flipped = scale < 0;
  const nextOrigin = negativeSide !== flipped ? anchor - nextSize : anchor;
  return { scale, origin: nextOrigin, size: nextSize };
}

function dragTransform(
  start: ShapeNode,
  handle: string,
  point: Vec,
  options: ShapeWidgetDragOptions,
): ShapeNode {
  const c = centre(start);
  const anchor = options.alt
    ? c
    : {
        x: handle.includes('w') ? start.x + start.width : handle.includes('e') ? start.x : c.x,
        y: handle.includes('n') ? start.y + start.height : handle.includes('s') ? start.y : c.y,
      };
  const startHandle = shapeWidgets(start).find((w) => w.handle === handle)?.point ?? c;
  const axisX = transformAxis(
    handle.includes('e') || handle.includes('w'),
    handle.includes('w'),
    anchor.x,
    startHandle.x,
    point.x,
    start.width,
    start.x,
    c.x,
    options.alt === true,
  );
  const axisY = transformAxis(
    handle.includes('n') || handle.includes('s'),
    handle.includes('n'),
    anchor.y,
    startHandle.y,
    point.y,
    start.height,
    start.y,
    c.y,
    options.alt === true,
  );
  let { scale: scaleX } = axisX;
  let { scale: scaleY } = axisY;
  if (options.shift && handle.length === 2) {
    const uniform = Math.abs(scaleX) > Math.abs(scaleY) ? scaleX : scaleY;
    scaleX = uniform;
    scaleY = uniform;
  }
  const scaled = transformLiveShape(start, {
    scaleX,
    scaleY,
    reflectX: scaleX < 0,
    reflectY: scaleY < 0,
  });
  if (options.shift && handle.length === 2) {
    const width = Math.max(0.01, start.width * Math.abs(scaleX));
    const height = Math.max(0.01, start.height * Math.abs(scaleY));
    return {
      ...scaled,
      width,
      height,
      x: options.alt
        ? c.x - width / 2
        : axisX.origin + (axisX.size - width) * (handle.includes('w') ? 1 : 0),
      y: options.alt
        ? c.y - height / 2
        : axisY.origin + (axisY.size - height) * (handle.includes('n') ? 1 : 0),
    };
  }
  return { ...scaled, width: axisX.size, height: axisY.size, x: axisX.origin, y: axisY.origin };
}

/**
 * Apply a widget drag. `start` is the node at drag start (transform /
 * side-count drags are relative to it); `startPoint` the grab point.
 */
export function applyShapeWidgetDrag(
  start: ShapeNode,
  widget: ShapeWidget,
  point: Vec,
  startPoint: Vec,
  options: ShapeWidgetDragOptions = {},
): ShapeNode {
  switch (widget.kind) {
    case 'corner':
      return dragCorner(start, widget.index ?? 0, point);
    case 'pie-start':
    case 'pie-end':
      return dragPie(start, widget.kind, point, options);
    case 'polygon-sides': {
      const sides = clamp(Math.round((start.sides ?? 6) + (startPoint.y - point.y) / 8), 3, 1000);
      return updateLiveShape(start, { sides });
    }
    case 'polygon-radius': {
      const radius = clamp(point.y - start.y, 0, Math.min(start.width, start.height) / 2);
      return updateLiveShape(start, { cornerRadii: [radius, radius, radius, radius] });
    }
    case 'star-inner': {
      const c = centre(start);
      const outer = Math.max(1, Math.min(start.width, start.height) / 2);
      const ratio = options.alt
        ? starStraightSideRatio(start.sides ?? 5)
        : clamp(Math.hypot(point.x - c.x, point.y - c.y) / outer, 0.01, 0.99);
      return updateLiveShape(start, { starInnerRatio: ratio });
    }
    case 'line-start':
    case 'line-end': {
      const fixed =
        widget.kind === 'line-start'
          ? { x: start.x + start.width, y: start.y + start.height }
          : { x: start.x, y: start.y };
      let moving = point;
      if (options.shift) {
        const length = Math.hypot(point.x - fixed.x, point.y - fixed.y);
        const step = Math.PI / 4;
        const angle = Math.round(Math.atan2(point.y - fixed.y, point.x - fixed.x) / step) * step;
        moving = { x: fixed.x + length * Math.cos(angle), y: fixed.y + length * Math.sin(angle) };
      }
      const origin = widget.kind === 'line-start' ? moving : fixed;
      const end = widget.kind === 'line-start' ? fixed : moving;
      return {
        ...start,
        x: origin.x,
        y: origin.y,
        width: end.x - origin.x,
        height: end.y - origin.y,
      };
    }
    case 'transform':
      return dragTransform(start, widget.handle ?? 'se', point, options);
  }
}

/**
 * Star creation modifiers: Alt gives straight sides; Ctrl freezes the
 * outer radius (the bounds at Ctrl-press) and the pointer distance
 * from the centre sets the inner ratio.
 */
export function starCreationRatio(
  points: number,
  options: { alt?: boolean; ctrl?: boolean; centre?: Vec; outerRadius?: number; point?: Vec },
): number | undefined {
  if (options.alt) return starStraightSideRatio(points);
  if (options.ctrl && options.centre && options.point && options.outerRadius) {
    return clamp(
      Math.hypot(options.point.x - options.centre.x, options.point.y - options.centre.y) /
        Math.max(1, options.outerRadius),
      0.01,
      0.99,
    );
  }
  return undefined;
}
