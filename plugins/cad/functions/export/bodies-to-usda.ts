import { hexToRgb01 } from './hex-to-rgb01';
import type { CadExportBody, CadExportUnit } from './part-01';
import { transformedPositions } from './transformed-positions';
import { usdPrimName } from './usd-prim-name';

/** USDA (USD text): Z-up stage, metresPerUnit follows the unit. */
export function bodiesToUsda(bodies: CadExportBody[], unit: CadExportUnit = 'mm'): string {
  const metresPerUnit = { mm: 0.001, cm: 0.01, m: 1, in: 0.0254 }[unit];
  const used = new Set<string>();
  const prims = bodies.map((body) => {
    const positions = transformedPositions(body, unit);
    const points: string[] = [];
    for (let i = 0; i < positions.length; i += 3) {
      points.push(`(${positions[i]}, ${positions[i + 1]}, ${positions[i + 2]})`);
    }
    const counts = new Array(body.indices.length / 3).fill(3).join(', ');
    const [r, g, b] = hexToRgb01(body.color);
    return [
      `    def Mesh "${usdPrimName(body.name, used)}"`,
      '    {',
      `        point3f[] points = [${points.join(', ')}]`,
      `        int[] faceVertexCounts = [${counts}]`,
      `        int[] faceVertexIndices = [${body.indices.join(', ')}]`,
      `        color3f[] primvars:displayColor = [(${r.toFixed(4)}, ${g.toFixed(4)}, ${b.toFixed(4)})] (interpolation = "constant")`,
      '        uniform token subdivisionScheme = "none"',
      '    }',
    ].join('\n');
  });
  return [
    '#usda 1.0',
    '(',
    '    defaultPrim = "Model"',
    `    metersPerUnit = ${metresPerUnit}`,
    '    upAxis = "Z"',
    ')',
    '',
    'def Xform "Model"',
    '{',
    ...prims,
    '}',
    '',
  ].join('\n');
}
