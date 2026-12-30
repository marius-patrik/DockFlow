import { describe, expect, test } from 'bun:test';
import {
  activeWorkspace,
  BUILTIN_WORKSPACES,
  convertUnit,
  defaultWorkspaceState,
  deleteCustomWorkspace,
  exportShortcutSet,
  homeRecent,
  IMAGE_PANELS,
  importShortcutSet,
  normalizePreferences,
  normalizeWorkspaceState,
  performanceEstimate,
  preferenceDiffs,
  resetPreferences,
  resetWorkspace,
  rulerTicks,
  saveCustomWorkspace,
  shortcutConflicts,
  simulateColourVision,
  toggleWorkspacePanel,
} from '@dockflow/plugin-image/functions/image-workspace';

describe('image workspace (§22)', () => {
  test('seven built-in workspaces over the panel catalogue', () => {
    expect(BUILTIN_WORKSPACES.map((w) => w.name)).toEqual([
      'Essentials',
      '3D',
      'Graphic and Web',
      'Motion',
      'Painting',
      'Photography',
      'Typography',
    ]);
    const ids = new Set(IMAGE_PANELS.map((p) => p.id));
    for (const w of BUILTIN_WORKSPACES) for (const p of w.panels) expect(ids.has(p)).toBe(true);
    const imagePanelsIds = IMAGE_PANELS.map((entry) => entry.id);
    expect(new Set(imagePanelsIds).size).toBe(imagePanelsIds.length);
    expect([...imagePanelsIds].sort()).toEqual([
      '3d',
      'actions',
      'adjustments',
      'ai',
      'analysis',
      'automation',
      'brush-settings',
      'brushes',
      'camera-raw',
      'channels',
      'character',
      'character-styles',
      'clone-source',
      'colour',
      'comments',
      'discover',
      'extensions',
      'glyphs',
      'gradients',
      'histogram',
      'history',
      'info',
      'layer-comps',
      'layers',
      'learn',
      'libraries',
      'measurement-log',
      'navigator',
      'notes',
      'paragraph',
      'paragraph-styles',
      'paths',
      'patterns',
      'properties',
      'swatches',
      'timeline',
      'timeline-variables',
      'tool-presets',
      'type-shapes',
      'workspace',
    ]);
  });

  test('custom save/delete/reset and built-in override toggle', () => {
    let state = defaultWorkspaceState();
    state = saveCustomWorkspace(state, {
      name: 'My Retouch',
      panels: ['layers', 'bogus', 'history'],
    });
    expect(activeWorkspace(state).name).toBe('My Retouch');
    expect(activeWorkspace(state).panels).toEqual(['layers', 'history']);
    state = toggleWorkspacePanel(state, 'essentials', 'navigator');
    expect(state.builtinOverrides.essentials).toContain('navigator');
    state = resetWorkspace(state, 'essentials');
    expect(state.builtinOverrides.essentials).toBeUndefined();
    state = deleteCustomWorkspace(state, activeWorkspace(state).id);
    expect(state.activeWorkspaceId).toBe('essentials');
    // Locked workspace refuses panel toggles.
    const locked = { ...state, locked: true };
    expect(toggleWorkspacePanel(locked, 'essentials', 'navigator')).toBe(locked);
  });

  test('shortcut conflicts, .kys export/import round-trip', () => {
    expect(shortcutConflicts({ 'a.x': 'mod+k', 'b.y': 'mod+k', 'c.z': 'mod+j' })).toEqual([
      { key: 'mod+k', commands: ['a.x', 'b.y'] },
    ]);
    const { kys, summary } = exportShortcutSet({
      name: 'Mine',
      bindings: { 'tool.brush': 'shift+b' },
    });
    expect(summary).toContain('tool.brush\tshift+b');
    const imported = importShortcutSet(kys);
    expect(imported.name).toBe('Mine');
    expect(imported.bindings['tool.brush']).toBe('shift+b');
    expect(() => importShortcutSet('{"nope":1}')).toThrow();
  });
});

