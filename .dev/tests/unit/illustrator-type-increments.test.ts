import { describe, expect, test } from 'bun:test';
import { defaultCharacterAttrs } from '@dockflow/plugin-vector/functions/illustrator/default-character-attrs';
import { defaultVectorPreferences } from '@dockflow/plugin-vector/functions/illustrator/default-vector-preferences';
import { applyTypeIncrement } from '../../../plugins/vector/functions/illustrator/apply-type-increment';
import { stepTypeValue } from '../../../plugins/vector/functions/illustrator/step-type-value';
import type { VectorPreferences } from '../../../plugins/vector/functions/illustrator/workspace';

function prefsWith(type: Partial<VectorPreferences['type']>): VectorPreferences {
  const prefs = defaultVectorPreferences();
  return { ...prefs, type: { ...prefs.type, ...type } };
}

describe('illustrator type keyboard increments (§10)', () => {
  test('each field steps by its own preference increment', () => {
    const prefs = prefsWith({
      sizeIncrement: 1,
      leadingIncrement: 2,
      baselineShiftIncrement: 0.5,
      trackingIncrement: 20,
    });
    expect(stepTypeValue(prefs, 'fontSize', 12, 1)).toMatchObject({
      ok: true,
      value: 13,
      delta: 1,
      increment: 1,
    });
    expect(stepTypeValue(prefs, 'leading', 14.4, -1).value).toBe(12.4);
    expect(stepTypeValue(prefs, 'baselineShift', 0, 1).value).toBe(0.5);
    expect(stepTypeValue(prefs, 'tracking', 0, -1).value).toBe(-20);
  });

  test('custom increments and coalesced steps; fractional dust rounded', () => {
    const prefs = prefsWith({ sizeIncrement: 0.1 });
    const stepped = stepTypeValue(prefs, 'fontSize', 12, 1, { steps: 3 });
    expect(stepped.value).toBe(12.3);
    expect(stepped.delta).toBe(0.3);
    // Round-trip invariant: up then down returns the start value.
    const back = stepTypeValue(prefs, 'fontSize', stepped.value, -1, { steps: 3 });
    expect(back.value).toBe(12);
  });

  test('auto leading materialises from 1.2x font size, or refuses by name', () => {
    const prefs = defaultVectorPreferences();
    const stepped = stepTypeValue(prefs, 'leading', 0, 1, { fontSize: 10 });
    expect(stepped).toMatchObject({ ok: true, value: 14, materialisedAutoLeading: true });
    expect(stepTypeValue(prefs, 'leading', 0, 1)).toMatchObject({
      ok: false,
      value: 0,
      delta: 0,
      refusal: 'auto-leading-needs-font-size',
    });
    expect(stepTypeValue(prefs, 'leading', 0, -1, { fontSize: 0 }).refusal).toBe(
      'auto-leading-needs-font-size',
    );
  });

  test('font size and leading refuse to cross zero; shift/tracking may go negative', () => {
    const prefs = defaultVectorPreferences();
    expect(stepTypeValue(prefs, 'fontSize', 0.5, -1)).toMatchObject({
      ok: false,
      value: 0.5,
      refusal: 'below-minimum',
    });
    expect(stepTypeValue(prefs, 'leading', 2, -1).refusal).toBe('below-minimum');
    expect(stepTypeValue(prefs, 'baselineShift', 0, -1).value).toBe(-2);
  });

  test('junk inputs refuse by name and leave the value unchanged', () => {
    const prefs = defaultVectorPreferences();
    expect(stepTypeValue(prefs, 'fontSize', Number.NaN, 1).refusal).toBe('non-finite-value');
    expect(stepTypeValue(prefs, 'fontSize', 12, 0 as 1).refusal).toBe('invalid-direction');
    expect(stepTypeValue(prefs, 'fontSize', 12, 1, { steps: 0 }).refusal).toBe('invalid-steps');
    expect(stepTypeValue(prefs, 'fontSize', 12, 1, { steps: 1.5 }).refusal).toBe('invalid-steps');
    const broken = prefsWith({ sizeIncrement: 0 });
    expect(stepTypeValue(broken, 'fontSize', 12, 1)).toMatchObject({
      ok: false,
      value: 12,
      refusal: 'invalid-increment',
    });
  });

  test('applyTypeIncrement copies attrs, preserves other fields, refusal keeps reference', () => {
    const prefs = defaultVectorPreferences();
    const attrs = defaultCharacterAttrs(10);
    const { attrs: next, result } = applyTypeIncrement(prefs, attrs, 'leading', 1);
    expect(result.ok).toBe(true);
    expect(next).not.toBe(attrs);
    expect(next.leading).toBe(result.value);
    expect(next.fontSize).toBe(attrs.fontSize);
    expect(attrs.leading).toBe(0);

    const refused = applyTypeIncrement(prefs, { ...attrs, fontSize: 0.5 }, 'fontSize', -1);
    expect(refused.result.refusal).toBe('below-minimum');
    expect(refused.attrs.fontSize).toBe(0.5);
  });
});
