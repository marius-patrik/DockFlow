import type { Ring } from '@dockflow/lib/clipper-boolean';
import type { Point } from './zones';

export const ringArea = (ring: Ring) =>
  ring.reduce((sum, [x, y], i) => {
    const [nx, ny] = ring[(i + 1) % ring.length] as Point;
    return sum + (x * ny - nx * y) / 2;
  }, 0);
