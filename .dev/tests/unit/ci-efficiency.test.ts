import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseYaml } from '@/lib/parse-yaml';
import { REQUIRED_CHECKS } from '../../scripts/branch-protection';
import {
  changedFiles,
  evaluateDocsOnlyVerdict,
  isDocsOnly,
  overflowThreshold,
  queuedHostedJobs,
} from '../../scripts/ci-changes';
import {
  HOSTED_OVERFLOW_QUEUED_JOBS,
  HOSTED_RUNNER,
  POOL_RUNNER,
  portableRoute,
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

  test('docs shard is the dependency-free docs gate', () => {
    expect(VERIFY_SHARDS.docs).toEqual(['docs']);
    expect(VERIFY_SHARDS.headless).toEqual(['headless']);
  });
});

describe('hosted-first runner allocation', () => {
  const base = {
    variable: 'true',
    eventName: 'pull_request',
    headRepo: 'example-org/example-repo',
    repository: 'example-org/example-repo',
  };
  test('portable jobs route hosted first, pool enrolled or not', () => {
    // Regression (2027-01-01 wave one): pool-first routing pinned
    // portable jobs to self-hosted while hosted idled and the
    // desktop disk saturated. Hosted is now the default route.
    for (const variable of ['true', 'false', undefined, '']) {
      const route = portableRoute({ ...base, variable });
      expect(route.runner).toEqual(['ubuntu-24.04']);
      expect(route.route).toBe('hosted');
      expect(route.reason).toContain('hosted-first');
    }
    expect(portableRoute({ ...base, eventName: 'push' }).runner).toEqual(HOSTED_RUNNER);
    // At/under the saturation threshold hosted still takes all.
    expect(portableRoute({ ...base, queuedHostedJobs: 24, overflowThreshold: 24 }).runner).toEqual(
      HOSTED_RUNNER,
    );
    // Unknown queue (probe failure) fails to hosted, never pool.
    expect(portableRoute({ ...base, overflowThreshold: 24 }).runner).toEqual(HOSTED_RUNNER);
  });
  test('self-hosted pool engages only as overflow past hosted saturation', () => {
    const over = portableRoute({ ...base, queuedHostedJobs: 25, overflowThreshold: 24 });
    expect(over.runner).toEqual(POOL_RUNNER);
    expect(over.route).toBe('pool');
    expect(over.reason).toContain('overflow');
    // Pool not enrolled: saturation alone never routes self-hosted.
    for (const variable of ['false', undefined, '']) {
      expect(
        portableRoute({ ...base, variable, queuedHostedJobs: 99, overflowThreshold: 24 }).runner,
      ).toEqual(HOSTED_RUNNER);
    }
    // Threshold is the canonical config value, one definition.
    expect(overflowThreshold()).toBe(HOSTED_OVERFLOW_QUEUED_JOBS);
    expect(HOSTED_OVERFLOW_QUEUED_JOBS).toBeGreaterThan(24);
  });
  test('fork head never overflows to self-hosted', () => {
    const fork = portableRoute({
      ...base,
      headRepo: 'someone/example-repo',
      queuedHostedJobs: 99,
      overflowThreshold: 24,
    });
    expect(fork.runner).toEqual(HOSTED_RUNNER);
    expect(fork.reason).toContain('fork head');
  });
  test('hosted-queue probe counts queued ubuntu jobs, early-exits, fails to hosted', async () => {
    const jobs = (n: number) => ({
      jobs: [
        ...Array.from({ length: n }, () => ({ status: 'queued', labels: ['ubuntu-24.04'] })),
        { status: 'queued', labels: ['self-hosted', 'dockflow-ci'] },
        { status: 'in_progress', labels: ['ubuntu-24.04'] },
      ],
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
      await queuedHostedJobs({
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
      await queuedHostedJobs({ repository: 'o/r', token: 't', threshold: 24, fetchFn: failing }),
    ).toBeUndefined();
  });
  test('any other variable value fails instead of silently changing routing', () => {
    for (const variable of ['yes', 'True', 'TRUE', '1', ' true', 'false ']) {
      expect(() => portableRoute({ ...base, variable })).toThrow(
        `DOCKFLOW_CI_POOL must be exactly "true" or "false" (or unset); got ${JSON.stringify(variable)}`,
      );
    }
  });
});

describe('docs/skills-only job selection', () => {
  test('all-Markdown changed set is docs-only, anything else is full CI', () => {
    expect(isDocsOnly(['README.md'])).toBe(true);
    expect(isDocsOnly(['.agents/skills/branch-check/SKILL.md', 'docs/guide.md'])).toBe(true);
    expect(isDocsOnly([])).toBe(false);
    expect(isDocsOnly(['README.md', 'packages/client/src/app.ts'])).toBe(false);
    expect(isDocsOnly(['.github/workflows/ci.yml'])).toBe(false);
    expect(isDocsOnly(['docs/page.mdx'])).toBe(false);
  });
  test('changed files come from compare, renames count both paths, unknown fails safe', async () => {
    const ok = (async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        total_commits: 1,
        files: [
          { filename: 'docs/new.md', previous_filename: 'src/old.ts' },
          { filename: 'README.md' },
        ],
      }),
    })) as unknown as typeof fetch;
    const files = await changedFiles({
      repository: 'o/r',
      token: 't',
      baseSha: 'aaa',
      headSha: 'bbb',
      fetchFn: ok,
    });
    expect(files).toEqual(['src/old.ts', 'docs/new.md', 'README.md']);
    expect(isDocsOnly(files ?? [])).toBe(false);
    const failing = (async () => ({
      ok: false,
      status: 404,
      json: async () => ({}),
    })) as unknown as typeof fetch;
    for (const input of [
      { baseSha: 'aaa', headSha: 'bbb', fetchFn: failing },
      { baseSha: undefined, headSha: 'bbb', fetchFn: ok },
      { baseSha: '0000000', headSha: 'bbb', fetchFn: ok },
      { baseSha: 'aaa', headSha: 'aaa', fetchFn: ok },
    ]) {
      expect(await changedFiles({ repository: 'o/r', token: 't', ...input })).toBeUndefined();
    }
    const truncated = (async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        total_commits: 1,
        files: Array.from({ length: 300 }, (_, i) => ({ filename: `docs/${i}.md` })),
      }),
    })) as unknown as typeof fetch;
    expect(
      await changedFiles({
        repository: 'o/r',
        token: 't',
        baseSha: 'aaa',
        headSha: 'bbb',
        fetchFn: truncated,
      }),
    ).toBeUndefined();
  });
  test('docs-only verdict requires docs green and heavy jobs skipped-or-success', () => {
    const needs = {
      changes: { result: 'success' },
      docs: { result: 'success' },
      static: { result: 'skipped' },
      tests: { result: 'skipped' },
      build: { result: 'skipped' },
      'smoke-container': { result: 'skipped' },
      headless: { result: 'skipped' },
      typecheck: { result: 'skipped' },
      lint: { result: 'skipped' },
      format: { result: 'skipped' },
      'dead-code': { result: 'skipped' },
    };
    expect(evaluateDocsOnlyVerdict(needs)).toEqual({ ok: true, failures: [] });
    expect(evaluateDocsOnlyVerdict({ ...needs, docs: { result: 'failure' } }).ok).toBe(false);
    expect(evaluateDocsOnlyVerdict({ ...needs, tests: { result: 'cancelled' } }).ok).toBe(false);
    const { lint: _lint, ...missing } = needs;
    expect(evaluateDocsOnlyVerdict(missing).ok).toBe(false);
  });
});

