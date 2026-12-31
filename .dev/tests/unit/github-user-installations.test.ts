import { describe, expect, test } from 'bun:test';
import { parseGithubUserInstallations } from '../../../packages/client/src/lib/github-installations/parse-github-user-installations';

function installation(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 42,
    app_id: 7,
    app_slug: 'dockflow-ci',
    account: { login: 'octo-org', id: 99, type: 'Organization' },
    target_type: 'Organization',
    repository_selection: 'selected',
    permissions: { metadata: 'read', contents: 'write' },
    events: ['push', 'pull_request'],
    html_url: 'https://github.com/organizations/octo-org/settings/installations/42',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-02T00:00:00Z',
    suspended_at: null,
    access_tokens_url: 'https://api.github.com/app/installations/42/access_tokens',
    ...overrides,
  };
}

describe('parseGithubUserInstallations', () => {
  test('parses a page, sorts permissions and drops unknown fields', () => {
    expect(
      parseGithubUserInstallations({ total_count: 1, installations: [installation()] }),
    ).toEqual({
      totalCount: 1,
      hasMore: false,
      installations: [
        {
          id: 42,
          appId: 7,
          appSlug: 'dockflow-ci',
          accountLogin: 'octo-org',
          targetType: 'Organization',
          repositorySelection: 'selected',
          permissions: [
            { name: 'contents', level: 'write' },
            { name: 'metadata', level: 'read' },
          ],
          events: ['push', 'pull_request'],
          htmlUrl: 'https://github.com/organizations/octo-org/settings/installations/42',
          createdAt: '2026-01-01T00:00:00Z',
          updatedAt: '2026-01-02T00:00:00Z',
          suspendedAt: null,
        },
      ],
    });
  });

  test('reports hasMore from total_count and keeps a suspension timestamp', () => {
    const page = parseGithubUserInstallations({
      total_count: 3,
      installations: [
        installation({
          account: { login: 'octocat', type: 'User' },
          target_type: 'User',
          repository_selection: 'all',
          suspended_at: '2026-01-03T00:00:00Z',
        }),
      ],
    });
    expect(page?.hasMore).toBe(true);
    expect(page?.installations[0]?.suspendedAt).toBe('2026-01-03T00:00:00Z');
    expect(page?.installations[0]?.repositorySelection).toBe('all');
  });

  test('accepts an empty page', () => {
    expect(parseGithubUserInstallations({ total_count: 0, installations: [] })).toEqual({
      totalCount: 0,
      installations: [],
      hasMore: false,
    });
  });

  test('refuses malformed envelopes instead of returning a partial page', () => {
    expect(parseGithubUserInstallations(null)).toBeNull();
    expect(parseGithubUserInstallations([])).toBeNull();
    expect(parseGithubUserInstallations({ installations: [] })).toBeNull();
    expect(parseGithubUserInstallations({ total_count: -1, installations: [] })).toBeNull();
    expect(parseGithubUserInstallations({ total_count: 1.5, installations: [] })).toBeNull();
    // total_count smaller than the page it describes is inconsistent.
    expect(
      parseGithubUserInstallations({ total_count: 0, installations: [installation()] }),
    ).toBeNull();
    // More entries than GitHub's per_page cap cannot be one API page.
    expect(
      parseGithubUserInstallations({
        total_count: 101,
        installations: Array.from({ length: 101 }, (_, index) => installation({ id: index + 1 })),
      }),
    ).toBeNull();
  });

  test('refuses the whole page when any installation is malformed or duplicated', () => {
    const good = installation();
    const badEntries: Array<Record<string, unknown>> = [
      installation({ id: 43, app_slug: 'Not A Slug' }),
      installation({ id: 43, account: { login: '-bad-', type: 'Organization' } }),
      installation({ id: 43, account: { login: 'octo-org', type: 'User' } }),
      installation({ id: 43, repository_selection: 'some' }),
      installation({ id: 43, permissions: { contents: 'owner' } }),
      installation({ id: 43, events: ['push', 'push'] }),
      installation({ id: 43, html_url: 'http://github.com/settings/installations/43' }),
      installation({ id: 43, html_url: 'https://user@github.com/settings' }),
      installation({ id: 43, updated_at: '2025-12-31T00:00:00Z' }),
      installation({ id: 43, suspended_at: 'yesterday' }),
      installation({ id: 42 }),
    ];
    for (const bad of badEntries) {
      expect(
        parseGithubUserInstallations({ total_count: 2, installations: [good, bad] }),
      ).toBeNull();
    }
  });
});
