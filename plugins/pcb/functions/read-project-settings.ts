import type { GlobalConstraints, NetClass } from './board-setup';
import { defaultBoardDesignSetup } from './default-board-design-setup';
import { defaultNetClass } from './default-net-class';
import { normalizePaths } from './normalize-paths';
import type { KicadProject } from './project';
import {
  BUILTIN_FIELD_TEMPLATES,
  CONSTRAINT_KEYS,
  type FieldNameTemplate,
  type ProjectSettings,
  type Raw,
} from './project-settings';
import { num } from './project-settings-num';
import { positive } from './project-settings-positive';
import { record } from './project-settings-record';
import { str } from './project-settings-str';
import { stringList } from './project-settings-string-list';
import { readProjectSimulationSetups } from './read-project-simulation-setups';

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
