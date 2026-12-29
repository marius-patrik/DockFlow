import { describe, expect, test } from 'bun:test';
import { resolveJobProgress } from '../../../packages/client/src/lib/progress/resolve-job-progress';

describe('resolveJobProgress (progress honesty, UX §10)', () => {
  test('queued and unreported jobs show a stage, never a fabricated 0%', () => {
    expect(resolveJobProgress({ status: 'queued', progress: 0 })).toEqual({
      kind: 'indeterminate',
      stage: 'queued',
    });
    expect(resolveJobProgress({ status: 'running', progress: 0, stage: 'Rendering' })).toEqual({
      kind: 'indeterminate',
      stage: 'Rendering',
    });
    expect(resolveJobProgress({ status: 'error', progress: 0.4 }).kind).toBe('indeterminate');
  });

  test('a running job with a measured fraction shows that exact percent', () => {
    expect(resolveJobProgress({ status: 'running', progress: 0.375 })).toEqual({
      kind: 'determinate',
      fraction: 0.375,
      percent: 38,
      etaMs: null,
    });
    expect(resolveJobProgress({ status: 'paused', progress: 0.5 }).kind).toBe('determinate');
  });

  test('done is a measured 100', () => {
    expect(resolveJobProgress({ status: 'done', progress: 0 })).toEqual({
      kind: 'determinate',
      fraction: 1,
      percent: 100,
      etaMs: null,
    });
  });
});
