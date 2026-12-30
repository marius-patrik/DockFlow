import type { GlobalConstraints, NetClass } from './board-setup';
import type { checkLibraryIntegrity } from './check-library-integrity';
import type { LibraryTableEntry } from './library-manager';

export interface SchematicDefaults {
  textSizeMm: number;
  lineThickness: number;
  pinSymbolSizeMm: number;
  junctionSizeChoice: number;
  labelSizeRatio: number;
  textOffsetRatio: number;
}

export interface BoardDefaults {
  textSizeMm: number;
  textThicknessMm: number;
  lineWidthMm: number;
  silkTextSizeMm: number;
  copperTextSizeMm: number;
}

export interface FieldNameTemplate {
  name: string;
  visible: boolean;
  builtin: boolean;
}

export interface ProjectSettings {
  netClasses: NetClass[];
  constraints: GlobalConstraints;
  schematicDefaults: SchematicDefaults;
  boardDefaults: BoardDefaults;
  fieldTemplates: FieldNameTemplate[];
  spiceLibraryPaths: string[];
  spiceExternalCommand: string;
  spiceAdjustPassiveVals: boolean;
  modelSearchPaths: string[];
  pinnedSymbolLibs: string[];
  pinnedFootprintLibs: string[];
  /** Named simulation setups stored in the project file. */
  simulationSetups: SimulationSetup[];
}

export const BUILTIN_FIELD_TEMPLATES = ['Reference', 'Value', 'Footprint', 'Datasheet'];

export const CONSTRAINT_KEYS: Array<[keyof GlobalConstraints, string]> = [
  ['minClearance', 'min_clearance'],
  ['minTrackWidth', 'min_track_width'],
  ['minViaDiameter', 'min_via_diameter'],
  ['minViaDrill', 'min_via_drill'],
  ['minAnnularRing', 'min_annular_ring'],
  ['holeToHole', 'hole_to_hole'],
  ['copperToEdge', 'copper_to_edge'],
  ['silkClearance', 'silk_clearance'],
  ['minTextHeight', 'min_text_height'],
  ['minTextThickness', 'min_text_thickness'],
  ['maxDiffPairSkewMm', 'max_diff_pair_skew'],
];

export type Raw = Record<string, unknown>;

export type SettingsResult = { settings: ProjectSettings; message: string; changed: boolean };

export interface LibraryTablesView {
  effective: LibraryTableEntry[];
  shadowed: LibraryTableEntry[];
  issues: ReturnType<typeof checkLibraryIntegrity>;
}
