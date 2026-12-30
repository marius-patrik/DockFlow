import { allTriangles } from './all-triangles';
import type { CadExportBody, CadExportUnit } from './part-01';

export function bodiesToStlAscii(
  bodies: CadExportBody[],
  unit: CadExportUnit = 'mm',
  name = 'dockflow',
): string {
  const lines = [`solid ${name.replace(/\s+/g, '_')}`];
  for (const triangle of allTriangles(bodies, unit)) {
    lines.push(` facet normal ${triangle.normal.map((v) => v.toExponential(6)).join(' ')}`);
    lines.push('  outer loop');
    for (const vertex of triangle.vertices) {
      lines.push(`   vertex ${vertex.map((v) => v.toExponential(6)).join(' ')}`);
    }
    lines.push('  endloop', ' endfacet');
  }
  lines.push(`endsolid ${name.replace(/\s+/g, '_')}`);
  return `${lines.join('\n')}\n`;
}
