/**
 * CAD export engine (Fusion parity §1, slice 23; contract
 * docs/plans/cad-export.md): format catalogue with honest writer
 * status, pure mesh/2D/data writers over tessellated bodies from the
 * OCCT kernel, refinement (max-edge subdivision), BOM + parameters
 * tables. STEP/IGES solids and ZIP/XLSX packaging live server-side
 * (kernel + jszip/exceljs); everything here is deterministic and
 * unit-tested, including round-trips through the import parsers.
 */

import type { CadCamTool, CadDesign, CadMassProperties, CadSketchFeature } from '../cad-types';
import type { CadAssemblyEvaluation } from './assembly';
import { modelParameters } from './history';
import {
  componentMaterial,
  findAppearance,
  findMaterial,
  massGrams,
  resolveAppearance,
} from './materials';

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
      'Dependency decision (libredwg is GPL); DXF carries the same geometry and layers today.',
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
  const value = Number.parseInt(match[1], 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

function srgbToLinear(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

type Vec3 = [number, number, number];

function vertexAt(positions: number[], index: number): Vec3 {
  return [positions[index * 3], positions[index * 3 + 1], positions[index * 3 + 2]];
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
      const [a, b, c] = [currentIndices[i], currentIndices[i + 1], currentIndices[i + 2]];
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
      const [a, b, c] = [currentIndices[i], currentIndices[i + 1], currentIndices[i + 2]];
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
function transformedPositions(body: CadExportBody, unit: CadExportUnit, yUp = false): number[] {
  const scale = exportUnitScale(unit);
  const out = new Array<number>(body.positions.length);
  for (let i = 0; i < body.positions.length; i += 3) {
    const x = body.positions[i] * scale;
    const y = body.positions[i + 1] * scale;
    const z = body.positions[i + 2] * scale;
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

function allTriangles(bodies: CadExportBody[], unit: CadExportUnit) {
  const triangles: Array<{ normal: Vec3; vertices: [Vec3, Vec3, Vec3] }> = [];
  for (const body of bodies) {
    const positions = transformedPositions(body, unit);
    for (let i = 0; i < body.indices.length; i += 3) {
      const vertices: [Vec3, Vec3, Vec3] = [
        vertexAt(positions, body.indices[i]),
        vertexAt(positions, body.indices[i + 1]),
        vertexAt(positions, body.indices[i + 2]),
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

function vertexNormals(positions: number[], indices: number[]): number[] {
  const normals = new Array<number>(positions.length).fill(0);
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i], indices[i + 1], indices[i + 2]];
    const normal = triangleNormal(
      vertexAt(positions, a),
      vertexAt(positions, b),
      vertexAt(positions, c),
    );
    for (const index of [a, b, c]) {
      normals[index * 3] += normal[0];
      normals[index * 3 + 1] += normal[1];
      normals[index * 3 + 2] += normal[2];
    }
  }
  for (let i = 0; i < normals.length; i += 3) {
    const length = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
    normals[i] /= length;
    normals[i + 1] /= length;
    normals[i + 2] /= length;
  }
  return normals;
}

function materialKey(body: CadExportBody): string {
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
      const face = [body.indices[i], body.indices[i + 1], body.indices[i + 2]]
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

function escapeXml(text: string): string {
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

function base64Encode(bytes: Uint8Array): string {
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
        min[axis] = Math.min(min[axis], positions[i + axis]);
        max[axis] = Math.max(max[axis], positions[i + axis]);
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

function usdPrimName(name: string, used: Set<string>): string {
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
        `3 ${body.indices[i] + offset} ${body.indices[i + 1] + offset} ${body.indices[i + 2] + offset}`,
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

function csvCell(value: string | number | null): string {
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
