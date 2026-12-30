/** Part 1 of 2 — split from ../export.ts; entry re-exports all parts. */
import type { CadDesign, CadMassProperties } from '../../cad-types';
import { componentMaterial } from '../component-material';
import { findAppearance } from '../find-appearance';
import { resolveAppearance } from '../resolve-appearance';

export type CadExportKind = 'solid' | 'mesh' | 'sketch' | 'data' | 'report' | 'status';
export type CadExportUnit = 'mm' | 'cm' | 'm' | 'in';

export interface CadExportFormat {
  id: string;
  label: string;
  extension: string;
  kind: CadExportKind;
  writer: string;
  /** True when the format is produced from the tessellated bodies. */
  mesh: boolean;
  /** True when selected-instance export applies. */
  selectable: boolean;
  statusNote?: string;
}

export const CAD_EXPORT_FORMATS: CadExportFormat[] = [
  {
    id: 'step',
    label: 'STEP AP203/AP214/AP242',
    extension: 'step',
    kind: 'solid',
    writer: 'OCCT XCAF (assembly structure, names, colours)',
    mesh: false,
    selectable: true,
  },
  {
    id: 'iges',
    label: 'IGES surfaces/solids',
    extension: 'iges',
    kind: 'solid',
    writer: 'OCCT IGESControl_Writer',
    mesh: false,
    selectable: true,
  },
  {
    id: 'stl',
    label: 'STL (binary/ASCII, refinement)',
    extension: 'stl',
    kind: 'mesh',
    writer: 'Built-in writer, deviation/angle/max-edge refinement',
    mesh: true,
    selectable: true,
  },
  {
    id: '3mf',
    label: '3MF with per-body colour/material',
    extension: '3mf',
    kind: 'mesh',
    writer: 'Built-in writer, basematerials + build items',
    mesh: true,
    selectable: true,
  },
  {
    id: 'obj',
    label: 'OBJ with materials (MTL)',
    extension: 'obj',
    kind: 'mesh',
    writer: 'Built-in writer, PBR-derived MTL',
    mesh: true,
    selectable: true,
  },
  {
    id: 'gltf',
    label: 'glTF 2.0 (visualisation)',
    extension: 'gltf',
    kind: 'mesh',
    writer: 'Built-in writer, PBR materials, Y-up',
    mesh: true,
    selectable: true,
  },
  {
    id: 'usd',
    label: 'USD (USDA text, visualisation)',
    extension: 'usda',
    kind: 'mesh',
    writer: 'Built-in writer, Z-up, metersPerUnit',
    mesh: true,
    selectable: true,
  },
  {
    id: 'ply',
    label: 'PLY with vertex colours',
    extension: 'ply',
    kind: 'mesh',
    writer: 'Built-in writer',
    mesh: true,
    selectable: true,
  },
  {
    id: 'sketch-dxf',
    label: 'DXF from sketch (layers, units)',
    extension: 'dxf',
    kind: 'sketch',
    writer: 'Built-in writer, layer per sketch',
    mesh: false,
    selectable: false,
  },
  {
    id: 'flat-dxf',
    label: 'DXF flat pattern (bend layers)',
    extension: 'dxf',
    kind: 'sketch',
    writer: 'Sheet-metal engine, OUTLINE/BEND_UP/BEND_DOWN',
    mesh: false,
    selectable: false,
  },
  {
    id: 'drawing-pdf',
    label: 'PDF of drawing',
    extension: 'pdf',
    kind: 'report',
    writer: 'Drawing engine (§14)',
    mesh: false,
    selectable: false,
  },
  {
    id: 'bom-csv',
    label: 'BOM as CSV',
    extension: 'csv',
    kind: 'data',
    writer: 'Built-in writer, quantity/material/mass',
    mesh: false,
    selectable: true,
  },
  {
    id: 'bom-xlsx',
    label: 'BOM as XLSX',
    extension: 'xlsx',
    kind: 'data',
    writer: 'ExcelJS, quantity/material/mass',
    mesh: false,
    selectable: true,
  },
  {
    id: 'parameters-csv',
    label: 'Parameters table as CSV',
    extension: 'csv',
    kind: 'data',
    writer: 'Design + model parameters',
    mesh: false,
    selectable: false,
  },
  {
    id: 'cam-setup',
    label: 'CAM setup sheet / tool list',
    extension: 'html',
    kind: 'report',
    writer: 'CAM engine (§13) setup sheet + tool CSV',
    mesh: false,
    selectable: false,
  },
  {
    id: 'simulation-pdf',
    label: 'Simulation report PDF',
    extension: 'pdf',
    kind: 'report',
    writer: 'Simulation engine (§11)',
    mesh: false,
    selectable: false,
  },
  {
    id: 'sat',
    label: 'SAT (ACIS) solids',
    extension: 'sat',
    kind: 'status',
    writer: 'No ACIS kernel',
    mesh: false,
    selectable: false,
    statusNote: 'Dependency decision (ACIS kernel); STEP carries the same solids today.',
  },
  {
    id: 'parasolid',
    label: 'Parasolid (.x_t)',
    extension: 'x_t',
    kind: 'status',
    writer: 'No Parasolid kernel',
    mesh: false,
    selectable: false,
    statusNote: 'Dependency decision (Parasolid kernel); STEP carries the same solids today.',
  },
  {
    id: 'fusion-archive',
    label: 'Fusion archive (.f3d/.f3z) with history',
    extension: 'f3d',
    kind: 'status',
    writer: 'Proprietary container',
    mesh: false,
    selectable: false,
    statusNote:
      'No public writer for the Fusion container; the native Dockflow document preserves the full timeline.',
  },
  {
    id: 'dwg',
    label: 'DWG (sketch / flat pattern)',
    extension: 'dwg',
    kind: 'status',
    writer: 'No binary DWG writer',
    mesh: false,
    selectable: false,
    statusNote:
      'LibreDWG is the decided DWG engine (2026-12-28) and dwg2dxf import is wired; the binary DWG writer (dxf2dwg) is not wired yet, so DXF carries the same geometry and layers today.',
  },
  {
    id: 'pdf-3d',
    label: '3D PDF of model',
    extension: 'pdf',
    kind: 'status',
    writer: 'No PRC/U3D writer',
    mesh: false,
    selectable: false,
    statusNote:
      'Dependency decision (PRC/U3D writer); drawing PDF plus glTF/USD cover review today.',
  },
];

