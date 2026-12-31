import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseYaml } from '@/lib/parse-yaml';
import {
  evaluateVerifyAggregator,
  VERIFY_AGGREGATOR_HEAVY_JOBS,
} from '../../scripts/verify-aggregator/evaluate-verify-aggregator';

const ALL_JOBS = ['changes', 'docs', ...VERIFY_AGGREGATOR_HEAVY_JOBS];

function needsWith(overrides: Record<string, string> = {}) {
  return Object.fromEntries(ALL_JOBS.map((job) => [job, { result: overrides[job] ?? 'success' }]));
}

describe('evaluateVerifyAggregator', () => {
  test('full run passes when every shard, named job and container smoke succeeds', () => {
    expect(evaluateVerifyAggregator({ needs: needsWith() })).toEqual({ ok: true, failures: [] });
  });

  test('container smoke failure fails Verify and names the job', () => {
    const verdict = evaluateVerifyAggregator({
      needs: needsWith({ 'smoke-container': 'failure' }),
    });
    expect(verdict.ok).toBe(false);
    expect(verdict.failures).toEqual(['smoke-container: failure (expected success)']);
  });

  test('container smoke skipped or cancelled on a full run fails Verify', () => {
    for (const result of ['skipped', 'cancelled']) {
      const verdict = evaluateVerifyAggregator({
        needs: needsWith({ 'smoke-container': result }),
      });
      expect(verdict.failures).toEqual([`smoke-container: ${result} (expected success)`]);
    }
  });

  test('a missing container smoke result fails closed', () => {
    const needs = needsWith();
    delete needs['smoke-container'];
    const verdict = evaluateVerifyAggregator({ needs });
    expect(verdict.failures).toEqual(['smoke-container: missing (expected success)']);
  });

  test('every heavy job gates a full run, not just the container smoke', () => {
    for (const job of VERIFY_AGGREGATOR_HEAVY_JOBS) {
      const verdict = evaluateVerifyAggregator({
        needs: needsWith({ [job]: 'failure' }),
      });
      expect(verdict.failures).toEqual([`${job}: failure (expected success)`]);
    }
  });

  test('any skipped job fails Verify, docs shard included', () => {
    for (const job of ALL_JOBS) {
      const verdict = evaluateVerifyAggregator({ needs: needsWith({ [job]: 'skipped' }) });
      expect(verdict.failures).toEqual([`${job}: skipped (expected success)`]);
    }
  });
});

describe('ci.yml Verify wiring', () => {
  test('Verify needs exactly the jobs the aggregator evaluates', () => {
    const workflow = parseYaml<{
      jobs: Record<string, { needs?: string[] }>;
    }>(readFileSync(path.join(import.meta.dir, '../../../.github/workflows/ci.yml'), 'utf8'));
    expect(workflow.jobs.verify?.needs).toEqual(ALL_JOBS);
    expect(workflow.jobs['smoke-container']).toBeDefined();
  });
});
