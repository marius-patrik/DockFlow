/** Part 2 of 2 — split from ../export.ts; entry re-exports all parts. */
import type { CadCamTool, CadDesign, CadSketchFeature } from '../../cad-types';
import type { CadAssemblyEvaluation } from '../assembly';
import { findMaterial } from '../find-material';
import { massGrams } from '../mass-grams';
import { modelParameters } from '../model-parameters';
import type { CadExportBody, CadExportUnit } from './part-01';
import {
  dxfInsunits,
  exportUnitScale,
  hexToRgb01,
  srgbToLinear,
  transformedPositions,
  vertexNormals,
} from './part-01';

export function base64Encode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/** glTF 2.0 JSON with one embedded buffer; Y-up, PBR materials. */
export function bodiesToGltf(bodies: CadExportBody[], unit: CadExportUnit = 'mm'): string {
  const chunks: Uint8Array[] = [];
  const bufferViews: Array<Record<string, number>> = [];
  const accessors: Array<Record<string, unknown>> = [];
  const meshes: Array<Record<string, unknown>> = [];
  const materials: Array<Record<string, unknown>> = [];
  const nodes: Array<Record<string, unknown>> = [];
  let byteOffset = 0;
  const pushBuffer = (bytes: Uint8Array, target: number): number => {
    const padded = new Uint8Array(Math.ceil(bytes.length / 4) * 4);
    padded.set(bytes);
    chunks.push(padded);
    bufferViews.push({ buffer: 0, byteOffset, byteLength: bytes.length, target });
    byteOffset += padded.length;
    return bufferViews.length - 1;
  };
  bodies.forEach((body, bodyIndex) => {
    const positions = transformedPositions(body, unit, true);
    const normals = vertexNormals(positions, body.indices);
    const positionBytes = new Uint8Array(new Float32Array(positions).buffer);
    const normalBytes = new Uint8Array(new Float32Array(normals).buffer);
    const indexBytes = new Uint8Array(new Uint32Array(body.indices).buffer);
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < positions.length; i += 3) {
      for (let axis = 0; axis < 3; axis++) {
        min[axis] = Math.min(min[axis] ?? 0, positions[i + axis] ?? 0);
        max[axis] = Math.max(max[axis] ?? 0, positions[i + axis] ?? 0);
      }
    }
    const positionAccessor = accessors.length;
    accessors.push({
      bufferView: pushBuffer(positionBytes, 34962),
      componentType: 5126,
      count: positions.length / 3,
      type: 'VEC3',
      min,
      max,
    });
    const normalAccessor = accessors.length;
    accessors.push({
      bufferView: pushBuffer(normalBytes, 34962),
      componentType: 5126,
      count: normals.length / 3,
      type: 'VEC3',
    });
    const indexAccessor = accessors.length;
    accessors.push({
      bufferView: pushBuffer(indexBytes, 34963),
      componentType: 5125,
      count: body.indices.length,
      type: 'SCALAR',
    });
    const [r, g, b] = hexToRgb01(body.color).map(srgbToLinear);
    materials.push({
      name: body.materialName ?? body.name,
      pbrMetallicRoughness: {
        baseColorFactor: [r, g, b, body.opacity],
        metallicFactor: body.metalness,
        roughnessFactor: body.roughness,
      },
      ...(body.opacity < 1 ? { alphaMode: 'BLEND' } : {}),
    });
    meshes.push({
      name: body.name,
      primitives: [
        {
          attributes: { POSITION: positionAccessor, NORMAL: normalAccessor },
          indices: indexAccessor,
          material: bodyIndex,
        },
      ],
    });
    nodes.push({ name: body.name, mesh: bodyIndex });
  });
  const buffer = new Uint8Array(byteOffset);
  let offset = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, offset);
    offset += chunk.length;
  }
  return JSON.stringify(
    {
      asset: { version: '2.0', generator: 'Dockflow CAD' },
      scene: 0,
      scenes: [{ nodes: nodes.map((_, index) => index) }],
      nodes,
      meshes,
      materials,
      accessors,
      bufferViews,
      buffers: [
        {
          byteLength: buffer.length,
          uri: `data:application/octet-stream;base64,${base64Encode(buffer)}`,
        },
      ],
    },
    null,
    2,
  );
}

export function usdPrimName(name: string, used: Set<string>): string {
  const base = name.replace(/[^\w]+/g, '_').replace(/^(\d)/, '_$1') || 'Body';
  let candidate = base;
  let suffix = 2;
  while (used.has(candidate)) candidate = `${base}_${suffix++}`;
  used.add(candidate);
  return candidate;
}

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