export function cadExportFormat(id: string): CadExportFormat | null {
  return CAD_EXPORT_FORMATS.find((format) => format.id === id) ?? null;
}

/** One tessellated body from the kernel, ready for the mesh writers. */
export interface CadExportBody {
  /** Component instance id, or `__root__` for the root body. */
  id: string;
  definitionId: string;
  name: string;
  /** sRGB hex `#rrggbb` from the appearance system. */
  color: string;
  roughness: number;
  metalness: number;
  opacity: number;
  materialId: string | null;
  materialName: string | null;
  positions: number[];
  indices: number[];
  mass: CadMassProperties;
}

export function exportUnitScale(unit: CadExportUnit): number {
  switch (unit) {
    case 'cm':
      return 0.1;
    case 'm':
      return 0.001;
    case 'in':
      return 1 / 25.4;
    default:
      return 1;
  }
}

/** DXF $INSUNITS code for an export unit. */
export function dxfInsunits(unit: CadExportUnit): number {
  return { mm: 4, cm: 5, m: 6, in: 1 }[unit];
}

export function safeExportFilename(name: string, extension: string): string {
  const base =
    name
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\w.-]+/g, '_')
      .replace(/^[._]+|[._]+$/g, '')
      .slice(0, 120) || 'cad-export';
  return `${base}.${extension.replace(/^\./, '')}`;
}

/**
 * Effective export colour for a body: a component instance uses its
 * material's synced appearance when it has one, else the design body
 * appearance (face overrides / follow-material included).
 */
export function exportBodyAppearance(
  design: CadDesign,
  instanceId: string,
): { color: string; roughness: number; metalness: number; opacity: number } {
  if (instanceId !== '__root__') {
    const synced = findAppearance(design, componentMaterial(design, instanceId)?.appearanceId);
    if (synced) {
      return {
        color: synced.color,
        roughness: synced.roughness,
        metalness: synced.metalness,
        opacity: synced.opacity ?? 1,
      };
    }
  }
  const appearance = resolveAppearance(design);
  return {
    color: appearance.color,
    roughness: appearance.roughness,
    metalness: appearance.metalness,
    opacity: appearance.opacity ?? 1,
  };
}

