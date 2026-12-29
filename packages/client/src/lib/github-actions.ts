/**
 * Pure helpers for the Actions completion slice (parity slice 19,
 * .agents/notes/requirements/github.md §7-8): starter-workflow catalogue, workflow
 * YAML summary/validation (indentation subset, no YAML dependency —
 * same approach as github-workflow-inputs), billable-minutes
 * aggregation from job durations, and release-tag comparison picks.
 * Server procedures live in packages/server/src/github-actions-extra.ts; the
 * client only renders what these return.
 */

export interface StarterWorkflow {
  id: string;
  name: string;
  description: string;
  category: string;
  filename: string;
  yaml: string;
}

const starter = (
  id: string,
  name: string,
  description: string,
  category: string,
  filename: string,
  yaml: string,
): StarterWorkflow => ({ id, name, description, category, filename, yaml: `${yaml.trim()}\n` });

/** Starter workflows offered in the Actions tab (GitHub's own set, trimmed). */
export const STARTER_WORKFLOWS: StarterWorkflow[] = [
  starter(
    'node-ci',
    'Node.js CI',
    'Install dependencies and run tests on push and pull requests.',
    'CI',
    'node.js.yml',
    `
name: Node.js CI
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
jobs:
  build:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        node-version: [20.x, 22.x]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: \${{ matrix.node-version }}
          cache: npm
      - run: npm ci
      - run: npm test --if-present
`,
  ),
  starter(
    'bun-ci',
    'Bun CI',
    'Install with Bun and run the test suite.',
    'CI',
    'bun.yml',
    `
name: Bun CI
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: oven-sh/setup-bun@v2
      - run: bun install --frozen-lockfile
      - run: bun test
`,
  ),
  starter(
    'python-ci',
    'Python CI',
    'Set up Python, install requirements and run pytest.',
    'CI',
    'python.yml',
    `
name: Python CI
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
permissions:
  contents: read
jobs:
  build:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        python-version: ["3.11", "3.12"]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: \${{ matrix.python-version }}
      - run: |
          python -m pip install --upgrade pip
          pip install flake8 pytest
          if [ -f requirements.txt ]; then pip install -r requirements.txt; fi
      - run: pytest
`,
  ),
  starter(
    'go-ci',
    'Go CI',
    'Build and test a Go module.',
    'CI',
    'go.yml',
    `
name: Go CI
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-go@v5
        with:
          go-version: "1.23"
      - run: go build -v ./...
      - run: go test -v ./...
`,
  ),
  starter(
    'rust-ci',
    'Rust CI',
    'Cargo build and test.',
    'CI',
    'rust.yml',
    `
name: Rust CI
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: cargo build --verbose
      - run: cargo test --verbose
`,
  ),
  starter(
    'docker-publish',
    'Docker image',
    'Build a Docker image on push (publish step left to configure).',
    'Deployment',
    'docker-image.yml',
    `
name: Docker Image CI
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Build the Docker image
        run: docker build . --file Dockerfile --tag my-image-name:\${{ github.sha }}
`,
  ),
  starter(
    'codeql',
    'CodeQL analysis',
    'Code scanning with CodeQL on push, pull requests and weekly.',
    'Security',
    'codeql.yml',
    `
name: CodeQL
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
  schedule:
    - cron: "30 5 * * 1"
jobs:
  analyze:
    name: Analyze
    runs-on: ubuntu-latest
    permissions:
      actions: read
      contents: read
      security-events: write
    strategy:
      fail-fast: false
      matrix:
        language: [javascript-typescript]
    steps:
      - uses: actions/checkout@v4
      - uses: github/codeql-action/init@v3
        with:
          languages: \${{ matrix.language }}
      - uses: github/codeql-action/analyze@v3
`,
  ),
  starter(
    'labeler',
    'Pull request labeler',
    'Label pull requests from changed paths (.github/labeler.yml).',
    'Automation',
    'labeler.yml',
    `
name: Labeler
on: [pull_request_target]
jobs:
  label:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      pull-requests: write
    steps:
      - uses: actions/labeler@v5
`,
  ),
  starter(
    'stale',
    'Stale issues and PRs',
    'Mark inactive issues and pull requests stale, then close them.',
    'Automation',
    'stale.yml',
    `
name: Mark stale issues and pull requests
on:
  schedule:
    - cron: "30 1 * * *"
jobs:
  stale:
    runs-on: ubuntu-latest
    permissions:
      issues: write
      pull-requests: write
    steps:
      - uses: actions/stale@v9
        with:
          repo-token: \${{ secrets.GITHUB_TOKEN }}
          stale-issue-message: "This issue is stale because it has been open 30 days with no activity."
          stale-pr-message: "This pull request is stale because it has been open 30 days with no activity."
          close-issue-message: "This issue was closed because it has been inactive for 5 days since being marked as stale."
          close-pr-message: "This pull request was closed because it has been inactive for 5 days since being marked as stale."
          days-before-issue-stale: 30
          days-before-pr-stale: 30
          days-before-issue-close: 5
          days-before-pr-close: 5
`,
  ),
  starter(
    'manual',
    'Manual workflow',
    'A workflow you run by hand from the Actions tab.',
    'Automation',
    'manual.yml',
    `
name: Manual workflow
on:
  workflow_dispatch:
    inputs:
      name:
        description: "Who to greet"
        required: true
        default: "World"
jobs:
  greet:
    runs-on: ubuntu-latest
    steps:
      - run: echo "Hello \${{ inputs.name }}"
`,
  ),
];

