/**
 * KiCad project settings (slice 39, parity §1): typed views over the
 * `.kicad_pro` document — project net classes, board constraints,
 * text/graphics defaults, field name templates, pinned libraries,
 * simulation model paths, 3D model search paths and the named
 * simulation setups (`schematic.simulation_setups`). Reads are
 * junk-tolerant, writes preserve unknown keys and never mutate the
 * input project.
 */
import type { GlobalConstraints, NetClass } from './board-setup';
import { defaultBoardDesignSetup, defaultNetClass } from './board-setup';
import type { LibraryTableEntry } from './library-manager';
import { checkLibraryIntegrity, parseLibraryTable, resolveLibraryTables } from './library-manager';
import type { KicadProject } from './project';
import { expandPathVariables } from './project';
import { readProjectSimulationSetups } from './read-project-simulation-setups';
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

const CONSTRAINT_KEYS: Array<[keyof GlobalConstraints, string]> = [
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

type Raw = Record<string, unknown>;

const isRecord = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const record = (value: unknown): Raw => (isRecord(value) ? value : {});
const num = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;
const positive = (value: unknown, fallback: number): number => {
  const parsed = num(value, fallback);
  return parsed > 0 ? parsed : fallback;
};
const str = (value: unknown, fallback = ''): string =>
  typeof value === 'string' ? value : fallback;
const stringList = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];

/** Trim, drop empties, dedupe keeping first, cap count and length. */
export function normalizePaths(paths: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of paths) {
    const path = raw.trim().slice(0, 1024);
    if (!path || seen.has(path)) continue;
    seen.add(path);
    out.push(path);
    if (out.length >= 64) break;
  }
  return out;
}

function readNetClasses(raw: Raw): NetClass[] {
  const netSettings = record(raw.net_settings);
  const classes = Array.isArray(netSettings.classes) ? netSettings.classes : [];
  const patterns = Array.isArray(netSettings.netclass_patterns)
    ? netSettings.netclass_patterns
    : [];
  const assignments = record(netSettings.netclass_assignments);
  const out: NetClass[] = [];
  const seen = new Set<string>();
  for (const entry of classes) {
    const cls = record(entry);
    const name = str(cls.name).trim();
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const fallback = defaultNetClass(name);
    out.push({
      name,
      clearance: positive(cls.clearance, fallback.clearance),
      trackWidth: positive(cls.track_width, fallback.trackWidth),
      viaDiameter: positive(cls.via_diameter, fallback.viaDiameter),
      viaDrill: positive(cls.via_drill, fallback.viaDrill),
      diffPairWidth: positive(cls.diff_pair_width, fallback.diffPairWidth),
      diffPairGap: positive(cls.diff_pair_gap, fallback.diffPairGap),
      colour: str(cls.pcb_color) || undefined,
      priority: Math.trunc(num(cls.priority, name === 'Default' ? 2147483647 : 0)),
      patterns: patterns
        .map(record)
        .filter((pattern) => str(pattern.netclass) === name)
        .map((pattern) => str(pattern.pattern))
        .filter(Boolean),
      members: Object.entries(assignments)
        .filter(([, value]) => stringList(value).includes(name))
        .map(([net]) => net),
    });
  }
  if (!out.some((cls) => cls.name === 'Default')) {
    out.unshift({ ...defaultNetClass(), priority: 2147483647 });
  }
  return out;
}

function readConstraints(raw: Raw): GlobalConstraints {
  const defaults = defaultBoardDesignSetup().constraints;
  const design = record(record(raw.board).design_settings);
  const rules = Array.isArray(design.rules) ? design.rules.map(record) : [];
  const byName = new Map(rules.map((rule) => [str(rule.name), rule.value]));
  const out = { ...defaults };
  for (const [key, ruleName] of CONSTRAINT_KEYS) {
    const value = num(byName.get(ruleName), defaults[key]);
    out[key] = Math.max(0, value);
  }
  return out;
}

function readFieldTemplates(raw: Raw): FieldNameTemplate[] {
  const drawing = record(record(raw.schematic).drawing);
  const stored = Array.isArray(drawing.field_names) ? drawing.field_names : [];
  const out: FieldNameTemplate[] = BUILTIN_FIELD_TEMPLATES.map((name) => ({
    name,
    visible: true,
    builtin: true,
  }));
  const seen = new Set(BUILTIN_FIELD_TEMPLATES.map((name) => name.toLowerCase()));
  for (const entry of stored) {
    const item = record(entry);
    const name = (typeof entry === 'string' ? entry : str(item.name)).trim();
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push({ name, visible: item.visible !== false, builtin: false });
  }
  return out;
}