describe('workflow trigger, concurrency and routing contract', () => {
  const workflow = (name: string) =>
    parseYaml<{
      on: Record<string, { branches?: string[]; types?: string[] }>;
      concurrency: { group: string; 'cancel-in-progress': string | boolean };
      jobs: Record<string, { if?: string; 'runs-on'?: string }>;
    }>(readFileSync(path.join(import.meta.dir, '../../../.github/workflows', name), 'utf8'));

  test('CI triggers only for base dev/main and never on PR body edits', () => {
    const ci = workflow('ci.yml');
    expect(ci.on['pull_request']?.branches).toEqual(['dev', 'main']);
    // No `edited`: title/body edits and checklist ticks must not
    // retrigger (or cancel) full CI.
    expect(ci.on['pull_request']?.types).toEqual([
      'opened',
      'synchronize',
      'reopened',
      'ready_for_review',
    ]);
    // Up to date keeps `edited`: it reads contract checkboxes
    // from the body, so a tick re-evaluates only that cheap check.
    const upToDate = workflow('up-to-date.yml');
    expect(upToDate.on['pull_request']?.branches).toEqual(['dev', 'main']);
    expect(upToDate.on['pull_request']?.types).toContain('edited');
  });

  test('one live CI run per head branch: dispatch and PR share a group', () => {
    const ci = workflow('ci.yml');
    // Head-branch key (wave two, #1950): workflow_dispatch on the
    // branch and the pull_request run for the same head cancel each
    // other instead of duplicating full CI.
    expect(ci.concurrency).toEqual({
      group: 'ci-${{ github.head_ref || github.ref_name }}',
      'cancel-in-progress': "${{ github.ref != 'refs/heads/main' && github.base_ref != 'main' }}",
    });
    expect(workflow('pr-screenshots.yml').concurrency.group).toBe(
      'ui-screenshots-${{ github.head_ref || github.ref_name }}',
    );
    expect(workflow('up-to-date.yml').concurrency.group).toBe(
      'up-to-date-${{ github.head_ref || github.ref_name }}',
    );
  });

  test('portable jobs consume portable_runner; Linux/Docker/service jobs stay hosted', () => {
    const ci = workflow('ci.yml');
    for (const job of ['docs', 'static', 'build', 'typecheck', 'lint', 'format', 'dead-code']) {
      expect(ci.jobs[job]?.['runs-on']).toContain('portable_runner');
    }
    for (const job of ['changes', 'tests', 'smoke-container', 'headless', 'verify']) {
      expect(ci.jobs[job]?.['runs-on']).toBe('ubuntu-24.04');
    }
  });

  test('heavy and named jobs skip only on docs-only; docs and verify always gate', () => {
    const ci = workflow('ci.yml');
    for (const job of [
      'static',
      'tests',
      'build',
      'smoke-container',
      'headless',
      'typecheck',
      'lint',
      'format',
      'dead-code',
    ]) {
      expect(ci.jobs[job]?.if).toContain("needs.changes.outputs.docs_only != 'true'");
    }
    expect(ci.jobs['docs']?.if).toBe('${{ !github.event.pull_request.draft }}');
    expect(ci.jobs['verify']?.if).toContain('always()');
  });
});

