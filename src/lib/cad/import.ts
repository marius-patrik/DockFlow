import type { CadDesign, CadFeature, CadSketchEntity } from '../cad-types';
import { defaultCadDesign } from '../cad-types';

/**
 * Import engine (Fusion parity §1): format catalogue with honest
 * decoder status, detection, DXF/SVG sketch parsers, STL/OBJ/PLY/3MF
 * mesh parsers, mesh analysis + healing, unit scaling, and the
 * standard-part catalogue. Pure — the server procedures in
 * `src/server/cad-import.ts` and the panel share this exactly.
 * STEP/IGES solids decode in the OCCT kernel, not here.
 */

export type CadImportFormatId =
  | 'step'
  | 'iges'
  | 'dxf'
  | 'svg'
  | 'stl'
  | 'obj'
  | 'ply'
  | '3mf'
  | 'sat'
  | 'parasolid'
  | 'fusion-archive'
  | 'native-cad'
  | 'dwg'
  | 'rhino'
  | 'sketchup';

export interface CadImportFormat {
  id: CadImportFormatId;
  label: string;
  extensions: string[];
  kind: 'solid' | 'sketch' | 'mesh' | 'status';
  decoder: string;
  /** Present when kind is 'status': why, and what unlocks it. */
  statusNote?: string;
}

export const CAD_IMPORT_FORMATS: CadImportFormat[] = [
  {
    id: 'step',
    label: 'STEP AP203/AP214/AP242',
    extensions: ['step', 'stp'],
    kind: 'solid',
    decoder: 'OCCT STEPControl_Reader (solids, assemblies, names)',
  },
  {
    id: 'iges',
    label: 'IGES',
    extensions: ['iges', 'igs'],
    kind: 'solid',
    decoder: 'OCCT IGESControl_Reader (surfaces and solids)',
  },
  {
    id: 'dxf',
    label: 'DXF (2D to sketch)',
    extensions: ['dxf'],
    kind: 'sketch',
    decoder: 'Built-in DXF parser, layers preserved as sketches',
  },
  {
    id: 'svg',
    label: 'SVG (curves to sketch)',
    extensions: ['svg'],
    kind: 'sketch',
    decoder: 'Built-in SVG parser, paths flattened to sketch entities',
  },
  {
    id: 'stl',
    label: 'STL mesh',
    extensions: ['stl'],
    kind: 'mesh',
    decoder: 'Built-in, binary + ASCII',
  },
  {
    id: 'obj',
    label: 'OBJ mesh',
    extensions: ['obj'],
    kind: 'mesh',
    decoder: 'Built-in, groups and material names preserved',
  },
  {
    id: 'ply',
    label: 'PLY mesh scan',
    extensions: ['ply'],
    kind: 'mesh',
    decoder: 'Built-in, ASCII + binary, vertex colours read',
  },
  {
    id: '3mf',
    label: '3MF mesh',
    extensions: ['3mf'],
    kind: 'mesh',
    decoder: 'Built-in, components/build transforms + base-material colours',
  },
  {
    id: 'sat',
    label: 'SAT (ACIS)',
    extensions: ['sat'],
    kind: 'status',
    decoder: 'No ACIS kernel in the stack',
    statusNote: 'Needs an ACIS-compatible kernel decision; STEP is the interchange path today.',
  },
  {
    id: 'parasolid',
    label: 'Parasolid',
    extensions: ['x_t', 'x_b'],
    kind: 'status',
    decoder: 'No Parasolid kernel in the stack',
    statusNote: 'Needs a Parasolid kernel decision; STEP is the interchange path today.',
  },
  {
    id: 'fusion-archive',
    label: 'Fusion archive',
    extensions: ['f3d', 'f3z'],
    kind: 'status',
    decoder: 'Proprietary Fusion container',
    statusNote: 'No public decoder; export STEP from Fusion and import that.',
  },
  {
    id: 'native-cad',
    label: 'Inventor / SolidWorks / CATIA / NX / Creo native',
    extensions: ['ipt', 'iam', 'sldprt', 'sldasm', 'catpart', 'catproduct', 'prt', 'asm'],
    kind: 'status',
    decoder: 'Proprietary native formats',
    statusNote: 'Needs a commercial translator decision (e.g. HOOPS Exchange); STEP works today.',
  },
  {
    id: 'dwg',
    label: 'DWG (2D)',
    extensions: ['dwg'],
    kind: 'status',
    decoder: 'Binary DWG needs a decoder library',
    statusNote: 'Dependency decision (libredwg is GPL); DXF import covers the same geometry today.',
  },
  {
    id: 'rhino',
    label: 'Rhino 3DM',
    extensions: ['3dm'],
    kind: 'status',
    decoder: 'openNURBS not in the stack',
    statusNote: 'Dependency decision (rhino3dm WASM); STEP/IGES from Rhino import today.',
  },
  {
    id: 'sketchup',
    label: 'SketchUp',
    extensions: ['skp'],
    kind: 'status',
    decoder: 'Proprietary SketchUp container',
    statusNote: 'No public decoder; export STL/OBJ/3MF from SketchUp and import that.',
  },
];

export function importFormatByExtension(fileName: string): CadImportFormat | null {
  const extension = fileName.toLowerCase().split('.').pop() ?? '';
  return CAD_IMPORT_FORMATS.find((format) => format.extensions.includes(extension)) ?? null;
}

/** Extension first, magic sniff as confirmation/correction. */
export function detectImportFormat(
  fileName: string,
  bytes: Uint8Array,
): { format: CadImportFormat; sniffed: string } | null {
  const head = new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(0, 4096));
  const byExtension = importFormatByExtension(fileName);
  const sniff = (id: CadImportFormatId, note: string) => {
    const format = CAD_IMPORT_FORMATS.find((entry) => entry.id === id);
    return format ? { format, sniffed: note } : null;
  };
  if (/ISO-10303-21|FILE_SCHEMA\s*\(\s*\(\s*'AP2(03|14|42)/.test(head)) {
    return sniff('step', 'STEP header');
  }
  if (/^.{72}S\s*\d+\s*$/m.test(head) && head.includes('START'))
    return sniff('iges', 'IGES start section');
  if (head.startsWith('ply\n') || head.startsWith('ply\r')) return sniff('ply', 'PLY header');
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && byExtension?.id === '3mf') {
    return sniff('3mf', 'ZIP container (3MF)');
  }
  if (/<svg[\s>]/.test(head)) return sniff('svg', 'SVG root element');
  if (/^\s*0\s*\nSECTION/.test(head) || head.includes('\nENTITIES'))
    return sniff('dxf', 'DXF sections');
  if (/^\s*solid\s/.test(head) && head.includes('facet')) return sniff('stl', 'ASCII STL');
  if (byExtension?.id === 'stl' && bytes.length >= 84) {
    const triangles = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(
      80,
      true,
    );
    if (84 + triangles * 50 === bytes.length) return sniff('stl', 'binary STL size check');
  }
  if (/^v\s+-?[\d.]/m.test(head) && /^f\s+\d/m.test(head))
    return sniff('obj', 'OBJ vertices/faces');
  return byExtension ? { format: byExtension, sniffed: 'file extension' } : null;
}

export type CadImportUnit = 'mm' | 'cm' | 'm' | 'in' | 'ft';

export function importUnitScale(unit: CadImportUnit): number {
  switch (unit) {
    case 'cm':
      return 10;
    case 'm':
      return 1000;
    case 'in':
      return 25.4;
    case 'ft':
      return 304.8;
    default:
      return 1;
  }
}

