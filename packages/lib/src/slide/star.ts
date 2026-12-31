import { polygon } from '@dockflow/lib/slide/polygon';

export function star(points: number, inner = 0.45): string {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < points * 2; i++) {
    const radius = i % 2 === 0 ? 50 : 50 * inner;
    const angle = ((-90 + (180 / points) * i) * Math.PI) / 180;
    pts.push([
      Math.round((50 + radius * Math.cos(angle)) * 10) / 10,
      Math.round((50 + radius * Math.sin(angle)) * 10) / 10,
    ]);
  }
  return polygon(pts);
}