export function hexToRgb01(hex: string): [number, number, number] {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return [0.8, 0.8, 0.8];
  const value = Number.parseInt(match[1] ?? '', 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

export function srgbToLinear(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

export type Vec3 = [number, number, number];

export function vertexAt(positions: number[], index: number): Vec3 {
  return [positions[index * 3] ?? 0, positions[index * 3 + 1] ?? 0, positions[index * 3 + 2] ?? 0];
}

export function triangleNormal(a: Vec3, b: Vec3, c: Vec3): Vec3 {
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  const length = Math.hypot(nx, ny, nz);
  return length > 0 ? [nx / length, ny / length, nz / length] : [0, 0, 0];
}

/**
 * Refinement: midpoint-subdivide every triangle with an edge longer
 * than `maxEdgeMm` until the bound holds (or the triangle cap /
 * iteration cap is hit, reported via `capped`).
 */
export function subdivideMeshToMaxEdge(
  positions: number[],
  indices: number[],
  maxEdgeMm: number,
  maxTriangles = 2_000_000,
): { positions: number[]; indices: number[]; capped: boolean } {
  if (!(maxEdgeMm > 0)) return { positions, indices, capped: false };
  let currentPositions = positions;
  let currentIndices = indices;
  for (let iteration = 0; iteration < 10; iteration++) {
    const edgeLength = (a: number, b: number) => {
      const pa = vertexAt(currentPositions, a);
      const pb = vertexAt(currentPositions, b);
      return Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]);
    };
    let needsSplit = false;
    for (let i = 0; i < currentIndices.length; i += 3) {
      const [a, b, c] = [
        currentIndices[i] ?? 0,
        currentIndices[i + 1] ?? 0,
        currentIndices[i + 2] ?? 0,
      ];
      if (
        edgeLength(a, b) > maxEdgeMm ||
        edgeLength(b, c) > maxEdgeMm ||
        edgeLength(c, a) > maxEdgeMm
      ) {
        needsSplit = true;
        break;
      }
    }
    if (!needsSplit) return { positions: currentPositions, indices: currentIndices, capped: false };
    if (currentIndices.length / 3 >= maxTriangles) {
      return { positions: currentPositions, indices: currentIndices, capped: true };
    }
    const nextPositions = [...currentPositions];
    const midpointCache = new Map<string, number>();
    const midpoint = (a: number, b: number): number => {
      const key = a < b ? `${a}:${b}` : `${b}:${a}`;
      const cached = midpointCache.get(key);
      if (cached !== undefined) return cached;
      const pa = vertexAt(currentPositions, a);
      const pb = vertexAt(currentPositions, b);
      nextPositions.push((pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2, (pa[2] + pb[2]) / 2);
      const index = nextPositions.length / 3 - 1;
      midpointCache.set(key, index);
      return index;
    };
    const nextIndices: number[] = [];
    for (let i = 0; i < currentIndices.length; i += 3) {
      const [a, b, c] = [
        currentIndices[i] ?? 0,
        currentIndices[i + 1] ?? 0,
        currentIndices[i + 2] ?? 0,
      ];
      const long =
        edgeLength(a, b) > maxEdgeMm ||
        edgeLength(b, c) > maxEdgeMm ||
        edgeLength(c, a) > maxEdgeMm;
      if (!long) {
        nextIndices.push(a, b, c);
        continue;
      }
      const ab = midpoint(a, b);
      const bc = midpoint(b, c);
      const ca = midpoint(c, a);
      nextIndices.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    }
    currentPositions = nextPositions;
    currentIndices = nextIndices;
  }
  return { positions: currentPositions, indices: currentIndices, capped: true };
}

/** Apply unit scale (+ optional Z-up → Y-up) to a body's positions. */
export function transformedPositions(
  body: CadExportBody,
  unit: CadExportUnit,
  yUp = false,
): number[] {
  const scale = exportUnitScale(unit);
  const out = new Array<number>(body.positions.length);
  for (let i = 0; i < body.positions.length; i += 3) {
    const x = (body.positions[i] ?? 0) * scale;
    const y = (body.positions[i + 1] ?? 0) * scale;
    const z = (body.positions[i + 2] ?? 0) * scale;
    if (yUp) {
      out[i] = x;
      out[i + 1] = z;
      out[i + 2] = -y;
    } else {
      out[i] = x;
      out[i + 1] = y;
      out[i + 2] = z;
    }
  }
  return out;
}

export function allTriangles(bodies: CadExportBody[], unit: CadExportUnit) {
  const triangles: Array<{ normal: Vec3; vertices: [Vec3, Vec3, Vec3] }> = [];
  for (const body of bodies) {
    const positions = transformedPositions(body, unit);
    for (let i = 0; i < body.indices.length; i += 3) {
      const vertices: [Vec3, Vec3, Vec3] = [
        vertexAt(positions, body.indices[i] ?? 0),
        vertexAt(positions, body.indices[i + 1] ?? 0),
        vertexAt(positions, body.indices[i + 2] ?? 0),
      ];
      triangles.push({ normal: triangleNormal(...vertices), vertices });
    }
  }
  return triangles;
}

/** Binary STL: 80-byte header, triangle count, float32 facets. */
export function bodiesToStlBinary(bodies: CadExportBody[], unit: CadExportUnit = 'mm'): Uint8Array {
  const triangles = allTriangles(bodies, unit);
  const bytes = new Uint8Array(84 + triangles.length * 50);
  const view = new DataView(bytes.buffer);
  const header = 'Dockflow CAD export';
  for (let i = 0; i < header.length; i++) bytes[i] = header.charCodeAt(i);
  view.setUint32(80, triangles.length, true);
  triangles.forEach((triangle, index) => {
    const offset = 84 + index * 50;
    const values = [...triangle.normal, ...triangle.vertices.flat()];
    values.forEach((value, slot) => {
      view.setFloat32(offset + slot * 4, value, true);
    });
    view.setUint16(offset + 48, 0, true);
  });
  return bytes;
}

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

export function vertexNormals(positions: number[], indices: number[]): number[] {
  const normals = new Array<number>(positions.length).fill(0);
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i] ?? 0, indices[i + 1] ?? 0, indices[i + 2] ?? 0];
    const normal = triangleNormal(
      vertexAt(positions, a),
      vertexAt(positions, b),
      vertexAt(positions, c),
    );
    for (const index of [a, b, c]) {
      normals[index * 3] = (normals[index * 3] ?? 0) + normal[0];
      normals[index * 3 + 1] = (normals[index * 3 + 1] ?? 0) + normal[1];
      normals[index * 3 + 2] = (normals[index * 3 + 2] ?? 0) + normal[2];
    }
  }
  for (let i = 0; i < normals.length; i += 3) {
    const length = Math.hypot(normals[i] ?? 0, normals[i + 1] ?? 0, normals[i + 2] ?? 0) || 1;
    normals[i] = (normals[i] ?? 0) / length;
    normals[i + 1] = (normals[i + 1] ?? 0) / length;
    normals[i + 2] = (normals[i + 2] ?? 0) / length;
  }
  return normals;
}

