import { describe, expect, test } from 'bun:test';
import {
  alignRects,
  brushDynamics,
  combineSelectionMask,
  cropRectForRatio,
  DIALOG_CATALOGUE,
  dialogCancel,
  dialogCommit,
  dialogDirty,
  dialogEdit,
  dialogReset,
  diffToolOptions,
  distributeRects,
  emptyPresetLibrary,
  imageSizeEstimate,
  normalizeToolOptionsState,
  openDialog,
  presetManagerOp,
  resetToolOptions,
  resolutionPlan,
  searchDialogs,
  searchToolOptions,
  sliceRect,
  smoothStrokePoints,
  straightenAngle,
  symmetryPoints,
  TOOL_OPTIONS_CATALOGUE,
  zoomScale,
} from '@dockflow/plugin-image/functions/image-options';

describe('image options catalogue (§30)', () => {
  test('covers every §30 tool group with unique tools and valid defaults', () => {
    const tools = TOOL_OPTIONS_CATALOGUE.map((d) => d.tool);
    expect(new Set(tools).size).toBe(tools.length);
    expect(tools).toEqual([
      'Move',
      'Artboard',
      'Rectangle Marquee',
      'Elliptical Marquee',
      'Single Row Marquee',
      'Single Column Marquee',
      'Lasso',
      'Polygonal Lasso',
      'Magnetic Lasso',
      'Object Selection',
      'Quick Selection',
      'Magic Wand',
      'Crop',
      'Perspective Crop',
      'Slice',
      'Slice Select',
      'Frame',
      'Eyedropper',
      'Colour Sampler',
      'Ruler',
      'Note',
      'Count',
      'Spot Healing Brush',
      'Healing Brush',
      'Patch',
      'Content-Aware Move',
      'Red Eye',
      'Remove',
      'Brush',
      'Pencil',
      'Colour Replacement',
      'Mixer Brush',
      'Clone Stamp',
      'Pattern Stamp',
      'History Brush',
      'Art History Brush',
      'Eraser',
      'Background Eraser',
      'Magic Eraser',
      'Gradient',
      'Paint Bucket',
      'Blur',
      'Sharpen',
      'Smudge',
      'Dodge',
      'Burn',
      'Sponge',
      'Pen',
      'Freeform Pen',
      'Curvature Pen',
      'Add Anchor Point',
      'Delete Anchor Point',
      'Convert Point',
      'Horizontal Type',
      'Vertical Type',
      'Horizontal Type Mask',
      'Vertical Type Mask',
      'Path Selection',
      'Direct Selection',
      'Rectangle',
      'Rounded Rectangle',
      'Ellipse',
      'Polygon',
      'Line',
      'Custom Shape',
      'Hand',
      'Rotate View',
      'Zoom',
      '3D Material Eyedropper',
      '3D Material Drop',
    ]);
    for (const required of [
      'Move',
      'Magic Wand',
      'Crop',
      'Frame',
      'Eyedropper',
      'Healing Brush',
      'Brush',
      'Eraser',
      'Gradient',
      'Pen',
      'Horizontal Type',
      'Hand',
      'Rotate View',
      'Zoom',
      'Slice',
    ])
      expect(tools).toContain(required);
    for (const def of TOOL_OPTIONS_CATALOGUE) {
      const keys = def.fields.map((f) => f.key);
      expect(new Set(keys).size).toBe(keys.length);
      for (const f of def.fields) {
        if (f.kind === 'select') expect(f.options).toContain(f.default as string);
        if (f.kind === 'number') {
          expect(f.default as number).toBeGreaterThanOrEqual(f.min ?? -Infinity);
          expect(f.default as number).toBeLessThanOrEqual(f.max ?? Infinity);
        }
      }
    }
  });

  test('normalize clamps junk, diff keeps only changes, reset restores', () => {
    const state = normalizeToolOptionsState({
      Brush: { size: 99999, opacity: -5, symmetry: 'bogus', pressureSize: 'yes', nope: 1 },
      BogusTool: { size: 1 },
    });
    expect(state.Brush!.size).toBe(5000);
    expect(state.Brush!.opacity).toBe(0);
    expect(state.Brush!.symmetry).toBe('none');
    expect(state.Brush!.pressureSize).toBe(false);
    expect(state.BogusTool).toBeUndefined();
    const diff = diffToolOptions(state);
    expect(diff.Brush).toEqual({ size: 5000, opacity: 0 });
    expect(resetToolOptions(state, 'Brush').Brush!.size).toBe(30);
    expect(diffToolOptions(resetToolOptions(state))).toEqual({});
    // persisted diff round-trips back to the same state
    expect(normalizeToolOptionsState(diff)).toEqual(state);
  });

  test('search finds tools by name, group and field label', () => {
    expect(searchToolOptions('wand').map((d) => d.tool)).toContain('Magic Wand');
    expect(searchToolOptions('tolerance').map((d) => d.tool)).toEqual([
      'Magic Wand',
      'Colour Replacement',
      'Art History Brush',
      'Background Eraser',
      'Magic Eraser',
      'Paint Bucket',
    ]);
    expect(searchToolOptions('').length).toBe(TOOL_OPTIONS_CATALOGUE.length);
  });
});

