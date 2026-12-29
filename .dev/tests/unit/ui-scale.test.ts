import { describe, expect, test } from 'bun:test';
import { ALL_FIELDS } from '../../../packages/client/src/lib/settings-schema';
import {
  resolveUiScale,
  UI_SCALE_MAX,
  UI_SCALE_MIN,
  UI_SCALE_STEPS,
} from '../../../packages/client/src/lib/ui-scale/resolve-ui-scale';
import { stepUiScale } from '../../../packages/client/src/lib/ui-scale/step-ui-scale';

describe('ui scale', () => {
  test('resolve clamps to 50-200 and defaults junk to 100', () => {
    expect(resolveUiScale(110)).toBe(110);
    expect(resolveUiScale(50)).toBe(50);
    expect(resolveUiScale(49)).toBe(50);
    expect(resolveUiScale(200)).toBe(200);
    expect(resolveUiScale(999)).toBe(200);
    expect(resolveUiScale(112.6)).toBe(113);
    expect(resolveUiScale('110')).toBe(100);
    expect(resolveUiScale(undefined)).toBe(100);
    expect(resolveUiScale(Number.NaN)).toBe(100);
  });
  test('step walks the zoom ladder and sticks at the ends', () => {
    expect(stepUiScale(100, 1)).toBe(110);
    expect(stepUiScale(110, 1)).toBe(125);
    expect(stepUiScale(150, 1)).toBe(175);
    expect(stepUiScale(175, 1)).toBe(200);
    expect(stepUiScale(200, 1)).toBe(200);
    expect(stepUiScale(100, -1)).toBe(90);
    expect(stepUiScale(80, -1)).toBe(75);
    expect(stepUiScale(67, -1)).toBe(50);
    expect(stepUiScale(50, -1)).toBe(50);
    expect(stepUiScale(113, 1)).toBe(125);
    expect(stepUiScale(113, -1)).toBe(110);
    expect(stepUiScale(undefined, 1)).toBe(110);
    // The whole ladder is reachable by stepping from either end.
    let scale: number = UI_SCALE_MIN;
    const up: number[] = [scale];
    while (scale < UI_SCALE_MAX) {
      scale = stepUiScale(scale, 1);
      up.push(scale);
    }
    expect(up).toEqual([...UI_SCALE_STEPS]);
  });
  test('settings slider bounds agree with the resolver clamp', () => {
    const field = ALL_FIELDS.find((candidate) => candidate.key === 'appearance.uiScale');
    expect(field?.min).toBe(UI_SCALE_MIN);
    expect(field?.max).toBe(UI_SCALE_MAX);
    expect(field?.default).toBe(100);
  });
});
