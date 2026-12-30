import { describe, expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseYaml } from '@/lib/parse-yaml';
import { classifyCompare, hasSymlink, isDocsOnly } from '../../scripts/ci-changes';
import { HOSTED_RUNNER, POOL_RUNNER, poolRunner } from '../../scripts/ci-runner-allocator';
import { countOnlineRunners } from '../../scripts/count-online-runners';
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
      isDocsOnly(['README.md', '.agents/plans/x.md', 'packages/client/src/lib/AGENTS.md']),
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
  };
  test('every portable job shares the one pool label, no fixed amount', () => {
    expect(poolRunner(base)).toEqual(['self-hosted', 'dockflow-ci']);
    expect(poolRunner({ ...base, eventName: 'push' })).toEqual(POOL_RUNNER);
  });
  test('variable off or fork head routes portable jobs hosted', () => {
    expect(poolRunner({ ...base, variable: 'false' })).toEqual(HOSTED_RUNNER);
    expect(poolRunner({ ...base, variable: undefined })).toEqual(HOSTED_RUNNER);
    expect(poolRunner({ ...base, headRepo: 'someone/example-repo' })).toEqual(HOSTED_RUNNER);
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