/** `.github/workflows/<name>.yml|yaml` with a plain filename only. */
export function isWorkflowPath(path: string): boolean {
  return /^\.github\/workflows\/[A-Za-z0-9_.-]+\.ya?ml$/.test(path.trim());
}

export interface WorkflowSummary {
  name: string | null;
  triggers: string[];
  jobs: string[];
}

const unquote = (value: string): string => {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
  )
    return trimmed.slice(1, -1);
  return trimmed;
};

/**
 * Name, trigger events and job ids from workflow YAML (top-level keys
 * plus the `on:` block; indentation subset, comments ignored).
 */
export function summariseWorkflowYaml(yaml: string): WorkflowSummary {
  const lines = yaml.split(/\r?\n/);
  let name: string | null = null;
  const triggers: string[] = [];
  const jobs: string[] = [];
  let section: 'on' | 'jobs' | null = null;
  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const indent = line.length - line.trimStart().length;
    const trimmed = line.trim();
    if (indent === 0) {
      const match = trimmed.match(/^'?([A-Za-z_-]+)'?:\s*(.*)$/);
      section = null;
      if (!match) continue;
      const [, key, rest = ''] = match;
      if (key === 'name' && rest) name = unquote(rest);
      if (key === 'on') {
        section = 'on';
        const inline = rest.replace(/^\[|\]$/g, '');
        for (const event of inline.split(',')) {
          const value = unquote(event).trim();
          if (value && !value.startsWith('{')) triggers.push(value);
        }
      }
      if (key === 'jobs') section = 'jobs';
      continue;
    }
    if (indent === 2 && section) {
      const match = trimmed.match(/^'?([A-Za-z0-9_-]+)'?:/);
      if (!match) continue;
      if (section === 'on' && !triggers.includes(match[1] ?? '')) triggers.push(match[1] ?? '');
      if (section === 'jobs' && !jobs.includes(match[1] ?? '')) jobs.push(match[1] ?? '');
    }
  }
  return { name, triggers, jobs };
}

/**
 * Shape validation before a workflow file is committed: the checks
 * GitHub itself rejects on (tabs, missing triggers/jobs) plus size.
 * Returns human-readable problems; empty means saveable.
 */