describe('canonical CI definition (wave three)', () => {
  // Parsed YAML structure, not source snippets (PLAN 34 pin budget):
  // HOSTED_RUNNER, package.json "packageManager", the bun-deps
  // composite and REQUIRED_CHECKS are the definitions; workflows
  // derive from them and this enumerates every workflow to prove it.
  interface Step {
    uses?: string;
    run?: string;
    with?: Record<string, unknown>;
  }
  interface Job {
    name?: string;
    'runs-on'?: string | string[];
    env?: Record<string, unknown>;
    strategy?: { matrix?: { include?: { runner?: string }[] } };
    steps?: Step[];
  }
  const workflowsDir = path.join(import.meta.dir, '../../../.github/workflows');
  const workflows = readdirSync(workflowsDir)
    .filter((name) => name.endsWith('.yml'))
    .map((name) =>
      parseYaml<{ env?: Record<string, unknown>; jobs: Record<string, Job> }>(
        readFileSync(path.join(workflowsDir, name), 'utf8'),
      ),
    );
  const jobs = workflows.flatMap((workflow) => Object.values(workflow.jobs));
  const steps = jobs.flatMap((job) => job.steps ?? []);

  test('hosted runner is the canonical label, never a floating one', () => {
    const allowed = new Set([HOSTED_RUNNER[0], `${HOSTED_RUNNER[0]}-arm`]);
    const labels = jobs.flatMap((job) => [
      ...(Array.isArray(job['runs-on']) ? job['runs-on'] : [job['runs-on']]),
      ...(Array.isArray(job.strategy?.matrix?.include)
        ? job.strategy.matrix.include.map((row) => row.runner)
        : []),
    ]);
    for (const label of labels) {
      if (label?.startsWith('ubuntu-')) expect(allowed).toContain(label);
    }
  });

  test('Bun version and dependency install are defined once', () => {
    // Positive form (absence-assertion gate): collect every
    // restatement and assert the list is exactly empty.
    const restatements = [
      ...workflows.flatMap((workflow) =>
        'BUN_VERSION' in (workflow.env ?? {}) ? ['workflow env BUN_VERSION'] : [],
      ),
      // Installs live in the bun-deps composite; a workflow step
      // running one restates that definition (and its cache).
      ...steps.flatMap((step) =>
        /(^|\n)\s*bun install\b/.test(step.run ?? '') ? [`step run: ${step.run}`] : [],
      ),
    ];
    expect(restatements).toEqual([]);
    for (const step of steps) {
      if (step.uses?.startsWith('oven-sh/setup-bun@')) {
        expect(step.with).toEqual({ 'bun-version-file': 'package.json' });
      }
    }
    const action = parseYaml<{ runs: { steps: Step[] } }>(
      readFileSync(
        path.join(import.meta.dir, '../../../.github/actions/bun-deps/action.yml'),
        'utf8',
      ),
    );
    const setup = action.runs.steps.find((step) => step.uses?.startsWith('oven-sh/setup-bun@'));
    expect(setup?.with).toEqual({ 'bun-version-file': 'package.json' });
  });

  test('required status checks exist as job names', () => {
    const jobNames = new Set(jobs.map((job) => job.name).filter(Boolean));
    for (const check of REQUIRED_CHECKS) {
      expect(jobNames).toContain(check);
    }
  });
});
