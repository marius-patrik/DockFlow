import { describe, expect, test } from 'bun:test';
import { addFieldTemplate } from '../../../packages/client/src/lib/kicad/add-field-template';
import { defaultNetClass } from '../../../packages/client/src/lib/kicad/default-net-class';
import { defaultProject } from '../../../packages/client/src/lib/kicad/default-project';
import { libraryTablesView } from '../../../packages/client/src/lib/kicad/library-tables-view';
import { moveFieldTemplate } from '../../../packages/client/src/lib/kicad/move-field-template';
import { normalizePaths } from '../../../packages/client/src/lib/kicad/normalize-paths';
import { parseProject } from '../../../packages/client/src/lib/kicad/parse-project';
import { readProjectSettings } from '../../../packages/client/src/lib/kicad/read-project-settings';
import { removeFieldTemplate } from '../../../packages/client/src/lib/kicad/remove-field-template';
import { removeNetClass } from '../../../packages/client/src/lib/kicad/remove-net-class';
import { renameNetClass } from '../../../packages/client/src/lib/kicad/rename-net-class';
import { resolveSearchPaths } from '../../../packages/client/src/lib/kicad/resolve-search-paths';
import { serializeProject } from '../../../packages/client/src/lib/kicad/serialize-project';
import { upsertNetClass } from '../../../packages/client/src/lib/kicad/upsert-net-class';
import { validateProjectSettings } from '../../../packages/client/src/lib/kicad/validate-project-settings';
import { writeProjectSettings } from '../../../packages/client/src/lib/kicad/write-project-settings';

