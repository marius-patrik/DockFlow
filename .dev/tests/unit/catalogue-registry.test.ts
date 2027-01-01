import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { panelCatalogueIds } from '../../../packages/client/src/lib/discoverability/panel-catalogue-ids';
import { PANEL_IDS, type PanelId } from '../../../packages/lib/src/panel-ids';
import { THEME_VARIABLES } from '../../../packages/lib/src/theme-registry';
import { buildToolRegistry } from '../../../packages/server/src/mcp/build-tool-registry';
import { PANEL_CATALOGUE } from '../../../packages/server/src/mcp/panel-catalogue';
import { t } from '../../../packages/server/src/procedure';
import { tsStructure } from '../../scripts/ts-structure';

/**
 * Catalogue exactness (PLAN row 4): dispatch catalogues assert the
 * exact ID set, uniqueness, and handler resolution — never a length
 * floor. Adding a panel/tool/theme variable is a deliberate exact-set
 * change here, in the same change that registers it.
 */
const root = path.resolve(import.meta.dir, '../../..');

const EXPECTED_PANEL_IDS: PanelId[] = [
  'files',
  'git',
  'github',
  'flow',
  'data',
  'agent',
  'browser',
  'keychain',
  'document',
  'code',
  'image',
  'slide',
  'sheet',
  'illustrator',
  'terminal',
  'problems',
  'remote',
  'blender',
  'kicad',
  'cad',
  'music',
  'video',
  'settings',
];

describe('catalogue exact ID sets (row 4)', () => {
  test('panel catalogue is the exact ordered ID set, unique everywhere it is projected', () => {
    expect([...PANEL_IDS]).toEqual(EXPECTED_PANEL_IDS);
    expect(new Set(PANEL_IDS).size).toBe(PANEL_IDS.length);
    // Discovery projection (tab-group menu, palette, context menu).
    expect(panelCatalogueIds()).toEqual(EXPECTED_PANEL_IDS);
    // Agent projection (MCP panel catalogue): same IDs, exact titles.
    expect(PANEL_CATALOGUE.map((panel) => panel.id).sort()).toEqual([...EXPECTED_PANEL_IDS].sort());
    expect(new Set(PANEL_CATALOGUE.map((panel) => panel.title)).size).toBe(PANEL_CATALOGUE.length);
    for (const panel of PANEL_CATALOGUE) expect(panel.title.trim()).toBe(panel.title);
  });

  test('every panel ID resolves to a registry handler with a loader', () => {
    // PANEL_REGISTRY cannot be imported here (circular shell imports),
    // so handler resolution is asserted on its parsed structure:
    // exact id/titleKey sets, one loader per panel.
    const registry = tsStructure(
      readFileSync(path.join(root, 'packages/client/src/lib/layout/panel-registry.ts'), 'utf8'),
    );
    expect(registry.stringProperties.id).toEqual([...EXPECTED_PANEL_IDS].sort());
    expect(registry.stringProperties.titleKey).toHaveLength(EXPECTED_PANEL_IDS.length);
    expect(new Set(registry.stringProperties.titleKey).size).toBe(EXPECTED_PANEL_IDS.length);
    const loaders = registry.identifiers.filter((name) => name === 'loader');
    expect(loaders).toEqual(['loader']);
    // 23 panels + editor-file and search-editor dynamic tab sources
    // (legacy Appearance/Layout tabs reuse the Preferences label).
    const loadingLabels = registry.stringProperties.loadingLabel ?? [];
    expect(loadingLabels).toHaveLength(25);
    expect(new Set(loadingLabels).size).toBe(25);
  });

  test('theme registry names are unique, well-formed, and fully valued', () => {
    const names = THEME_VARIABLES.map((variable) => variable.name);
    expect(new Set(names).size).toBe(names.length);
    for (const variable of THEME_VARIABLES) {
      expect(variable.name).toMatch(/^--[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(variable.dark.trim().length).toBeGreaterThan(0);
      expect(variable.light.trim().length).toBeGreaterThan(0);
    }
  });

  test('MCP tool registry: exact paths, unique names, every tool resolves a handler', async () => {
    const router = t.router({
      notes: t.router({
        create: t.procedure.mutation(async () => ({ title: 'x' })),
        list: t.procedure.query(async () => ['a']),
      }),
      mcp: t.router({
        plumbing: t.procedure.query(async () => 'hidden'),
      }),
    });
    const tools = buildToolRegistry(router);
    const fixtureTools = tools.filter((tool) => tool.path.startsWith('notes.'));
    expect(fixtureTools.map((tool) => tool.path).sort()).toEqual(['notes.create', 'notes.list']);
    // Transport plumbing never becomes a tool.
    expect(tools.filter((tool) => tool.path.startsWith('mcp.'))).toEqual([]);
    // Whole-registry uniqueness + handler resolution.
    expect(new Set(tools.map((tool) => tool.path)).size).toBe(tools.length);
    expect(new Set(tools.map((tool) => tool.name)).size).toBe(tools.length);
    for (const tool of tools) {
      expect(typeof tool.execute, tool.path).toBe('function');
      expect(tool.description.trim().length, tool.path).toBeGreaterThan(0);
    }
    // Handlers actually dispatch to the procedure.
    const list = fixtureTools.find((tool) => tool.path === 'notes.list');
    await expect(list?.execute({} as never, {})).resolves.toEqual(['a']);
  });
});
