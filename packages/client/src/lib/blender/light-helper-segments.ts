import { circleSegments } from './scene-objects-circle-segments';
import type { BlenderLight, Vec3 } from './scene-types';

/** Viewport helper segments for a light: sun rays along -Z, spot cone
 * outline, area emitting shape outline; point lights get a small
 * sphere (three orthogonal circles at the shadow radius). */
export function lightHelperSegments(light: BlenderLight): Vec3[] {
  switch (light.type) {
    case 'sun': {
      const segments: Vec3[] = [];
      for (const [x, y] of [
        [0, 0],
        [0.3, 0],
        [-0.3, 0],
        [0, 0.3],
        [0, -0.3],
      ] as Array<[number, number]>) {
        segments.push([x, y, 0.3], [x, y, -0.7]);
      }
      return segments;
    }
    case 'spot': {
      const length = 2;
      const radius = Math.tan(light.spotSize / 2) * length;
      const segments = circleSegments(radius, 'xy', 32, [0, 0, -length]);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        segments.push([0, 0, 0], [Math.cos(a) * radius, Math.sin(a) * radius, -length]);
      }
      return segments;
    }
    case 'area': {
      const halfX = light.radius / 2;
      const halfY =
        (light.shape === 'rectangle' || light.shape === 'ellipse' ? light.sizeY : light.radius) / 2;
      if (light.shape === 'disk' || light.shape === 'ellipse') {
        const segments: Vec3[] = [];
        for (let i = 0; i < 32; i++) {
          const a = (i / 32) * Math.PI * 2;
          const b = ((i + 1) / 32) * Math.PI * 2;
          segments.push(
            [Math.cos(a) * halfX, Math.sin(a) * halfY, 0],
            [Math.cos(b) * halfX, Math.sin(b) * halfY, 0],
          );
        }
        return segments;
      }
      const corners: Vec3[] = [
        [-halfX, -halfY, 0],
        [halfX, -halfY, 0],
        [halfX, halfY, 0],
        [-halfX, halfY, 0],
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
        [0, 0, 0],
        [0, 0, -0.5],
      ];
    }
    case 'point': {
      const r = Math.max(light.radius, 0.05);
      return [...circleSegments(r, 'xy', 24), ...circleSegments(r, 'xz', 24)];
    }
  }
}
