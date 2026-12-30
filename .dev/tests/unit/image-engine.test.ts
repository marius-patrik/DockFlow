import { describe, expect, test } from 'bun:test';
import {
  appendJournal,
  applyMenuCustomisation,
  blendChannelGamma,
  blendModeForLetter,
  cycleBlendMode,
  cycleTool,
  ditherBuffer,
  ditherQuantize,
  journalRecovery,
  layerBoundsReport,
  macKeys,
  menuSummary,
  mipForZoom,
  mipLevels,
  nextRunnableJob,
  nonDestructiveAudit,
  numberKeyPercent,
  precisionPath,
  renderChecksum,
  searchMenus,
  searchShortcuts,
  shortcutConflicts,
  tileGrid,
  tileRect,
  tilesForRect,
  validateCanvasSize,
  validateShortcutSet,
} from '@dockflow/plugin-image/functions/image-engine';

describe('tile model + mip pyramid (§27)', () => {
  test('tile grid, rects and dirty tiles', () => {
    expect(tileGrid(600, 300)).toMatchObject({ cols: 3, rows: 2, count: 6 });
    expect(tileRect(600, 300, 2, 1)).toMatchObject({ x: 512, y: 256, width: 88, height: 44 });
    expect(tileRect(600, 300, 3, 0)).toBeNull();
    const dirty = tilesForRect(1024, 1024, { x: 250, y: 250, width: 20, height: 20 });
    expect(dirty).toHaveLength(4);
    expect(tilesForRect(100, 100, { x: -50, y: -50, width: 10, height: 10 })).toHaveLength(1);
  });

  test('mip levels halve to 1x1 and zoom picks the right level', () => {
    const levels = mipLevels(1024, 512);
    expect(levels[0]).toMatchObject({ width: 1024, height: 512 });
    expect(levels[levels.length - 1]).toMatchObject({ width: 1, height: 1 });
    expect(mipForZoom(1024, 512, 1).level).toBe(0);
    expect(mipForZoom(1024, 512, 0.3).level).toBe(1);
    expect(mipForZoom(1024, 512, 0.24).level).toBe(2);
  });

  test('PSB limits and layer bounds beyond canvas', () => {
    expect(validateCanvasSize(40000, 100).format).toBe('psb');
    expect(validateCanvasSize(40000, 100).ok).toBe(true);
    expect(validateCanvasSize(300001, 10).ok).toBe(false);
    const report = layerBoundsReport(
      { width: 100, height: 100 },
      { x: -20, y: 10, width: 150, height: 50 },
    );
    expect(report.beyondCanvas).toBe(true);
    expect(report.overflow).toMatchObject({ left: 20, right: 30 });
    expect(report.onCanvas).toMatchObject({ x: 0, width: 100 });
    expect(
      layerBoundsReport({ width: 100, height: 100 }, { x: 200, y: 0, width: 10, height: 10 })
        .fullyOffCanvas,
    ).toBe(true);
  });
});

describe('colour pipeline (§27)', () => {
  test('precision paths', () => {
    expect(precisionPath(8)).toMatchObject({ representation: 'uint8', maxValue: 255 });
    expect(precisionPath(16).maxValue).toBe(65535);
    expect(precisionPath(32).representation).toBe('float32-linear');
  });

  test('gamma-correct blending mixes in linear light', () => {
    const naive = blendChannelGamma(0, 1, 0.5);
    const gamma = blendChannelGamma(0, 1, 0.5, { gammaCorrect: true });
    expect(naive).toBeCloseTo(0.5);
    // Linear midpoint of black/white encodes to ~0.735 in sRGB.
    expect(gamma).toBeGreaterThan(0.7);
    expect(blendChannelGamma(0.25, 0.75, 0, { gammaCorrect: true })).toBeCloseTo(0.25);
    expect(blendChannelGamma(0.25, 0.75, 1, { gammaCorrect: true })).toBeCloseTo(0.75);
  });

  test('ordered dithering on depth reduction', () => {
    // 1-bit: mid grey dithers to a checker of 0/1, extremes stay solid.
    const values = new Set<number>();
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 4; x++) values.add(ditherQuantize(0.5, 1, x, y));
    expect(values).toEqual(new Set([0, 1]));
    expect(ditherQuantize(0, 1, 0, 0)).toBe(0);
    expect(ditherQuantize(1, 1, 0, 0)).toBe(1);
    const buf = new Uint8ClampedArray([128, 128, 128, 255, 128, 128, 128, 128]);
    const out = ditherBuffer(buf, 2, 1);
    expect(out[3]).toBe(255);
    expect(out[7]).toBe(128);
    expect([0, 255]).toContain(out[0]!);
  });
});