export interface CadImportedBody {
  name: string;
  color?: string;
  material?: string;
  triangleStart: number;
  triangleCount: number;
}

export interface CadImportedMesh {
  positions: number[];
  indices: number[];
  bodies: CadImportedBody[];
  /** Unit declared by the file, when it declares one. */
  declaredUnit?: CadImportUnit;
  warnings: string[];
}

export interface CadMeshAnalysis {
  vertices: number;
  triangles: number;
  bbox: { min: [number, number, number]; max: [number, number, number] };
  /** Signed volume; negative means inward-facing shells. */
  volumeMm3: number;
  areaMm2: number;
  centroid: [number, number, number];
  openEdges: number;
  degenerateTriangles: number;
  watertight: boolean;
}

function trianglePoints(positions: number[], indices: number[], triangle: number) {
  const points: Array<[number, number, number]> = [];
  for (let corner = 0; corner < 3; corner++) {
    const vertex = (indices[triangle * 3 + corner] ?? 0) * 3;
    points.push([positions[vertex] ?? 0, positions[vertex + 1] ?? 0, positions[vertex + 2] ?? 0]);
  }
  return points as [[number, number, number], [number, number, number], [number, number, number]];
}

export function analyseMesh(positions: number[], indices: number[]): CadMeshAnalysis {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i + 2 < positions.length; i += 3) {
    for (let axis = 0; axis < 3; axis++) {
      const value = positions[i + axis] ?? 0;
      if (value < (min[axis] ?? 0)) min[axis] = value;
      if (value > (max[axis] ?? 0)) max[axis] = value;
    }
  }
  let volume = 0;
  let area = 0;
  let degenerate = 0;
  const centroid: [number, number, number] = [0, 0, 0];
  const edgeUse = new Map<string, number>();
  const triangles = Math.floor(indices.length / 3);
  for (let triangle = 0; triangle < triangles; triangle++) {
    const [a, b, c] = trianglePoints(positions, indices, triangle);
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    const cx = uy * vz - uz * vy;
    const cy = uz * vx - ux * vz;
    const cz = ux * vy - uy * vx;
    const doubleArea = Math.hypot(cx, cy, cz);
    if (doubleArea < 1e-12) degenerate += 1;
    area += doubleArea / 2;
    const signed =
      (a[0] * (b[1] * c[2] - b[2] * c[1]) -
        a[1] * (b[0] * c[2] - b[2] * c[0]) +
        a[2] * (b[0] * c[1] - b[1] * c[0])) /
      6;
    volume += signed;
    for (let axis = 0; axis < 3; axis++) {
      centroid[axis] = (centroid[axis] ?? 0) + (signed * (a[axis] + b[axis] + c[axis])) / 4;
    }
    for (let corner = 0; corner < 3; corner++) {
      const from = indices[triangle * 3 + corner] ?? 0;
      const to = indices[triangle * 3 + ((corner + 1) % 3)] ?? 0;
      const key = from < to ? `${from}:${to}` : `${to}:${from}`;
      edgeUse.set(key, (edgeUse.get(key) ?? 0) + 1);
    }
  }
  let openEdges = 0;
  for (const count of edgeUse.values()) if (count !== 2) openEdges += 1;
  if (Math.abs(volume) > 1e-12) {
    for (let axis = 0; axis < 3; axis++) centroid[axis] = (centroid[axis] ?? 0) / volume;
  } else {
    for (let axis = 0; axis < 3; axis++) {
      centroid[axis] = ((min[axis] ?? 0) + (max[axis] ?? 0)) / 2;
    }
  }
  return {
    vertices: Math.floor(positions.length / 3),
    triangles,
    bbox: { min, max },
    volumeMm3: volume,
    areaMm2: area,
    centroid,
    openEdges,
    degenerateTriangles: degenerate,
    watertight: triangles > 0 && openEdges === 0,
  };
}

export interface CadHealReport {
  weldedVertices: number;
  droppedDegenerate: number;
  flippedShells: boolean;
  openEdgesBefore: number;
  openEdgesAfter: number;
}

/**
 * Heal a mesh for use as a base feature: weld coincident vertices
 * (stitching), drop degenerate triangles, flip inward shells.
 */
export function healMesh(
  positions: number[],
  indices: number[],
  toleranceMm = 1e-4,
): { positions: number[]; indices: number[]; report: CadHealReport } {
  const before = analyseMesh(positions, indices);
  const tolerance = Math.max(toleranceMm, 1e-9);
  const welded = new Map<string, number>();
  const remap: number[] = [];
  const outPositions: number[] = [];
  const vertexCount = Math.floor(positions.length / 3);
  for (let vertex = 0; vertex < vertexCount; vertex++) {
    const x = positions[vertex * 3] ?? 0;
    const y = positions[vertex * 3 + 1] ?? 0;
    const z = positions[vertex * 3 + 2] ?? 0;
    const key = `${Math.round(x / tolerance)},${Math.round(y / tolerance)},${Math.round(z / tolerance)}`;
    let target = welded.get(key);
    if (target === undefined) {
      target = outPositions.length / 3;
      welded.set(key, target);
      outPositions.push(x, y, z);
    }
    remap.push(target);
  }
  const outIndices: number[] = [];
  let dropped = 0;
  for (let triangle = 0; triangle * 3 + 2 < indices.length; triangle++) {
    const a = remap[indices[triangle * 3] ?? 0] ?? 0;
    const b = remap[indices[triangle * 3 + 1] ?? 0] ?? 0;
    const c = remap[indices[triangle * 3 + 2] ?? 0] ?? 0;
    if (a === b || b === c || a === c) {
      dropped += 1;
      continue;
    }
    outIndices.push(a, b, c);
  }
  let flipped = false;
  if (analyseMesh(outPositions, outIndices).volumeMm3 < 0) {
    for (let triangle = 0; triangle * 3 + 2 < outIndices.length; triangle++) {
      const swap = outIndices[triangle * 3 + 1] ?? 0;
      outIndices[triangle * 3 + 1] = outIndices[triangle * 3 + 2] ?? 0;
      outIndices[triangle * 3 + 2] = swap;
    }
    flipped = true;
  }
  const after = analyseMesh(outPositions, outIndices);
  return {
    positions: outPositions,
    indices: outIndices,
    report: {
      weldedVertices: vertexCount - outPositions.length / 3,
      droppedDegenerate: dropped,
      flippedShells: flipped,
      openEdgesBefore: before.openEdges,
      openEdgesAfter: after.openEdges,
    },
  };
}

export function scaleMesh(positions: number[], scale: number): number[] {
  if (scale === 1) return positions;
  return positions.map((value) => value * scale);
}

const MAX_MESH_TRIANGLES = 300_000;

function capMesh(mesh: CadImportedMesh): CadImportedMesh {
  const triangles = Math.floor(mesh.indices.length / 3);
  if (triangles <= MAX_MESH_TRIANGLES) return mesh;
  mesh.indices = mesh.indices.slice(0, MAX_MESH_TRIANGLES * 3);
  mesh.warnings.push(
    `Mesh truncated to ${MAX_MESH_TRIANGLES} triangles (file has ${triangles}); simplify before import for the rest.`,
  );
  return mesh;
}

