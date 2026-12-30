import { describe, expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseYaml } from '@/lib/parse-yaml';
import { DESKTOP_RUNNER, typecheckRunner, UBUNTU_RUNNER } from '../../scripts/ci-changes';
import { classifyCompare } from '../../scripts/classify-compare';
import { countOnlineRunners } from '../../scripts/count-online-runners';
import { desktopRunner } from '../../scripts/desktop-runner';
import { hasSymlink } from '../../scripts/has-symlink';
import { isDocsOnly } from '../../scripts/is-docs-only';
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

describe('desktop runner pool routing (named jobs)', () => {
  const base = {
    variable: 'true',
    eventName: 'pull_request',
    headRepo: 'example-org/example-repo',
    repository: 'example-org/example-repo',
    runnerOnline: true,
  };
  test('opted in, online, non-fork routes to the desktop', () => {
    expect(typecheckRunner(base).labels).toEqual(DESKTOP_RUNNER);
    expect(typecheckRunner({ ...base, eventName: 'push' }).labels).toEqual(DESKTOP_RUNNER);
  });
  test('variable false routes to ubuntu even when runner online', () => {
    expect(typecheckRunner({ ...base, variable: 'false' }).labels).toEqual(UBUNTU_RUNNER);
    expect(typecheckRunner({ ...base, variable: undefined }).labels).toEqual(UBUNTU_RUNNER);
  });
  test('runner offline falls back to ubuntu', () => {
    expect(typecheckRunner({ ...base, runnerOnline: false }).labels).toEqual(UBUNTU_RUNNER);
  });
  test('fork head routes to ubuntu', () => {
    expect(typecheckRunner({ ...base, headRepo: 'someone/example-repo' }).labels).toEqual(
      UBUNTU_RUNNER,
    );
  });
});

describe('desktopRunner alias', () => {
  test('typecheckRunner is the same route function', () => {
    expect(typecheckRunner).toBe(desktopRunner);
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

describe('desktop pool probe', () => {
  test('counts every online instance, one restarting does not hide the pool', () => {
    expect(countOnlineRunners(['online', 'online', 'online'])).toBe(3);
    expect(countOnlineRunners(['offline', 'online', 'online'])).toBe(2);
    expect(countOnlineRunners([])).toBe(0);
  });
});
