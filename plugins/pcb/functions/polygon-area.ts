import { ringArea } from './ring-area';
import type { Point } from './zones';

export const polygonArea = (polygon: Point[]) => Math.abs(ringArea(polygon));