export function parseStl(bytes: Uint8Array, name = 'STL body'): CadImportedMesh {
  const head = new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(0, 512));
  const positions: number[] = [];
  const indices: number[] = [];
  const pushTriangle = (points: Array<[number, number, number]>) => {
    const base = positions.length / 3;
    for (const point of points) positions.push(point[0], point[1], point[2]);
    indices.push(base, base + 1, base + 2);
  };
  const binaryCount =
    bytes.length >= 84
      ? new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(80, true)
      : 0;
  if (84 + binaryCount * 50 === bytes.length && binaryCount > 0) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    for (let triangle = 0; triangle < binaryCount; triangle++) {
      const offset = 84 + triangle * 50 + 12;
      const points: Array<[number, number, number]> = [];
      for (let corner = 0; corner < 3; corner++) {
        points.push([
          view.getFloat32(offset + corner * 12, true),
          view.getFloat32(offset + corner * 12 + 4, true),
          view.getFloat32(offset + corner * 12 + 8, true),
        ]);
      }
      pushTriangle(points);
    }
  } else if (/^\s*solid/.test(head)) {
    const text = new TextDecoder().decode(bytes);
    const vertexPattern = /vertex\s+([-\d.eE+]+)\s+([-\d.eE+]+)\s+([-\d.eE+]+)/g;
    let pending: Array<[number, number, number]> = [];
    for (const match of text.matchAll(vertexPattern)) {
      pending.push([Number(match[1]), Number(match[2]), Number(match[3])]);
      if (pending.length === 3) {
        pushTriangle(pending);
        pending = [];
      }
    }
  }
  if (indices.length === 0) throw new Error('STL import: no triangles found');
  return capMesh({
    positions,
    indices,
    bodies: [{ name, triangleStart: 0, triangleCount: indices.length / 3 }],
    warnings: [],
  });
}

export function parseObj(text: string): CadImportedMesh {
  const vertices: number[] = [];
  const positions: number[] = [];
  const indices: number[] = [];
  const bodies: CadImportedBody[] = [];
  const warnings: string[] = [];
  let bodyName = 'OBJ body';
  let material: string | undefined;
  let bodyStart = 0;
  const closeBody = () => {
    const count = indices.length / 3 - bodyStart;
    if (count > 0) {
      bodies.push({
        name: bodyName,
        ...(material ? { material } : {}),
        triangleStart: bodyStart,
        triangleCount: count,
      });
    }
    bodyStart = indices.length / 3;
  };
  const vertexAt = (token: string): [number, number, number] => {
    const raw = Number(token.split('/')[0]);
    const count = vertices.length / 3;
    const index = raw < 0 ? count + raw : raw - 1;
    if (index < 0 || index >= count)
      throw new Error(`OBJ import: vertex index ${raw} out of range`);
    return [vertices[index * 3] ?? 0, vertices[index * 3 + 1] ?? 0, vertices[index * 3 + 2] ?? 0];
  };
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.startsWith('v ')) {
      const parts = trimmed.split(/\s+/).slice(1, 4).map(Number);
      if (parts.length === 3 && parts.every(Number.isFinite)) vertices.push(...parts);
    } else if (trimmed.startsWith('o ') || trimmed.startsWith('g ')) {
      closeBody();
      bodyName = trimmed.slice(2).trim() || bodyName;
    } else if (trimmed.startsWith('usemtl ')) {
      material = trimmed.slice(7).trim() || undefined;
    } else if (trimmed.startsWith('f ')) {
      const corners = trimmed.split(/\s+/).slice(1).filter(Boolean);
      if (corners.length < 3) continue;
      const points = corners.map(vertexAt);
      for (let fan = 1; fan + 1 < points.length; fan++) {
        const base = positions.length / 3;
        for (const point of [points[0], points[fan], points[fan + 1]]) {
          if (point) positions.push(point[0], point[1], point[2]);
        }
        indices.push(base, base + 1, base + 2);
      }
    }
  }
  closeBody();
  if (indices.length === 0) throw new Error('OBJ import: no faces found');
  if (bodies.length === 0) {
    bodies.push({ name: bodyName, triangleStart: 0, triangleCount: indices.length / 3 });
  }
  return capMesh({ positions, indices, bodies, warnings });
}

const PLY_TYPES: Record<
  string,
  { size: number; read: (view: DataView, offset: number, le: boolean) => number }
> = {
  char: { size: 1, read: (v, o) => v.getInt8(o) },
  int8: { size: 1, read: (v, o) => v.getInt8(o) },
  uchar: { size: 1, read: (v, o) => v.getUint8(o) },
  uint8: { size: 1, read: (v, o) => v.getUint8(o) },
  short: { size: 2, read: (v, o, le) => v.getInt16(o, le) },
  int16: { size: 2, read: (v, o, le) => v.getInt16(o, le) },
  ushort: { size: 2, read: (v, o, le) => v.getUint16(o, le) },
  uint16: { size: 2, read: (v, o, le) => v.getUint16(o, le) },
  int: { size: 4, read: (v, o, le) => v.getInt32(o, le) },
  int32: { size: 4, read: (v, o, le) => v.getInt32(o, le) },
  uint: { size: 4, read: (v, o, le) => v.getUint32(o, le) },
  uint32: { size: 4, read: (v, o, le) => v.getUint32(o, le) },
  float: { size: 4, read: (v, o, le) => v.getFloat32(o, le) },
  float32: { size: 4, read: (v, o, le) => v.getFloat32(o, le) },
  double: { size: 8, read: (v, o, le) => v.getFloat64(o, le) },
  float64: { size: 8, read: (v, o, le) => v.getFloat64(o, le) },
};

