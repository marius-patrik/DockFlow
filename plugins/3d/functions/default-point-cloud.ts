import { PALETTE, type PointCloudPreset } from './evaluate-point-cloud';
import { seededRandom } from './evaluate-point-cloud-seeded-random';
import { normalizePointCloud } from './normalize-point-cloud';
import type { BlenderCloudPoint, BlenderPointCloud, Vec3 } from './scene-types';

/** Distribution presets. Every preset carries `age` (float) and
 * `velocity` (vector) attribute columns so the attribute system is
 * exercised from creation, as a simulation cache would. */
export function defaultPointCloud(preset: PointCloudPreset = 'sphere'): BlenderPointCloud {
  const points: BlenderCloudPoint[] = [];
  if (preset === 'grid') {
    const side = 8;
    for (let z = 0; z < side; z++)
      for (let y = 0; y < side; y++)
        for (let x = 0; x < side; x++) {
          points.push({
            co: [x / (side - 1) - 0.5, y / (side - 1) - 0.5, z / (side - 1) - 0.5],
            radius: 0.03,
            color: PALETTE[(x + y + z) % PALETTE.length] as string,
          });
        }
  } else if (preset === 'box') {
    const random = seededRandom(42);
    for (let i = 0; i < 1000; i++) {
      points.push({
        co: [random() - 0.5, random() - 0.5, random() - 0.5],
        radius: 0.02,
        color: PALETTE[i % PALETTE.length] as string,
      });
    }
  } else if (preset === 'helix') {
    const count = 400;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const angle = t * Math.PI * 8;
      points.push({
        co: [Math.cos(angle) * 0.5, t - 0.5, Math.sin(angle) * 0.5],
        radius: 0.025,
        color: PALETTE[Math.floor(t * PALETTE.length) % PALETTE.length] as string,
      });
    }
  } else {
    // Fibonacci sphere shell: near-uniform points on radius 1.
    const count = 500;
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < count; i++) {
      const y = 1 - (i / (count - 1)) * 2;
      const ring = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = golden * i;
      points.push({
        co: [Math.cos(theta) * ring, y, Math.sin(theta) * ring],
        radius: 0.03,
        color: PALETTE[i % PALETTE.length] as string,
      });
    }
  }
  return normalizePointCloud({
    points,
    attributes: [
      {
        name: 'age',
        type: 'float',
        values: points.map((_, i) => i / Math.max(1, points.length - 1)),
      },
      {
        name: 'velocity',
        type: 'vector',
        values: points.map((point) => {
          const length = Math.hypot(...point.co) || 1;
          return point.co.map((axis) => axis / length) as Vec3;
        }),
      },
    ],
    displaySize: 1,
    showRadius: false,
  });
}
