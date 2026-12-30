import {
  describe,
  expect,
  test,
} from 'bun:test';
import {
  applyBlendOptions,
  MAX_BLEND_STEPS,
  previewBlendOptions,
  resolveBlendOptions,
  validateBlendSpec,
} from '../../../plugins/vector/functions/illustrator/blend-options';
import {
  blendStepCount,
  defaultBlend,
  makeBlend,
} from '../../../plugins/vector/functions/illustrator/containers';
import { evaluateDocument } from '../../../plugins/vector/functions/illustrator/evaluate';
import {
  createDocument,
  fillItem,
  solidPaint,
  type VectorDocument,
  type VectorNode,
} from '../../../plugins/vector/functions/illustrator/model';
const rect = (id: string, x: number, color = '#000000'): VectorNode => ({
  kind: 'shape',
  id,
  name: id,
  shape: 'rect',
  x,
  y: 0,
  width: 100,
  height: 80,
  appearance: { items: [fillItem(solidPaint(color))], opacity: 1 },
  visible: true,
  locked: false,
});

const blendedDoc = (): { doc: VectorDocument; groupId: string } => {
  const doc = createDocument();
  doc.nodes = [rect('a', 0, '#000000'), rect('b', 300, '#ffffff')];
  const blended = makeBlend(doc, ['a', 'b'], { ...defaultBlend(), steps: 3 });
  const group = blended.nodes[0];
  if (!group) throw new Error('blend group missing');
  return { doc: blended, groupId: group.id };
};

describe('blend options fields', () => {
  test('dialog labels and unit expressions resolve against the current spec', () => {
    const resolved = resolveBlendOptions(defaultBlend(), {
      spacing: 'Specified Distance',
      distance: '10mm+5pt',
      orientation: 'Align to Path',
    });
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;
    expect(resolved.spec.spacing).toBe('specified-distance');
    expect(resolved.spec.distance).toBeCloseTo((10 * 72) / 25.4 + 5);
    expect(resolved.spec.orientation).toBe('path');
    expect(resolved.spec.steps).toBe(defaultBlend().steps);
    expect(resolved.warnings.join(' ')).toContain('no spine');
  });

  test('every invalid field is named, nothing silently clamps', () => {
    const resolved = resolveBlendOptions(defaultBlend(), {
      spacing: 'evenly',
      steps: '2.5',
      distance: '-4mm',
      orientation: 'diagonal',
    });
    expect(resolved.ok).toBe(false);
    if (resolved.ok) return;
    expect(resolved.errors.map((e) => e.field).sort()).toEqual([
      'distance',
      'orientation',
      'spacing',
      'steps',
    ]);
    expect(resolveBlendOptions(defaultBlend(), { steps: MAX_BLEND_STEPS + 1 }).ok).toBe(false);
    expect(resolveBlendOptions(defaultBlend(), { steps: '' }).ok).toBe(false);
    expect(resolveBlendOptions(defaultBlend(), { distance: 'junk' }).ok).toBe(false);
  });

  test('a junk persisted value can be repaired by supplying that field', () => {
    const junk = { ...defaultBlend(), steps: Number.NaN, distance: -1 };
    expect(
      validateBlendSpec(junk)
        .map((e) => e.field)
        .sort(),
    ).toEqual(['distance', 'steps']);
    const repaired = resolveBlendOptions(junk, { steps: 4, distance: 24 });
    expect(repaired.ok).toBe(true);
  });

  test('fields the spacing mode ignores are warned about, not dropped', () => {
    const resolved = resolveBlendOptions(defaultBlend(), {
      spacing: 'smooth-color',
      steps: 9,
    });
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;
    expect(resolved.spec.steps).toBe(9);
    expect(resolved.warnings.join(' ')).toContain('smooth-color');
  });
});

describe('blend options preview and apply', () => {
  test('preview reports intermediates and actual spacing without mutating', () => {
    const { doc, groupId } = blendedDoc();
    const previewed = previewBlendOptions(doc, groupId, { steps: 5 });
    expect(previewed.ok).toBe(true);
    if (!previewed.ok) return;
    expect(previewed.document).toBe(doc);
    expect(previewed.preview.stepCount).toBe(5);
    expect(previewed.preview.objectCount).toBe(7);
    expect(previewed.preview.centreDistance).toBeCloseTo(300);
    expect(previewed.preview.actualSpacing).toBeCloseTo(50);
    expect(previewed.preview.intermediateTs).toEqual([1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6]);
  });

  test('specified-distance preview derives the step count', () => {
    const { doc, groupId } = blendedDoc();
    const previewed = previewBlendOptions(doc, groupId, {
      spacing: 'specified-distance',
      distance: 100,
    });
    expect(previewed.ok).toBe(true);
    if (!previewed.ok) return;
    expect(previewed.preview.stepCount).toBe(2);
    expect(previewed.preview.actualSpacing).toBeCloseTo(100);
  });

  test('apply writes the spec, preserves spine state, evaluation follows', () => {
    const { doc, groupId } = blendedDoc();
    const withSpine: VectorDocument = {
      ...doc,
      nodes: doc.nodes.map((n) =>
        n.kind === 'group' && n.blend
          ? {
              ...n,
              blend: {
                ...n.blend,
                reverseSpine: true,
                spine: [
                  {
                    closed: false,
                    anchors: [{ point: { x: 50, y: 40 } }, { point: { x: 350, y: 40 } }],
                  },
                ],
              },
            }
          : n,
      ),
    };
    const applied = applyBlendOptions(withSpine, groupId, {
      steps: 1,
      orientation: 'path',
    });
    expect(applied.ok).toBe(true);
    if (!applied.ok) return;
    expect(applied.spec.steps).toBe(1);
    expect(applied.spec.reverseSpine).toBe(true);
    expect(applied.spec.spine).toHaveLength(1);
    expect(applied.preview.orientationEffective).toBe(true);
    expect(evaluateDocument(applied.document)).toHaveLength(3);
  });

  test('missing, non-blend and locked targets refuse by name', () => {
    const { doc, groupId } = blendedDoc();
    expect(previewBlendOptions(doc, 'nope', { steps: 1 })).toMatchObject({ ok: false });
    const plain = createDocument();
    plain.nodes = [rect('a', 0)];
    const nonBlend = previewBlendOptions(plain, 'a', { steps: 1 });
    expect(nonBlend.ok).toBe(false);
    if (!nonBlend.ok) expect(nonBlend.refusal).toContain('not a blend');
    const locked: VectorDocument = {
      ...doc,
      nodes: doc.nodes.map((n) => (n.id === groupId ? { ...n, locked: true } : n)),
    };
    expect(previewBlendOptions(locked, groupId, { steps: 1 }).ok).toBe(true);
    const refused = applyBlendOptions(locked, groupId, { steps: 1 });
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.refusal).toContain('locked');
  });

  test('persisted step counts are capped in evaluation', () => {
    const { doc } = blendedDoc();
    const [first, second] = doc.nodes[0]?.kind === 'group' ? doc.nodes[0].children : [];
    if (!first || !second) throw new Error('sources missing');
    expect(blendStepCount({ ...defaultBlend(), steps: 1_000_000 }, first, second, doc)).toBe(
      MAX_BLEND_STEPS,
    );
    expect(
      blendStepCount(
        { ...defaultBlend(), spacing: 'specified-distance', distance: 0.001 },
        first,
        rect('far', 5000),
        doc,
      ),
    ).toBe(MAX_BLEND_STEPS);
    expect(blendStepCount({ ...defaultBlend(), steps: Number.NaN }, first, second, doc)).toBe(0);
  });
});
