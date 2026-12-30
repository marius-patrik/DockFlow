import { describe, expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseYaml } from '@/lib/parse-yaml';
import {
  classifyCompare,
  countOnlineRunners,
  hasSymlink,
  isDocsOnly,
} from '../../scripts/ci-changes';
import {
  allocateRunners,
  HOSTED_RUNNER,
  POOL_RUNNER,
  PORTABLE_JOBS,
} from '../../scripts/ci-runner-allocator';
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

  test('docs shard is the dependency-free gate docs-only CI relies on', () => {
    expect(VERIFY_SHARDS.docs).toEqual(['docs']);
    expect(VERIFY_SHARDS.headless).toEqual(['headless']);
  });
});

describe('docs-only classification', () => {
  test('all-Markdown change is docs-only', () => {
    expect(isDocsOnly(['.agents/PLAN.md'])).toBe(true);
    expect(
      isDocsOnly(['README.md', '.agents/notes/plans/x.md', 'packages/client/src/lib/AGENTS.md']),
    ).toBe(true);
  });

  test('any non-Markdown file, or no files, is full CI', () => {
    expect(isDocsOnly([])).toBe(false);
    expect(isDocsOnly(['README.md', 'packages/client/src/lib/x.ts'])).toBe(false);
    expect(isDocsOnly(['.github/workflows/ci.yml'])).toBe(false);
    expect(isDocsOnly(['docs/diagram.png'])).toBe(false);
    expect(isDocsOnly(['notes.md.txt'])).toBe(false);
  });

  test('symlinked Markdown never fast-paths; deleted files are fine', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'ci-changes-'));
    writeFileSync(path.join(dir, 'real.md'), '# hi\n');
    symlinkSync(path.join(dir, 'real.md'), path.join(dir, 'link.md'));
    expect(hasSymlink(['link.md'], dir)).toBe(true);
    expect(hasSymlink(['real.md', 'gone.md'], dir)).toBe(false);
  });
});

describe('behind-base classification', () => {
  const base = { eventName: 'pull_request', files: ['packages/client/src/x.ts'], symlink: false };
  test('behind/diverged PR heads skip heavy shards', () => {
    expect(classifyCompare({ ...base, status: 'behind' }).behind).toBe(true);
    expect(classifyCompare({ ...base, status: 'diverged' }).behind).toBe(true);
    // Status alone proves it, even past the 300-file compare cap.
    expect(classifyCompare({ ...base, status: 'diverged', files: null }).behind).toBe(true);
  });

  test('pushes and unknown compares always run full CI', () => {
    expect(classifyCompare({ ...base, eventName: 'push', status: 'diverged' }).behind).toBe(false);
    expect(classifyCompare({ ...base, status: null })).toEqual({
      docsOnly: false,
      behind: false,
      reason: 'compare unavailable',
    });
    expect(classifyCompare({ ...base, status: 'ahead', files: null }).docsOnly).toBe(false);
  });

  test('ahead docs-only still fast-paths; behind wins over docs-only', () => {
    expect(classifyCompare({ ...base, status: 'ahead', files: ['README.md'] }).docsOnly).toBe(true);
    const v = classifyCompare({ ...base, status: 'diverged', files: ['README.md'] });
    expect(v).toMatchObject({ docsOnly: false, behind: true });
  });
});

describe('dynamic runner allocation', () => {
  const base = {
    variable: 'true',
    eventName: 'pull_request',
    headRepo: 'example-org/example-repo',
    repository: 'example-org/example-repo',
    poolOnline: 5,
    docsOnly: false,
  };
  test('pool slots fill longest-first, rest hosted, nothing queues', () => {
    const a = allocateRunners(base);
    const pooled = PORTABLE_JOBS.filter((j) => a[j] === POOL_RUNNER);
    expect(pooled).toEqual(PORTABLE_JOBS.slice(0, 5));
    expect(PORTABLE_JOBS.filter((j) => a[j] === HOSTED_RUNNER)).toEqual(PORTABLE_JOBS.slice(5));
  });
  test('allocation scales with enrolled runners, no fixed amount', () => {
    expect(
      PORTABLE_JOBS.filter((j) => allocateRunners({ ...base, poolOnline: 2 })[j] === POOL_RUNNER),
    ).toHaveLength(2);
    expect(
      PORTABLE_JOBS.filter((j) => allocateRunners({ ...base, poolOnline: 99 })[j] === POOL_RUNNER),
    ).toHaveLength(PORTABLE_JOBS.length);
    expect(
      PORTABLE_JOBS.every((j) => allocateRunners({ ...base, poolOnline: 0 })[j] === HOSTED_RUNNER),
    ).toBe(true);
  });
  test('variable off or fork head allocates everything hosted', () => {
    expect(
      PORTABLE_JOBS.every(
        (j) => allocateRunners({ ...base, variable: 'false' })[j] === HOSTED_RUNNER,
      ),
    ).toBe(true);
    expect(
      PORTABLE_JOBS.every(
        (j) => allocateRunners({ ...base, headRepo: 'someone/example-repo' })[j] === HOSTED_RUNNER,
      ),
    ).toBe(true);
  });
  test('docs-only run gives the one running job a pool slot', () => {
    expect(allocateRunners({ ...base, docsOnly: true }).docs).toEqual(POOL_RUNNER);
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

describe('pool probe', () => {
  test('counts every online instance, one restarting does not hide the pool', () => {
    expect(countOnlineRunners(['online', 'online', 'online'])).toBe(3);
    expect(countOnlineRunners(['offline', 'online', 'online'])).toBe(2);
    expect(countOnlineRunners([])).toBe(0);
  });
});
