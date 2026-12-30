import type { CadMassProperties } from '../../cad-types';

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

export type Vec3 = [number, number, number];
