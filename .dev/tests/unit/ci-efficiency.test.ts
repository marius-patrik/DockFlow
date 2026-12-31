import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseYaml } from '@/lib/parse-yaml';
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
