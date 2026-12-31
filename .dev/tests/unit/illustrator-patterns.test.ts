import { describe, expect, test } from 'bun:test';
import { applyPatternToSelection } from '@dockflow/plugin-vector/functions/illustrator/apply-pattern-to-selection';
import { builtinPatternLibraries } from '@dockflow/plugin-vector/functions/illustrator/builtin-pattern-libraries';
import { defaultPatternPaint } from '@dockflow/plugin-vector/functions/illustrator/default-pattern-paint';
import { expandPattern } from '@dockflow/plugin-vector/functions/illustrator/expand-pattern';
import { exportPatternLibrary } from '@dockflow/plugin-vector/functions/illustrator/export-pattern-library';
import { importPatternLibrary } from '@dockflow/plugin-vector/functions/illustrator/import-pattern-library';
import {
  createDocument,
  normalizePaint,
  type VectorNode,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { paintColorAt } from '@dockflow/plugin-vector/functions/illustrator/paint-color-at';
import { patternFromSelection } from '@dockflow/plugin-vector/functions/illustrator/pattern-from-selection';
import { patternLocalPoint } from '@dockflow/plugin-vector/functions/illustrator/pattern-local-point';
import { patternPitch } from '@dockflow/plugin-vector/functions/illustrator/pattern-pitch';
import { patternPlacements } from '@dockflow/plugin-vector/functions/illustrator/pattern-placements';
import { exportSvg, importSvg } from '@dockflow/plugin-vector/functions/illustrator/svg';
import { transformPatternOnly } from '@dockflow/plugin-vector/functions/illustrator/transform-pattern-only';
import { updatePatternSwatch } from '@dockflow/plugin-vector/functions/illustrator/update-pattern-swatch';

function rect(id: string, x = 0, y = 0): VectorNode {
  return {
    kind: 'shape',
    shape: 'rect',
    id,
    name: id,
    x,
    y,
    width: 100,
    height: 80,
    appearance: {
      items: [
        {
          id: `${id}-fill`,
          kind: 'fill',
          paint: { type: 'solid', color: '#ff0000' },
          opacity: 1,
          blendMode: 'normal',
          visible: true,
        },
      ],
      opacity: 1,
    },
    visible: true,
    locked: false,
  } as VectorNode;
}

describe('patterns §8', () => {
  test('tile types pitch/offset', () => {
    expect(patternPitch(defaultPatternPaint({ tileWidth: 40, tileHeight: 20 })).pitchX).toBe(40);
    expect(
      patternPitch(defaultPatternPaint({ tileType: 'brick-row', tileWidth: 40 })).altOffsetX,
    ).toBe(20);
    expect(
      patternPitch(defaultPatternPaint({ tileType: 'brick-column', tileHeight: 20 })).altOffsetY,
    ).toBe(10);
    expect(
      patternPitch(defaultPatternPaint({ tileType: 'hex-column', tileWidth: 40 })).pitchX,
    ).toBe(30);
    expect(patternPitch(defaultPatternPaint({ tileType: 'hex-row', tileHeight: 40 })).pitchY).toBe(
      30,
    );
  });
  test('placements cover bounds, overlap reverses', () => {
    const paint = defaultPatternPaint({ tileWidth: 50, tileHeight: 50 });
    const places = patternPlacements(paint, { x: 0, y: 0, width: 100, height: 100 });
    expect(places.length).toBe(25);
    const back = patternPlacements(
      { ...paint, overlapFront: false },
      { x: 0, y: 0, width: 100, height: 100 },
    );
    expect(back[0]).toEqual(places[places.length - 1]);
  });
  test('sampling honours brick offset + transform-only', () => {
    const paint = defaultPatternPaint({
      motif: 'stripes',
      tileType: 'brick-row',
      tileWidth: 40,
      tileHeight: 40,
      foreground: '#000000',
      background: '#ffffff',
    });
    const bounds = { x: 0, y: 0, width: 100, height: 100 };
    // row 0: x=5 foreground; row 1 shifted half tile: x=5 background
    expect(paintColorAt(paint, { x: 5, y: 5 }, bounds, []).r).toBe(0);
    expect(paintColorAt(paint, { x: 5, y: 45 }, bounds, []).r).toBe(1);
    const moved = transformPatternOnly(paint, { dx: 40, rotation: 90, scaleX: 2 });
    expect(moved.offsetX).toBe(40);
    expect(moved.rotation).toBe(90);
    expect(moved.scaleX).toBe(2);
    expect(patternLocalPoint(paint, { x: 45, y: 5 }).u).toBeCloseTo(0.125);
  });
  test('maker from selection + tile bounds + propagation + apply', () => {
    const doc = {
      ...createDocument(),
      nodes: [
        rect('a', 10, 10),
        { ...rect('tile', 0, 0), name: 'Pattern Tile', width: 60, height: 60 } as VectorNode,
      ],
    };
    const made = patternFromSelection(doc, ['a', 'tile'], 'Mine');
    expect(made.paint.tileWidth).toBe(60);
    expect(made.paint.artwork?.length).toBe(1);
    expect(
      made.document.swatches.some((s) => s.id === made.swatch.id && s.kind === 'pattern'),
    ).toBe(true);
    const applied = applyPatternToSelection(made.document, ['a'], made.paint);
    expect(applied.nodes[0]!.appearance.items[0]!.paint.type).toBe('pattern');
    const updated = updatePatternSwatch(applied, made.swatch.id, {
      ...made.paint,
      motif: 'checker',
    });
    const paint = updated.nodes[0]!.appearance.items[0]!.paint;
    expect(paint.type === 'pattern' && paint.motif).toBe('checker');
    expect(() => patternFromSelection(doc, [])).toThrow();
  });
  test('expand to objects + libraries round-trip + junk normalize', () => {
    const doc = { ...createDocument(), nodes: [rect('a')] };
    const applied = applyPatternToSelection(
      doc,
      ['a'],
      defaultPatternPaint({ tileWidth: 50, tileHeight: 40 }),
    );
    const expanded = expandPattern(applied, 'a');
    const group = expanded.nodes.find((n) => n.kind === 'group');
    expect(group && group.kind === 'group' && group.children.length).toBe(60);
    expect(builtinPatternLibraries().length).toBeGreaterThanOrEqual(2);
    const made = patternFromSelection(doc, ['a'], 'Lib Pattern');
    const text = exportPatternLibrary(made.document);
    const imported = importPatternLibrary(doc, text);
    expect(imported.added).toBe(1);
    expect(() => importPatternLibrary(doc, '{"format":"nope"}')).toThrow();
    const junk = normalizePaint({ type: 'pattern', motif: 'nope', tileType: 'nope', scale: -5 });
    expect(junk.type === 'pattern' && junk.motif).toBe('dots');
    expect(junk.type === 'pattern' && junk.scale).toBe(2);
  });
  test('svg pattern round-trip keeps tile type', () => {
    const doc = { ...createDocument(), nodes: [rect('a')] };
    const applied = applyPatternToSelection(
      doc,
      ['a'],
      defaultPatternPaint({ tileType: 'hex-row', tileWidth: 36, tileHeight: 36 }),
    );
    const svg = exportSvg(applied);
    expect(svg).toContain('<pattern');
    const back = importSvg(svg);
    const paints = back.nodes.flatMap((n) => n.appearance.items.map((i) => i.paint));
    expect(paints.some((p) => p.type === 'pattern' && p.tileType === 'hex-row')).toBe(true);
  });
});
