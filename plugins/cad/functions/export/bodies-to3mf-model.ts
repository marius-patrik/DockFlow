import { escapeXml } from './escape-xml';
import type { CadExportBody, CadExportUnit } from './part-01';
import { transformedPositions } from './transformed-positions';

/** 3MF core model XML (server packages it into the OPC zip). */
export function bodiesTo3mfModel(bodies: CadExportBody[], unit: CadExportUnit = 'mm'): string {
  const unitName = { mm: 'millimeter', cm: 'centimeter', m: 'meter', in: 'inch' }[unit];
  const materials = bodies
    .map((body) => {
      const alpha = Math.round(Math.min(Math.max(body.opacity, 0), 1) * 255)
        .toString(16)
        .padStart(2, '0')
        .toUpperCase();
      return `      <base name="${escapeXml(body.materialName ?? body.name)}" displaycolor="${body.color.toUpperCase()}${alpha}"/>`;
    })
    .join('\n');
  const objects = bodies
    .map((body, bodyIndex) => {
      const positions = transformedPositions(body, unit);
      const vertices: string[] = [];
      for (let i = 0; i < positions.length; i += 3) {
        vertices.push(
          `        <vertex x="${positions[i]}" y="${positions[i + 1]}" z="${positions[i + 2]}"/>`,
        );
      }
      const triangles: string[] = [];
      for (let i = 0; i < body.indices.length; i += 3) {
        triangles.push(
          `        <triangle v1="${body.indices[i]}" v2="${body.indices[i + 1]}" v3="${body.indices[i + 2]}" pid="1" p1="${bodyIndex}"/>`,
        );
      }
      return [
        `    <object id="${bodyIndex + 2}" name="${escapeXml(body.name)}" type="model">`,
        '      <mesh>',
        '        <vertices>',
        ...vertices,
        '        </vertices>',
        '        <triangles>',
        ...triangles,
        '        </triangles>',
        '      </mesh>',
        '    </object>',
      ].join('\n');
    })
    .join('\n');
  const build = bodies.map((_, index) => `    <item objectid="${index + 2}"/>`).join('\n');
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<model unit="${unitName}" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">`,
    '  <metadata name="Application">Dockflow CAD</metadata>',
    '  <resources>',
    '    <basematerials id="1">',
    materials,
    '    </basematerials>',
    objects,
    '  </resources>',
    '  <build>',
    build,
    '  </build>',
    '</model>',
    '',
  ].join('\n');
}
