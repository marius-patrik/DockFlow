import type { NetClass } from './board-setup';
import { normalizePaths } from './normalize-paths';
import type { KicadProject } from './project';
import { CONSTRAINT_KEYS, type ProjectSettings, type Raw } from './project-settings';
import { num } from './project-settings-num';
import { record } from './project-settings-record';
import { section } from './project-settings-section';
import { str } from './project-settings-str';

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