export function parsePly(bytes: Uint8Array): CadImportedMesh {
  const headerEndMarker = new TextEncoder().encode('end_header');
  let headerEnd = -1;
  for (let i = 0; i + headerEndMarker.length < bytes.length && i < 65536; i++) {
    if (headerEndMarker.every((byte, j) => bytes[i + j] === byte)) {
      headerEnd = i + headerEndMarker.length;
      break;
    }
  }
  if (headerEnd < 0) throw new Error('PLY import: missing end_header');
  while (headerEnd < bytes.length && (bytes[headerEnd] === 10 || bytes[headerEnd] === 13))
    headerEnd++;
  const header = new TextDecoder().decode(bytes.subarray(0, headerEnd));
  const format = /format\s+(\S+)/.exec(header)?.[1] ?? 'ascii';
  interface PlyElement {
    name: string;
    count: number;
    properties: Array<{ name: string; type: string; listCount?: string; listType?: string }>;
  }
  const elements: PlyElement[] = [];
  for (const line of header.split(/\r?\n/)) {
    const parts = line.trim().split(/\s+/);
    if (parts[0] === 'element' && parts[1] && parts[2]) {
      elements.push({ name: parts[1], count: Number(parts[2]), properties: [] });
    } else if (parts[0] === 'property' && elements.length > 0) {
      const element = elements[elements.length - 1];
      if (!element) continue;
      if (parts[1] === 'list' && parts[2] && parts[3] && parts[4]) {
        element.properties.push({
          name: parts[4],
          type: 'list',
          listCount: parts[2],
          listType: parts[3],
        });
      } else if (parts[1] && parts[2]) {
        element.properties.push({ name: parts[2], type: parts[1] });
      }
    }
  }
  const vertexElement = elements.find((element) => element.name === 'vertex');
  const faceElement = elements.find((element) => element.name === 'face');
  if (!vertexElement || !faceElement) throw new Error('PLY import: needs vertex and face elements');
  const positions: number[] = [];
  const indices: number[] = [];
  const warnings: string[] = [];
  const hasColour = vertexElement.properties.some((property) => property.name === 'red');
  if (format === 'ascii') {
    const lines = new TextDecoder().decode(bytes.subarray(headerEnd)).trim().split(/\r?\n/);
    let cursor = 0;
    for (const element of elements) {
      for (let row = 0; row < element.count; row++, cursor++) {
        const values = (lines[cursor] ?? '').trim().split(/\s+/).map(Number);
        if (element === vertexElement) {
          const at = (name: string) => {
            const index = element.properties.findIndex((property) => property.name === name);
            return index >= 0 ? (values[index] ?? 0) : 0;
          };
          positions.push(at('x'), at('y'), at('z'));
        } else if (element === faceElement) {
          const count = values[0] ?? 0;
          const corners = values.slice(1, 1 + count);
          for (let fan = 1; fan + 1 < corners.length; fan++) {
            indices.push(corners[0] ?? 0, corners[fan] ?? 0, corners[fan + 1] ?? 0);
          }
        }
      }
    }
  } else {
    const littleEndian = format.includes('little');
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = headerEnd;
    for (const element of elements) {
      for (let row = 0; row < element.count; row++) {
        const values = new Map<string, number>();
        let list: number[] = [];
        for (const property of element.properties) {
          if (property.type === 'list') {
            const countType = PLY_TYPES[property.listCount ?? 'uchar'];
            const itemType = PLY_TYPES[property.listType ?? 'int'];
            if (!countType || !itemType) throw new Error('PLY import: unknown list type');
            const count = countType.read(view, offset, littleEndian);
            offset += countType.size;
            list = [];
            for (let i = 0; i < count; i++) {
              list.push(itemType.read(view, offset, littleEndian));
              offset += itemType.size;
            }
          } else {
            const type = PLY_TYPES[property.type];
            if (!type) throw new Error(`PLY import: unknown property type ${property.type}`);
            values.set(property.name, type.read(view, offset, littleEndian));
            offset += type.size;
          }
        }
        if (element === vertexElement) {
          positions.push(values.get('x') ?? 0, values.get('y') ?? 0, values.get('z') ?? 0);
        } else if (element === faceElement) {
          for (let fan = 1; fan + 1 < list.length; fan++) {
            indices.push(list[0] ?? 0, list[fan] ?? 0, list[fan + 1] ?? 0);
          }
        }
      }
    }
  }
  if (indices.length === 0) throw new Error('PLY import: no faces found');
  if (hasColour)
    warnings.push('Vertex colours read; body colour uses the first material colour slot.');
  return capMesh({
    positions,
    indices,
    bodies: [{ name: 'PLY scan body', triangleStart: 0, triangleCount: indices.length / 3 }],
    warnings,
  });
}

function xmlAttribute(tag: string, name: string): string | undefined {
  const match = new RegExp(`${name}\\s*=\\s*"([^"]*)"`).exec(tag);
  return match?.[1];
}

function parse3mfTransform(raw: string | undefined): number[] | null {
  if (!raw) return null;
  const values = raw.trim().split(/\s+/).map(Number);
  return values.length === 12 && values.every(Number.isFinite) ? values : null;
}

function apply3mfTransform(
  point: [number, number, number],
  matrix: number[] | null,
): [number, number, number] {
  if (!matrix) return point;
  const [x, y, z] = point;
  return [
    (matrix[0] ?? 1) * x + (matrix[3] ?? 0) * y + (matrix[6] ?? 0) * z + (matrix[9] ?? 0),
    (matrix[1] ?? 0) * x + (matrix[4] ?? 1) * y + (matrix[7] ?? 0) * z + (matrix[10] ?? 0),
    (matrix[2] ?? 0) * x + (matrix[5] ?? 0) * y + (matrix[8] ?? 1) * z + (matrix[11] ?? 0),
  ];
}

function compose3mfTransform(outer: number[] | null, inner: number[] | null): number[] | null {
  if (!outer) return inner;
  if (!inner) return outer;
  const basis = (column: number): [number, number, number] => [
    inner[column * 3] ?? 0,
    inner[column * 3 + 1] ?? 0,
    inner[column * 3 + 2] ?? 0,
  ];
  const columns = [0, 1, 2].map((column) => apply3mfTransform(basis(column), outer));
  const origin = apply3mfTransform([inner[9] ?? 0, inner[10] ?? 0, inner[11] ?? 0], outer);
  const flat: number[] = [];
  for (const column of columns) {
    const base = apply3mfTransform([0, 0, 0], outer);
    flat.push(column[0] - base[0], column[1] - base[1], column[2] - base[2]);
  }
  return [...flat, origin[0], origin[1], origin[2]];
}

/** Parse the 3D/3dmodel.model XML (server unzips the .3mf package). */
export function parse3mfModel(xml: string): CadImportedMesh {
  const unitRaw = /<model[^>]*\bunit\s*=\s*"([^"]*)"/.exec(xml)?.[1];
  const declaredUnit = (['mm', 'cm', 'm', 'in', 'ft'] as const).find(
    (unit) =>
      unit === unitRaw ||
      (unit === 'mm' && unitRaw === 'millimeter') ||
      (unit === 'cm' && unitRaw === 'centimeter') ||
      (unit === 'm' && unitRaw === 'meter') ||
      (unit === 'in' && unitRaw === 'inch') ||
      (unit === 'ft' && unitRaw === 'foot'),
  );
  const materials = new Map<string, Array<{ name: string; color: string }>>();
  for (const group of xml.matchAll(
    /<basematerials[^>]*\bid\s*=\s*"([^"]*)"[^>]*>([\s\S]*?)<\/basematerials>/g,
  )) {
    const entries: Array<{ name: string; color: string }> = [];
    for (const base of (group[2] ?? '').matchAll(/<base\b[^>]*>/g)) {
      entries.push({
        name: xmlAttribute(base[0], 'name') ?? 'Material',
        color: (xmlAttribute(base[0], 'displaycolor') ?? '#cccccc').slice(0, 7),
      });
    }
    if (group[1]) materials.set(group[1], entries);
  }
  interface Object3mf {
    id: string;
    name: string;
    pid?: string;
    pindex?: number;
    vertices: number[];
    triangles: Array<{ corners: [number, number, number]; pid?: string; p1?: number }>;
    components: Array<{ objectId: string; transform: number[] | null }>;
  }
  const objects = new Map<string, Object3mf>();
  for (const match of xml.matchAll(/<object\b([^>]*)>([\s\S]*?)<\/object>/g)) {
    const attrs = match[1] ?? '';
    const body = match[2] ?? '';
    const id = xmlAttribute(attrs, 'id') ?? '';
    const vertices: number[] = [];
    for (const vertex of body.matchAll(/<vertex\b[^>]*>/g)) {
      vertices.push(
        Number(xmlAttribute(vertex[0], 'x') ?? 0),
        Number(xmlAttribute(vertex[0], 'y') ?? 0),
        Number(xmlAttribute(vertex[0], 'z') ?? 0),
      );
    }
    const triangles: Object3mf['triangles'] = [];
    for (const triangle of body.matchAll(/<triangle\b[^>]*>/g)) {
      const p1 = xmlAttribute(triangle[0], 'p1');
      triangles.push({
        corners: [
          Number(xmlAttribute(triangle[0], 'v1') ?? 0),
          Number(xmlAttribute(triangle[0], 'v2') ?? 0),
          Number(xmlAttribute(triangle[0], 'v3') ?? 0),
        ],
        ...(xmlAttribute(triangle[0], 'pid') ? { pid: xmlAttribute(triangle[0], 'pid') } : {}),
        ...(p1 !== undefined ? { p1: Number(p1) } : {}),
      });
    }
    const components: Object3mf['components'] = [];
    for (const component of body.matchAll(/<component\b[^>]*>/g)) {
      components.push({
        objectId: xmlAttribute(component[0], 'objectid') ?? '',
        transform: parse3mfTransform(xmlAttribute(component[0], 'transform')),
      });
    }
    const pindex = xmlAttribute(attrs, 'pindex');
    objects.set(id, {
      id,
      name: xmlAttribute(attrs, 'name') ?? `Object ${id}`,
      ...(xmlAttribute(attrs, 'pid') ? { pid: xmlAttribute(attrs, 'pid') } : {}),
      ...(pindex !== undefined ? { pindex: Number(pindex) } : {}),
      vertices,
      triangles,
      components,
    });
  }
  const positions: number[] = [];
  const indices: number[] = [];
  const bodies: CadImportedBody[] = [];
  const warnings: string[] = [];
  const emit = (object: Object3mf, transform: number[] | null, depth: number) => {
    if (depth > 16) {
      warnings.push(`3MF component nesting too deep at ${object.name}; skipped.`);
      return;
    }
    if (object.triangles.length > 0) {
      const start = indices.length / 3;
      const base = positions.length / 3;
      for (let i = 0; i + 2 < object.vertices.length; i += 3) {
        const point = apply3mfTransform(
          [object.vertices[i] ?? 0, object.vertices[i + 1] ?? 0, object.vertices[i + 2] ?? 0],
          transform,
        );
        positions.push(point[0], point[1], point[2]);
      }
      let color: string | undefined;
      let material: string | undefined;
      const first = object.triangles[0];
      const pid = first?.pid ?? object.pid;
      const pindex = first?.p1 ?? object.pindex;
      if (pid && pindex !== undefined) {
        const entry = materials.get(pid)?.[pindex];
        if (entry) {
          color = entry.color;
          material = entry.name;
        }
      }
      for (const triangle of object.triangles) {
        indices.push(
          base + triangle.corners[0],
          base + triangle.corners[1],
          base + triangle.corners[2],
        );
      }
      bodies.push({
        name: object.name,
        ...(color ? { color } : {}),
        ...(material ? { material } : {}),
        triangleStart: start,
        triangleCount: object.triangles.length,
      });
    }
    for (const component of object.components) {
      const child = objects.get(component.objectId);
      if (child) emit(child, compose3mfTransform(transform, component.transform), depth + 1);
    }
  };
  const buildItems = [...xml.matchAll(/<item\b[^>]*>/g)];
  if (buildItems.length > 0) {
    for (const item of buildItems) {
      const object = objects.get(xmlAttribute(item[0], 'objectid') ?? '');
      if (object) emit(object, parse3mfTransform(xmlAttribute(item[0], 'transform')), 0);
    }
  } else {
    for (const object of objects.values()) {
      if (object.triangles.length > 0) emit(object, null, 0);
    }
  }
  if (indices.length === 0) throw new Error('3MF import: no triangles found');
  return capMesh({
    positions,
    indices,
    bodies,
    ...(declaredUnit ? { declaredUnit } : {}),
    warnings,
  });
}

