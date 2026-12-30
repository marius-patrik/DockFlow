import { describe, expect, test } from 'bun:test';
import { gitHubRouteUrl, parseGitHubUrl } from '../../../packages/client/src/lib/github-route';
import {
  extractGitHubRouteFromText,
  parsePersistedRoute,
  routeLabel,
} from '../../../packages/client/src/lib/github-shell';

/**
 * Sessions / security-log deep links (PLAN row 58). Listing and
 * revoke are web-only (no user-token API), so a pasted
 * /settings/sessions or /settings/security-log URL must land on the
 * in-app account sessions handoff — never on a bogus
 * `settings/sessions` repository route.
 */

const GHES = 'github.example.com:8443';

describe('github sessions deep links', () => {
  test('github.com sessions and security-log route to the account section', () => {
    expect(parseGitHubUrl('https://github.com/settings/sessions')).toEqual({
      kind: 'account',
      section: 'sessions',
    });
    expect(parseGitHubUrl('https://github.com/settings/security-log')).toEqual({
      kind: 'account',
      section: 'security-log',
    });
    expect(parseGitHubUrl('https://www.github.com/settings/sessions')).toEqual({
      kind: 'account',
      section: 'sessions',
    });
  });

  test('GHES sessions and security-log route on the connected host only', () => {
    expect(parseGitHubUrl(`https://${GHES}/settings/sessions`, GHES)).toEqual({
      kind: 'account',
      section: 'sessions',
    });
    expect(parseGitHubUrl(`https://${GHES}/settings/security-log`, GHES)).toEqual({
      kind: 'account',
      section: 'security-log',
    });
    // Same path on a different host never routes in-app.
    expect(parseGitHubUrl('https://github.com/settings/sessions', GHES)).toBeNull();
    expect(parseGitHubUrl(`https://${GHES}/settings/sessions`)).toBeNull();
  });

  test('canonical URLs round-trip back to the host sessions pages', () => {
    expect(gitHubRouteUrl({ kind: 'account', section: 'sessions' })).toBe(
      'https://github.com/settings/sessions',
    );
    expect(gitHubRouteUrl({ kind: 'account', section: 'security-log' })).toBe(
      'https://github.com/settings/security-log',
    );
    expect(gitHubRouteUrl({ kind: 'account', section: 'sessions' }, GHES)).toBe(
      `https://${GHES}/settings/sessions`,
    );
    expect(gitHubRouteUrl({ kind: 'account', section: 'security-log' }, GHES)).toBe(
      `https://${GHES}/settings/security-log`,
    );
    // Plain account route is unchanged.
    expect(gitHubRouteUrl({ kind: 'account' }, GHES)).toBe(`https://${GHES}/settings/keys`);
    expect(parseGitHubUrl('https://github.com/settings/keys')).toEqual({ kind: 'account' });
  });

  test('pasted sessions links extract from text', () => {
    expect(
      extractGitHubRouteFromText('revoke it at https://github.com/settings/sessions please'),
    ).toEqual({ kind: 'account', section: 'sessions' });
  });

  test('persisted account section restores, junk section drops to plain account', () => {
    expect(parsePersistedRoute(JSON.stringify({ kind: 'account', section: 'sessions' }))).toEqual({
      kind: 'account',
      section: 'sessions',
    });
    expect(
      parsePersistedRoute(JSON.stringify({ kind: 'account', section: 'security-log' })),
    ).toEqual({ kind: 'account', section: 'security-log' });
    expect(parsePersistedRoute(JSON.stringify({ kind: 'account', section: 'tokens' }))).toEqual({
      kind: 'account',
    });
    expect(parsePersistedRoute(JSON.stringify({ kind: 'account' }))).toEqual({ kind: 'account' });
  });

  test('route labels name the sessions section', () => {
    expect(routeLabel({ kind: 'account', section: 'sessions' })).toBe(
      'Account settings · Sessions',
    );
    expect(routeLabel({ kind: 'account', section: 'security-log' })).toBe(
      'Account settings · Security log',
    );
    expect(routeLabel({ kind: 'account' })).toBe('Account settings');
  });
});
