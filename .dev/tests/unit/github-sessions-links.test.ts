import { describe, expect, test } from 'bun:test';
import { validateGithubSessionsLinks } from '../../../packages/client/src/lib/validate-github-sessions-links';

/**
 * Sessions / security-log link validation (PLAN row 58). The
 * handoff links are server-supplied hrefs to the page where users
 * revoke devices, so the client re-derives them from the validated
 * hostname and refuses anything else instead of rendering it.
 */

const dotcom = {
  apiAvailable: false,
  hostname: 'github.com',
  sessionsUrl: 'https://github.com/settings/sessions',
  securityLogUrl: 'https://github.com/settings/security-log',
};

describe('validateGithubSessionsLinks', () => {
  test('canonical github.com handoff passes through', () => {
    expect(validateGithubSessionsLinks(dotcom)).toEqual({
      ok: true,
      hostname: 'github.com',
      sessionsUrl: 'https://github.com/settings/sessions',
      securityLogUrl: 'https://github.com/settings/security-log',
    });
  });

  test('canonical GHES handoff with port passes through', () => {
    expect(
      validateGithubSessionsLinks({
        apiAvailable: false,
        hostname: 'github.example.com:8443',
        sessionsUrl: 'https://github.example.com:8443/settings/sessions',
        securityLogUrl: 'https://github.example.com:8443/settings/security-log',
      }),
    ).toEqual({
      ok: true,
      hostname: 'github.example.com:8443',
      sessionsUrl: 'https://github.example.com:8443/settings/sessions',
      securityLogUrl: 'https://github.example.com:8443/settings/security-log',
    });
  });

  test('off-host, downgraded and non-https sessions links are refused', () => {
    for (const sessionsUrl of [
      'https://github.example.com/settings/sessions',
      'https://github.com.evil.example/settings/sessions',
      'http://github.com/settings/sessions',
      'javascript:alert(1)',
      'https://github.com/settings/sessions?next=https://evil.example',
      'https://github.com/settings/security-log',
    ]) {
      expect(validateGithubSessionsLinks({ ...dotcom, sessionsUrl })).toEqual({
        ok: false,
        reason: 'sessions-url',
      });
    }
  });

  test('off-host security-log link is refused even when sessions is canonical', () => {
    expect(
      validateGithubSessionsLinks({
        ...dotcom,
        securityLogUrl: 'https://evil.example/settings/security-log',
      }),
    ).toEqual({ ok: false, reason: 'security-log-url' });
  });

  test('hostless or private hostname never defaults to github.com', () => {
    for (const hostname of ['', '   ', 'localhost', '127.0.0.1', '192.168.1.10', 'not a host']) {
      expect(validateGithubSessionsLinks({ ...dotcom, hostname })).toEqual({
        ok: false,
        reason: 'hostname',
      });
    }
  });

  test('a payload claiming an API exists is refused, not rendered as links', () => {
    expect(validateGithubSessionsLinks({ ...dotcom, apiAvailable: true })).toEqual({
      ok: false,
      reason: 'api-available',
    });
  });
});
