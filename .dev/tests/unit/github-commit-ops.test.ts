import { describe, expect, test } from 'bun:test';
import {
  branchNameForCommitOp,
  cherryPickGuidance,
  commitOpConflictMessage,
  commitOpPullBody,
  commitOpPullTitle,
  commitSubject,
  isMergeCommit,
  parseConflictedFiles,
  revertGuidance,
  slugifySubject,
} from '../../../packages/lib/src/github-commit-ops';
import type { CommitOpTarget } from '../../../plugins/forge/functions/github-commit-ops';

const target: CommitOpTarget = {
  owner: 'example-org',
  repo: 'example-repo',
  sha: '1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d',
  subject: 'Fix login redirect',
  baseBranch: 'main',
  parentCount: 1,
};

describe('github commit ops', () => {
  test('subject extraction and merge detection', () => {
    expect(commitSubject('Fix login\n\nBody text')).toBe('Fix login');
    expect(commitSubject('')).toBe('(no commit message)');
    expect(isMergeCommit(1)).toBe(false);
    expect(isMergeCommit(2)).toBe(true);
  });

  test('slug strips diacritics and punctuation, caps length', () => {
    expect(slugifySubject('Oprava přihlášení — přesměrování!')).toBe(
      'oprava-prihlaseni-presmerovani',
    );
    expect(slugifySubject('!!!')).toBe('commit');
    expect(slugifySubject('a'.repeat(80)).length).toBeLessThanOrEqual(40);
  });

  test('branch names for both operations, with suffix', () => {
    expect(branchNameForCommitOp('revert', target.sha, target.subject)).toBe(
      'revert-1a2b3c4-fix-login-redirect',
    );
    expect(branchNameForCommitOp('cherry-pick', target.sha, target.subject, '2')).toBe(
      'cherry-pick-1a2b3c4-fix-login-redirect-2',
    );
  });

  test('PR title and body name the commit, branch and merge mainline', () => {
    expect(commitOpPullTitle('revert', target.subject)).toBe('Revert "Fix login redirect"');
    expect(commitOpPullTitle('cherry-pick', target.subject)).toBe(
      'Cherry-pick "Fix login redirect"',
    );
    const body = commitOpPullBody('cherry-pick', target);
    expect(body).toContain(target.sha);
    expect(body).toContain('`main`');
    expect(body.match(/-m \d/g) ?? []).toEqual([]);
    const mergeBody = commitOpPullBody('revert', { ...target, parentCount: 2 });
    expect(mergeBody).toContain('mainline parent 1');
  });

  test('guidance carries exact commands, conflict and empty handling', () => {
    const pick = cherryPickGuidance(target).join('\n');
    expect(pick).toContain(`git cherry-pick -x ${target.sha}`);
    expect(pick).toContain('git cherry-pick --continue');
    expect(pick).toContain('git cherry-pick --skip');
    expect(pick).toContain('git switch main');
    const mergePick = cherryPickGuidance({ ...target, parentCount: 2 }).join('\n');
    expect(mergePick).toContain(`git cherry-pick -x -m 1 ${target.sha}`);
    const revert = revertGuidance(target).join('\n');
    expect(revert).toContain(`git revert --no-edit ${target.sha}`);
    expect(revert).toContain('git revert --abort');
  });

  test('conflicted files parse deduped and message is plain', () => {
    expect(parseConflictedFiles('src/a.ts\nsrc/b.ts\nsrc/a.ts\n\n')).toEqual([
      'src/a.ts',
      'src/b.ts',
    ]);
    const message = commitOpConflictMessage('revert', target, ['src/a.ts']);
    expect(message).toContain('no branch or PR was created');
    expect(message).toContain('src/a.ts');
  });
});
