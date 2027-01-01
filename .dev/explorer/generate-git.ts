/**
 * Git state classes as descriptors (#1735).
 *
 * Generation never runs git: each descriptor carries the state the
 * sandbox must construct (`setupSteps`, as data for the executor),
 * the resulting porcelain status, and seeded fake shas. The explorer
 * then proves every git surface renders/acts correctly per state.
 */

import { deriveSeed, normalizeSeed, SeededRng } from './generate-seed';
import type { EquivalenceClass, Expectation, GeneratedCase } from './generate-types';

export const GIT_CLASSES: readonly EquivalenceClass[] = [
  { id: 'clean', description: 'clean tree on a branch with upstream' },
  { id: 'modified', description: 'unstaged modifications' },
  { id: 'staged', description: 'staged changes, clean worktree' },
  { id: 'staged-and-modified', description: 'same file staged then modified again' },
  { id: 'untracked', description: 'untracked files incl. ignored-looking names' },
  { id: 'deleted', description: 'deleted tracked file, unstaged and staged' },
  { id: 'renamed', description: 'staged rename' },
  { id: 'conflicted', description: 'merge conflict with conflict markers' },
  { id: 'detached', description: 'detached HEAD at a commit' },
  { id: 'no-remote', description: 'repository with no remotes configured' },
  { id: 'ahead', description: 'ahead of upstream' },
  { id: 'behind', description: 'behind upstream' },
  { id: 'diverged', description: 'ahead and behind upstream' },
  { id: 'unborn', description: 'fresh init, no commits yet' },
  { id: 'stash', description: 'stash entries present over a clean tree' },
  { id: 'unicode-and-secret', description: 'unicode paths and a modified secret-named file' },
];

export interface GitFileState {
  path: string;
  /** Porcelain v1 index status character (' ', 'M', 'A', 'D', 'R', 'U', '?'). */
  index: string;
  /** Porcelain v1 worktree status character. */
  worktree: string;
  renamedFrom?: string;
}

export interface GitCaseValue {
  head: { kind: 'branch' | 'detached' | 'unborn'; ref: string; sha: string | null };
  remotes: { name: string; url: string }[];
  upstream: string | null;
  ahead: number;
  behind: number;
  files: GitFileState[];
  stashCount: number;
  /** Commands (as data) the sandbox executor runs to build this state. */
  setupSteps: string[];
  /** Expected `git status --porcelain` lines, in descriptor order. */
  expectedPorcelain: string[];
}

function porcelain(files: readonly GitFileState[]): string[] {
  return files.map((f) =>
    f.renamedFrom
      ? `${f.index}${f.worktree} ${f.renamedFrom} -> ${f.path}`
      : `${f.index}${f.worktree} ${f.path}`,
  );
}

