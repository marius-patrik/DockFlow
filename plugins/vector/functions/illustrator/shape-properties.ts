import type { ShapeNode } from './shapes';

/** Live properties readout for the Properties/Transform surface. */
export function shapeProperties(node: ShapeNode): Record<string, number | string> {
  const live = node.live ?? {};
  return {
    shape: node.shape,
    x: node.x,
    y: node.y,
    width: node.width,
    height: node.height,
    sides: node.sides ?? 0,
    cornerRadiusTL: live.cornerRadii?.[0] ?? 0,
    cornerRadiusTR: live.cornerRadii?.[1] ?? 0,
    cornerRadiusBR: live.cornerRadii?.[2] ?? 0,
    cornerRadiusBL: live.cornerRadii?.[3] ?? 0,
    pieStart: live.pieStart ?? 0,
    pieEnd: live.pieEnd ?? 360,
    starInnerRatio: live.starInnerRatio ?? 0,
    rotation: live.rotation ?? 0,
    length: node.shape === 'line' ? Math.hypot(node.width, node.height) : 0,
    angle: node.shape === 'line' ? (Math.atan2(node.height, node.width) * 180) / Math.PI : 0,
  };
}
