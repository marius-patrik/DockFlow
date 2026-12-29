import { describe, expect, test } from 'bun:test';
import { filterEnvFileDiffSections } from '../../../packages/server/src/git/filter-env-file-diff-sections';
import { validateBranchName } from '../../../packages/server/src/git/validate-branch-name';
import { validateGitRef } from '../../../packages/server/src/git/validate-git-ref';
import { validateRepoPath } from '../../../packages/server/src/git/validate-repo-path';

describe('git validators', () => {
  test('branch names', () => {
    expect(validateBranchName('feature/x-1')).toBe('feature/x-1');
    for (const bad of ['-x', 'a..b', 'a//b', 'a@{b}', 'a/', 'a.', 'a.lock', '']) {
      expect(() => validateBranchName(bad)).toThrow();
    }
  });

  test('refs', () => {
    expect(validateGitRef('HEAD')).toBe('HEAD');
    expect(validateGitRef('index')).toBe('index');
    expect(validateGitRef('origin/main~2')).toBe('origin/main~2');
    for (const bad of ['a..b', 'a@{b}', '-x', 'a b']) {
      expect(() => validateGitRef(bad)).toThrow();
    }
  });

  test('repo paths refuse env/internal/escaping paths', () => {
    expect(validateRepoPath('packages/client/src/index.ts', '/repo')).toBe(
      'packages/client/src/index.ts',
    );
    for (const bad of ['.env', '.env.local', '../x', '/abs', '-rf', '.git/config']) {
      expect(() => validateRepoPath(bad, '/repo')).toThrow();
    }
    // App-internal dirs are refused relative to the app root.
    expect(() => validateRepoPath('data/x', process.cwd())).toThrow();
    expect(validateRepoPath('.env.example', '/repo')).toBe('.env.example');
  });

  test('env diff sections are dropped, example kept', () => {
    const diff = [
      'diff --git a/.env b/.env',
      '+SECRET=1',
      'diff --git a/.env.example b/.env.example',
      '+EXAMPLE=1',
      'diff --git a/packages/client/src/a.ts b/packages/client/src/a.ts',
      '+code',
      '',
    ].join('\n');
    const filtered = filterEnvFileDiffSections(diff, '/repo');
    expect(filtered.split('\n').filter((l) => l.includes('SECRET'))).toEqual([]);
    expect(filtered).toContain('EXAMPLE');
    expect(filtered).toContain('code');
  });
});