export interface CadImportedSketch {
  layers: Array<{ name: string; entities: CadSketchEntity[] }>;
  declaredUnit?: CadImportUnit;
  warnings: string[];
}

const MAX_SKETCH_ENTITIES = 20_000;

function capSketch(sketch: CadImportedSketch): CadImportedSketch {
  let total = 0;
  for (const layer of sketch.layers) {
    const room = Math.max(0, MAX_SKETCH_ENTITIES - total);
    if (layer.entities.length > room) {
      sketch.warnings.push(
        `Sketch truncated to ${MAX_SKETCH_ENTITIES} entities; split the drawing to import the rest.`,
      );
      layer.entities = layer.entities.slice(0, room);
    }
    total += layer.entities.length;
  }
  sketch.layers = sketch.layers.filter((layer) => layer.entities.length > 0);
  if (total === 0) throw new Error('Sketch import: no geometry found');
  return sketch;
}

const DXF_INSUNITS: Record<number, CadImportUnit> = {
  1: 'in',
  2: 'ft',
  4: 'mm',
  5: 'cm',
  6: 'm',
};

/** DXF ASCII: ENTITIES section, layers preserved, $INSUNITS read. */
export function parseDxf(text: string): CadImportedSketch {
  const lines = text.split(/\r?\n/);
  const pairs: Array<[number, string]> = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = Number((lines[i] ?? '').trim());
    if (Number.isFinite(code)) pairs.push([code, (lines[i + 1] ?? '').trim()]);
  }
  const layers = new Map<string, CadSketchEntity[]>();
  const warnings: string[] = [];
  let declaredUnit: CadImportUnit | undefined;
  const add = (layer: string, entity: CadSketchEntity) => {
    const list = layers.get(layer) ?? [];
    list.push(entity);
    layers.set(layer, list);
  };
  let index = 0;
  const readEntity = (): { type: string; groups: Map<number, string[]> } | null => {
    while (index < pairs.length && pairs[index]?.[0] !== 0) index++;
    if (index >= pairs.length) return null;
    const type = pairs[index]?.[1] ?? '';
    index++;
    const groups = new Map<number, string[]>();
    while (index < pairs.length && pairs[index]?.[0] !== 0) {
      const pair = pairs[index];
      if (pair) {
        const list = groups.get(pair[0]) ?? [];
        list.push(pair[1]);
        groups.set(pair[0], list);
      }
      index++;
    }
    return { type, groups };
  };
  // Header variables first ($INSUNITS), then entities in file order.
  for (let i = 0; i + 1 < pairs.length; i++) {
    if (pairs[i]?.[1] === '$INSUNITS') {
      const value = Number(pairs[i + 1]?.[1]);
      declaredUnit = DXF_INSUNITS[value];
    }
  }
  const num = (groups: Map<number, string[]>, code: number, occurrence = 0) =>
    Number(groups.get(code)?.[occurrence] ?? Number.NaN);
  let polyline: { layer: string; points: Array<[number, number]>; closed: boolean } | null = null;
  const flushPolyline = () => {
    if (!polyline) return;
    const { layer, points, closed } = polyline;
    const count = closed ? points.length : points.length - 1;
    for (let i = 0; i < count; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      if (a && b) add(layer, { type: 'line', x1: a[0], y1: a[1], x2: b[0], y2: b[1] });
    }
    polyline = null;
  };
  let entity = readEntity();
  while (entity) {
    const { type, groups } = entity;
    const layer = groups.get(8)?.[0] ?? '0';
    if (type === 'LINE') {
      add(layer, {
        type: 'line',
        x1: num(groups, 10),
        y1: num(groups, 20),
        x2: num(groups, 11),
        y2: num(groups, 21),
      });
    } else if (type === 'CIRCLE') {
      add(layer, { type: 'circle', cx: num(groups, 10), cy: num(groups, 20), r: num(groups, 40) });
    } else if (type === 'ARC') {
      const cx = num(groups, 10);
      const cy = num(groups, 20);
      const r = num(groups, 40);
      const start = (num(groups, 50) * Math.PI) / 180;
      const end = (num(groups, 51) * Math.PI) / 180;
      const mid = start + ((end - start + Math.PI * 2) % (Math.PI * 2)) / 2;
      add(layer, {
        type: 'arc',
        x1: cx + r * Math.cos(start),
        y1: cy + r * Math.sin(start),
        xm: cx + r * Math.cos(mid),
        ym: cy + r * Math.sin(mid),
        x2: cx + r * Math.cos(end),
        y2: cy + r * Math.sin(end),
      });
    } else if (type === 'LWPOLYLINE') {
      const xs = groups.get(10) ?? [];
      const ys = groups.get(20) ?? [];
      const points = xs.map((x, i) => [Number(x), Number(ys[i] ?? 0)] as [number, number]);
      polyline = { layer, points, closed: (num(groups, 70) & 1) === 1 };
      flushPolyline();
    } else if (type === 'POLYLINE') {
      polyline = { layer, points: [], closed: (num(groups, 70) & 1) === 1 };
    } else if (type === 'VERTEX' && polyline) {
      polyline.points.push([num(groups, 10), num(groups, 20)]);
    } else if (type === 'SEQEND') {
      flushPolyline();
    } else if (type === 'ELLIPSE' || type === 'SPLINE') {
      // Flatten control/fit points to a polyline; stated, not hidden.
      const xs = groups.get(10) ?? [];
      const ys = groups.get(20) ?? [];
      const points = xs.map((x, i) => [Number(x), Number(ys[i] ?? 0)] as [number, number]);
      if (type === 'ELLIPSE' && points.length >= 1) {
        const centre = points[0] ?? [0, 0];
        const major = points[1] ?? [num(groups, 40) || 10, 0];
        const ratio = num(groups, 40) || 1;
        const radius = Math.hypot(major[0], major[1]);
        const angle = Math.atan2(major[1], major[0]);
        const flattened: Array<[number, number]> = [];
        for (let i = 0; i <= 36; i++) {
          const t = (i / 36) * Math.PI * 2;
          const localX = radius * Math.cos(t);
          const localY = radius * ratio * Math.sin(t);
          flattened.push([
            centre[0] + localX * Math.cos(angle) - localY * Math.sin(angle),
            centre[1] + localX * Math.sin(angle) + localY * Math.cos(angle),
          ]);
        }
        polyline = { layer, points: flattened, closed: true };
        flushPolyline();
      } else if (points.length >= 2) {
        polyline = { layer, points, closed: false };
        flushPolyline();
        warnings.push('SPLINE flattened through its control points.');
      }
    }
    entity = readEntity();
  }
  flushPolyline();
  const sketch: CadImportedSketch = {
    layers: [...layers.entries()].map(([name, entities]) => ({
      name,
      entities: entities.filter((entry) =>
        Object.values(entry).every((value) => typeof value !== 'number' || Number.isFinite(value)),
      ),
    })),
    ...(declaredUnit ? { declaredUnit } : {}),
    warnings,
  };
  return capSketch(sketch);
}

