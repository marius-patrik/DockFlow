import {
  nodeBounds,
  type PerspectiveGrid,
  translateNode,
  type Vec,
  type VectorNode,
} from './model';
import { planePoint } from './plane-point';
import { planeQuad } from './plane-quad';
import { clamp } from './view-system-clamp';

/**
 * Perspective Selection: move/scale artwork within its plane. The delta
 * is expressed in plane units (u right, v up); geometry translates by
 * the plane-axis vectors at the object's centre, scale grows bounds
 * around the centre along the same axes (uniform approximation).
 */
export function moveInPlane(
  node: VectorNode,
  grid: PerspectiveGrid,
  plane: PerspectiveGrid['activePlane'],
  artboard: { x: number; y: number; width: number; height: number },
  du: number,
  dv: number,
  scaleFactor = 1,
): VectorNode {
  const quad = planeQuad(grid, plane, artboard);
  const centre = planePoint(quad, 0.5, 0.5);
  const uAxis = planePoint(quad, 0.6, 0.5);
  const vAxis = planePoint(quad, 0.5, 0.6);
  const dx =
    (uAxis.x - centre.x) * clamp(du, -10, 10) * 10 + (vAxis.x - centre.x) * clamp(dv, -10, 10) * 10;
  const dy =
    (uAxis.y - centre.y) * clamp(du, -10, 10) * 10 + (vAxis.y - centre.y) * clamp(dv, -10, 10) * 10;
  const moved = translateNode(node, dx, dy);
  const factor = clamp(scaleFactor, 0.05, 20);
  if (factor === 1) return moved;
  const bounds = nodeBounds(moved);
  const cx = bounds.x + bounds.width / 2;
  const cy = bounds.y + bounds.height / 2;
  const scalePoint = (p: Vec): Vec => ({
    x: cx + (p.x - cx) * factor,
    y: cy + (p.y - cy) * factor,
  });
  if (moved.kind === 'path') {
    return {
      ...moved,
      subpaths: moved.subpaths.map((sp) => ({
        ...sp,
        anchors: sp.anchors.map((a) => ({
          ...a,
          point: scalePoint(a.point),
          inHandle: a.inHandle ? scalePoint(a.inHandle) : undefined,
          outHandle: a.outHandle ? scalePoint(a.outHandle) : undefined,
        })),
      })),
    };
  }
  return moved;
}