/** ASCII PLY with per-vertex colours, bodies merged with offsets. */
export function bodiesToPly(bodies: CadExportBody[], unit: CadExportUnit = 'mm'): string {
  const vertexLines: string[] = [];
  const faceLines: string[] = [];
  let offset = 0;
  for (const body of bodies) {
    const positions = transformedPositions(body, unit);
    const [r, g, b] = hexToRgb01(body.color).map((channel) => Math.round(channel * 255));
    for (let i = 0; i < positions.length; i += 3) {
      vertexLines.push(`${positions[i]} ${positions[i + 1]} ${positions[i + 2]} ${r} ${g} ${b}`);
    }
    for (let i = 0; i < body.indices.length; i += 3) {
      faceLines.push(
        `3 ${(body.indices[i] ?? 0) + offset} ${(body.indices[i + 1] ?? 0) + offset} ${(body.indices[i + 2] ?? 0) + offset}`,
      );
    }
    offset += positions.length / 3;
  }
  return [
    'ply',
    'format ascii 1.0',
    'comment Dockflow CAD export',
    `element vertex ${vertexLines.length}`,
    'property float x',
    'property float y',
    'property float z',
    'property uchar red',
    'property uchar green',
    'property uchar blue',
    `element face ${faceLines.length}`,
    'property list uchar int vertex_indices',
    'end_header',
    ...vertexLines,
    ...faceLines,
    '',
  ].join('\n');
}

/** Circumcentre + radius of a three-point arc; null when collinear. */
export function arcCentre(
  entity: Extract<CadSketchFeature['entities'][number], { type: 'arc' }>,
): { cx: number; cy: number; r: number; startDeg: number; endDeg: number } | null {
  const { x1, y1, xm, ym, x2, y2 } = entity;
  const d = 2 * (x1 * (ym - y2) + xm * (y2 - y1) + x2 * (y1 - ym));
  if (Math.abs(d) < 1e-12) return null;
  const ux =
    ((x1 ** 2 + y1 ** 2) * (ym - y2) +
      (xm ** 2 + ym ** 2) * (y2 - y1) +
      (x2 ** 2 + y2 ** 2) * (y1 - ym)) /
    d;
  const uy =
    ((x1 ** 2 + y1 ** 2) * (x2 - xm) +
      (xm ** 2 + ym ** 2) * (x1 - x2) +
      (x2 ** 2 + y2 ** 2) * (xm - x1)) /
    d;
  const angle = (x: number, y: number) =>
    ((Math.atan2(y - uy, x - ux) * 180) / Math.PI + 360) % 360;
  // DXF arcs run counter-clockwise from start to end; when the three
  // points wind clockwise, swap the endpoints.
  const cross = (xm - x1) * (y2 - y1) - (ym - y1) * (x2 - x1);
  const startDeg = cross >= 0 ? angle(x1, y1) : angle(x2, y2);
  const endDeg = cross >= 0 ? angle(x2, y2) : angle(x1, y1);
  return { cx: ux, cy: uy, r: Math.hypot(x1 - ux, y1 - uy), startDeg, endDeg };
}

/**
 * DXF (R12 ASCII) from sketches: one layer per sketch (sanitised
 * sketch name), `$INSUNITS` header, coordinates scaled to the unit.
 * Construction entities are not modelled separately in the sketch
 * document, so every entity lands on its sketch layer.
 */
export function sketchesToDxf(
  sketches: CadSketchFeature[],
  unit: CadExportUnit = 'mm',
): { dxf: string; entities: number; layers: string[] } {
  const scale = exportUnitScale(unit);
  const lines: string[] = [
    '0',
    'SECTION',
    '2',
    'HEADER',
    '9',
    '$INSUNITS',
    '70',
    String(dxfInsunits(unit)),
    '0',
    'ENDSEC',
    '0',
    'SECTION',
    '2',
    'ENTITIES',
  ];
  const layers: string[] = [];
  let entities = 0;
  const num = (value: number) => (value * scale).toFixed(6);
  for (const sketch of sketches) {
    const layer =
      sketch.name.replace(/[^\w-]+/g, '_').slice(0, 60) || `Sketch_${layers.length + 1}`;
    if (!layers.includes(layer)) layers.push(layer);
    for (const entity of sketch.entities) {
      if (entity.type === 'line') {
        lines.push(
          '0',
          'LINE',
          '8',
          layer,
          '10',
          num(entity.x1),
          '20',
          num(entity.y1),
          '30',
          '0',
          '11',
          num(entity.x2),
          '21',
          num(entity.y2),
          '31',
          '0',
        );
        entities++;
      } else if (entity.type === 'circle') {
        lines.push(
          '0',
          'CIRCLE',
          '8',
          layer,
          '10',
          num(entity.cx),
          '20',
          num(entity.cy),
          '30',
          '0',
          '40',
          num(entity.r),
        );
        entities++;
      } else {
        const arc = arcCentre(entity);
        if (!arc) continue;
        lines.push(
          '0',
          'ARC',
          '8',
          layer,
          '10',
          num(arc.cx),
          '20',
          num(arc.cy),
          '30',
          '0',
          '40',
          num(arc.r),
          '50',
          arc.startDeg.toFixed(6),
          '51',
          arc.endDeg.toFixed(6),
        );
        entities++;
      }
    }
  }
  lines.push('0', 'ENDSEC', '0', 'EOF');
  return { dxf: `${lines.join('\n')}\n`, entities, layers };
}