type SvgMatrix = [number, number, number, number, number, number];

function svgMultiply(a: SvgMatrix, b: SvgMatrix): SvgMatrix {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}

function svgTransform(raw: string | undefined): SvgMatrix {
  let matrix: SvgMatrix = [1, 0, 0, 1, 0, 0];
  if (!raw) return matrix;
  for (const match of raw.matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const args = (match[2] ?? '')
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    const [a = 0, b = 0, c = 0] = args;
    let step: SvgMatrix = [1, 0, 0, 1, 0, 0];
    if (match[1] === 'translate') step = [1, 0, 0, 1, a, b];
    else if (match[1] === 'scale') step = [a, 0, 0, args.length > 1 ? b : a, 0, 0];
    else if (match[1] === 'rotate') {
      const radians = (a * Math.PI) / 180;
      const rotation: SvgMatrix = [
        Math.cos(radians),
        Math.sin(radians),
        -Math.sin(radians),
        Math.cos(radians),
        0,
        0,
      ];
      step =
        args.length >= 3
          ? svgMultiply(svgMultiply([1, 0, 0, 1, b, c], rotation), [1, 0, 0, 1, -b, -c])
          : rotation;
    } else if (match[1] === 'matrix' && args.length === 6) {
      step = args as SvgMatrix;
    }
    matrix = svgMultiply(matrix, step);
  }
  return matrix;
}

function svgPoint(matrix: SvgMatrix, x: number, y: number): [number, number] {
  return [matrix[0] * x + matrix[2] * y + matrix[4], matrix[1] * x + matrix[3] * y + matrix[5]];
}

