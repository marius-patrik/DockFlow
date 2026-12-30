import { describe, expect, test } from 'bun:test';
import {
  batchFileName,
  bindingsForEvent,
  contactSheetLayout,
  dedupeFileNames,
  evaluateCondition,
  exportActionSetFile,
  fitWithin,
  importActionSetFile,
  normalizeActionSets,
  normalizeProcessorOptions,
  picturePackageLayout,
  playbackPlan,
  sampleActionSets,
  validatePluginManifest,
} from '@dockflow/plugin-image/functions/image-automation';

const summary = {
  width: 800,
  height: 600,
  layerCount: 3,
  layerKinds: ['text'],
  hasSelection: true,
  colorMode: 'rgb',
};

describe('image automation', () => {
  test('conditions evaluate against document summary', () => {
    expect(evaluateCondition({ type: 'documentLandscape' }, summary)).toBe(true);
    expect(evaluateCondition({ type: 'hasSelection' }, summary)).toBe(true);
    expect(evaluateCondition({ type: 'hasLayerKind', layerKind: 'text' }, summary)).toBe(true);
    expect(evaluateCondition({ type: 'colorModeIs', mode: 'cmyk' }, summary)).toBe(false);
  });

  test('playback plan resolves conditionals, skips disabled, marks stops', () => {
    const sets = sampleActionSets();
    const plan = playbackPlan(sets, 'web-1024', summary);
    expect(plan.entries).toHaveLength(1);
    expect(plan.entries[0]!.step).toMatchObject({ kind: 'resize', width: 1024 });
    const flat = playbackPlan(sets, 'flatten-export', summary, { mode: 'pause', pauseMs: 250 });
    expect(flat.entries[0]!.modal).toBe(true);
    expect(flat.entries[0]!.pauseBeforeMs).toBe(250);
    const portrait = playbackPlan(sets, 'web-1024', { ...summary, width: 100, height: 900 });
    expect(portrait.entries[0]!.step).toMatchObject({ width: 768 });
  });

  test('action set file round-trips and plain JSON imports', () => {
    const [set] = sampleActionSets();
    const file = exportActionSetFile(set!);
    expect(importActionSetFile(file)[0]!.actions.length).toBe(set!.actions.length);
    expect(importActionSetFile(JSON.stringify([set]))[0]!.name).toBe(set!.name);
    expect(normalizeActionSets('nope')).toEqual([]);
    expect(
      normalizeActionSets([{ name: 'X', actions: [{ name: 'A', steps: [{ step: null }] }] }])[0]!
        .actions[0]!.steps,
    ).toEqual([]);
  });

  test('batch naming tokens, sanitising, dedupe', () => {
    const name = batchFileName(
      { template: '{name}-{serial}-{width}x{height}-{date}', startSerial: 7 },
      { name: 'a/b.png', index: 1, width: 10, height: 20, format: 'jpeg' },
      new Date(2026, 11, 27),
    );
    expect(name).toBe('a-b-008-10x20-20261227');
    expect(dedupeFileNames(['a.jpg', 'a.jpg', 'b'])).toEqual(['a.jpg', 'a-2.jpg', 'b']);
  });

  test('processor options clamp and fitWithin never upscales', () => {
    const opts = normalizeProcessorOptions({
      formats: [{ format: 'jpeg', quality: 500 }],
      naming: { template: '' },
    });
    expect(opts.formats[0]!.quality).toBe(100);
    expect(fitWithin(100, 50, { width: 1000, height: 1000 })).toEqual({ width: 100, height: 50 });
    expect(fitWithin(1000, 500, { width: 100, height: 100 })).toEqual({ width: 100, height: 50 });
  });

  test('plugin manifest validation', () => {
    expect(
      validatePluginManifest({ id: 'x', name: 'X', version: '1.0.0', kind: 'filter' }).errors
        .length,
    ).toBeGreaterThan(0);
    const ok = validatePluginManifest({
      id: 'acme.blur',
      name: 'Blur',
      version: '1.2.3',
      kind: 'filter',
      steps: [{ kind: 'filter', filter: 'gaussian-blur' }],
    });
    expect(ok.errors).toEqual([]);
    expect(ok.plugin!.marketplaceStatus).toBe('local');
  });

  test('script event bindings filter enabled', () => {
    const bindings = [
      { id: '1', event: 'saveDocument', actionId: 'a', enabled: true },
      { id: '2', event: 'saveDocument', actionId: 'b', enabled: false },
    ];
    expect(bindingsForEvent(bindings, 'saveDocument')).toHaveLength(1);
  });

  test('contact sheet and picture package layouts stay on page', () => {
    const sheet = contactSheetLayout(10, { columns: 4 });
    expect(sheet.rows).toBe(3);
    for (const cell of sheet.cells) {
      expect(cell.x + cell.width).toBeLessThanOrEqual(sheet.pageWidth);
      expect(cell.y + cell.height).toBeLessThanOrEqual(sheet.pageHeight);
    }
    const pkg = picturePackageLayout([{ width: 400, height: 300, count: 4 }]);
    expect(pkg).toHaveLength(4);
    expect(pkg[1]!.x).toBeGreaterThan(pkg[0]!.x);
  });
});
