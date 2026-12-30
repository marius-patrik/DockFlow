import { describe, expect, test } from 'bun:test';
import { assessGithubPatScopes } from '../../../packages/client/src/lib/github-pat/assess-github-pat-scopes';
import { DOCKFLOW_PAT_SCOPES } from '../../../packages/client/src/lib/github-pat/dockflow-pat-scopes';
import { githubPatCreateUrl } from '../../../packages/client/src/lib/github-pat/github-pat-create-url';

const CLASSIC = `ghp_${'A'.repeat(36)}`;
const FINE_GRAINED = `github_pat_${'B'.repeat(40)}`;

describe('assessGithubPatScopes (PLAN row 57)', () => {
  test('classic token carrying exactly the required scopes connects', () => {
    const result = assessGithubPatScopes(CLASSIC, DOCKFLOW_PAT_SCOPES.join(', '));
    expect(result.kind).toBe('classic');
    expect(result.verifiable).toBe(true);
    expect(result.missing).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.granted).toEqual([...DOCKFLOW_PAT_SCOPES].sort());
  });

  test('wider granted scopes satisfy narrower requirements', () => {
    const result = assessGithubPatScopes(CLASSIC, 'repo, admin:org, gist, workflow, user, project');
    expect(result.missing).toEqual([]);
    expect(result.ok).toBe(true);
  });

  test('under-scoped classic token names every missing scope in canonical order', () => {
    const result = assessGithubPatScopes(CLASSIC, 'read:user, public_repo, read:project');
    expect(result.ok).toBe(false);
    expect(result.missing).toEqual([
      'repo',
      'read:org',
      'gist',
      'workflow',
      'user:email',
      'project',
    ]);
  });

  test('classic token with no reported scopes is missing everything', () => {
    for (const header of [null, '', ' , ']) {
      const result = assessGithubPatScopes(CLASSIC, header);
      expect(result.ok).toBe(false);
      expect(result.missing).toEqual([...DOCKFLOW_PAT_SCOPES]);
      expect(result.granted).toEqual([]);
    }
  });

  test('legacy hex and OAuth-style prefixes are checked as classic', () => {
    for (const token of ['a'.repeat(40), `gho_${'C'.repeat(36)}`]) {
      const result = assessGithubPatScopes(token, 'repo');
      expect(result.kind).toBe('classic');
      expect(result.ok).toBe(false);
    }
  });

  test('fine-grained token is accepted as unverifiable, never scope-refused', () => {
    const result = assessGithubPatScopes(FINE_GRAINED, null);
    expect(result.kind).toBe('fine-grained');
    expect(result.verifiable).toBe(false);
    expect(result.missing).toEqual([]);
    expect(result.ok).toBe(true);
  });

  test('granted scopes are trimmed, de-duplicated and sorted', () => {
    const result = assessGithubPatScopes(CLASSIC, ' workflow,repo, repo ,gist ');
    expect(result.granted).toEqual(['gist', 'repo', 'workflow']);
  });

  test('assessment carries no token material', () => {
    expect(assessGithubPatScopes(CLASSIC, 'repo')).toEqual({
      kind: 'classic',
      verifiable: true,
      granted: ['repo'],
      missing: ['read:org', 'gist', 'workflow', 'read:user', 'user:email', 'project'],
      ok: false,
    });
    expect(assessGithubPatScopes(FINE_GRAINED, 'repo')).toEqual({
      kind: 'fine-grained',
      verifiable: false,
      granted: ['repo'],
      missing: [],
      ok: true,
    });
  });
});

describe('PAT creation link scopes', () => {
  test('pre-scoped link requests exactly the canonical scope set', () => {
    const url = new URL(githubPatCreateUrl('github.com'));
    expect(url.searchParams.get('scopes')).toBe(DOCKFLOW_PAT_SCOPES.join(','));
    expect(url.searchParams.get('description')).toBe('Dockflow');
  });
});
