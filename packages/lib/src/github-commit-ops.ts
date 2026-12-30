/**
 * Pure helpers for GitHub commit operations (Repository parity
 * slice 24, .agents/notes/requirements/github.md §4): revert-commit-creates-PR and
 * cherry-pick-onto-branch. Branch naming, PR title/body, manual
 * cherry-pick guidance, and conflict reporting. Server + client
 * share these; unit-tested in .dev/tests/unit/github-commit-ops.test.ts.
 */

export type CommitOpKind = 'revert' | 'cherry-pick';

export interface CommitOpTarget {
  owner: string;
  repo: string;
  sha: string;
  subject: string;
  /** Branch the operation lands on (PR base). */
  baseBranch: string;
  parentCount: number;
}

export const shortSha = (sha: string): string => sha.slice(0, 7).toLowerCase();

export const commitSubject = (message: string): string =>
  message.split('\n')[0]?.trim() || '(no commit message)';

export const isMergeCommit = (parentCount: number): boolean => parentCount > 1;

/** URL/ref-safe slug from a commit subject, capped for branch names. */
export function slugifySubject(subject: string): string {
  const slug = subject
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  return slug || 'commit';
}

/**
 * Head branch for the operation PR, e.g.
 * `revert-1a2b3c4-fix-login-redirect` / `cherry-pick-1a2b3c4-…`.
 * `suffix` disambiguates when that branch already exists remotely.
 */
export function branchNameForCommitOp(
  kind: CommitOpKind,
  sha: string,
  subject: string,
  suffix?: string,
): string {
  const base = `${kind}-${shortSha(sha)}-${slugifySubject(subject)}`;
  return suffix ? `${base}-${suffix}` : base;
}

export function commitOpPullTitle(kind: CommitOpKind, subject: string): string {
  return kind === 'revert' ? `Revert "${subject}"` : `Cherry-pick "${subject}"`;
}

export function commitOpPullBody(kind: CommitOpKind, target: CommitOpTarget): string {
  const lines =
    kind === 'revert'
      ? [
          `Reverts commit ${target.sha} ("${target.subject}") on \`${target.baseBranch}\`.`,
          '',
          'Created from the Dockflow Repository panel: the server cloned the',
          'repository, ran `git revert`, pushed this branch and opened this PR.',
        ]
      : [
          `Cherry-picks commit ${target.sha} ("${target.subject}") onto \`${target.baseBranch}\`.`,
          '',
          'Created from the Dockflow Repository panel: the server cloned the',
          'repository, ran `git cherry-pick -x`, pushed this branch and opened',
          'this PR. The `-x` trailer records the source commit.',
        ];
  if (isMergeCommit(target.parentCount)) {
    lines.push(
      '',
      `The source commit is a merge commit, so mainline parent 1 was used (\`-m 1\`).`,
      'Check that this is the side of the merge you intended to keep.',
    );
  }
  return lines.join('\n');
}

/**
 * Manual cherry-pick guidance shown in the commit dialog: the exact
 * local commands for doing it by hand (or resolving it when the
 * server-side attempt conflicts), including merge-commit and
 * empty-commit handling.
 */
export function cherryPickGuidance(target: CommitOpTarget): string[] {
  const mainline = isMergeCommit(target.parentCount) ? ' -m 1' : '';
  const steps = [
    `git fetch origin`,
    `git switch ${target.baseBranch} && git pull --ff-only`,
    `git switch -c ${branchNameForCommitOp('cherry-pick', target.sha, target.subject)}`,
    `git cherry-pick -x${mainline} ${target.sha}`,
  ];
  if (isMergeCommit(target.parentCount)) {
    steps.push(
      '# Merge commit: -m 1 picks the mainline parent; use -m 2 to take the other side instead.',
    );
  }
  steps.push(
    '# On conflict: edit the marked files, then',
    'git add <resolved-files> && git cherry-pick --continue',
    '# …or abandon the attempt with: git cherry-pick --abort',
    '# If git says the commit is empty, it is already on this branch:',
    'git cherry-pick --skip',
    `git push -u origin ${branchNameForCommitOp('cherry-pick', target.sha, target.subject)}`,
    `# Then open a pull request into ${target.baseBranch}.`,
  );
  return steps;
}

/** Manual revert guidance, mirroring the server-side flow. */
export function revertGuidance(target: CommitOpTarget): string[] {
  const mainline = isMergeCommit(target.parentCount) ? ' -m 1' : '';
  return [
    `git fetch origin`,
    `git switch ${target.baseBranch} && git pull --ff-only`,
    `git switch -c ${branchNameForCommitOp('revert', target.sha, target.subject)}`,
    `git revert --no-edit${mainline} ${target.sha}`,
    '# On conflict: edit the marked files, then',
    'git add <resolved-files> && git revert --continue',
    '# …or abandon the attempt with: git revert --abort',
    `git push -u origin ${branchNameForCommitOp('revert', target.sha, target.subject)}`,
    `# Then open a pull request into ${target.baseBranch}.`,
  ];
}

/** Conflicted paths from `git diff --name-only --diff-filter=U` output. */
export function parseConflictedFiles(output: string): string[] {
  return [
    ...new Set(
      output
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
    ),
  ].slice(0, 100);
}

/** Plain-language conflict report for the dialog / MCP caller. */
export function commitOpConflictMessage(
  kind: CommitOpKind,
  target: CommitOpTarget,
  conflictedFiles: string[],
): string {
  const verb = kind === 'revert' ? 'Reverting' : 'Cherry-picking';
  const files = conflictedFiles.length ? ` Conflicting files: ${conflictedFiles.join(', ')}.` : '';
  return (
    `${verb} ${shortSha(target.sha)} onto ${target.baseBranch} conflicts, so no branch or PR was created.${files} ` +
    'Resolve it locally with the guidance in the commit dialog, or pick a different target branch.'
  );
}
