import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { WIZARD_STEPS } from '../../../packages/client/src/lib/document/mailings';
import { flowProgress } from '../../../packages/client/src/lib/multi-step-flow/flow-progress';
import { commitNumericInput } from '../../../packages/client/src/lib/numeric-input/commit-numeric-input';
import { formatNumericInput } from '../../../packages/client/src/lib/numeric-input/format-numeric-input';

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) return tsxFiles(full);
    return full.endsWith('.tsx') ? [full] : [];
  });
}

describe('UX §18 forms craft close-out', () => {
  test('every numeric field renders the shared control: zero raw number inputs in src', () => {
    const root = path.resolve(import.meta.dir, '../../../packages/client/src');
    const raw = tsxFiles(root).filter((file) =>
      readFileSync(file, 'utf8').includes('type="number"'),
    );
    expect(raw).toEqual([]);
  });

  test('unit-aware numeric commit converts typed units and formats on commit', () => {
    expect(commitNumericInput('2s', { unit: 'ms' })).toBe(2000);
    expect(commitNumericInput('1,5', { step: 0.5 })).toBe(1.5);
    expect(formatNumericInput(2000, { locale: 'en', step: 1 })).toContain('2');
  });

  test('mail-merge wizard steps report progress with Back from step two', () => {
    const steps = WIZARD_STEPS.map((id) => ({ id, label: id }));
    const progress = flowProgress(steps, 'recipients');
    expect(progress.current).toBe(3);
    expect(progress.total).toBe(6);
    expect(progress.canGoBack).toBe(true);
    expect(progress.states.map((step) => step.state)).toEqual([
      'done',
      'done',
      'current',
      'upcoming',
      'upcoming',
      'upcoming',
    ]);
    expect(flowProgress(steps, 'finish').isLast).toBe(true);
  });
});