export function readProjectSettings(project: KicadProject): ProjectSettings {
  const raw = project.raw;
  const schematic = record(raw.schematic);
  const drawing = record(schematic.drawing);
  const board = record(raw.board);
  const defaults = record(record(board.design_settings).defaults);
  const libraries = record(raw.libraries);
  return {
    netClasses: readNetClasses(raw),
    constraints: readConstraints(raw),
    schematicDefaults: {
      textSizeMm: positive(drawing.default_text_size, 1.27),
      lineThickness: positive(drawing.default_line_thickness, 6),
      pinSymbolSizeMm: positive(drawing.pin_symbol_size, 0.635),
      junctionSizeChoice: Math.min(
        5,
        Math.max(0, Math.trunc(num(drawing.junction_size_choice, 3))),
      ),
      labelSizeRatio: positive(drawing.label_size_ratio, 0.375),
      textOffsetRatio: Math.max(0, num(drawing.text_offset_ratio, 0.08)),
    },
    boardDefaults: {
      textSizeMm: positive(defaults.text_size, 1),
      textThicknessMm: positive(defaults.text_thickness, 0.15),
      lineWidthMm: positive(defaults.line_width, 0.15),
      silkTextSizeMm: positive(defaults.silk_text_size, 1),
      copperTextSizeMm: positive(defaults.copper_text_size, 1.5),
    },
    fieldTemplates: readFieldTemplates(raw),
    spiceLibraryPaths: normalizePaths(stringList(schematic.spice_library_paths)),
    spiceExternalCommand: str(schematic.spice_external_command, 'spice "%I"'),
    spiceAdjustPassiveVals: schematic.spice_adjust_passive_vals === true,
    modelSearchPaths: normalizePaths(stringList(board.model_search_paths)),
    pinnedSymbolLibs: normalizePaths(stringList(libraries.pinned_symbol_libs)),
    pinnedFootprintLibs: normalizePaths(stringList(libraries.pinned_footprint_libs)),
    simulationSetups: readProjectSimulationSetups(project),
  };
}

function section(raw: Raw, key: string): Raw {
  if (!isRecord(raw[key])) raw[key] = {};
  return raw[key] as Raw;
}

function writeNetClasses(raw: Raw, classes: NetClass[]): void {
  const netSettings = section(raw, 'net_settings');
  const previous = new Map(
    (Array.isArray(netSettings.classes) ? netSettings.classes : [])
      .map(record)
      .map((cls) => [str(cls.name), cls]),
  );
  netSettings.classes = classes.map((cls) => ({
    ...(previous.get(cls.name) ?? {}),
    bus_width: num(previous.get(cls.name)?.bus_width, 12),
    clearance: cls.clearance,
    diff_pair_gap: cls.diffPairGap,
    diff_pair_via_gap: num(previous.get(cls.name)?.diff_pair_via_gap, cls.diffPairGap),
    diff_pair_width: cls.diffPairWidth,
    line_style: Math.trunc(num(previous.get(cls.name)?.line_style, 0)),
    microvia_diameter: num(previous.get(cls.name)?.microvia_diameter, 0.3),
    microvia_drill: num(previous.get(cls.name)?.microvia_drill, 0.1),
    name: cls.name,
    pcb_color: cls.colour ?? 'rgba(0, 0, 0, 0.000)',
    priority: cls.priority,
    schematic_color: str(previous.get(cls.name)?.schematic_color, 'rgba(0, 0, 0, 0.000)'),
    track_width: cls.trackWidth,
    via_diameter: cls.viaDiameter,
    via_drill: cls.viaDrill,
    wire_width: num(previous.get(cls.name)?.wire_width, 6),
  }));
  netSettings.netclass_patterns = classes.flatMap((cls) =>
    cls.patterns.map((pattern) => ({ netclass: cls.name, pattern })),
  );
  const assignments: Record<string, string[]> = {};
  for (const cls of classes) {
    for (const net of cls.members) {
      assignments[net] = [...(assignments[net] ?? []), cls.name];
    }
  }
  netSettings.netclass_assignments = Object.keys(assignments).length ? assignments : null;
}

