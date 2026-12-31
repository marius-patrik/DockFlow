import { describe, expect, test } from 'bun:test';
import { aggregateActionsUsage } from '../../../packages/client/src/lib/aggregate-actions-usage';
import { defaultCompareTag } from '../../../packages/client/src/lib/default-compare-tag';
import { isWorkflowPath } from '../../../packages/client/src/lib/is-workflow-path';
import { runnerOsFromLabels } from '../../../packages/client/src/lib/runner-os-from-labels';
import { summariseWorkflowYaml } from '../../../packages/client/src/lib/summarise-workflow-yaml';
import { validateWorkflowYaml } from '../../../packages/client/src/lib/validate-workflow-yaml';
import { STARTER_WORKFLOWS } from '../../../plugins/forge/functions/github-actions';

describe('starter workflows', () => {
  test('every starter is a valid workflow file', () => {
    const starterWorkflowsIds = STARTER_WORKFLOWS.map((entry) => entry.id);
    expect(new Set(starterWorkflowsIds).size).toBe(starterWorkflowsIds.length);
    expect([...starterWorkflowsIds].sort()).toEqual([
      'bun-ci',
      'codeql',
      'docker-publish',
      'go-ci',
      'labeler',
      'manual',
      'node-ci',
      'python-ci',
      'rust-ci',
      'stale',
    ]);
    const filenames = new Set<string>();
    for (const starter of STARTER_WORKFLOWS) {
      expect(isWorkflowPath(`.github/workflows/${starter.filename}`)).toBe(true);
      expect(filenames.has(starter.filename)).toBe(false);
      filenames.add(starter.filename);
      expect(validateWorkflowYaml(starter.yaml)).toEqual([]);
      const summary = summariseWorkflowYaml(starter.yaml);
      expect(summary.name).toBeTruthy();
      expect(summary.triggers.length).toBeGreaterThan(0);
      expect(summary.jobs.length).toBeGreaterThan(0);
    }
  });
});

describe('isWorkflowPath', () => {
  test('accepts workflow files only', () => {
    expect(isWorkflowPath('.github/workflows/ci.yml')).toBe(true);
    expect(isWorkflowPath('.github/workflows/ci.yaml')).toBe(true);
    expect(isWorkflowPath('.github/workflows/nested/ci.yml')).toBe(false);
    expect(isWorkflowPath('packages/client/src/ci.yml')).toBe(false);
    expect(isWorkflowPath('.github/workflows/ci.txt')).toBe(false);
    expect(isWorkflowPath('.github/workflows/../ci.yml')).toBe(false);
  });
});

describe('summariseWorkflowYaml', () => {
  test('block triggers and jobs', () => {
    const summary = summariseWorkflowYaml(
      [
        'name: CI',
        'on:',
        '  push:',
        '    branches: [main]',
        '  pull_request:',
        '  workflow_dispatch:',
        'jobs:',
        '  build:',
        '    runs-on: ubuntu-latest',
        '  test:',
        '    runs-on: windows-latest',
      ].join('\n'),
    );
    expect(summary).toEqual({
      name: 'CI',
      triggers: ['push', 'pull_request', 'workflow_dispatch'],
      jobs: ['build', 'test'],
    });
  });

  test('inline trigger forms, quoted on', () => {
    expect(summariseWorkflowYaml('on: push\njobs:\n  a:\n    runs-on: x').triggers).toEqual([
      'push',
    ]);
    expect(
      summariseWorkflowYaml("'on': [push, pull_request]\njobs:\n  a:\n    runs-on: x").triggers,
    ).toEqual(['push', 'pull_request']);
  });
});

describe('validateWorkflowYaml', () => {
  test('flags tabs, missing triggers and missing jobs', () => {
    expect(validateWorkflowYaml('')).toEqual(['Workflow file is empty.']);
    expect(
      validateWorkflowYaml('name: X\njobs:\n  a:\n    runs-on: ubuntu-latest').join(),
    ).toContain('No trigger');
    expect(validateWorkflowYaml('on: push\n').join()).toContain('No jobs');
    expect(validateWorkflowYaml('on: push\njobs:\n\ta:\n\t\truns-on: x').join()).toContain('tabs');
    expect(validateWorkflowYaml('on: push\njobs:\n  a:\n    steps: []').join()).toContain(
      'runs-on',
    );
  });
});

describe('aggregateActionsUsage', () => {
  const job = (minutes: number, labels: string[]) => ({
    startedAt: '2026-12-27T10:00:00Z',
    completedAt: new Date(Date.parse('2026-12-27T10:00:00Z') + minutes * 60_000).toISOString(),
    labels,
    conclusion: 'success',
  });

  test('rounds each job up and applies OS multipliers', () => {
    const usage = aggregateActionsUsage([
      job(1.2, ['ubuntu-latest']),
      job(0.5, ['windows-latest']),
      job(2.1, ['macos-14']),
      job(30, ['self-hosted', 'linux']),
      { startedAt: null, completedAt: null, labels: ['ubuntu-latest'], conclusion: null },
    ]);
    expect(usage.jobs).toBe(4);
    // linux ceil(1.2)=2, windows ceil(0.5)*2=2, macos ceil(2.1)*10=30, self-hosted 0
    expect(usage.billableMinutes).toBe(34);
    expect(usage.byOs[0]).toEqual({ os: 'macos', jobs: 1, jobMinutes: 2.1, billableMinutes: 30 });
    expect(usage.jobMinutes).toBe(33.8);
  });

  test('runner OS from labels', () => {
    expect(runnerOsFromLabels(['ubuntu-22.04'])).toBe('linux');
    expect(runnerOsFromLabels(['windows-2022'])).toBe('windows');
    expect(runnerOsFromLabels(['macos-latest'])).toBe('macos');
    expect(runnerOsFromLabels(['self-hosted', 'windows'])).toBe('self-hosted');
    expect(runnerOsFromLabels(['custom'])).toBe('other');
  });
});

describe('defaultCompareTag', () => {
  const releases = [
    { tag: 'v3', draft: false },
    { tag: 'v2-draft', draft: true },
    { tag: 'v2', draft: false },
    { tag: 'v1', draft: false },
  ];
  test('next older published release', () => {
    expect(defaultCompareTag(releases, 'v3')).toBe('v2');
    expect(defaultCompareTag(releases, 'v2')).toBe('v1');
    expect(defaultCompareTag(releases, 'v1')).toBeNull();
    expect(defaultCompareTag(releases, 'nope')).toBeNull();
    expect(defaultCompareTag(releases, 'v2-draft')).toBe('v2');
  });
});
