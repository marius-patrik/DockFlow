import { EPS, type Point } from './schematic-wiring';
import { segmentProjection } from './schematic-wiring-segment-projection';

export function pointOnSegment(point: Point, a: Point, b: Point): boolean {
  return segmentProjection(point, a, b).distance < EPS;
}