describe('image preferences + performance (§23)', () => {
  test('normalize clamps, drops unknown keys, diffs and resets', () => {
    const prefs = normalizePreferences({
      performance: { memoryUsagePercent: 500, bogus: 1 },
      historyCache: { cacheLevels: 99, historyStates: 0 },
      general: { beepWhenDone: 'yes' },
    });
    expect(prefs.performance!.memoryUsagePercent).toBe(100);
    expect(prefs.historyCache!.cacheLevels).toBe(8);
    expect(prefs.historyCache!.historyStates).toBe(1);
    expect(prefs.general!.beepWhenDone).toBe(false);
    expect('bogus' in prefs.performance!).toBe(false);
    expect(preferenceDiffs(prefs).length).toBe(3);
    expect(resetPreferences(prefs, 'performance').performance!.memoryUsagePercent).toBe(70);
    expect(preferenceDiffs(resetPreferences(prefs)).length).toBe(0);
  });

  test('performance estimate: budget, pyramid, scratch, efficiency', () => {
    const est = performanceEstimate({
      totalMemoryBytes: 16 * 1024 ** 3,
      memoryUsagePercent: 70,
      width: 4000,
      height: 3000,
      layerCount: 10,
      historyStates: 50,
      cacheLevels: 4,
      graphicsProcessor: true,
    });
    expect(est.memoryBudgetBytes).toBe(Math.floor(16 * 1024 ** 3 * 0.7));
    expect(est.documentBytes).toBe(4000 * 3000 * 4 * 10);
    expect(est.cachePyramid.map((l) => l.width)).toEqual([4000, 2000, 1000, 500]);
    expect(est.efficiencyPercent).toBe(100);
    const tight = performanceEstimate({
      totalMemoryBytes: 1024 ** 3,
      memoryUsagePercent: 10,
      width: 8000,
      height: 8000,
      layerCount: 20,
      historyStates: 200,
      cacheLevels: 8,
      graphicsProcessor: false,
    });
    expect(tight.scratchBytes).toBeGreaterThan(0);
    expect(tight.efficiencyPercent).toBeLessThan(100);
    expect(tight.gpuStatus).toContain('CPU');
  });

  test('units and ruler ticks', () => {
    expect(convertUnit(1, 'inches', 'pixels', 300)).toBe(300);
    expect(convertUnit(72, 'points', 'inches', 72)).toBe(1);
    expect(convertUnit(25.4, 'mm', 'cm', 72)).toBeCloseTo(2.54);
    expect(convertUnit(50, 'percent', 'pixels', 72, 800)).toBe(400);
    const ticks = rulerTicks(1000, 'pixels');
    expect(ticks[0]).toEqual({ px: 0, label: '0', major: true });
    expect(ticks.at(-1)?.px).toBeLessThanOrEqual(1000);
  });

  test('colour-blind proof simulation and home recent', () => {
    const red = simulateColourVision({ r: 255, g: 0, b: 0 }, 'protanopia');
    expect(red.r).toBe(Math.round(0.567 * 255));
    expect(simulateColourVision({ r: 10, g: 20, b: 30 }, 'achromatopsia').r).toBe(
      simulateColourVision({ r: 10, g: 20, b: 30 }, 'achromatopsia').g,
    );
    const docs = [
      { id: '1', name: 'Alpha', width: 10, height: 10, updatedAt: '2026-01-01', layerCount: 1 },
      { id: '2', name: 'Beta', width: 10, height: 10, updatedAt: '2026-02-01', layerCount: 2 },
    ];
    expect(homeRecent(docs, 1).map((d) => d.id)).toEqual(['2']);
    expect(homeRecent(docs, 10, 'alp').map((d) => d.id)).toEqual(['1']);
  });

  test('whole-state normalize repairs junk', () => {
    const state = normalizeWorkspaceState({
      activeWorkspaceId: 'nope',
      customWorkspaces: [{ id: 'x', name: 'X', panels: ['layers', 'nope'] } as never],
      menuCustomisation: { hidden: ['File'], colours: { 'File>Save': '#ff0000', bad: 'red' } },
    });
    expect(state.activeWorkspaceId).toBe('essentials');
    expect(state.customWorkspaces[0]!.panels).toEqual(['layers']);
    expect(state.menuCustomisation.colours).toEqual({ 'File>Save': '#ff0000' });
    expect(normalizeWorkspaceState(null).preferences.performance?.memoryUsagePercent).toBe(70);
  });
});
