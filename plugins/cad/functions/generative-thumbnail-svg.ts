import type { Vec3 } from './generative';
import { gridIndex } from './generative-grid-index';

export function thumbnailSvg(densities: number[], centres: number[], size: Vec3): string {
  const grid = gridIndex(centres, size);
  const [nx, ny] = grid.counts;
  const projected = new Float64Array(nx * ny);
  densities.forEach((density, e) => {
    const [x, y] = grid.coords[e]!;
    projected[y * nx + x] = Math.max(projected[y * nx + x] ?? 0, density);
  });
  const cell = 8;
  const rects: string[] = [];
  for (let y = 0; y < ny; y++)
    for (let x = 0; x < nx; x++) {
      const value = projected[y * nx + x] ?? 0;
      if (value > 0.05)
        rects.push(
          `<rect x="${x * cell}" y="${(ny - 1 - y) * cell}" width="${cell}" height="${cell}" fill-opacity="${value.toFixed(2)}"/>`,
        );
    }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${nx * cell} ${ny * cell}" fill="currentColor">${rects.join('')}</svg>`;
}
