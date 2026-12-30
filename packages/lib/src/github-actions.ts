/**
 * Pure helpers for the Actions completion slice (parity slice 19,
 * .agents/requirements/github.md §7-8): starter-workflow catalogue, workflow
 * YAML summary/validation (indentation subset, no YAML dependency —
 * same approach as github-workflow-inputs), billable-minutes
 * aggregation from job durations, and release-tag comparison picks.
 * Server procedures live in packages/server/src/github-actions-extra.ts; the
 * client only renders what these return.
 */

const starter = (
  id: string,
  name: string,
  description: string,
  category: string,
  filename: string,
  yaml: string,
): StarterWorkflow => ({ id, name, description, category, filename, yaml: `${yaml.trim()}\n` });

export interface StarterWorkflow {
  id: string;
  name: string;
  description: string;
  category: string;
  filename: string;
  yaml: string;
}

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

export interface WorkflowSummary {
  name: string | null;
  triggers: string[];
  jobs: string[];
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