describe('tool behaviour maths (§30)', () => {
  test('selection operations combine masks', () => {
    const a = [1, 1, 0, 0];
    const b = [1, 0, 1, 0];
    expect(Array.from(combineSelectionMask(a, b, 'new'))).toEqual(b);
    expect(Array.from(combineSelectionMask(a, b, 'add'))).toEqual([1, 1, 1, 0]);
    expect(Array.from(combineSelectionMask(a, b, 'subtract'))).toEqual([0, 1, 0, 0]);
    expect(Array.from(combineSelectionMask(a, b, 'intersect'))).toEqual([1, 0, 0, 0]);
  });

  test('crop ratio presets and straighten angle', () => {
    expect(cropRectForRatio({ width: 1600, height: 900 }, '1:1')).toEqual({
      x: 350,
      y: 0,
      width: 900,
      height: 900,
    });
    expect(cropRectForRatio({ width: 800, height: 600 }, 'unconstrained').width).toBe(800);
    expect(
      cropRectForRatio({ width: 800, height: 600 }, 'custom', { width: 2, height: 1 }).height,
    ).toBe(400);
    expect(straightenAngle({ x: 0, y: 0 }, { x: 100, y: 0 })).toBeCloseTo(0);
    expect(straightenAngle({ x: 0, y: 0 }, { x: 100, y: 100 })).toBe(-45);
    expect(straightenAngle({ x: 0, y: 100 }, { x: 100, y: 0 })).toBe(45);
  });

  test('brush dynamics, smoothing and symmetry', () => {
    const opts = { size: 100, opacity: 80, pressureSize: true, pressureOpacity: false };
    expect(brushDynamics(opts, 0.5)).toEqual({ size: 50, opacity: 80 });
    expect(brushDynamics(opts, 2).size).toBe(100);
    const pts = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
    ];
    expect(smoothStrokePoints(pts, 0)).toEqual(pts);
    const smoothed = smoothStrokePoints(pts, 50);
    expect(smoothed[1]!.x).toBe(50);
    expect(symmetryPoints({ x: 10, y: 20 }, { width: 100, height: 80 }, 'both')).toHaveLength(4);
    expect(symmetryPoints({ x: 10, y: 20 }, { width: 100, height: 80 }, 'none')).toHaveLength(1);
  });

  test('align, distribute, zoom and slice', () => {
    const rects = [
      { x: 0, y: 0, width: 10, height: 10 },
      { x: 50, y: 30, width: 20, height: 10 },
    ];
    expect(alignRects(rects, 'left')[1]!.x).toBe(0);
    expect(alignRects(rects, 'bottom')[0]!.y).toBe(30);
    const three = [
      { x: 0, y: 0, width: 10, height: 10 },
      { x: 20, y: 0, width: 10, height: 10 },
      { x: 100, y: 0, width: 10, height: 10 },
    ];
    expect(distributeRects(three, 'centre')[1]!.x).toBe(50);
    expect(zoomScale('fit', { width: 1600, height: 900 }, { width: 800, height: 600 })).toBeCloseTo(
      0.5,
    );
    expect(
      zoomScale('fill', { width: 1600, height: 900 }, { width: 800, height: 600 }),
    ).toBeCloseTo(2 / 3);
    expect(zoomScale('100%', { width: 10, height: 10 }, { width: 800, height: 600 })).toBe(1);
    expect(
      zoomScale('print-size', { width: 10, height: 10 }, { width: 800, height: 600 }, 300),
    ).toBeCloseTo(0.32);
    expect(
      sliceRect(
        { x: 10, y: 10 },
        { style: 'fixed-size', width: 100, height: 50 },
        { width: 800, height: 600 },
      ),
    ).toEqual({ x: 10, y: 10, width: 100, height: 50 });
  });
});