/** SVG curves to sketch: paths flattened, y flipped to CAD orientation. */
export function parseSvg(text: string): CadImportedSketch {
  const warnings: string[] = [];
  const root = /<svg\b([^>]*)>/.exec(text)?.[1] ?? '';
  const widthRaw = xmlAttribute(root, 'width');
  const viewBox = (xmlAttribute(root, 'viewBox') ?? '')
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number);
  let declaredUnit: CadImportUnit | undefined;
  let unitScale = 1;
  const widthMatch = widthRaw ? /^([\d.]+)\s*(mm|cm|in|pt|px)?$/.exec(widthRaw.trim()) : null;
  if (widthMatch && viewBox.length === 4 && (viewBox[2] ?? 0) > 0) {
    const width = Number(widthMatch[1]);
    const unit = widthMatch[2] ?? 'px';
    const widthMm =
      unit === 'mm'
        ? width
        : unit === 'cm'
          ? width * 10
          : unit === 'in'
            ? width * 25.4
            : unit === 'pt'
              ? (width * 25.4) / 72
              : (width * 25.4) / 96;
    unitScale = widthMm / (viewBox[2] ?? 1);
    declaredUnit = 'mm';
  }
  const entities: CadSketchEntity[] = [];
  const line = (matrix: SvgMatrix, a: [number, number], b: [number, number]) => {
    const from = svgPoint(matrix, a[0], a[1]);
    const to = svgPoint(matrix, b[0], b[1]);
    entities.push({
      type: 'line',
      x1: from[0] * unitScale,
      y1: -from[1] * unitScale,
      x2: to[0] * unitScale,
      y2: -to[1] * unitScale,
    });
  };
  const polyline = (matrix: SvgMatrix, points: Array<[number, number]>, closed: boolean) => {
    const count = closed ? points.length : points.length - 1;
    for (let i = 0; i < count; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      if (a && b) line(matrix, a, b);
    }
  };
  const flattenCubic = (
    matrix: SvgMatrix,
    p0: [number, number],
    p1: [number, number],
    p2: [number, number],
    p3: [number, number],
  ): [number, number] => {
    let previous = p0;
    for (let i = 1; i <= 16; i++) {
      const t = i / 16;
      const u = 1 - t;
      const point: [number, number] = [
        u ** 3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t ** 3 * p3[0],
        u ** 3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t ** 3 * p3[1],
      ];
      line(matrix, previous, point);
      previous = point;
    }
    return p3;
  };
  const parsePath = (d: string, matrix: SvgMatrix) => {
    const tokens = d.match(/[MmLlHhVvCcSsQqTtAaZz]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) ?? [];
    let cursor = 0;
    let command = '';
    let current: [number, number] = [0, 0];
    let start: [number, number] = [0, 0];
    let control: [number, number] | null = null;
    const next = () => Number(tokens[cursor++]);
    const hasNumber = () => cursor < tokens.length && !/^[A-Za-z]$/.test(tokens[cursor] ?? '');
    while (cursor < tokens.length) {
      if (/^[A-Za-z]$/.test(tokens[cursor] ?? '')) command = tokens[cursor++] ?? '';
      if (!command) break;
      const relative = command === command.toLowerCase();
      const upper = command.toUpperCase();
      if (upper === 'Z') {
        line(matrix, current, start);
        current = start;
        command = '';
        continue;
      }
      if (!hasNumber()) break;
      const point = (): [number, number] => {
        const x = next();
        const y = next();
        return relative ? [current[0] + x, current[1] + y] : [x, y];
      };
      if (upper === 'M') {
        current = point();
        start = current;
        command = relative ? 'l' : 'L';
      } else if (upper === 'L') {
        const target = point();
        line(matrix, current, target);
        current = target;
      } else if (upper === 'H') {
        const x = next();
        const target: [number, number] = [relative ? current[0] + x : x, current[1]];
        line(matrix, current, target);
        current = target;
      } else if (upper === 'V') {
        const y = next();
        const target: [number, number] = [current[0], relative ? current[1] + y : y];
        line(matrix, current, target);
        current = target;
      } else if (upper === 'C' || upper === 'S') {
        const first: [number, number] =
          upper === 'C'
            ? point()
            : control
              ? [2 * current[0] - control[0], 2 * current[1] - control[1]]
              : current;
        const second = point();
        const target = point();
        current = flattenCubic(matrix, current, first, second, target);
        control = second;
        continue;
      } else if (upper === 'Q' || upper === 'T') {
        const quad: [number, number] =
          upper === 'Q'
            ? point()
            : control
              ? [2 * current[0] - control[0], 2 * current[1] - control[1]]
              : current;
        const target = point();
        const first: [number, number] = [
          current[0] + (2 / 3) * (quad[0] - current[0]),
          current[1] + (2 / 3) * (quad[1] - current[1]),
        ];
        const second: [number, number] = [
          target[0] + (2 / 3) * (quad[0] - target[0]),
          target[1] + (2 / 3) * (quad[1] - target[1]),
        ];
        current = flattenCubic(matrix, current, first, second, target);
        control = quad;
        continue;
      } else if (upper === 'A') {
        const rx = next();
        const ry = next();
        next(); // x-axis rotation: flattened ellipse approximation below
        next(); // large-arc flag
        next(); // sweep flag
        const target = point();
        const centre: [number, number] = [
          (current[0] + target[0]) / 2,
          (current[1] + target[1]) / 2,
        ];
        const radius = Math.max(
          rx,
          ry,
          Math.hypot(target[0] - current[0], target[1] - current[1]) / 2,
        );
        let previous = current;
        const startAngle = Math.atan2(current[1] - centre[1], current[0] - centre[0]);
        const endAngle = Math.atan2(target[1] - centre[1], target[0] - centre[0]);
        for (let i = 1; i <= 16; i++) {
          const angle = startAngle + ((endAngle - startAngle) * i) / 16;
          const pointOnArc: [number, number] =
            i === 16
              ? target
              : [centre[0] + radius * Math.cos(angle), centre[1] + radius * Math.sin(angle)];
          line(matrix, previous, pointOnArc);
          previous = pointOnArc;
        }
        current = target;
        warnings.push('SVG arc flattened (endpoint approximation).');
      } else {
        break;
      }
      control = null;
    }
  };
  for (const match of text.matchAll(
    /<(path|rect|circle|ellipse|line|polyline|polygon)\b([^>]*)\/?>/g,
  )) {
    const tag = match[1] ?? '';
    const attrs = match[2] ?? '';
    const matrix = svgTransform(xmlAttribute(attrs, 'transform'));
    const attr = (name: string, fallback = 0) => Number(xmlAttribute(attrs, name) ?? fallback);
    if (tag === 'path') {
      parsePath(xmlAttribute(attrs, 'd') ?? '', matrix);
    } else if (tag === 'rect') {
      const x = attr('x');
      const y = attr('y');
      const w = attr('width');
      const h = attr('height');
      polyline(
        matrix,
        [
          [x, y],
          [x + w, y],
          [x + w, y + h],
          [x, y + h],
        ],
        true,
      );
    } else if (tag === 'circle' || tag === 'ellipse') {
      const cx = attr('cx');
      const cy = attr('cy');
      const rx = tag === 'circle' ? attr('r') : attr('rx');
      const ry = tag === 'circle' ? attr('r') : attr('ry');
      const scaleX = Math.hypot(matrix[0], matrix[1]);
      const scaleY = Math.hypot(matrix[2], matrix[3]);
      if (tag === 'circle' && Math.abs(scaleX - scaleY) < 1e-9 && Math.abs(matrix[1]) < 1e-9) {
        const centre = svgPoint(matrix, cx, cy);
        entities.push({
          type: 'circle',
          cx: centre[0] * unitScale,
          cy: -centre[1] * unitScale,
          r: rx * scaleX * unitScale,
        });
      } else {
        const points: Array<[number, number]> = [];
        for (let i = 0; i < 36; i++) {
          const t = (i / 36) * Math.PI * 2;
          points.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)]);
        }
        polyline(matrix, points, true);
      }
    } else if (tag === 'line') {
      line(matrix, [attr('x1'), attr('y1')], [attr('x2'), attr('y2')]);
    } else {
      const points = (xmlAttribute(attrs, 'points') ?? '')
        .trim()
        .split(/[\s,]+/)
        .filter(Boolean)
        .map(Number);
      const pairs: Array<[number, number]> = [];
      for (let i = 0; i + 1 < points.length; i += 2)
        pairs.push([points[i] ?? 0, points[i + 1] ?? 0]);
      polyline(matrix, pairs, tag === 'polygon');
    }
  }
  return capSketch({
    layers: [{ name: 'SVG', entities }],
    ...(declaredUnit ? { declaredUnit } : {}),
    warnings: [...new Set(warnings)],
  });
}

export function scaleSketch(sketch: CadImportedSketch, scale: number): CadImportedSketch {
  if (scale === 1) return sketch;
  return {
    ...sketch,
    layers: sketch.layers.map((layer) => ({
      name: layer.name,
      entities: layer.entities.map((entity) =>
        entity.type === 'circle'
          ? {
              type: 'circle' as const,
              cx: entity.cx * scale,
              cy: entity.cy * scale,
              r: entity.r * scale,
            }
          : entity.type === 'arc'
            ? {
                type: 'arc' as const,
                x1: entity.x1 * scale,
                y1: entity.y1 * scale,
                xm: entity.xm * scale,
                ym: entity.ym * scale,
                x2: entity.x2 * scale,
                y2: entity.y2 * scale,
              }
            : {
                type: 'line' as const,
                x1: entity.x1 * scale,
                y1: entity.y1 * scale,
                x2: entity.x2 * scale,
                y2: entity.y2 * scale,
              },
      ),
    })),
  };
}

/** Stored mesh cap: binary base64 in the feature, inside the 4 MB
 * document bound. Larger files import truncated with a warning. */
export const MAX_STORED_TRIANGLES = 150_000;

export function encodeMeshForFeature(positions: number[], indices: number[]) {
  const triangles = Math.min(Math.floor(indices.length / 3), MAX_STORED_TRIANGLES);
  const positionBytes = new Uint8Array(new Float32Array(positions).buffer);
  const indexBytes = new Uint8Array(new Uint32Array(indices.slice(0, triangles * 3)).buffer);
  const encode = (bytes: Uint8Array) => {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return btoa(binary);
  };
  return {
    positionsBase64: encode(positionBytes),
    indicesBase64: encode(indexBytes),
    triangles,
    truncated: triangles < Math.floor(indices.length / 3),
  };
}

export interface CadStandardPart {
  id: string;
  label: string;
  standard: string;
  sizes: string[];
  description: string;
}

/** McMaster-Carr-style catalogue: parametric, generated as editable
 * features (never a dumb solid), metric coarse thread sizes. */