export function materialKey(body: CadExportBody): string {
  return safeExportFilename(body.materialName ?? body.name, '').replace(/\.$/, '') || 'material';
}

/** OBJ + MTL pair; one object + material per body. */
export function bodiesToObj(
  bodies: CadExportBody[],
  unit: CadExportUnit = 'mm',
  mtlFileName = 'model.mtl',
): { obj: string; mtl: string } {
  const objLines = ['# Dockflow CAD export', `mtllib ${mtlFileName}`];
  const mtlLines = ['# Dockflow CAD materials'];
  const seenMaterials = new Set<string>();
  let vertexOffset = 0;
  for (const body of bodies) {
    const positions = transformedPositions(body, unit);
    const normals = vertexNormals(positions, body.indices);
    const key = materialKey(body);
    objLines.push(`o ${body.name.replace(/\s+/g, '_')}`, `usemtl ${key}`);
    for (let i = 0; i < positions.length; i += 3) {
      objLines.push(`v ${positions[i]} ${positions[i + 1]} ${positions[i + 2]}`);
    }
    for (let i = 0; i < normals.length; i += 3) {
      objLines.push(`vn ${normals[i]} ${normals[i + 1]} ${normals[i + 2]}`);
    }
    for (let i = 0; i < body.indices.length; i += 3) {
      const face = [body.indices[i] ?? 0, body.indices[i + 1] ?? 0, body.indices[i + 2] ?? 0]
        .map((index) => `${index + 1 + vertexOffset}//${index + 1 + vertexOffset}`)
        .join(' ');
      objLines.push(`f ${face}`);
    }
    vertexOffset += positions.length / 3;
    if (!seenMaterials.has(key)) {
      seenMaterials.add(key);
      const [r, g, b] = hexToRgb01(body.color);
      mtlLines.push(
        `newmtl ${key}`,
        `Kd ${r.toFixed(4)} ${g.toFixed(4)} ${b.toFixed(4)}`,
        `Ks ${(body.metalness * 0.5).toFixed(4)} ${(body.metalness * 0.5).toFixed(4)} ${(body.metalness * 0.5).toFixed(4)}`,
        `Ns ${Math.round((1 - body.roughness) * 900)}`,
        `d ${body.opacity}`,
        'illum 2',
        '',
      );
    }
  }
  return { obj: `${objLines.join('\n')}\n`, mtl: `${mtlLines.join('\n')}\n` };
}

export function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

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