function gitCase(
  classId: string,
  rng: SeededRng,
): { value: GitCaseValue; expectation: Expectation } {
  const sha = rng.hex(40);
  const base: GitCaseValue = {
    head: { kind: 'branch', ref: 'dev', sha },
    remotes: [{ name: 'origin', url: 'https://example.invalid/explorer.git' }],
    upstream: 'origin/dev',
    ahead: 0,
    behind: 0,
    files: [],
    stashCount: 0,
    setupSteps: ['git init -b dev', 'git commit --allow-empty -m explorer-base'],
    expectedPorcelain: [],
  };
  const withFiles = (files: GitFileState[], steps: string[]): GitCaseValue => ({
    ...base,
    files,
    setupSteps: [...base.setupSteps, ...steps],
    expectedPorcelain: porcelain(files),
  });
  switch (classId) {
    case 'clean':
      return { value: base, expectation: 'valid' };
    case 'modified':
      return {
        value: withFiles(
          [{ path: 'src/app.ts', index: ' ', worktree: 'M' }],
          ['modify src/app.ts'],
        ),
        expectation: 'valid',
      };
    case 'staged':
      return {
        value: withFiles(
          [
            { path: 'src/app.ts', index: 'M', worktree: ' ' },
            { path: 'src/new.ts', index: 'A', worktree: ' ' },
          ],
          ['modify src/app.ts', 'create src/new.ts', 'git add -A'],
        ),
        expectation: 'valid',
      };
    case 'staged-and-modified':
      return {
        value: withFiles(
          [{ path: 'src/app.ts', index: 'M', worktree: 'M' }],
          ['modify src/app.ts', 'git add src/app.ts', 'modify src/app.ts again'],
        ),
        expectation: 'boundary',
      };
    case 'untracked':
      return {
        value: withFiles(
          [
            { path: 'notes.txt', index: '?', worktree: '?' },
            { path: 'build/output.log', index: '?', worktree: '?' },
          ],
          ['create notes.txt', 'create build/output.log'],
        ),
        expectation: 'valid',
      };
    case 'deleted':
      return {
        value: withFiles(
          [
            { path: 'src/gone.ts', index: ' ', worktree: 'D' },
            { path: 'src/removed.ts', index: 'D', worktree: ' ' },
          ],
          ['delete src/gone.ts', 'git rm src/removed.ts'],
        ),
        expectation: 'boundary',
      };
    case 'renamed':
      return {
        value: withFiles(
          [{ path: 'src/renamed.ts', index: 'R', worktree: ' ', renamedFrom: 'src/old.ts' }],
          ['git mv src/old.ts src/renamed.ts'],
        ),
        expectation: 'valid',
      };
    case 'conflicted':
      return {
        value: withFiles(
          [{ path: 'src/app.ts', index: 'U', worktree: 'U' }],
          [
            'git checkout -b explorer-side',
            'modify src/app.ts (side)',
            'git commit -am side',
            'git checkout dev',
            'modify src/app.ts (dev)',
            'git commit -am dev',
            'git merge explorer-side (conflicts)',
          ],
        ),
        expectation: 'invalid',
      };
    case 'detached':
      return {
        value: {
          ...base,
          head: { kind: 'detached', ref: sha.slice(0, 12), sha },
          upstream: null,
          setupSteps: [...base.setupSteps, `git checkout ${sha.slice(0, 12)}`],
        },
        expectation: 'boundary',
      };
    case 'no-remote':
      return {
        value: { ...base, remotes: [], upstream: null },
        expectation: 'boundary',
      };
    case 'ahead':
      return {
        value: {
          ...base,
          ahead: 3,
          setupSteps: [...base.setupSteps, 'git commit --allow-empty -m a (x3)'],
        },
        expectation: 'valid',
      };
    case 'behind':
      return { value: { ...base, behind: 2 }, expectation: 'valid' };
    case 'diverged':
      return { value: { ...base, ahead: 2, behind: 2 }, expectation: 'boundary' };
    case 'unborn':
      return {
        value: {
          ...base,
          head: { kind: 'unborn', ref: 'dev', sha: null },
          remotes: [],
          upstream: null,
          files: [{ path: 'README.md', index: '?', worktree: '?' }],
          setupSteps: ['git init -b dev', 'create README.md'],
          expectedPorcelain: ['?? README.md'],
        },
        expectation: 'boundary',
      };
    case 'stash':
      return {
        value: {
          ...base,
          stashCount: 2,
          setupSteps: [...base.setupSteps, 'modify src/app.ts', 'git stash (x2)'],
        },
        expectation: 'valid',
      };
    case 'unicode-and-secret':
      return {
        value: withFiles(
          [
            { path: 'příliš/žluťoučký.txt', index: ' ', worktree: 'M' },
            { path: '.env', index: ' ', worktree: 'M' },
          ],
          ['modify příliš/žluťoučký.txt', 'modify .env'],
        ),
        expectation: 'invalid',
      };
    default:
      throw new Error(`unknown git class: ${classId}`);
  }
}

/** One descriptor per git class, plus seeded random recombinations. */
export function generateGitCases(
  options: { seed?: number | string; randomCount?: number } = {},
): GeneratedCase<GitCaseValue>[] {
  const seed = normalizeSeed(options.seed);
  const rng = new SeededRng(deriveSeed(seed, 'git'));
  const cases: GeneratedCase<GitCaseValue>[] = [];
  const push = (classId: string, expectation: Expectation, value: GitCaseValue) => {
    cases.push({
      id: `git:${classId}:${cases.length}`,
      domain: 'git',
      classId,
      index: cases.length,
      seed,
      expectation,
      value,
    });
  };
  for (const cls of GIT_CLASSES) {
    const { value, expectation } = gitCase(cls.id, rng);
    push(cls.id, expectation, value);
  }
  const randomCount = options.randomCount ?? 8;
  for (let i = 0; i < randomCount; i++) {
    const cls = rng.pick(GIT_CLASSES);
    const { value, expectation } = gitCase(cls.id, rng);
    // Random ahead/behind on top of the sampled class state.
    push('random', expectation, {
      ...value,
      ahead: value.ahead + rng.int(0, 5),
      behind: value.behind + rng.int(0, 5),
    });
  }
  return cases;
}