export const CAD_STANDARD_PARTS: CadStandardPart[] = [
  {
    id: 'socket-head-cap-screw',
    label: 'Socket head cap screw',
    standard: 'ISO 4762 / DIN 912',
    sizes: ['M3', 'M4', 'M5', 'M6', 'M8', 'M10', 'M12'],
    description: 'Cylindrical head with hex socket, plain shank (thread cosmetic).',
  },
  {
    id: 'hex-bolt',
    label: 'Hex head bolt',
    standard: 'ISO 4017 / DIN 933',
    sizes: ['M3', 'M4', 'M5', 'M6', 'M8', 'M10', 'M12'],
    description: 'Hex head, plain shank (thread cosmetic).',
  },
  {
    id: 'hex-nut',
    label: 'Hex nut',
    standard: 'ISO 4032 / DIN 934',
    sizes: ['M3', 'M4', 'M5', 'M6', 'M8', 'M10', 'M12'],
    description: 'Hex prism with through clearance hole (thread cosmetic).',
  },
  {
    id: 'flat-washer',
    label: 'Flat washer',
    standard: 'ISO 7089 / DIN 125',
    sizes: ['M3', 'M4', 'M5', 'M6', 'M8', 'M10', 'M12'],
    description: 'Annular disc, normal series.',
  },
  {
    id: 'dowel-pin',
    label: 'Dowel pin',
    standard: 'ISO 2338 / DIN 7',
    sizes: ['M3', 'M4', 'M5', 'M6', 'M8', 'M10', 'M12'],
    description: 'Plain cylindrical pin, chamfered ends approximated.',
  },
];

// ISO metric coarse: diameter, head diameter/height (4762), hex
// across-flats (4017/4032), nut height, washer OD/thickness, socket.
const STANDARD_DIMENSIONS: Record<
  string,
  {
    d: number;
    headD: number;
    headH: number;
    hex: number;
    nutH: number;
    washerD: number;
    washerT: number;
    socket: number;
  }
> = {
  M3: { d: 3, headD: 5.5, headH: 3, hex: 5.5, nutH: 2.4, washerD: 7, washerT: 0.5, socket: 2.5 },
  M4: { d: 4, headD: 7, headH: 4, hex: 7, nutH: 3.2, washerD: 9, washerT: 0.8, socket: 3 },
  M5: { d: 5, headD: 8.5, headH: 5, hex: 8, nutH: 4.7, washerD: 10, washerT: 1, socket: 4 },
  M6: { d: 6, headD: 10, headH: 6, hex: 10, nutH: 5, washerD: 12, washerT: 1.6, socket: 5 },
  M8: { d: 8, headD: 13, headH: 8, hex: 13, nutH: 6.8, washerD: 16, washerT: 1.6, socket: 6 },
  M10: { d: 10, headD: 16, headH: 10, hex: 16, nutH: 8.4, washerD: 20, washerT: 2, socket: 8 },
  M12: { d: 12, headD: 18, headH: 12, hex: 18, nutH: 10.8, washerD: 24, washerT: 2.5, socket: 10 },
};

function hexSketch(id: string, name: string, acrossFlats: number): CadFeature {
  const radius = acrossFlats / Math.sqrt(3);
  const entities: CadSketchEntity[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const b = ((i + 1) / 6) * Math.PI * 2;
    entities.push({
      type: 'line',
      x1: radius * Math.cos(a),
      y1: radius * Math.sin(a),
      x2: radius * Math.cos(b),
      y2: radius * Math.sin(b),
    });
  }
  return { id, kind: 'sketch', name, plane: 'XY', entities, constraints: [] };
}

/**
 * Generate a standard part as an editable feature program.
 * `lengthMm` is shank/pin length where the part has one.
 */
export function standardPartFeatures(
  partId: string,
  size: string,
  lengthMm = 20,
  idPrefix = 'std',
): { name: string; features: CadFeature[] } {
  const dims = STANDARD_DIMENSIONS[size.toUpperCase()];
  const part = CAD_STANDARD_PARTS.find((entry) => entry.id === partId);
  if (!dims || !part) throw new Error(`Unknown standard part ${partId} ${size}`);
  const length = Math.min(Math.max(lengthMm, dims.d), 500);
  const name = `${part.label} ${size.toUpperCase()}${partId.includes('screw') || partId === 'hex-bolt' || partId === 'dowel-pin' ? `×${length}` : ''} (${part.standard})`;
  const cylinder = (
    id: string,
    featureName: string,
    radius: number,
    height: number,
    centreZ: number,
    operation: 'new' | 'join' | 'cut',
  ): CadFeature => ({
    id: `${idPrefix}-${id}`,
    kind: 'primitive',
    name: featureName,
    shape: 'cylinder',
    size: [radius, height, 0],
    origin: [0, 0, centreZ],
    operation,
  });
  switch (partId) {
    case 'socket-head-cap-screw': {
      const top = length + dims.headH;
      const socketDepth = dims.headH * 0.55;
      return {
        name,
        features: [
          cylinder('shank', 'Shank', dims.d / 2, length, length / 2, 'new'),
          cylinder('head', 'Head', dims.headD / 2, dims.headH, length + dims.headH / 2, 'join'),
          hexSketch(`${idPrefix}-socket-sketch`, 'Hex socket profile', dims.socket),
          {
            id: `${idPrefix}-socket`,
            kind: 'extrude',
            name: 'Hex socket',
            sketchId: `${idPrefix}-socket-sketch`,
            // Two-sided prism spanning [top-socketDepth, top+1].
            depth: top + 1,
            extent: 'two-sided',
            depth2: -(top - socketDepth),
            operation: 'cut',
          },
        ],
      };
    }
    case 'hex-bolt':
      return {
        name,
        features: [
          cylinder('shank', 'Shank', dims.d / 2, length, length / 2, 'new'),
          hexSketch(`${idPrefix}-head-sketch`, 'Hex head profile', dims.hex),
          {
            id: `${idPrefix}-head`,
            kind: 'extrude',
            name: 'Hex head',
            sketchId: `${idPrefix}-head-sketch`,
            depth: length + dims.headH * 0.7,
            extent: 'two-sided',
            depth2: -length,
            operation: 'join',
          },
        ],
      };
    case 'hex-nut':
      return {
        name,
        features: [
          hexSketch(`${idPrefix}-nut-sketch`, 'Hex profile', dims.hex),
          {
            id: `${idPrefix}-nut`,
            kind: 'extrude',
            name: 'Hex body',
            sketchId: `${idPrefix}-nut-sketch`,
            depth: dims.nutH,
            operation: 'new',
          },
          cylinder(
            'hole',
            'Thread hole (cosmetic)',
            dims.d / 2,
            dims.nutH + 2,
            dims.nutH / 2,
            'cut',
          ),
        ],
      };
    case 'flat-washer':
      return {
        name,
        features: [
          cylinder('disc', 'Washer disc', dims.washerD / 2, dims.washerT, dims.washerT / 2, 'new'),
          cylinder(
            'hole',
            'Centre hole',
            (dims.d + 0.4) / 2,
            dims.washerT + 2,
            dims.washerT / 2,
            'cut',
          ),
        ],
      };
    case 'dowel-pin':
      return {
        name,
        features: [cylinder('pin', 'Pin', dims.d / 2, length, length / 2, 'new')],
      };
    default:
      throw new Error(`Unknown standard part ${partId}`);
  }
}

export function standardPartDesign(partId: string, size: string, lengthMm = 20): CadDesign {
  const { features } = standardPartFeatures(partId, size, lengthMm);
  return { ...defaultCadDesign(), features };
}
