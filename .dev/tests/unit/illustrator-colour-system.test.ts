import { describe, expect, test } from 'bun:test';
import {
  colorValues,
  colourVariations,
  convertColors,
  createColorGroup,
  createTintSwatch,
  defineColor,
  editColors,
  ensureRegistrationAndNone,
  exportSwatchLibrary,
  gamutWarning,
  importSwatchLibrary,
  labInGamut,
  labToHex,
  limitToSwatches,
  mergeSwatches,
  openSwatchLibrary,
  randomiseColors,
  recolorAssign,
  reduceColors,
  resolveSwatchColor,
  SWATCH_LIBRARIES,
  setGroupHarmony,
  setPersistentLibrary,
  setSwatchOptions,
  sortSwatches,
  webSafeHex,
} from '@dockflow/plugin-vector/functions/illustrator/colour-system';
import {
  createDocument,
  fillItem,
  normalizeDocument,
  solidPaint,
  type VectorDocument,
  type VectorNode,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { paintBaseColor } from '@dockflow/plugin-vector/functions/illustrator/paint-base-color';
import { usedColors } from '@dockflow/plugin-vector/functions/illustrator/used-colors';

const rect = (id: string, color: string, x = 0): VectorNode =>
  ({
    kind: 'path',
    id,
    name: id,
    subpaths: [
      {
        closed: true,
        anchors: [
          { point: { x, y: 0 } },
          { point: { x: x + 40, y: 0 } },
          { point: { x: x + 40, y: 40 } },
          { point: { x, y: 40 } },
        ],
      },
    ],
    appearance: { items: [fillItem(solidPaint(color))], opacity: 1 },
    visible: true,
    locked: false,
    layerId: 'layer-1',
  }) as VectorNode;

const docWith = (colors: string[]): VectorDocument => {
  const doc = createDocument('Colour test');
  doc.nodes = colors.map((color, i) => rect(`node-${i}`, color, i * 50));
  return doc;
};

describe('colour definition', () => {
  test('every mode defines and reads back', () => {
    expect(defineColor('rgb', [255, 0, 0])).toBe('#ff0000');
    expect(defineColor('cmyk', [0, 100, 100, 0])).toBe('#ff0000');
    expect(defineColor('hsb', [0, 100, 100])).toBe('#ff0000');
    expect(defineColor('grayscale', [100])).toBe('#000000');
    expect(defineColor('grayscale', [0])).toBe('#ffffff');
    expect(colorValues('#ff0000', 'rgb')).toEqual([255, 0, 0]);
    expect(colorValues('#000000', 'grayscale')).toEqual([100]);
    const lab = colorValues('#3366cc', 'lab');
    expect(labToHex(lab[0]!, lab[1]!, lab[2]!)).toBe('#3366cc');
  });
  test('web-safe snaps and gamut warns', () => {
    expect(webSafeHex('#fe0102')).toBe('#ff0000');
    expect(defineColor('web', [254, 1, 2])).toBe('#ff0000');
    expect(gamutWarning('#00ff00')).toContain('gamut');
    expect(gamutWarning('#808080')).toBeNull();
    expect(labInGamut(50, 0, 0)).toBe(true);
    expect(labInGamut(50, 120, 120)).toBe(false);
  });
});

describe('swatch operations', () => {
  test('sort by name and kind', () => {
    const doc = createDocument('x');
    const byName = sortSwatches(doc.swatches, 'name');
    expect(byName[0]!.name).toBe('Black');
    const mixed = sortSwatches(
      [
        { id: '1', name: 'B', color: '#000', kind: 'gradient', global: false },
        { id: '2', name: 'A', color: '#000', kind: 'spot', global: true },
        { id: '3', name: 'C', color: '#000', kind: 'process', global: false },
      ],
      'kind',
    );
    expect(mixed.map((s) => s.id)).toEqual(['3', '2', '1']);
  });
  test('merge repoints artwork and removes merged', () => {
    const doc = docWith(['#ff0000']);
    doc.swatches.push(
      { id: 'keep', name: 'Keep', color: '#ff0000', kind: 'process', global: true },
      { id: 'gone', name: 'Gone', color: '#ff0000', kind: 'process', global: true },
    );
    doc.nodes[0]!.appearance.items[0]!.paint = {
      type: 'solid',
      color: '#ff0000',
      swatchId: 'gone',
    };
    const merged = mergeSwatches(doc, 'keep', ['gone']);
    expect(merged.swatches.some((s) => s.id === 'gone')).toBe(false);
    const paint = merged.nodes[0]!.appearance.items[0]!.paint;
    expect(paint.type === 'solid' && paint.swatchId).toBe('keep');
  });
  test('options redefine hex; tint follows parent live', () => {
    const doc = createDocument('x');
    const red = doc.swatches.find((s) => s.name === 'Red');
    if (!red) throw new Error('red missing');
    const redefined = setSwatchOptions(doc, red.id, {
      colorMode: 'cmyk',
      values: [100, 0, 0, 0],
      kind: 'spot',
      global: true,
    });
    const spot = redefined.swatches.find((s) => s.id === red.id);
    expect(spot?.color).toBe('#00ffff');
    expect(spot?.kind).toBe('spot');
    const { document: tinted, swatch } = createTintSwatch(redefined, red.id, 50);
    expect(swatch?.tintOf).toBe(red.id);
    if (!swatch) throw new Error('tint missing');
    const parentChanged = setSwatchOptions(tinted, red.id, {
      colorMode: 'rgb',
      values: [0, 0, 255],
    });
    const tintSwatch = parentChanged.swatches.find((s) => s.id === swatch.id);
    if (!tintSwatch) throw new Error('tint gone');
    expect(resolveSwatchColor(parentChanged, tintSwatch)).toBe('#8080ff');
    expect(
      paintBaseColor(
        { type: 'solid', color: '#000000', swatchId: swatch.id },
        parentChanged.swatches,
      ),
    ).toBe('#8080ff');
  });
  test('registration and none added once', () => {
    const once = ensureRegistrationAndNone(createDocument('x'));
    const twice = ensureRegistrationAndNone(once);
    expect(twice.swatches.filter((s) => s.registration).length).toBe(1);
    expect(twice.swatches.filter((s) => s.name === 'None').length).toBe(1);
    expect(twice.swatches.find((s) => s.registration)?.values).toEqual([100, 100, 100, 100]);
  });
});

describe('libraries and groups', () => {
  test('built-in library opens deduped; export/import round-trips; junk refused', () => {
    const doc = createDocument('x');
    const swatchLibrariesIds = SWATCH_LIBRARIES.map((entry) => entry.id);
    expect(new Set(swatchLibrariesIds).size).toBe(swatchLibrariesIds.length);
    expect([...swatchLibrariesIds].sort()).toEqual([
      'cmyk-book',
      'earth',
      'food',
      'metallics',
      'nature',
      'neons',
      'pastels',
      'skin',
      'web',
    ]);
    const opened = openSwatchLibrary(doc, 'nature');
    expect(opened.swatches.length).toBe(doc.swatches.length + 10);
    expect(openSwatchLibrary(opened, 'nature').swatches.length).toBe(opened.swatches.length);
    const json = exportSwatchLibrary(opened, 'Mine');
    const imported = importSwatchLibrary(createDocument('y'), json);
    expect(imported.swatches.length).toBeGreaterThanOrEqual(opened.swatches.length);
    expect(() => importSwatchLibrary(doc, 'not json')).toThrow();
    expect(() => importSwatchLibrary(doc, '{"format":"other"}')).toThrow();
    const pinned = setPersistentLibrary(doc, 'Nature', true);
    expect(pinned.persistentSwatchLibraries).toContain('Nature');
    expect(setPersistentLibrary(pinned, 'Nature', false).persistentSwatchLibraries).toEqual([]);
  });
  test('licensed books import-only: no licensed data bundled, user book values preserved', () => {
    const licensed = /pantone|hks|dic|toyo|trumatch|focoltone|anpa/i;
    expect(
      SWATCH_LIBRARIES.flatMap((library) => [
        library.name,
        ...library.swatches.map((swatch) => swatch.name),
      ]).filter((name) => licensed.test(name)),
    ).toEqual([]);
    const book = JSON.stringify({
      format: 'dockflow-swatch-library',
      version: 1,
      name: 'My licensed book',
      swatches: [
        {
          name: 'Spot 1',
          color: '#da291c',
          kind: 'spot',
          global: true,
          colorMode: 'lab',
          values: [48, 68, 54],
          alternate: { mode: 'cmyk', values: [0, 95, 100, 0] },
        },
        { name: 'Junk', color: '#00ff00', colorMode: 'bogus', values: ['x'], alternate: 42 },
      ],
    });
    const imported = importSwatchLibrary(createDocument('y'), book);
    const spot = imported.swatches.find((s) => s.name === 'Spot 1');
    expect(spot?.kind).toBe('spot');
    expect(spot?.colorMode).toBe('lab');
    expect(spot?.values).toEqual([48, 68, 54]);
    expect(spot?.alternate).toEqual({ mode: 'cmyk', values: [0, 95, 100, 0] });
    const junk = imported.swatches.find((s) => s.name === 'Junk');
    expect(junk?.colorMode).toBeUndefined();
    expect(junk?.values).toBeUndefined();
    expect(junk?.alternate).toBeUndefined();
  });
  test('harmony-linked group regenerates from base', () => {
    const doc = createDocument('x');
    const ids = doc.swatches.slice(0, 3).map((s) => s.id);
    const { document: grouped, group } = createColorGroup(doc, 'Brand', ids);
    const harmonised = setGroupHarmony(grouped, group.id, 'triad');
    const members = ids.map((id) => harmonised.swatches.find((s) => s.id === id));
    expect(members[0]?.color).toBe(doc.swatches[0]?.color);
    expect(members[1]?.color).not.toBe(doc.swatches[1]?.color);
    expect(harmonised.colorGroups![0]!.harmony).toBe('triad');
  });
  test('normalisation repairs junk swatches and groups', () => {
    const doc = normalizeDocument({
      name: 'junk',
      swatches: [
        { id: 'a', name: 'A', color: '#ff0000', kind: 'bogus', global: 'yes', colorMode: 'nope' },
        { id: 'a', name: 'B', color: '#00ff00', kind: 'spot', global: true, tintOf: 'missing' },
        { name: 42 },
      ],
      colorGroups: [{ name: 'G', swatchIds: ['a', 'missing'] }],
    });
    expect(doc.swatches.length).toBe(2);
    expect(doc.swatches[0]?.kind).toBe('process');
    expect(doc.swatches[0]?.colorMode).toBeUndefined();
    expect(doc.swatches[1]?.id).not.toBe('a');
    expect(doc.swatches[1]?.tintOf).toBeUndefined();
    expect(doc.colorGroups?.[0]?.swatchIds).toEqual(['a']);
  });
});

describe('colour guide', () => {
  test('variations and library limiting', () => {
    const expectedRows = { 'tints-shades': 4, 'warm-cool': 5, 'vivid-muted': 5 } as const;
    for (const kind of ['tints-shades', 'warm-cool', 'vivid-muted'] as const) {
      const rows = colourVariations('#3366cc', kind);
      expect(rows.length).toBe(expectedRows[kind]);
      expect(rows.flat().every((c) => /^#[0-9a-f]{6}$/i.test(c))).toBe(true);
      // Rows render colour-keyed: no duplicate swatch in a row (the
      // tints/shades t=1 row used to be [base, base]).
      for (const row of rows) expect(new Set(row).size).toBe(row.length);
    }
    expect(colourVariations('#f08c00', 'tints-shades').flat()).toContain('#f08c00');
    const doc = createDocument('x');
    const limited = limitToSwatches(['#fe0101', '#0101fe'], doc.swatches);
    expect(limited[0]).toBe('#e03131');
    expect(doc.swatches.some((s) => s.color === limited[1])).toBe(true);
  });
});

describe('recolor and edit colours', () => {
  test('assign with preserve tints and spot/global identity', () => {
    const doc = docWith(['#ff0000', '#ff8080']);
    const assigned = recolorAssign(doc, { '#ff0000': '#0000ff' }, { preserveTints: true });
    expect(usedColors(assigned)).toContain('#0000ff');
    expect(usedColors(assigned)).toContain('#8080ff');
    const spotDoc = convertColors(docWith(['#ff0000']), 'spot');
    const spot = spotDoc.swatches.find((s) => s.kind === 'spot');
    expect(spot?.alternate?.mode).toBe('lab');
    const preserved = recolorAssign(
      spotDoc,
      { '#ff0000': '#00ff00' },
      { preserveSpotGlobal: true },
    );
    const paint = preserved.nodes[0]!.appearance.items[0]!.paint;
    expect(paint.type === 'solid' && paint.swatchId).toBe(spot?.id);
    expect(preserved.swatches.find((s) => s.id === spot?.id)?.color).toBe('#00ff00');
  });
  test('reduce, convert, randomise deterministic', () => {
    const doc = docWith(['#ff0000', '#fe0101', '#0000ff', '#0101fe', '#00ff00']);
    const reduced = reduceColors(doc, 3);
    expect(usedColors(reduced.document).length).toBeLessThanOrEqual(3);
    expect(Object.keys(reduced.mapping).length).toBeGreaterThan(0);
    const gray = convertColors(doc, 'grayscale');
    expect(usedColors(gray).every((c) => c.slice(1, 3) === c.slice(3, 5))).toBe(true);
    const a = randomiseColors(doc, 'order', 42);
    const b = randomiseColors(doc, 'order', 42);
    expect(usedColors(a)).toEqual(usedColors(b));
    expect([...usedColors(a)].sort()).toEqual([...usedColors(doc)].sort());
  });
  test('edit colours operations', () => {
    const doc = docWith(['#000000', '#808080', '#ffffff']);
    const inverted = editColors(doc, { op: 'invert' });
    expect(usedColors(inverted)).toContain('#ffffff');
    const blended = editColors(doc, { op: 'blend-horizontal' });
    const fills = blended.nodes.map((n) => {
      const paint = n.appearance.items[0]!.paint;
      return paint.type === 'solid' ? paint.color : null;
    });
    expect(fills).toEqual(['#000000', '#808080', '#ffffff']);
    const overprint = editColors(doc, { op: 'overprint-black', threshold: 95 });
    expect(overprint.nodes[0]!.appearance.items[0]!.overprint).toBe(true);
    expect(overprint.nodes[2]!.appearance.items[0]!.overprint).toBeUndefined();
    const balanced = editColors(docWith(['#808080']), {
      op: 'adjust-balance',
      red: 16,
      green: 0,
      blue: -16,
    });
    expect(usedColors(balanced)).toContain('#908070');
  });
});
