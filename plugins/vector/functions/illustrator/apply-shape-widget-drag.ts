import type { Vec } from './model';
import {
  CORNERS,
  type ShapeWidget,
  type ShapeWidgetDragOptions,
  shapeWidgets,
} from './shape-widgets';
import { centre } from './shape-widgets-centre';
import { clamp } from './shape-widgets-clamp';
import { cornerPoint } from './shape-widgets-corner-point';
import { degOf } from './shape-widgets-deg-of';
import { transformAxis } from './shape-widgets-transform-axis';
import type { ShapeNode } from './shapes';
import { starStraightSideRatio } from './star-straight-side-ratio';
import { transformLiveShape } from './transform-live-shape';
import { updateLiveShape } from './update-live-shape';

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
