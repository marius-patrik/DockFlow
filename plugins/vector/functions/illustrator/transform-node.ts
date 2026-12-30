import { applyMatrix } from './apply-matrix';
import { nodeSubpaths, type VectorNode } from './model';
import type { Matrix } from './path-ops';
import { transformLiveShape } from './transform-live-shape';
import { transformSubpaths } from './transform-subpaths';

/**
 * Apply an affine transform. Rect/ellipse/line shapes stay shapes under
 * axis-aligned transforms that preserve their kind; everything else
 * converts to a path node (Illustrator transform semantics).
 */
export function transformNode(node: VectorNode, m: Matrix): VectorNode {
  if (node.kind === 'group') {
    return {
      ...node,
      children: node.children.map((child) => transformNode(child, m)),
      opacityMask:
        node.opacityMask && node.opacityMask.linked
          ? { ...node.opacityMask, nodes: node.opacityMask.nodes.map((n) => transformNode(n, m)) }
          : node.opacityMask,
    };
  }
  if (node.kind === 'symbol') {
    const centre = applyMatrix(m, {
      x: node.x + node.width / 2,
      y: node.y + node.height / 2,
    });
    const width = node.width * Math.hypot(m.a, m.b);
    const height = node.height * Math.hypot(m.c, m.d);
    const rotation = (node.rotation ?? 0) + (Math.atan2(m.b, m.a) * 180) / Math.PI;
    return {
      ...node,
      x: centre.x - width / 2,
      y: centre.y - height / 2,
      width,
      height,
      rotation,
    };
  }
  const axisAligned = Math.abs(m.b) < 1e-9 && Math.abs(m.c) < 1e-9;
  if (node.kind === 'shape' && node.shape !== 'line') {
    // Live Shapes stay live under move/scale/rotate/reflect (no shear):
    // matrix columns orthogonal means rotation + axis scales.
    const orthogonal = Math.abs(m.a * m.c + m.b * m.d) < 1e-9;
    if (orthogonal) {
      const centre = applyMatrix(m, { x: node.x + node.width / 2, y: node.y + node.height / 2 });
      const scaleX = Math.hypot(m.a, m.b);
      const scaleY = Math.hypot(m.c, m.d);
      const theta = Math.atan2(m.b, m.a);
      const signedScaleY = -m.c * Math.sin(theta) + m.d * Math.cos(theta);
      const width = node.width * scaleX;
      const height = node.height * scaleY;
      const moved = transformLiveShape(node, {
        scaleX,
        scaleY,
        rotate: (theta * 180) / Math.PI,
        reflectY: signedScaleY < 0,
      });
      return { ...moved, x: centre.x - width / 2, y: centre.y - height / 2, width, height };
    }
  }
  if (node.kind === 'shape' && node.shape !== 'polygon' && axisAligned) {
    const p1 = applyMatrix(m, { x: node.x, y: node.y });
    const p2 = applyMatrix(m, { x: node.x + node.width, y: node.y + node.height });
    if (node.shape === 'line') {
      return { ...node, x: p1.x, y: p1.y, width: p2.x - p1.x, height: p2.y - p1.y };
    }
    return {
      ...node,
      x: Math.min(p1.x, p2.x),
      y: Math.min(p1.y, p2.y),
      width: Math.abs(p2.x - p1.x),
      height: Math.abs(p2.y - p1.y),
    };
  }
  if (node.kind === 'text' && axisAligned && Math.abs(Math.abs(m.a) - Math.abs(m.d)) < 1e-9) {
    const p = applyMatrix(m, { x: node.x, y: node.y });
    return { ...node, x: p.x, y: p.y, fontSize: node.fontSize * Math.abs(m.a) };
  }
  return {
    kind: 'path',
    id: node.id,
    name: node.name,
    subpaths: transformSubpaths(nodeSubpaths(node), m),
    fillRule: node.kind === 'path' ? node.fillRule : undefined,
    appearance: node.appearance,
    visible: node.visible,
    locked: node.locked,
  };
}
