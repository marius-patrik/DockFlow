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
    statusNote:
      'Proprietary format, status-only by decision 2026-12-28 (open formats STEP/IGES/STL + LibreDWG); STEP is the interchange path.',
  },
  {
    id: 'parasolid',
    label: 'Parasolid',
    extensions: ['x_t', 'x_b'],
    kind: 'status',
    decoder: 'No Parasolid kernel in the stack',
    statusNote:
      'Proprietary format, status-only by decision 2026-12-28; STEP is the interchange path.',
  },
  {
    id: 'fusion-archive',
    label: 'Fusion archive',
    extensions: ['f3d', 'f3z'],
    kind: 'status',
    decoder: 'Proprietary Fusion container',
    statusNote:
      'Proprietary container, status-only by decision 2026-12-28; export STEP from Fusion and import that.',
  },
  {
    id: 'native-cad',
    label: 'Inventor / SolidWorks / CATIA / NX / Creo native',
    extensions: ['ipt', 'iam', 'sldprt', 'sldasm', 'catpart', 'catproduct', 'prt', 'asm'],
    kind: 'status',
    decoder: 'Proprietary native formats',
    statusNote:
      'Proprietary native formats, status-only by decision 2026-12-28 (no licensed SDKs); STEP works today.',
  },
  {
    id: 'dwg',
    label: 'DWG (2D)',
    extensions: ['dwg'],
    kind: 'status',
    decoder: 'LibreDWG dwg2dxf server-side (DWG to DXF, then DXF import)',
    statusNote:
      'Conversion is wired server-side and the host provisioner installs dwg2dxf into tools/libredwg (decision 2026-12-28, GPLv3/AGPL-compatible); CAD sketch import stays status until a real DWG file verifies end to end, and DXF import covers the same geometry today.',
  },
  {
    id: 'rhino',
    label: 'Rhino 3DM',
    extensions: ['3dm'],
    kind: 'status',
    decoder: 'openNURBS not in the stack',
    statusNote:
      'Status-only under the open-formats decision 2026-12-28; STEP/IGES from Rhino import today.',
  },
  {
    id: 'sketchup',
    label: 'SketchUp',
    extensions: ['skp'],
    kind: 'status',
    decoder: 'Proprietary SketchUp container',
    statusNote:
      'Proprietary container, status-only by decision 2026-12-28; export STL/OBJ/3MF from SketchUp and import that.',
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

export function trianglePoints(positions: number[], indices: number[], triangle: number) {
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
      centroid[axis] =
        (centroid[axis] ?? 0) + (signed * ((a[axis] ?? 0) + (b[axis] ?? 0) + (c[axis] ?? 0))) / 4;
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

export const MAX_MESH_TRIANGLES = 300_000;

export function capMesh(mesh: CadImportedMesh): CadImportedMesh {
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

export const PLY_TYPES: Record<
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
