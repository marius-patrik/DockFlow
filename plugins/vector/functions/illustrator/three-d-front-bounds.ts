import type { ThreeDFace } from './three-d';

/** Front-face bounds of evaluated faces (map-art placement target). */
export function threeDFrontBounds(faces: ThreeDFace[]) {
  const front = faces.filter((f) => f.role === 'front');
  const pts = (front.length ? front : faces).flatMap((f) => f.points);
  if (pts.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}
