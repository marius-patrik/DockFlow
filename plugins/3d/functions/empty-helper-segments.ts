import { circleSegments } from './scene-objects-circle-segments';
import type { BlenderEmpty, Vec3 } from './scene-types';

function arrowSegments(direction: Vec3, size: number): Vec3[] {
  const tip: Vec3 = [direction[0] * size, direction[1] * size, direction[2] * size];
  const head = size * 0.18;
  const spread = size * 0.07;
  const axes: Vec3[] = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  const segments: Vec3[] = [[0, 0, 0], tip];
  for (const axis of axes) {
    if (Math.abs(axis[0] * direction[0] + axis[1] * direction[1] + axis[2] * direction[2]) > 0.9) {
      continue;
    }
    for (const sign of [1, -1]) {
      segments.push(tip, [
        tip[0] - direction[0] * head + axis[0] * spread * sign,
        tip[1] - direction[1] * head + axis[1] * spread * sign,
        tip[2] - direction[2] * head + axis[2] * spread * sign,
      ]);
    }
  }
  return segments;
}

/** Viewport helper line segments (pairs of points) for an empty's
 * display type, in object local space. Image empties draw a frame
 * rectangle here; the textured plane is the viewport's job. */
export function emptyHelperSegments(empty: BlenderEmpty): Vec3[] {
  const s = empty.displaySize;
  switch (empty.displayType) {
    case 'plainAxes':
      return [
        [-s, 0, 0],
        [s, 0, 0],
        [0, -s, 0],
        [0, s, 0],
        [0, 0, -s],
        [0, 0, s],
      ];
    case 'arrows':
      return [
        ...arrowSegments([1, 0, 0], s),
        ...arrowSegments([0, 1, 0], s),
        ...arrowSegments([0, 0, 1], s),
      ];
    case 'singleArrow':
      return arrowSegments([0, 0, 1], s);
    case 'circle':
      return circleSegments(s, 'xy');
    case 'cube': {
      const corners: Vec3[] = [];
      for (const x of [-s, s])
        for (const y of [-s, s]) for (const z of [-s, s]) corners.push([x, y, z]);
      const edges: Array<[number, number]> = [
        [0, 1],
        [0, 2],
        [0, 4],
        [1, 3],
        [1, 5],
        [2, 3],
        [2, 6],
        [3, 7],
        [4, 5],
        [4, 6],
        [5, 7],
        [6, 7],
      ];
      return edges.flatMap(([a, b]) => [corners[a] as Vec3, corners[b] as Vec3]);
    }
    case 'sphere':
      return [...circleSegments(s, 'xy'), ...circleSegments(s, 'xz'), ...circleSegments(s, 'yz')];
    case 'cone': {
      const apex: Vec3 = [0, 0, s];
      const segments = circleSegments(s * 0.5, 'xy', 24, [0, 0, -s * 0.5]);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        segments.push(apex, [Math.cos(a) * s * 0.5, Math.sin(a) * s * 0.5, -s * 0.5]);
      }
      return segments;
    }
    case 'image': {
      const cx = empty.imageOffset[0] * s;
      const cy = empty.imageOffset[1] * s;
      const corners: Vec3[] = [
        [cx - s / 2, cy - s / 2, 0],
        [cx + s / 2, cy - s / 2, 0],
        [cx + s / 2, cy + s / 2, 0],
        [cx - s / 2, cy + s / 2, 0],
      ];
      return [
        corners[0] as Vec3,
        corners[1] as Vec3,
        corners[1] as Vec3,
        corners[2] as Vec3,
        corners[2] as Vec3,
        corners[3] as Vec3,
        corners[3] as Vec3,
        corners[0] as Vec3,
      ];
    }
  }
}
