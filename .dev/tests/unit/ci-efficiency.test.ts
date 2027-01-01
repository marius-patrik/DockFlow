import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseYaml } from '@/lib/parse-yaml';
import { overflowThreshold, queuedPortableJobs } from '../../scripts/ci-changes';
import { HOSTED_RUNNER, POOL_RUNNER, poolRoute } from '../../scripts/ci-runner-allocator';
import {
  NAMED_JOB_SECTIONS,
  sectionsForShard,
  VERIFY_SECTIONS,
  VERIFY_SHARDS,
} from '../../scripts/verify-shards';

describe('verify shard partition', () => {
  test('every section runs exactly once across CI shards + named jobs', () => {
    const assigned = [...Object.values(VERIFY_SHARDS).flat(), ...NAMED_JOB_SECTIONS];
    expect([...assigned].sort()).toEqual([...VERIFY_SECTIONS].sort());
    expect(new Set(assigned).size).toBe(assigned.length);
  });

  test('no shard means every section; unknown shard is rejected', () => {
    expect(sectionsForShard(null)).toEqual(new Set(VERIFY_SECTIONS));
    expect(sectionsForShard('all')).toEqual(new Set(VERIFY_SECTIONS));
    expect(sectionsForShard('docs')).toEqual(new Set(['docs']));
    expect(sectionsForShard('nope')).toBeNull();
  });

  test('docs shard is the dependency-free docs gate', () => {
    expect(VERIFY_SHARDS.docs).toEqual(['docs']);
    expect(VERIFY_SHARDS.headless).toEqual(['headless']);
  });
});

describe('dynamic runner allocation', () => {
  const base = {
    variable: 'true',
    eventName: 'pull_request',
    headRepo: 'example-org/example-repo',
    repository: 'example-org/example-repo',
  };
  test('every portable job shares the one pool label, no fixed amount', () => {
    const route = poolRoute(base);
    expect(route.runner).toEqual(['self-hosted', 'dockflow-ci']);
    expect(route.route).toBe('pool');
    expect(route.reason).toContain('DOCKFLOW_CI_POOL=true');
    expect(poolRoute({ ...base, eventName: 'push' }).runner).toEqual(POOL_RUNNER);
  });
  test('variable off or fork head routes portable jobs hosted, with reason', () => {
    const off = poolRoute({ ...base, variable: 'false' });
    expect(off.runner).toEqual(HOSTED_RUNNER);
    expect(off.route).toBe('hosted');
    expect(off.reason).toContain('DOCKFLOW_CI_POOL=false');
    const fork = poolRoute({ ...base, headRepo: 'someone/example-repo' });
    expect(fork.runner).toEqual(HOSTED_RUNNER);
    expect(fork.route).toBe('hosted');
    expect(fork.reason).toContain('fork head');
  });
  test('unset variable routes hosted with a loud warning reason', () => {
    for (const variable of [undefined, '']) {
      const route = poolRoute({ ...base, variable });
      expect(route.runner).toEqual(HOSTED_RUNNER);
      expect(route.route).toBe('hosted');
      expect(route.reason).toContain('WARNING');
      expect(route.reason).toContain('DOCKFLOW_CI_POOL is unset');
    }
  });
  test('queued portable jobs past canonical threshold overflow hosted', () => {
    // Regression (2027-01-01): portable jobs pinned
    // all-or-nothing to the pool; hosted ran 3 jobs while 24
    // runs queued and desktop disk saturated. Past threshold
    // this run overflows hosted; at/under it stays pool;
    // unknown probe (undefined) fails open to pool.
    const over = poolRoute({ ...base, queuedPortableJobs: 25, overflowThreshold: 24 });
    expect(over.runner).toEqual(HOSTED_RUNNER);
    expect(over.reason).toContain('overflow');
    expect(poolRoute({ ...base, queuedPortableJobs: 24, overflowThreshold: 24 }).runner).toEqual(
      POOL_RUNNER,
    );
    expect(poolRoute({ ...base, overflowThreshold: 24 }).runner).toEqual(POOL_RUNNER);
    // Threshold is the canonical config value, one definition.
    expect(overflowThreshold()).toBe(24);
  });
  test('overflow probe counts queued dockflow-ci jobs, early-exits, fails open', async () => {
    const jobs = (n: number) => ({
      jobs: Array.from({ length: n }, () => ({ status: 'queued', labels: ['dockflow-ci'] })),
    });
    let jobCalls = 0;
    const fetchFn = (async (url: string) => {
      const body = url.includes('/runs?status=queued')
        ? { workflow_runs: [{ id: 1 }, { id: 2 }] }
        : url.includes('/runs?status=in_progress')
          ? { workflow_runs: [{ id: 2 }, { id: 3 }] }
          : (jobCalls++, jobs(20));
      return { ok: true, status: 200, json: async () => body };
    }) as unknown as typeof fetch;
    // Run 2 deduped, current run excluded: 20+20 > 24 early-exit
    // after second run's jobs, third run never listed.
    expect(
      await queuedPortableJobs({
        repository: 'o/r',
        token: 't',
        threshold: 24,
        currentRunId: '3',
        fetchFn,
      }),
    ).toBe(40);
    expect(jobCalls).toBe(2);
    const failing = (async () => ({
      ok: false,
      status: 403,
      json: async () => ({}),
    })) as unknown as typeof fetch;
    expect(
      await queuedPortableJobs({ repository: 'o/r', token: 't', threshold: 24, fetchFn: failing }),
    ).toBeUndefined();
  });
  test('any other variable value fails instead of silently draining', () => {
    for (const variable of ['yes', 'True', 'TRUE', '1', ' true', 'false ']) {
      expect(() => poolRoute({ ...base, variable })).toThrow(
        `DOCKFLOW_CI_POOL must be exactly "true" or "false" (or unset); got ${JSON.stringify(variable)}`,
      );
    }
  });
});

describe('stack-child queue guard', () => {
  test('CI and Up-to-date trigger only for base dev/main, retarget re-runs', () => {
    for (const wf of ['ci.yml', 'up-to-date.yml']) {
      const workflow = parseYaml<{
        on: Record<string, { branches: string[]; types: string[] }>;
      }>(readFileSync(path.join(import.meta.dir, '../../../.github/workflows', wf), 'utf8'));
      expect(workflow.on['pull_request']?.branches).toEqual(['dev', 'main']);
      expect(workflow.on['pull_request']?.types).toEqual([
        'opened',
        'synchronize',
        'reopened',
        'ready_for_review',
        'edited',
      ]);
    }
  });
});
