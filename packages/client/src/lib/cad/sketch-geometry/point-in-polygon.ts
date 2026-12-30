import type { SketchPoint } from './part-01';

export const pointInPolygon = (p: SketchPoint, poly: SketchPoint[]): boolean => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i] as SketchPoint;
    const [xj, yj] = poly[j] as SketchPoint;
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi)
      inside = !inside;
  }
  return inside;
};
