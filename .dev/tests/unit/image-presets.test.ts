import { describe, expect, test } from 'bun:test';
import {
  BUILTIN_PRESET_ITEMS,
  BUILTIN_PRESET_SETS,
  exportPresetFile,
  importPresetFile,
  normalizePresetContentState,
  PRESET_CONTENT_TYPES,
  presetApplyPlan,
  presetCatalogueSummary,
  presetContentOp,
  presetThumbnail,
  SAMPLE_IMAGES,
  sampleSvg,
  searchPresets,
  TUTORIALS,
} from '@dockflow/plugin-image/functions/image-presets';

describe('built-in preset catalogue (§32)', () => {
  test('every preset type has sets and items with unique ids', () => {
    const summary = presetCatalogueSummary();
    expect(summary.types).toHaveLength(PRESET_CONTENT_TYPES.length);
    for (const t of summary.types) {
      expect(t.sets).toBeGreaterThan(0);
      expect(t.items).toBeGreaterThan(2);
    }
    expect(new Set(BUILTIN_PRESET_ITEMS.map((i) => i.id)).size).toBe(BUILTIN_PRESET_ITEMS.length);
    expect(summary.totalItems).toBeGreaterThan(90);
  });

  test('brush sets cover general, dry, wet, special effects and legacy', () => {
    const names = BUILTIN_PRESET_SETS.filter((s) => s.type === 'brushes').map((s) => s.name);
    expect(names).toEqual([
      'General Brushes',
      'Dry Media',
      'Wet Media',
      'Special Effects',
      'Legacy Brushes',
    ]);
    const soft = BUILTIN_PRESET_ITEMS.find((i) => i.name === 'Soft Round');
    expect(soft?.data).toMatchObject({ size: 100, hardness: 0 });
  });

  test('payloads are engine-shaped: gradient stops, swatch hex, action steps, doc spec', () => {
    const sunset = BUILTIN_PRESET_ITEMS.find((i) => i.name === 'Sunset');
    const stops = sunset?.data.stops as { offset: number; color: string }[];
    expect(stops[0]!.offset).toBe(0);
    expect(stops.at(-1)?.offset).toBe(100);
    for (const swatch of BUILTIN_PRESET_ITEMS.filter((i) => i.type === 'swatches'))
      expect(swatch.data.hex).toMatch(/^#[0-9a-f]{6}$/);
    const action = BUILTIN_PRESET_ITEMS.find((i) => i.name === 'Web Resize 1600');
    expect((action?.data.steps as unknown[] | undefined)?.length).toBe(3);
    const doc = BUILTIN_PRESET_ITEMS.find((i) => i.name === 'Print A4 CMYK');
    expect(doc?.data).toMatchObject({ width: 2480, height: 3508, ppi: 300, mode: 'cmyk' });
    const sky = BUILTIN_PRESET_ITEMS.find((i) => i.name === 'Golden Sunset');
    expect(sky?.data.sun).toEqual({ x: 72, y: 62 });
  });
});

describe('user library: groups, reorder, manager ops', () => {
  test('add, group, move/reorder, duplicate, rename, delete', () => {
    let state = normalizePresetContentState(null);
    state = presetContentOp(state, {
      action: 'add',
      item: { type: 'brushes', name: 'My Brush', data: { size: 42 } },
    });
    state = presetContentOp(state, {
      action: 'add',
      item: { type: 'brushes', name: 'Second Brush', data: { size: 10 } },
    });
    state = presetContentOp(state, {
      action: 'create-group',
      type: 'brushes',
      group: 'Favourites',
    });
    const first = state.items[0]!;
    state = presetContentOp(state, { action: 'move', id: first.id, group: 'Favourites', index: 1 });
    expect(state.items.map((i) => i.name)).toEqual(['Second Brush', 'My Brush']);
    expect(state.items[1]!.group).toBe('Favourites');
    state = presetContentOp(state, { action: 'duplicate', id: first.id });
    expect(state.items.some((i) => i.name === 'My Brush copy')).toBe(true);
    state = presetContentOp(state, {
      action: 'rename-group',
      type: 'brushes',
      group: 'Favourites',
      newName: 'Best',
    });
    expect(state.items.find((i) => i.name === 'My Brush')?.group).toBe('Best');
    state = presetContentOp(state, { action: 'delete-group', type: 'brushes', group: 'Best' });
    expect(state.items.find((i) => i.name === 'My Brush')?.group).toBe('Ungrouped');
    expect(() =>
      presetContentOp(state, { action: 'rename', id: first.id, newName: 'Second Brush' }),
    ).toThrow('already exists');
  });

  test('load-set append keeps existing, replace swaps the type, reset clears', () => {
    let state = normalizePresetContentState(null);
    state = presetContentOp(state, {
      action: 'add',
      item: { type: 'swatches', name: 'Mine', data: { hex: '#123456' } },
    });
    state = presetContentOp(state, {
      action: 'load-set',
      setId: 'swatches:pastel',
      mode: 'append',
    });
    expect(state.items.some((i) => i.name === 'Mine')).toBe(true);
    expect(state.items.filter((i) => i.group === 'Pastel')).toHaveLength(6);
    state = presetContentOp(state, { action: 'load-set', setId: 'swatches:neon', mode: 'replace' });
    expect(state.items.some((i) => i.name === 'Mine')).toBe(false);
    expect(state.items).toHaveLength(5);
    state = presetContentOp(state, { action: 'reset-type', type: 'swatches' });
    expect(state.items).toHaveLength(0);
    expect(() =>
      presetContentOp(state, { action: 'load-set', setId: 'nope', mode: 'append' }),
    ).toThrow();
  });

  test('junk state is repaired: bad types, duplicate names, unknown groups', () => {
    const state = normalizePresetContentState({
      groups: { brushes: ['A', 'A', 42], bogus: ['X'] },
      items: [
        { type: 'brushes', name: 'One', group: 'New Group', data: { size: 1 } },
        { type: 'brushes', name: 'one', data: {} },
        { type: 'nope', name: 'Bad' },
        { name: 'No type' },
        'junk',
      ],
      thumbnailSize: 'huge',
    });
    expect(state.items).toHaveLength(1);
    expect(state.groups.brushes).toEqual(['A', 'New Group']);
    expect(state.thumbnailSize).toBe('medium');
  });
});

describe('search, thumbnails, apply plans', () => {
  test('search folds diacritics and ranks name matches first', () => {
    const hits = searchPresets('sunset');
    expect(hits[0]!.name).toBe('Sunset');
    expect(hits.some((h) => h.name === 'Golden Sunset')).toBe(true);
    const user = searchPresets('zluťoučký', {
      userItems: [
        {
          id: 'x',
          type: 'swatches',
          name: 'Žluťoučký kůň',
          group: 'Ungrouped',
          tags: [],
          data: { hex: '#ffee00' },
        },
      ],
      includeBuiltin: false,
    });
    expect(user).toHaveLength(1);
    expect(user[0]!.source).toBe('user');
    expect(searchPresets('brush', { type: 'swatches' }).every((h) => h.type === 'swatches')).toBe(
      true,
    );
  });

  test('thumbnails per type and size', () => {
    const swatch = BUILTIN_PRESET_ITEMS.find((i) => i.name === 'Neon Pink')!;
    expect(presetThumbnail(swatch, 'small')).toMatchObject({
      width: 32,
      kind: 'color',
      css: '#ff2e88',
    });
    const gradient = BUILTIN_PRESET_ITEMS.find((i) => i.name === 'Chrome')!;
    expect(presetThumbnail(gradient, 'large').css).toContain('linear-gradient');
    const shape = BUILTIN_PRESET_ITEMS.find((i) => i.name === 'Heart')!;
    expect(presetThumbnail(shape).kind).toBe('svg');
    const contour = BUILTIN_PRESET_ITEMS.find((i) => i.name === 'Gaussian')!;
    expect(presetThumbnail(contour).svgPath).toStartWith('M0 100');
    expect(presetThumbnail(swatch, 'list').width).toBe(24);
  });

  test('apply plan maps each type to its engine action', () => {
    const brush = BUILTIN_PRESET_ITEMS.find((i) => i.name === 'Soft Round')!;
    expect(presetApplyPlan(brush)).toMatchObject({
      action: 'set-brush-options',
      payload: { size: 100 },
    });
    const workspace = BUILTIN_PRESET_ITEMS.find((i) => i.name === 'Photography')!;
    expect(presetApplyPlan(workspace).action).toBe('set-active-workspace');
    const lut = BUILTIN_PRESET_ITEMS.find((i) => i.name === 'Warm Film')!;
    expect(presetApplyPlan(lut).payload).toMatchObject({ grade: 'warm' });
  });
});

describe('preset file export/import', () => {
  test('round-trip with duplicate rename on append, replace swaps', () => {
    let state = normalizePresetContentState(null);
    state = presetContentOp(state, {
      action: 'load-set',
      setId: 'gradients:metals',
      mode: 'append',
    });
    const file = exportPresetFile(state, 'gradients');
    expect(file.filename).toBe('dockflow-gradients.grd.json');
    expect(file.count).toBe(3);
    const appended = importPresetFile(state, file.content, 'append');
    expect(appended.added).toBe(3);
    expect(appended.renamed).toHaveLength(3);
    expect(appended.state.items).toHaveLength(6);
    const replaced = importPresetFile(appended.state, file.content, 'replace');
    expect(replaced.state.items).toHaveLength(3);
    expect(() => importPresetFile(state, 'not json')).toThrow('not valid JSON');
    expect(() => importPresetFile(state, '{"format":"other","items":[]}')).toThrow();
  });
});

describe('sample content and tutorials', () => {
  test('samples render deterministic SVG with diacritics specimen', () => {
    for (const sample of SAMPLE_IMAGES) {
      const svg = sampleSvg(sample);
      expect(svg).toStartWith('<svg');
      expect(svg).toContain(`width="${sample.width}"`);
      expect(sampleSvg(sample)).toBe(svg);
    }
    const type = SAMPLE_IMAGES.find((s) => s.kind === 'type')!;
    expect(sampleSvg(type)).toContain('ľščťžýáíé');
    const chart = SAMPLE_IMAGES.find((s) => s.kind === 'colour-chart')!;
    expect(sampleSvg(chart).match(/<rect/g)?.length).toBe(25);
  });

  test('tutorials reference real samples and state file status', () => {
    expect(TUTORIALS.map((tutorial) => tutorial.steps.length)).toEqual([4, 4, 4, 3]);
    for (const tutorial of TUTORIALS) {
      expect(tutorial.fileStatus).toBe('in-app');
      if (tutorial.sampleId)
        expect(SAMPLE_IMAGES.some((s) => s.id === tutorial.sampleId)).toBe(true);
    }
  });
});
