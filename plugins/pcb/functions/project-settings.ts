import type { GlobalConstraints, NetClass } from './board-setup';
import { checkLibraryIntegrity } from './check-library-integrity';
import type { LibraryTableEntry } from './library-manager';
import { parseLibraryTable } from './parse-library-table';
import { resolveLibraryTables } from './resolve-library-tables';
import type { SimulationSetup } from './spice';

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

/** Global + project library tables resolved with project shadowing. */
export function libraryTablesView(input: {
  globalSymbol?: string;
  globalFootprint?: string;
  projectSymbol?: string;
  projectFootprint?: string;
}): LibraryTablesView {
  const parse = (
    text: string | undefined,
    kind: 'symbol' | 'footprint',
    scope: 'global' | 'project',
  ) => (text?.trim() ? parseLibraryTable(text, kind, scope) : []);
  const global = [
    ...parse(input.globalSymbol, 'symbol', 'global'),
    ...parse(input.globalFootprint, 'footprint', 'global'),
  ];
  const project = [
    ...parse(input.projectSymbol, 'symbol', 'project'),
    ...parse(input.projectFootprint, 'footprint', 'project'),
  ];
  const { effective, shadowed } = resolveLibraryTables(global, project);
  return { effective, shadowed, issues: checkLibraryIntegrity(effective) };
}
export { addFieldTemplate } from './add-field-template';
export { moveFieldTemplate } from './move-field-template';
export { normalizePaths } from './normalize-paths';
export { readProjectSettings } from './read-project-settings';
export { removeFieldTemplate } from './remove-field-template';
export { removeNetClass } from './remove-net-class';
export { renameNetClass } from './rename-net-class';
export { resolveSearchPaths } from './resolve-search-paths';
export { upsertNetClass } from './upsert-net-class';
export { validateProjectSettings } from './validate-project-settings';
export { writeProjectSettings } from './write-project-settings';
