import { describe, expect, test } from 'bun:test';
import { gitErrorGuidance } from '../../../packages/client/src/lib/git/git-error-guidance';

describe('gitErrorGuidance', () => {
  test('conflict guidance names resolve-stage-commit', () => {
    expect(gitErrorGuidance('CONFLICT (content): Automatic merge failed')).toContain(
      'stage them, then commit',
    );
  });

  test('rejected push guidance says pull first', () => {
    expect(gitErrorGuidance('! [rejected] main -> main (non-fast-forward)')).toContain(
      'Pull first',
    );
  });

  test('dirty-tree guidance offers commit, stash or discard', () => {
    expect(
      gitErrorGuidance('error: Your local changes would be overwritten by checkout'),
    ).toContain('stash them');
  });

  test('unmerged branch guidance offers merge or force-delete', () => {
    expect(gitErrorGuidance("error: The branch 'x' is not fully merged.")).toContain(
      'force-delete',
    );
  });

  test('network guidance reassures local commits are safe', () => {
    expect(gitErrorGuidance('fatal: Could not resolve host: github.com')).toContain(
      'local commits are safe',
    );
  });

  test('unknown errors keep the raw message alone', () => {
    expect(gitErrorGuidance('fatal: something entirely new')).toBeNull();
  });
});