export interface CadBomRow {
  item: number;
  partNumber: string;
  name: string;
  definitionId: string;
  quantity: number;
  material: string;
  volumeEachMm3: number;
  massEachGrams: number | null;
  massTotalGrams: number | null;
}

/**
 * BOM rows from the assembly evaluation + per-instance kernel mass:
 * one row per definition (quantity aggregated, phantom excluded by
 * the evaluation), root body first when present.
 */
export function bomRows(
  design: CadDesign,
  evaluation: CadAssemblyEvaluation | null,
  bodies: CadExportBody[],
): CadBomRow[] {
  const rows: CadBomRow[] = [];
  const byId = new Map(bodies.map((body) => [body.id, body]));
  const root = byId.get('__root__');
  const push = (
    name: string,
    definitionId: string,
    quantity: number,
    body: CadExportBody | undefined,
    partNumber: string,
  ) => {
    const material = body?.materialId ? findMaterial(design, body.materialId) : null;
    const massEach = body ? massGrams(body.mass.volume, material) : null;
    rows.push({
      item: rows.length + 1,
      partNumber,
      name,
      definitionId,
      quantity,
      material: body?.materialName ?? '',
      volumeEachMm3: body?.mass.volume ?? 0,
      massEachGrams: massEach,
      massTotalGrams: massEach === null ? null : massEach * quantity,
    });
  };
  if (root) {
    push(root.name, '__root__', 1, root, design.documentMeta?.partNumber || '');
  }
  for (const entry of evaluation?.bom ?? []) {
    const instance = (design.components ?? []).find(
      (component) => component.definitionId === entry.definitionId && !component.phantom,
    );
    push(
      entry.name,
      entry.definitionId,
      entry.quantity,
      instance ? byId.get(instance.id) : undefined,
      '',
    );
  }
  if (rows.length === 0 && bodies.length > 0) {
    for (const body of bodies) push(body.name, body.definitionId, 1, body, '');
  }
  return rows;
}

export function csvCell(value: string | number | null): string {
  const text = value === null ? '' : String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function bomToCsv(rows: CadBomRow[]): string {
  const lines = [
    'item,part_number,name,quantity,material,volume_each_mm3,mass_each_g,mass_total_g',
    ...rows.map((row) =>
      [
        row.item,
        row.partNumber,
        row.name,
        row.quantity,
        row.material,
        row.volumeEachMm3.toFixed(3),
        row.massEachGrams?.toFixed(3) ?? '',
        row.massTotalGrams?.toFixed(3) ?? '',
      ]
        .map(csvCell)
        .join(','),
    ),
  ];
  return `${lines.join('\n')}\n`;
}

/** Parameters table: design parameters + every model parameter. */
export function parametersTableCsv(design: CadDesign): string {
  const lines = ['scope,name,value,unit,expression,comment,feature,field'];
  for (const parameter of design.parameters ?? []) {
    lines.push(
      [
        'design',
        parameter.name,
        parameter.value,
        parameter.unit ?? 'mm',
        parameter.expression ?? '',
        parameter.comment ?? '',
        '',
        '',
      ]
        .map(csvCell)
        .join(','),
    );
  }
  for (const parameter of modelParameters(design)) {
    lines.push(
      [
        'model',
        parameter.name,
        parameter.value,
        'mm',
        parameter.expression ?? '',
        '',
        parameter.featureName,
        parameter.field,
      ]
        .map(csvCell)
        .join(','),
    );
  }
  return `${lines.join('\n')}\n`;
}

/** CAM tool list CSV for the tools a setup actually uses. */
export function camToolListCsv(tools: CadCamTool[]): string {
  const lines = [
    'tool_number,name,kind,diameter_mm,corner_radius_mm,flutes,flute_length_mm,overall_length_mm,material,holder_diameter_mm,stick_out_mm',
    ...tools.map((tool) =>
      [
        tool.toolNumber,
        tool.name,
        tool.kind,
        tool.diameterMm,
        tool.cornerRadiusMm ?? '',
        tool.flutes,
        tool.fluteLengthMm,
        tool.overallLengthMm,
        tool.material,
        tool.holderDiameterMm,
        tool.stickOutMm,
      ]
        .map(csvCell)
        .join(','),
    ),
  ];
  return `${lines.join('\n')}\n`;
}