describe('determinism, journal, jobs, audit (§27)', () => {
  test('checksum is deterministic and content-sensitive', () => {
    const a = new Uint8Array([1, 2, 3, 4]);
    expect(renderChecksum(a)).toBe(renderChecksum(new Uint8Array([1, 2, 3, 4])));
    expect(renderChecksum(a)).not.toBe(renderChecksum(new Uint8Array([1, 2, 3, 5])));
    expect(renderChecksum(a)).toHaveLength(16);
  });

  test('journal append + recovery discards a torn tail', () => {
    let journal = appendJournal([], 'create', 'aaa');
    journal = appendJournal(journal, 'paint', 'bbb');
    journal = [...journal, { seq: 3, at: '', operation: 'torn', checksum: 'x', consistent: false }];
    const recovery = journalRecovery(journal);
    expect(recovery.recoverable).toBe(true);
    expect(recovery.restoreTo?.operation).toBe('paint');
    expect(recovery.discardedEntries).toBe(1);
  });

  test('job queue runs one at a time, isolation by document', () => {
    const jobs = [
      {
        id: '1',
        kind: 'export' as const,
        documentId: 'a',
        label: '',
        status: 'queued' as const,
        progress: 0,
        createdAt: '',
      },
      {
        id: '2',
        kind: 'export' as const,
        documentId: 'b',
        label: '',
        status: 'queued' as const,
        progress: 0,
        createdAt: '',
      },
    ];
    expect(nextRunnableJob(jobs)?.id).toBe('1');
    jobs[0]!.status = 'running' as never;
    expect(nextRunnableJob(jobs)).toBeNull();
    jobs[0]!.status = 'failed' as never;
    expect(nextRunnableJob(jobs)?.id).toBe('2');
  });

  test('non-destructive audit', () => {
    const audit = nonDestructiveAudit([
      { name: 'Bg', visible: true, opacity: 1, blendMode: 'normal' },
      {
        name: 'Curves',
        kind: 'adjustment',
        visible: true,
        opacity: 1,
        blendMode: 'normal',
        adjustment: {},
        maskPngBase64: 'x',
        smartFilters: [{}],
      },
    ]);
    expect(audit.reEditableCount).toBe(1);
    expect(audit.layers[1]!.features.join(' ')).toContain('smart filter');
  });
});

describe('menus (§28)', () => {
  test('catalogue covers all menus with honest status', () => {
    const summary = menuSummary();
    expect(summary.menus).toEqual([
      'File',
      'Edit',
      'Image',
      'Layer',
      'Type',
      'Select',
      'Filter',
      '3D',
      'View',
      'Window',
      'Help',
    ]);
    expect(summary.total).toBeGreaterThan(200);
    expect(summary.available).toBeGreaterThan(150);
    expect(summary.statusOnly).toBeGreaterThan(0);
    expect(searchMenus('liquify')[0]!.id).toBe('filter.liquify');
    expect(searchMenus('colour range')[0]!.id).toBe('select.colour-range');
    // Diacritics-folded search.
    expect(searchMenus('COLOUR').map((m) => m.id)).toEqual([
      'file.export-lut',
      'edit.colour-settings',
      'image.auto-colour',
      'select.colour-range',
      'view.proof-colours',
    ]);
  });

  test('menu customisation hides and colours', () => {
    const menus = applyMenuCustomisation([
      { id: 'file.new', hidden: true },
      { id: 'file.open', color: '#ff0000' },
    ]);
    const file = menus.find((m) => m.menu === 'File');
    expect(file?.items.some((i) => i.id === 'file.new')).toBe(false);
    expect(file?.items.find((i) => i.id === 'file.open')?.color).toBe('#ff0000');
  });
});

describe('shortcuts (§29)', () => {
  test('catalogue, mac mapping, search', () => {
    expect(searchShortcuts('free transform')[0]!.keys).toBe('Ctrl+T');
    expect(macKeys('Ctrl+Shift+Alt+S')).toBe('Cmd+Shift+Option+S');
    expect(searchShortcuts('brush').map((s) => s.label)).toEqual([
      'Brush tool',
      'History Brush tool',
      'Brush size',
      'Brush hardness',
      'Brush opacity (number keys)',
      'Brush flow (Shift+number)',
      'Brush size/hardness HUD',
    ]);
  });

  test('tool cycling, number keys, blend modes', () => {
    expect(cycleTool('M', 'Rectangle Marquee')).toBe('Elliptical Marquee');
    expect(cycleTool('M', 'Single Column')).toBe('Rectangle Marquee');
    expect(cycleTool('B', 'Brush', true)).toBe('Mixer Brush');
    expect(cycleTool('1', 'Brush')).toBeNull();
    expect(numberKeyPercent('5')).toBe(50);
    expect(numberKeyPercent('0')).toBe(100);
    expect(numberKeyPercent('37')).toBe(37);
    expect(numberKeyPercent('x')).toBeNull();
    expect(cycleBlendMode('normal', 1)).toBe('dissolve');
    expect(cycleBlendMode('normal', -1)).toBe('luminosity');
    expect(blendModeForLetter('M')).toBe('multiply');
    expect(blendModeForLetter('Q')).toBeNull();
  });

  test('conflicts are documented, sets validate', () => {
    const conflicts = shortcutConflicts();
    expect(conflicts.shellConflicts.some((c) => c.command === 'file.save')).toBe(true);
    expect(conflicts.shellConflicts[0]!.resolution).toContain('Panel-scoped');
    expect(validateShortcutSet({ 'file.save': 'Ctrl+Alt+S' }).ok).toBe(true);
    expect(validateShortcutSet({ 'nope.nope': 'Ctrl+X' }).ok).toBe(false);
    expect(validateShortcutSet({ 'file.save': 'Ctrl+X', 'file.open': 'Ctrl+X' }).ok).toBe(false);
  });
});