/** Write typed settings back into a cloned project document. */
export function writeProjectSettings(
  project: KicadProject,
  settings: ProjectSettings,
): KicadProject {
  const raw = structuredClone(project.raw) as Raw;
  writeNetClasses(raw, settings.netClasses);
  const board = section(raw, 'board');
  const design = section(board, 'design_settings');
  const known = new Set(CONSTRAINT_KEYS.map(([, name]) => name));
  const kept = (Array.isArray(design.rules) ? design.rules : []).filter(
    (rule) => !known.has(str(record(rule).name)),
  );
  design.rules = [
    ...kept,
    ...CONSTRAINT_KEYS.map(([key, name]) => ({
      name,
      value: Math.max(0, settings.constraints[key]),
    })),
  ];
  design.defaults = {
    ...record(design.defaults),
    text_size: settings.boardDefaults.textSizeMm,
    text_thickness: settings.boardDefaults.textThicknessMm,
    line_width: settings.boardDefaults.lineWidthMm,
    silk_text_size: settings.boardDefaults.silkTextSizeMm,
    copper_text_size: settings.boardDefaults.copperTextSizeMm,
  };
  board.model_search_paths = normalizePaths(settings.modelSearchPaths);
  const schematic = section(raw, 'schematic');
  const drawing = section(schematic, 'drawing');
  drawing.default_text_size = settings.schematicDefaults.textSizeMm;
  drawing.default_line_thickness = settings.schematicDefaults.lineThickness;
  drawing.pin_symbol_size = settings.schematicDefaults.pinSymbolSizeMm;
  drawing.junction_size_choice = settings.schematicDefaults.junctionSizeChoice;
  drawing.label_size_ratio = settings.schematicDefaults.labelSizeRatio;
  drawing.text_offset_ratio = settings.schematicDefaults.textOffsetRatio;
  drawing.field_names = settings.fieldTemplates
    .filter((template) => !template.builtin)
    .map((template) => ({ name: template.name, visible: template.visible }));
  // Setups ride the project file so they travel with the project;
  // an empty list removes the key, every other schematic key
  // (known or unknown) is preserved verbatim by the clone above.
  if (settings.simulationSetups.length > 0) {
    schematic.simulation_setups = structuredClone(settings.simulationSetups);
  } else {
    delete schematic.simulation_setups;
  }
  schematic.spice_library_paths = normalizePaths(settings.spiceLibraryPaths);
  schematic.spice_external_command = settings.spiceExternalCommand;
  schematic.spice_adjust_passive_vals = settings.spiceAdjustPassiveVals;
  const libraries = section(raw, 'libraries');
  libraries.pinned_symbol_libs = normalizePaths(settings.pinnedSymbolLibs);
  libraries.pinned_footprint_libs = normalizePaths(settings.pinnedFootprintLibs);
  return { name: project.name, raw };
}

export function validateProjectSettings(settings: ProjectSettings): string[] {
  const problems: string[] = [];
  const names = new Set<string>();
  for (const cls of settings.netClasses) {
    if (!cls.name.trim()) problems.push('Net class name is empty');
    if (names.has(cls.name.toLowerCase())) problems.push(`Duplicate net class "${cls.name}"`);
    names.add(cls.name.toLowerCase());
    if (cls.viaDrill >= cls.viaDiameter) {
      problems.push(`Net class "${cls.name}": via drill must be smaller than via diameter`);
    }
    if (cls.clearance < settings.constraints.minClearance) {
      problems.push(
        `Net class "${cls.name}" clearance ${cls.clearance} is below board minimum ${settings.constraints.minClearance}`,
      );
    }
    if (cls.trackWidth < settings.constraints.minTrackWidth) {
      problems.push(
        `Net class "${cls.name}" track width ${cls.trackWidth} is below board minimum ${settings.constraints.minTrackWidth}`,
      );
    }
  }
  if (!names.has('default')) problems.push('Default net class is missing');
  const setupNames = new Set<string>();
  for (const setup of settings.simulationSetups) {
    if (!setup.name.trim()) problems.push('Simulation setup name is empty');
    if (setupNames.has(setup.name)) {
      problems.push(`Duplicate simulation setup "${setup.name}"`);
    }
    setupNames.add(setup.name);
  }
  if (settings.constraints.minViaDrill >= settings.constraints.minViaDiameter) {
    problems.push('Minimum via drill must be smaller than minimum via diameter');
  }
  return problems;
}

