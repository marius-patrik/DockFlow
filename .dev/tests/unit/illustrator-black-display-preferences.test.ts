import { describe, expect, test } from 'bun:test';
import { defaultVectorPreferences } from '@dockflow/plugin-vector/functions/illustrator/default-vector-preferences';
import { buildVertexBatches } from '../../../plugins/vector/components/illustrator/webgpu-renderer/part-01';
import {
  createDocument,
  fillItem,
  solidPaint,
  strokeItem,
} from '../../../plugins/vector/functions/illustrator/model';
import {
  ACCURATE_BLACK_DISPLAY,
  displayColorForVectorBlack,
  displayRgbaForVectorBlack,
  resolveVectorBlackDisplay,
} from '../../../plugins/vector/functions/illustrator/resolve-vector-black-display';

const prefs = (
  appearanceOfBlack: Partial<ReturnType<typeof defaultVectorPreferences>['appearanceOfBlack']>,
) => {
  const base = defaultVectorPreferences();
  return { ...base, appearanceOfBlack: { ...base.appearanceOfBlack, ...appearanceOfBlack } };
};

function docWithFill(color: string) {
  const doc = createDocument('Black display');
  doc.nodes = [
    {
      kind: 'shape',
      id: 'box',
      name: 'Box',
      shape: 'rect',
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      appearance: {
        items: [fillItem(solidPaint(color)), strokeItem(solidPaint(color), 2)],
        opacity: 1,
      },
      visible: true,
      locked: false,
    },
  ];
  return doc;
}

const vertexColors = (color: string, mode: 'accurate' | 'rich') =>
  buildVertexBatches(docWithFill(color), null, mode).flatMap((batch) =>
    batch.vertices.map((v) => [v.r, v.g, v.b, v.a] as const),
  );

describe('Appearance of Black display preference', () => {
  test('stock default is rich black on screen', () => {
    expect(defaultVectorPreferences().appearanceOfBlack.display).toBe('rich');
    expect(resolveVectorBlackDisplay(prefs({}))).toBe('rich');
    expect(resolveVectorBlackDisplay(prefs({ display: 'accurate' }))).toBe('accurate');
    // Export preference never leaks into display resolution.
    expect(resolveVectorBlackDisplay(prefs({ export: 'rich' }))).toBe('rich');
    expect(resolveVectorBlackDisplay(prefs({ display: 'accurate', export: 'rich' }))).toBe(
      'accurate',
    );
  });

  test('rich display leaves every colour untouched', () => {
    for (const color of ['#000000', '#000', '#010101', '#e03131', 'not-a-colour']) {
      expect(displayColorForVectorBlack(color, 'rich')).toBe(color);
    }
    expect(displayRgbaForVectorBlack({ r: 0, g: 0, b: 0, a: 0.5 }, 'rich')).toEqual({
      r: 0,
      g: 0,
      b: 0,
      a: 0.5,
    });
  });

  test('accurate display shows only pure black as 100K grey', () => {
    expect(displayColorForVectorBlack('#000000', 'accurate')).toBe(ACCURATE_BLACK_DISPLAY);
    expect(displayColorForVectorBlack(' #000 ', 'accurate')).toBe(ACCURATE_BLACK_DISPLAY);
    expect(displayColorForVectorBlack('#010101', 'accurate')).toBe('#010101');
    expect(displayColorForVectorBlack('#231f20', 'accurate')).toBe('#231f20');
    expect(displayColorForVectorBlack('#e03131', 'accurate')).toBe('#e03131');
  });

  test('accurate RGBA mapping preserves alpha and skips transparent/near-black', () => {
    const mapped = displayRgbaForVectorBlack({ r: 0, g: 0, b: 0, a: 0.5 }, 'accurate');
    expect(mapped.a).toBe(0.5);
    expect(mapped.r).toBeCloseTo(0x23 / 255);
    expect(mapped.g).toBeCloseTo(0x1f / 255);
    expect(mapped.b).toBeCloseTo(0x20 / 255);
    expect(displayRgbaForVectorBlack({ r: 0, g: 0, b: 0, a: 0 }, 'accurate')).toEqual({
      r: 0,
      g: 0,
      b: 0,
      a: 0,
    });
    expect(displayRgbaForVectorBlack({ r: 0.01, g: 0, b: 0, a: 1 }, 'accurate')).toEqual({
      r: 0.01,
      g: 0,
      b: 0,
      a: 1,
    });
  });

  test('vertex batches: stock rich renders pure black, accurate renders 100K grey', () => {
    const rich = vertexColors('#000000', 'rich');
    expect(rich.length).toBeGreaterThan(0);
    // Artboard background vertices are white; artwork vertices are black.
    expect(rich.some(([r, g, b]) => r === 0 && g === 0 && b === 0)).toBe(true);

    const accurate = vertexColors('#000000', 'accurate');
    expect(accurate.some(([r, g, b]) => r === 0 && g === 0 && b === 0)).toBe(false);
    expect(
      accurate.some(
        ([r, g, b]) =>
          Math.abs(r - 0x23 / 255) < 1e-9 &&
          Math.abs(g - 0x1f / 255) < 1e-9 &&
          Math.abs(b - 0x20 / 255) < 1e-9,
      ),
    ).toBe(true);
  });

  test('vertex batches: near-black artwork is identical under both modes', () => {
    expect(vertexColors('#010101', 'accurate')).toEqual(vertexColors('#010101', 'rich'));
  });
});
