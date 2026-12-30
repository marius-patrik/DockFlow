import type { Ring } from '@dockflow/plugin-vector/functions/illustrator/pathfinder';
import type { Point } from './zones';

export const ringArea = (ring: Ring) =>
  ring.reduce((sum, [x, y], i) => {
    const [nx, ny] = ring[(i + 1) % ring.length] as Point;
    return sum + (x * ny - nx * y) / 2;
  }, 0);