describe('dialogs (§31)', () => {
  test('catalogue covers dialogs and workspaces with honest status', () => {
    const dialogCatalogueIds = DIALOG_CATALOGUE.map((entry) => entry.id);
    expect(new Set(dialogCatalogueIds).size).toBe(dialogCatalogueIds.length);
    expect([...dialogCatalogueIds].sort()).toEqual([
      'adaptive-wide-angle',
      'adjustment',
      'assign-profile',
      'batch',
      'bitmap',
      'blending-options',
      'blur-gallery',
      'camera-raw',
      'canvas-size',
      'colour-picker',
      'colour-settings',
      'colour-table',
      'content-aware-fill',
      'contour-editor',
      'convert-profile',
      'count',
      'custom-shape-picker',
      'data-sets',
      'duotone',
      'feather-selection',
      'file-info',
      'fill',
      'filter',
      'filter-gallery',
      'gradient-editor',
      'hdr-toning',
      'image-processor',
      'image-size',
      'indexed-colour',
      'keyboard-shortcuts',
      'layer-properties',
      'layer-style',
      'lens-correction',
      'lighting-effects',
      'liquify',
      'measurement-scale',
      'merge-to-hdr',
      'missing-fonts',
      'missing-links',
      'modify-selection',
      'neural-filters',
      'new-document',
      'new-layer',
      'notes',
      'open',
      'pattern-picker',
      'perspective-warp',
      'photomerge',
      'plugin-manager',
      'preferences',
      'preset-manager',
      'print',
      'profile-mismatch',
      'proof-setup',
      'puppet-warp',
      'script-events-manager',
      'select-and-mask',
      'sky-replacement',
      'stroke',
      'system-info',
      'vanishing-point',
      'variables',
    ]);
    expect(DIALOG_CATALOGUE.filter((d) => d.kind === 'workspace').map((d) => d.id)).toEqual([
      'select-and-mask',
      'content-aware-fill',
      'liquify',
      'vanishing-point',
      'lens-correction',
      'adaptive-wide-angle',
      'perspective-warp',
      'puppet-warp',
      'camera-raw',
      'neural-filters',
      'filter-gallery',
      'blur-gallery',
      'lighting-effects',
      'sky-replacement',
    ]);
    for (const id of [
      'image-size',
      'preset-manager',
      'select-and-mask',
      'liquify',
      'camera-raw',
      'missing-fonts',
    ])
      expect(DIALOG_CATALOGUE.some((d) => d.id === id)).toBe(true);
    const unavailable = DIALOG_CATALOGUE.filter((d) => !d.available);
    expect(unavailable.every((d) => d.status)).toBe(true);
    expect(searchDialogs('preset').map((d) => d.id)).toContain('preset-manager');
  });

  test('session state machine: edit/dirty/reset/commit/cancel', () => {
    let s = openDialog('image-size', { width: 800 });
    expect(dialogDirty(s)).toBe(false);
    s = dialogEdit(s, { width: 1024 });
    expect(dialogDirty(s)).toBe(true);
    s = dialogReset(s);
    expect(s.values.width).toBe(800);
    expect(dialogDirty(s)).toBe(false);
    s = dialogCommit(dialogEdit(s, { width: 640 }));
    expect(s.status).toBe('committed');
    expect(() => dialogEdit(s, { width: 1 })).toThrow();
    const c = dialogCancel(dialogEdit(openDialog('fill', { opacity: 100 }), { opacity: 50 }));
    expect(c.status).toBe('cancelled');
    expect(c.values.opacity).toBe(100);
    expect(() => openDialog('nope')).toThrow();
  });

  test('image size estimate', () => {
    const est = imageSizeEstimate({
      width: 1000,
      height: 1000,
      channels: 4,
      bitDepth: 8,
      layers: 2,
    });
    expect(est.pixels).toBe(1_000_000);
    expect(est.uncompressedBytes).toBe(8_000_000);
    expect(est.megapixels).toBe(1);
    expect(est.estimatedPsdBytes).toBeLessThan(est.uncompressedBytes);
  });

  test('preset manager load/append/replace/reset/rename/delete', () => {
    let lib = emptyPresetLibrary();
    lib = presetManagerOp(lib, {
      type: 'brushes',
      action: 'load',
      items: [{ name: 'A' }, { name: 'B' }],
    });
    lib = presetManagerOp(lib, {
      type: 'brushes',
      action: 'append',
      items: [{ name: 'B' }, { name: 'C' }],
    });
    expect(lib.brushes.map((i) => i.name)).toEqual(['A', 'B', 'C']);
    lib = presetManagerOp(lib, { type: 'brushes', action: 'rename', name: 'A', newName: 'A2' });
    expect(lib.brushes[0]!.name).toBe('A2');
    expect(() =>
      presetManagerOp(lib, { type: 'brushes', action: 'rename', name: 'B', newName: 'C' }),
    ).toThrow();
    lib = presetManagerOp(lib, { type: 'brushes', action: 'delete', name: 'B' });
    expect(lib.brushes.map((i) => i.name)).toEqual(['A2', 'C']);
    lib = presetManagerOp(lib, { type: 'brushes', action: 'replace', items: [{ name: 'Z' }] });
    expect(lib.brushes.map((i) => i.name)).toEqual(['Z']);
    lib = presetManagerOp(lib, { type: 'brushes', action: 'reset' });
    expect(lib.brushes).toEqual([]);
  });

  test('missing-resource batch resolution', () => {
    const plan = resolutionPlan(
      [
        { kind: 'font', name: 'Fancy', suggestion: 'Inter' },
        { kind: 'font', name: 'Unknown' },
        { kind: 'link', name: 'hero.psd', suggestion: '/assets/hero.psd' },
        { kind: 'profile', name: 'Adobe RGB', suggestion: 'srgb' },
      ],
      { profile: 'keep' },
      { Unknown: 'Georgia' },
    );
    expect(plan.resolved).toBe(4);
    expect(plan.decisions[0]).toMatchObject({ action: 'substitute', target: 'Inter' });
    expect(plan.decisions[1]).toMatchObject({ action: 'substitute', target: 'Georgia' });
    expect(plan.decisions[2]).toMatchObject({ action: 'relink' });
    expect(plan.decisions[3]).toMatchObject({ action: 'keep' });
    const skipped = resolutionPlan([{ kind: 'font', name: 'X' }]);
    expect(skipped.skipped).toBe(1);
  });
});
