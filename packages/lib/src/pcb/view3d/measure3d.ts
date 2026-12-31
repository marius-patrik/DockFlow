import type { Vec3 } from '@dockflow/lib/pcb/model-mesh';

export function measure3d(a: Vec3, b: Vec3) {
  const delta: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  return { delta, distance: Math.hypot(...delta) };
}
