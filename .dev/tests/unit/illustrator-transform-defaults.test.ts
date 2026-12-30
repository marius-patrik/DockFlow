import { describe, expect, test } from 'bun:test';
import { applyDialogTransform } from '@dockflow/plugin-vector/functions/illustrator/apply-dialog-transform';
import { defaultVectorPreferences } from '@dockflow/plugin-vector/functions/illustrator/default-vector-preferences';
import {
  createDocument,
  type VectorNode,
} from '../../../plugins/vector/functions/illustrator/model';
import { resolveVectorTransformDefaults } from '../../../plugins/vector/functions/illustrator/resolve-vector-transform-defaults';
import type { VectorPreferences } from '../../../plugins/vector/functions/illustrator/workspace';

const prefsWith = (general: Partial<VectorPreferences['general']>): VectorPreferences => {
  const prefs = defaultVectorPreferences();
  return { ...prefs, general: { ...prefs.general, ...general } };
};

const strokedRect = (): VectorNode =>
  ({
    kind: 'shape',
    id: 'a',
    name: 'a',
    shape: 'rect',
    x: 0,
    y: 0,
    width: 100,
    height: 50,
    appearance: {
      opacity: 1,
      items: [
        {
          id: 'a-stroke',
          kind: 'stroke',
          visible: true,
          stroke: { weight: 4, dash: [6, 3] },
        },
      ],
    },
    visible: true,
    locked: false,
  }) as VectorNode;

const strokeWeight = (node: VectorNode): number =>
  node.appearance.items[0]?.stroke?.weight ?? Number.NaN;

describe('General transform defaults', () => {
  test('catalogue defaults seed scale strokes + pattern tiles, geometric bounds', () => {
    expect(resolveVectorTransformDefaults(defaultVectorPreferences())).toEqual({
      scaleStrokes: true,
      transformPatternTiles: true,
      alignBounds: 'geometric',
    });
  });

  test('each field maps independently; preview bounds selects preview align', () => {
    expect(
      resolveVectorTransformDefaults(
        prefsWith({ scaleStrokes: false, transformPatternTiles: false, usePreviewBounds: true }),
      ),
    ).toEqual({ scaleStrokes: false, transformPatternTiles: false, alignBounds: 'preview' });
    expect(
      resolveVectorTransformDefaults(
        prefsWith({ scaleStrokes: true, transformPatternTiles: false, usePreviewBounds: false }),
      ),
    ).toEqual({ scaleStrokes: true, transformPatternTiles: false, alignBounds: 'geometric' });
  });

  test('corrupt non-boolean values fall back to off/geometric', () => {
    const corrupt = prefsWith({
      scaleStrokes: 'yes',
      transformPatternTiles: 1,
      usePreviewBounds: 'preview',
    } as unknown as Partial<VectorPreferences['general']>);
    expect(resolveVectorTransformDefaults(corrupt)).toEqual({
      scaleStrokes: false,
      transformPatternTiles: false,
      alignBounds: 'geometric',
    });
  });

  test('seeded scaleStrokes actually scales stroke weight on dialog scale', () => {
    const doc = { ...createDocument('t'), nodes: [strokedRect()] };
    const on = resolveVectorTransformDefaults(prefsWith({ scaleStrokes: true }));
    const scaled = applyDialogTransform(
      doc,
      ['a'],
      { kind: 'scale', scaleX: 200, scaleY: 200 },
      { scaleStrokes: on.scaleStrokes, transformFills: on.transformPatternTiles },
    );
    expect(strokeWeight(scaled.document.nodes[0] as VectorNode)).toBeCloseTo(8);

    const off = resolveVectorTransformDefaults(prefsWith({ scaleStrokes: false }));
    const unscaled = applyDialogTransform(
      doc,
      ['a'],
      { kind: 'scale', scaleX: 200, scaleY: 200 },
      { scaleStrokes: off.scaleStrokes, transformFills: off.transformPatternTiles },
    );
    expect(strokeWeight(unscaled.document.nodes[0] as VectorNode)).toBeCloseTo(4);
  });
});
