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

export type CadImportUnit = 'mm' | 'cm' | 'm' | 'in' | 'ft';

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

export interface CadHealReport {
  weldedVertices: number;
  droppedDegenerate: number;
  flippedShells: boolean;
  openEdgesBefore: number;
  openEdgesAfter: number;
}

export const MAX_MESH_TRIANGLES = 300_000;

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