describe('kicad project settings (slice 39)', () => {
  test('defaults round-trip through .kicad_pro text', () => {
    const project = defaultProject('demo');
    const settings = readProjectSettings(project);
    expect(settings.netClasses.map((cls) => cls.name)).toEqual(['Default']);
    expect(settings.fieldTemplates.map((template) => template.name)).toEqual([
      'Reference',
      'Value',
      'Footprint',
      'Datasheet',
    ]);
    const written = writeProjectSettings(project, settings);
    const reparsed = readProjectSettings(parseProject(serializeProject(written)));
    expect(reparsed).toEqual(settings);
  });

  test('net class add/rename/remove rewrites patterns and assignments', () => {
    let settings = readProjectSettings(defaultProject('demo'));
    settings = upsertNetClass(settings, {
      ...defaultNetClass('Power'),
      clearance: 0.4,
      patterns: ['VBUS*'],
      members: ['VBUS'],
    }).settings;
    settings = renameNetClass(settings, 'Power', 'HV').settings;
    const project = writeProjectSettings(defaultProject('demo'), settings);
    const raw = project.raw.net_settings as Record<string, unknown>;
    expect(raw.netclass_patterns).toEqual([{ netclass: 'HV', pattern: 'VBUS*' }]);
    expect(raw.netclass_assignments).toEqual({ VBUS: ['HV'] });
    expect(readProjectSettings(project).netClasses[1]?.members).toEqual(['VBUS']);
    expect(removeNetClass(settings, 'Default').changed).toBe(false);
    expect(renameNetClass(settings, 'HV', 'default').changed).toBe(false);
    settings = removeNetClass(settings, 'HV').settings;
    const after = writeProjectSettings(project, settings);
    expect((after.raw.net_settings as Record<string, unknown>).netclass_assignments).toBeNull();
  });

  test('constraints junk-tolerant, clamped, validated against classes', () => {
    const project = defaultProject('demo');
    (project.raw.board as Record<string, unknown>).design_settings = {
      rules: [
        { name: 'min_clearance', value: -1 },
        { name: 'min_track_width', value: 'wide' },
        { name: 'custom_rule', value: 9 },
      ],
    };
    const settings = readProjectSettings(project);
    expect(settings.constraints.minClearance).toBe(0);
    expect(settings.constraints.minTrackWidth).toBe(0.15);
    const written = writeProjectSettings(project, {
      ...settings,
      constraints: { ...settings.constraints, minClearance: 0.5 },
    });
    const rules = (
      (written.raw.board as Record<string, unknown>).design_settings as Record<string, unknown>
    ).rules as Array<{ name: string; value: number }>;
    expect(rules).toContainEqual({ name: 'custom_rule', value: 9 });
    expect(validateProjectSettings(readProjectSettings(written))).toContain(
      'Net class "Default" clearance 0.2 is below board minimum 0.5',
    );
  });

  test('field templates: built-ins protected, duplicates refused, reorder', () => {
    let settings = readProjectSettings(defaultProject('demo'));
    settings = addFieldTemplate(settings, 'MPN').settings;
    settings = addFieldTemplate(settings, 'Supplier').settings;
    expect(addFieldTemplate(settings, 'mpn').changed).toBe(false);
    expect(removeFieldTemplate(settings, 'Value').changed).toBe(false);
    settings = moveFieldTemplate(settings, 'Supplier', -1).settings;
    expect(settings.fieldTemplates.map((template) => template.name).slice(-2)).toEqual([
      'Supplier',
      'MPN',
    ]);
    expect(moveFieldTemplate(settings, 'Supplier', -1).changed).toBe(false);
    const written = writeProjectSettings(defaultProject('demo'), settings);
    expect(readProjectSettings(written).fieldTemplates).toEqual(settings.fieldTemplates);
  });

  test('paths dedupe, cap and expand; unknown keys preserved', () => {
    expect(normalizePaths([' a ', '', 'a', 'b'])).toEqual(['a', 'b']);
    expect(normalizePaths(Array.from({ length: 100 }, (_, i) => `p${i}`))).toHaveLength(64);
    expect(
      resolveSearchPaths(
        ['${KIPRJMOD}/models', '${KICAD9_3DMODEL_DIR}/x'],
        {
          KICAD9_3DMODEL_DIR: '/usr/share/kicad/3dmodels',
        },
        '/proj',
      ),
    ).toEqual([
      { path: '${KIPRJMOD}/models', resolved: '/proj/models' },
      { path: '${KICAD9_3DMODEL_DIR}/x', resolved: '/usr/share/kicad/3dmodels/x' },
    ]);
    const project = defaultProject('demo');
    project.raw.future_key = { keep: true };
    const settings = {
      ...readProjectSettings(project),
      spiceLibraryPaths: ['${KIPRJMOD}/spice', '${KIPRJMOD}/spice'],
      modelSearchPaths: ['${KIPRJMOD}/models'],
      pinnedSymbolLibs: ['Device'],
    };
    const schematicKeysBefore = Object.keys(
      project.raw.schematic as Record<string, unknown>,
    ).sort();
    const written = writeProjectSettings(project, settings);
    expect(written.raw.future_key).toEqual({ keep: true });
    // Writing returns a new project; the source schematic keeps its
    // exact original key set, the written one carries the paths.
    expect(Object.keys(project.raw.schematic as Record<string, unknown>).sort()).toEqual(
      schematicKeysBefore,
    );
    expect((written.raw.schematic as Record<string, unknown>).spice_library_paths).toEqual([
      '${KIPRJMOD}/spice',
    ]);
    const reread = readProjectSettings(written);
    expect(reread.spiceLibraryPaths).toEqual(['${KIPRJMOD}/spice']);
    expect(reread.modelSearchPaths).toEqual(['${KIPRJMOD}/models']);
    expect(reread.pinnedSymbolLibs).toEqual(['Device']);
  });

  test('simulation setups round-trip through .kicad_pro, unknown keys preserved', () => {
    const setup = {
      name: 'Transient 85C',
      analysis: { kind: 'tran' as const, step: 1e-6, stop: 0.01 },
      models: [{ reference: 'D1', modelName: '1N4148', params: 'AREA=2' }],
      probes: [{ kind: 'voltage' as const, net: 'OUT' }],
      optionsPreset: 'accurate' as const,
      directives: ['.temp 85'],
    };
    const project = defaultProject('demo');
    project.raw.future_key = { keep: true };
    (project.raw.schematic as Record<string, unknown>).future_schematic_key = 'keep';
    const settings = { ...readProjectSettings(project), simulationSetups: [setup] };
    const written = writeProjectSettings(project, settings);
    // Source document untouched; written document carries the setups
    // under schematic.simulation_setups beside the spice_* keys.
    expect(readProjectSimulationSetups(project)).toEqual([]);
    expect((written.raw.schematic as Record<string, unknown>).simulation_setups).toEqual([setup]);
    expect(written.raw.future_key).toEqual({ keep: true });
    expect((written.raw.schematic as Record<string, unknown>).future_schematic_key).toBe('keep');
    // Full text round-trip: serialize, reparse, setups identical.
    const reparsed = parseProject(serializeProject(written));
    expect(readProjectSettings(reparsed).simulationSetups).toEqual([setup]);
    expect(readProjectSimulationSetups(reparsed)).toEqual([setup]);
    // Clearing the setups removes the key, other keys stay.
    const cleared = writeProjectSettings(written, {
      ...readProjectSettings(written),
      simulationSetups: [],
    });
    expect(readProjectSimulationSetups(cleared)).toEqual([]);
    expect(cleared.raw.future_key).toEqual({ keep: true });
  });

  test('project-file simulation setups are junk-tolerant and name-unique', () => {
    const valid = (name: string, directive: string) => ({
      name,
      analysis: { kind: 'op' as const },
      models: [],
      probes: [],
      optionsPreset: 'default' as const,
      directives: [directive],
    });
    const project = parseProject(
      JSON.stringify({
        meta: { filename: 'junk.kicad_pro', version: 3 },
        schematic: {
          simulation_setups: [
            valid('A', '.temp 25'),
            { name: '' },
            'not-a-setup',
            valid('B', '.temp 40'),
            valid('A', '.temp 85'),
          ],
        },
      }),
    );
    // Invalid entries drop; the repeated name keeps the last entry.
    expect(readProjectSimulationSetups(project)).toEqual([
      valid('A', '.temp 85'),
      valid('B', '.temp 40'),
    ]);
    expect(readProjectSimulationSetups(defaultProject('empty'))).toEqual([]);
    const settings = readProjectSettings(project);
    expect(
      validateProjectSettings({
        ...settings,
        simulationSetups: [valid('A', '.temp 25'), valid('A', '.temp 85')] as never,
      }),
    ).toContain('Duplicate simulation setup "A"');
  });

  test('library tables: project shadows global, integrity reported', () => {
    const table = (uri: string) =>
      `(sym_lib_table (lib (name "Device") (type "KiCad") (uri "${uri}") (options "") (descr "")))`;
    const view = libraryTablesView({
      globalSymbol: table('/global/Device.kicad_sym'),
      projectSymbol: table('${KIPRJMOD}/Device.kicad_sym'),
    });
    expect(view.effective).toHaveLength(1);
    expect(view.effective[0]?.scope).toBe('project');
    expect(view.shadowed).toHaveLength(1);
    expect(view.issues).toEqual([]);
  });
});