export function validateWorkflowYaml(yaml: string): string[] {
  const problems: string[] = [];
  if (!yaml.trim()) return ['Workflow file is empty.'];
  if (yaml.length > 256_000) problems.push('Workflow file is larger than 256 KB.');
  if (/^\t/m.test(yaml) || /^ +\t/m.test(yaml))
    problems.push('YAML indentation must use spaces, not tabs.');
  const summary = summariseWorkflowYaml(yaml);
  if (summary.triggers.length === 0)
    problems.push('No trigger found: add an `on:` block (push, pull_request, workflow_dispatch…).');
  if (summary.jobs.length === 0)
    problems.push('No jobs found: add a `jobs:` block with at least one job.');
  if (!/runs-on:/.test(yaml) && !/uses:\s*\S+\/\.github\/workflows\//.test(yaml))
    problems.push(
      'No `runs-on:` found: every job needs a runner (or a reusable-workflow `uses:`).',
    );
  return problems;
}

export type RunnerOs = 'linux' | 'windows' | 'macos' | 'self-hosted' | 'other';

/** GitHub-hosted billing multipliers (Linux 1x, Windows 2x, macOS 10x). */
export const RUNNER_MULTIPLIERS: Record<RunnerOs, number> = {
  linux: 1,
  windows: 2,
  macos: 10,
  'self-hosted': 0,
  other: 1,
};

export function runnerOsFromLabels(labels: string[]): RunnerOs {
  const joined = labels.join(' ').toLowerCase();
  if (joined.includes('self-hosted')) return 'self-hosted';
  if (joined.includes('macos') || joined.includes('mac-os')) return 'macos';
  if (joined.includes('windows')) return 'windows';
  if (joined.includes('ubuntu') || joined.includes('linux')) return 'linux';
  return 'other';
}

export interface UsageJob {
  startedAt: string | null;
  completedAt: string | null;
  labels: string[];
  conclusion: string | null;
}

export interface ActionsUsage {
  jobs: number;
  /** Wall-clock job minutes (sum of job durations). */
  jobMinutes: number;
  /** Billable minutes: each job rounded up, OS multiplier applied. */
  billableMinutes: number;
  byOs: Array<{ os: RunnerOs; jobs: number; jobMinutes: number; billableMinutes: number }>;
}

/**
 * Aggregate billable minutes the way GitHub bills them: per job,
 * duration rounded up to the whole minute, multiplied by the runner
 * OS rate; self-hosted runners are free. Jobs without both
 * timestamps (queued/running/skipped) do not count.
 */
export function aggregateActionsUsage(jobs: UsageJob[]): ActionsUsage {
  const byOs = new Map<RunnerOs, { jobs: number; jobMinutes: number; billableMinutes: number }>();
  let counted = 0;
  for (const job of jobs) {
    if (!job.startedAt || !job.completedAt) continue;
    const ms = Date.parse(job.completedAt) - Date.parse(job.startedAt);
    if (!Number.isFinite(ms) || ms <= 0) continue;
    const os = runnerOsFromLabels(job.labels);
    const minutes = ms / 60_000;
    const billable = Math.ceil(minutes) * RUNNER_MULTIPLIERS[os];
    const entry = byOs.get(os) ?? { jobs: 0, jobMinutes: 0, billableMinutes: 0 };
    entry.jobs += 1;
    entry.jobMinutes += minutes;
    entry.billableMinutes += billable;
    byOs.set(os, entry);
    counted += 1;
  }
  const rows = [...byOs.entries()]
    .map(([os, entry]) => ({
      os,
      jobs: entry.jobs,
      jobMinutes: Math.round(entry.jobMinutes * 10) / 10,
      billableMinutes: entry.billableMinutes,
    }))
    .sort((a, b) => b.billableMinutes - a.billableMinutes);
  return {
    jobs: counted,
    jobMinutes: Math.round(rows.reduce((sum, row) => sum + row.jobMinutes, 0) * 10) / 10,
    billableMinutes: rows.reduce((sum, row) => sum + row.billableMinutes, 0),
    byOs: rows,
  };
}

/**
 * The release tag to compare against by default: the next older
 * release in list order (GitHub lists newest first), skipping drafts
 * when the current release is published.
 */
export function defaultCompareTag(
  releases: Array<{ tag: string; draft: boolean }>,
  currentTag: string,
): string | null {
  const index = releases.findIndex((release) => release.tag === currentTag);
  if (index === -1) return null;
  const current = releases[index]!;
  for (let i = index + 1; i < releases.length; i++) {
    if (!current.draft && (releases[i]?.draft ?? false)) continue;
    if ((releases[i]?.tag ?? '') !== currentTag) return releases[i]?.tag ?? '';
  }
  return null;
}
