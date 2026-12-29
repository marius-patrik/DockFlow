import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { headingScaleStep } from '../../../packages/client/src/lib/typography/heading-scale-step';

const root = path.join(import.meta.dir, '../../..');
const read = (rel: string) => readFileSync(path.join(root, rel), 'utf8');

describe('heading scale (UX §5, TODO row 41)', () => {
  test('sizes descend monotonically and tracking tightens with size', () => {
    const steps = [1, 2, 3, 4, 5, 6].map(headingScaleStep);
    for (let i = 1; i < steps.length; i++) {
      expect(steps[i]?.sizeRem).toBeLessThanOrEqual(steps[i - 1]?.sizeRem ?? 0);
      expect(steps[i]?.lineHeight).toBeGreaterThanOrEqual(steps[i - 1]?.lineHeight ?? 0);
    }
    expect(steps[0]?.trackingEm).toBeLessThan(steps[2]?.trackingEm ?? 0);
    expect(steps[2]?.trackingEm).toBeLessThan(steps[3]?.trackingEm ?? 0);
    // Small caps live only at the last step of the scale.
    expect(steps.filter((s) => s.smallCaps).map((s) => s.level)).toEqual([6]);
    expect(steps.every((s) => s.weight === 600)).toBe(true);
  });

  test('junk levels clamp into the scale', () => {
    expect(headingScaleStep(0).level).toBe(1);
    expect(headingScaleStep(99).level).toBe(6);
    expect(headingScaleStep(Number.NaN).level).toBe(3);
    expect(headingScaleStep(2.4).level).toBe(2);
  });

  test('CSS vars mirror the lib scale and surfaces consume it', () => {
    const css = read('packages/client/src/ux-foundations.css');
    for (const level of [1, 2, 3, 4, 5, 6]) {
      expect(css).toContain(`--heading-${level}-size: ${headingScaleStep(level).sizeRem}rem`);
      expect(css).toContain(`[data-heading="${level}"]`);
    }
    // Chat markdown and Settings legends ride the one scale;
    // Settings descriptions take the capped prose measure.
    expect(read('packages/client/src/components/agent/markdown.tsx')).toContain(
      'data-heading={level}',
    );
    const settings = read('packages/client/src/components/settings/SettingsForm.tsx');
    expect(settings).toContain('data-heading="3"');
    expect(settings).toContain('data-prose');
    // Document h6 takes small caps from the scale step.
    expect(read('packages/client/src/components/document/document.css')).toContain(
      'font-variant-caps: small-caps',
    );
  });
});