type SettingsResult = { settings: ProjectSettings; message: string; changed: boolean };

export function upsertNetClass(settings: ProjectSettings, cls: NetClass): SettingsResult {
  const name = cls.name.trim();
  if (!name) return { settings, message: 'Net class name is empty', changed: false };
  const existing = settings.netClasses.findIndex(
    (entry) => entry.name.toLowerCase() === name.toLowerCase(),
  );
  const clean = { ...cls, name };
  const netClasses =
    existing >= 0
      ? settings.netClasses.map((entry, index) => (index === existing ? clean : entry))
      : [...settings.netClasses, clean];
  return {
    settings: { ...settings, netClasses },
    message: existing >= 0 ? `Updated net class ${name}` : `Added net class ${name}`,
    changed: true,
  };
}

export function removeNetClass(settings: ProjectSettings, name: string): SettingsResult {
  if (name === 'Default') {
    return { settings, message: 'The Default net class cannot be removed', changed: false };
  }
  const netClasses = settings.netClasses.filter((cls) => cls.name !== name);
  if (netClasses.length === settings.netClasses.length) {
    return { settings, message: `No net class named ${name}`, changed: false };
  }
  return {
    settings: { ...settings, netClasses },
    message: `Removed net class ${name}`,
    changed: true,
  };
}

export function renameNetClass(
  settings: ProjectSettings,
  from: string,
  to: string,
): SettingsResult {
  const name = to.trim();
  if (!name || settings.netClasses.some((cls) => cls.name.toLowerCase() === name.toLowerCase())) {
    return { settings, message: `Net class name "${to}" is empty or already used`, changed: false };
  }
  if (from === 'Default') {
    return { settings, message: 'The Default net class cannot be renamed', changed: false };
  }
  let changed = false;
  const netClasses = settings.netClasses.map((cls) => {
    if (cls.name !== from) return cls;
    changed = true;
    return { ...cls, name };
  });
  return {
    settings: changed ? { ...settings, netClasses } : settings,
    message: changed ? `Renamed net class ${from} to ${name}` : `No net class named ${from}`,
    changed,
  };
}

export function addFieldTemplate(settings: ProjectSettings, name: string): SettingsResult {
  const clean = name.trim();
  if (
    !clean ||
    settings.fieldTemplates.some((template) => template.name.toLowerCase() === clean.toLowerCase())
  ) {
    return {
      settings,
      message: `Field template "${name}" is empty or already exists`,
      changed: false,
    };
  }
  return {
    settings: {
      ...settings,
      fieldTemplates: [...settings.fieldTemplates, { name: clean, visible: true, builtin: false }],
    },
    message: `Added field template ${clean}`,
    changed: true,
  };
}

export function removeFieldTemplate(settings: ProjectSettings, name: string): SettingsResult {
  const target = settings.fieldTemplates.find((template) => template.name === name);
  if (!target) return { settings, message: `No field template named ${name}`, changed: false };
  if (target.builtin) {
    return { settings, message: `Built-in field ${name} cannot be removed`, changed: false };
  }
  return {
    settings: {
      ...settings,
      fieldTemplates: settings.fieldTemplates.filter((template) => template.name !== name),
    },
    message: `Removed field template ${name}`,
    changed: true,
  };
}

export function moveFieldTemplate(
  settings: ProjectSettings,
  name: string,
  direction: -1 | 1,
): SettingsResult {
  const index = settings.fieldTemplates.findIndex((template) => template.name === name);
  const target = index + direction;
  if (
    index < 0 ||
    target < BUILTIN_FIELD_TEMPLATES.length ||
    target >= settings.fieldTemplates.length
  ) {
    return { settings, message: `Field template ${name} cannot move that way`, changed: false };
  }
  const fieldTemplates = [...settings.fieldTemplates];
  const [moved] = fieldTemplates.splice(index, 1);
  fieldTemplates.splice(target, 0, moved as FieldNameTemplate);
  return { settings: { ...settings, fieldTemplates }, message: `Moved ${name}`, changed: true };
}

/** Expand `${KIPRJMOD}`/environment variables in search paths. */
export function resolveSearchPaths(
  paths: string[],
  vars: Record<string, string>,
  projectDir = '',
): Array<{ path: string; resolved: string }> {
  return normalizePaths(paths).map((path) => ({
    path,
    resolved: expandPathVariables(path, vars, projectDir),
  }));
}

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
