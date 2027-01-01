import type { CadDesign } from './cad-types';

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Ring points rendered into the SVG. A panel-grown sketch has
 * thousands of entities; rendering every point made each thumbnail
 * ~44 KB and version/library lists (one thumbnail per row) seconds
 * of string building plus megabytes of payload. Framing still uses
 * every point; only the drawn ring is stride-sampled. */
export const CAD_THUMBNAIL_MAX_POINTS = 256;

/**
 * Server-generated design thumbnail: isometric-ish wireframe of the
 * first sketch profile extruded by the first extrude depth. Derived
 * from the saved document, so it refreshes on every save.
 */
export function cadDesignThumbnailSvg(design: CadDesign, name = ''): string {
  const sketch = design.features.find((feature) => feature.kind === 'sketch');
  const extrude = design.features.find((feature) => feature.kind === 'extrude');
  const depth = extrude?.kind === 'extrude' ? Math.min(60, Math.abs(extrude.depth ?? 10)) : 0;
  const points: Array<[number, number]> = [];
  if (sketch?.kind === 'sketch') {
    for (const entity of sketch.entities) {
      if (entity.type === 'line') points.push([entity.x1, entity.y1], [entity.x2, entity.y2]);
      else if (entity.type === 'circle') {
        for (let i = 0; i < 24; i += 1) {
          const angle = (i / 24) * Math.PI * 2;
          points.push([
            entity.cx + entity.r * Math.cos(angle),
            entity.cy + entity.r * Math.sin(angle),
          ]);
        }
      } else points.push([entity.x1, entity.y1], [entity.xm, entity.ym], [entity.x2, entity.y2]);
    }
  }
  const label = `<text x="60" y="86" text-anchor="middle" font-size="7" fill="#888">${escapeXml(name.slice(0, 24))}</text>`;
  if (points.length === 0) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90"><rect width="120" height="90" fill="#1c1c22"/><rect x="35" y="20" width="50" height="40" fill="none" stroke="#7aa2f7"/>${label}</svg>`;
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const stride = Math.max(1, Math.ceil(points.length / CAD_THUMBNAIL_MAX_POINTS));
  const drawn = stride === 1 ? points : points.filter((_, index) => index % stride === 0);
  const span = Math.max(maxX - minX, maxY - minY, 1);
  const scale = 70 / span;
  const project = (x: number, y: number, z: number): [number, number] => [
    60 + (x - (minX + maxX) / 2) * scale + z * scale * 0.35,
    42 - (y - (minY + maxY) / 2) * scale - z * scale * 0.35,
  ];
  const ring = (z: number) =>
    drawn
      .map(([x, y]) =>
        project(x, y, z)
          .map((value) => value.toFixed(1))
          .join(','),
      )
      .join(' ');
  const spokes = drawn
    .filter((_, index) => index % Math.max(1, Math.floor(drawn.length / 8)) === 0)
    .map(([x, y]) => {
      const [x1, y1] = project(x, y, 0);
      const [x2, y2] = project(x, y, depth);
      return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#7aa2f7" stroke-opacity="0.5"/>`;
    })
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90"><rect width="120" height="90" fill="#1c1c22"/>${spokes}<polygon points="${ring(0)}" fill="#7aa2f7" fill-opacity="0.15" stroke="#7aa2f7"/><polygon points="${ring(depth)}" fill="#7aa2f7" fill-opacity="0.25" stroke="#bb9af7"/>${label}</svg>`;
}
