import { describe, expect, test } from 'bun:test';
import { githubAuthRouter } from '../../../packages/server/src/github-auth';
import type { OauthHttpPost } from '../../../packages/server/src/github-oauth/oauth-http';
import { pollAccessToken } from '../../../packages/server/src/github-oauth/poll-access-token';
import { requestDeviceCode } from '../../../packages/server/src/github-oauth/request-device-code';
import { resolveOauthConfig } from '../../../packages/server/src/github-oauth/resolve-oauth-config';

const CLIENT_ID = 'Ov23liTestClientId00';

function fakePost(
  responses: Array<{ status: number; json: Record<string, unknown> | null }>,
  calls: Array<{ url: string; params: Record<string, string> }> = [],
): OauthHttpPost {
  return async (url, params) => {
    calls.push({ url, params });
    const next = responses.shift();
    if (!next) throw new Error('unexpected extra POST');
    return next;
  };
}

describe('github OAuth app option', () => {
  test('repo default configures github.com; env client_ids override it', () => {
    expect(resolveOauthConfig({})).toEqual({
      clientId: 'Ov23liwnNkW7JOtVFuHk',
      clientIdSource: 'default',
      enabled: true,
      hostname: 'github.com',
      scopes: ['repo', 'read:org', 'gist', 'workflow', 'read:user', 'user:email', 'project'],
    });
    expect(
      resolveOauthConfig({ DOCKFLOW_GITHUB_OAUTH_HOSTNAME: 'github.com' }).clientIdSource,
    ).toBe('default');
    const social = resolveOauthConfig({ GITHUB_CLIENT_ID: CLIENT_ID });
    expect(social.clientId).toBe(CLIENT_ID);
    expect(social.clientIdSource).toBe('GITHUB_CLIENT_ID');
    expect(social.hostname).toBeNull();
    const own = resolveOauthConfig({
      DOCKFLOW_GITHUB_OAUTH_CLIENT_ID: CLIENT_ID,
      GITHUB_CLIENT_ID: 'Ov23liSocialClient00',
      DOCKFLOW_GITHUB_OAUTH_SCOPES: 'repo, read:user,repo',
    });
    expect(own.clientId).toBe(CLIENT_ID);
    expect(own.clientIdSource).toBe('DOCKFLOW_GITHUB_OAUTH_CLIENT_ID');
    expect(own.scopes).toEqual(['repo', 'read:user']);
    const disabled = resolveOauthConfig({ DOCKFLOW_GITHUB_OAUTH: 'off' });
    expect(disabled.enabled).toBe(false);
    expect(disabled.clientIdSource).toBe('default');
    // A GHES hostname with no env client_id stays unconfigured: the
    // repo default only authorises on github.com.
    const ghes = resolveOauthConfig({
      DOCKFLOW_GITHUB_OAUTH_HOSTNAME: 'https://GitHub.Example.com/',
    });
    expect(ghes.hostname).toBe('github.example.com');
    expect(ghes.clientId).toBeNull();
    expect(ghes.clientIdSource).toBeNull();
    const ghesOwn = resolveOauthConfig({
      DOCKFLOW_GITHUB_OAUTH_CLIENT_ID: CLIENT_ID,
      DOCKFLOW_GITHUB_OAUTH_HOSTNAME: 'github.example.com',
    });
    expect(ghesOwn.clientId).toBe(CLIENT_ID);
    expect(ghesOwn.hostname).toBe('github.example.com');
  });

  test('invalid host configuration fails closed naming the variable', () => {
    expect(() => resolveOauthConfig({ DOCKFLOW_GITHUB_OAUTH: 'maybe' })).toThrow(
      'DOCKFLOW_GITHUB_OAUTH must be on or off',
    );
    expect(() =>
      resolveOauthConfig({ DOCKFLOW_GITHUB_OAUTH_CLIENT_ID: 'not a client id!' }),
    ).toThrow('DOCKFLOW_GITHUB_OAUTH_CLIENT_ID is not a valid GitHub OAuth client_id');
    expect(() => resolveOauthConfig({ DOCKFLOW_GITHUB_OAUTH_SCOPES: 'repo;rm' })).toThrow(
      'DOCKFLOW_GITHUB_OAUTH_SCOPES contains an invalid scope',
    );
    expect(() => resolveOauthConfig({ DOCKFLOW_GITHUB_OAUTH_SCOPES: ',' })).toThrow(
      'DOCKFLOW_GITHUB_OAUTH_SCOPES must name at least one scope',
    );
    expect(() => resolveOauthConfig({ DOCKFLOW_GITHUB_OAUTH_HOSTNAME: '127.0.0.1' })).toThrow(
      'DOCKFLOW_GITHUB_OAUTH_HOSTNAME is not a valid GitHub hostname',
    );
  });

  test('device code request sends only the public client_id and parses the reply', async () => {
    const calls: Array<{ url: string; params: Record<string, string> }> = [];
    const issued = await requestDeviceCode(
      fakePost(
        [
          {
            status: 200,
            json: {
              device_code: 'device-code-secret',
              user_code: 'ABCD-1234',
              verification_uri: 'https://github.example.com/login/device',
              expires_in: 900,
              interval: 5,
            },
          },
        ],
        calls,
      ),
      { hostname: 'github.example.com', clientId: CLIENT_ID, scopes: ['repo', 'read:user'] },
    );
    expect(calls).toEqual([
      {
        url: 'https://github.example.com/login/device/code',
        params: { client_id: CLIENT_ID, scope: 'repo read:user' },
      },
    ]);
    expect(issued).toEqual({
      deviceCode: 'device-code-secret',
      userCode: 'ABCD-1234',
      verificationUri: 'https://github.example.com/login/device',
      expiresInSeconds: 900,
      intervalSeconds: 5,
    });
  });

  test('verification URI stays on the connecting host; timings clamp', async () => {
    const issued = await requestDeviceCode(
      fakePost([
        {
          status: 200,
          json: {
            device_code: 'dc',
            user_code: 'ABCD-1234',
            verification_uri: 'https://evil.example/login/device',
            verification_uri_complete: 'https://github.com/login/device?user_code=ABCD-1234',
            expires_in: 999_999,
            interval: 9_999,
          },
        },
      ]),
      { hostname: 'github.com', clientId: CLIENT_ID, scopes: ['repo'] },
    );
    expect(issued.verificationUri).toBe('https://github.com/login/device?user_code=ABCD-1234');
    expect(issued.expiresInSeconds).toBe(3_600);
    expect(issued.intervalSeconds).toBe(60);

    const foreign = await requestDeviceCode(
      fakePost([
        {
          status: 200,
          json: {
            device_code: 'dc',
            user_code: 'ABCD-1234',
            verification_uri: 'https://evil.example/login/device',
          },
        },
      ]),
      { hostname: 'github.com', clientId: CLIENT_ID, scopes: ['repo'] },
    );
    expect(foreign.verificationUri).toBe('https://github.com/login/device');
  });

  test('device code refusal explains the app setup to check', async () => {
    await expect(
      requestDeviceCode(fakePost([{ status: 404, json: { error: 'Not Found' } }]), {
        hostname: 'github.com',
        clientId: CLIENT_ID,
        scopes: ['repo'],
      }),
    ).rejects.toThrow('device flow enabled');
  });

  test('polling maps every GitHub outcome, token carries scopes', async () => {
    const input = { hostname: 'github.com', clientId: CLIENT_ID, deviceCode: 'dc' };
    const calls: Array<{ url: string; params: Record<string, string> }> = [];
    expect(
      await pollAccessToken(
        fakePost([{ status: 200, json: { error: 'authorization_pending' } }], calls),
        input,
      ),
    ).toEqual({ kind: 'pending' });
    expect(calls[0]?.url).toBe('https://github.com/login/oauth/access_token');
    expect(calls[0]?.params).toEqual({
      client_id: CLIENT_ID,
      device_code: 'dc',
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
    });
    expect(
      await pollAccessToken(
        fakePost([{ status: 200, json: { error: 'slow_down', interval: 10 } }]),
        input,
      ),
    ).toEqual({ kind: 'slow-down', intervalSeconds: 10 });
    expect(
      await pollAccessToken(fakePost([{ status: 200, json: { error: 'expired_token' } }]), input),
    ).toEqual({ kind: 'expired' });
    expect(
      await pollAccessToken(fakePost([{ status: 200, json: { error: 'access_denied' } }]), input),
    ).toEqual({ kind: 'denied' });
    expect(
      await pollAccessToken(
        fakePost([
          { status: 200, json: { access_token: 'access-token-value', scope: 'repo,read:user' } },
        ]),
        input,
      ),
    ).toEqual({ kind: 'token', accessToken: 'access-token-value', scopes: 'repo, read:user' });
    const failed = await pollAccessToken(fakePost([{ status: 500, json: null }]), input);
    expect(failed.kind).toBe('error');
    const tokenOnError = await pollAccessToken(
      fakePost([{ status: 500, json: { access_token: 'access-token-value' } }]),
      input,
    );
    expect(tokenOnError.kind).toBe('error');
  });

  test('router reports the repo default configured; GHES without env id fails closed', async () => {
    const keys = [
      'DOCKFLOW_GITHUB_OAUTH_CLIENT_ID',
      'GITHUB_CLIENT_ID',
      'DOCKFLOW_GITHUB_OAUTH',
      'DOCKFLOW_GITHUB_OAUTH_HOSTNAME',
    ] as const;
    const previous = keys.map((key) => process.env[key]);
    for (const key of keys) delete process.env[key];
    try {
      const caller = githubAuthRouter.createCaller({
        session: { user: { id: 'oauth-test-user' } },
        headers: new Headers(),
      } as Parameters<typeof githubAuthRouter.createCaller>[0]);
      // No env at all: the repo default configures the option,
      // bound to github.com (status only — starting would make a
      // real device-code request).
      const status = await caller.status();
      expect(status.oauthConfigured).toBe(true);
      expect(status.oauthEnabled).toBe(true);
      expect(status.oauthHostname).toBe('github.com');
      const mismatchedDefault = await caller.startOauth({ hostname: 'github.example.com' });
      expect(mismatchedDefault.state).toBe('error');
      expect(mismatchedDefault.error).toContain('registered on github.com');
      expect(mismatchedDefault.code).toBeNull();

      // GHES hostname with no env client_id: unconfigured, with
      // setup guidance instead of the github.com default.
      process.env.DOCKFLOW_GITHUB_OAUTH_HOSTNAME = 'github.example.com';
      const unconfigured = await caller.status();
      expect(unconfigured.oauthConfigured).toBe(false);
      expect(unconfigured.oauthEnabled).toBe(true);
      expect(unconfigured.oauthHostname).toBe('github.example.com');
      const started = await caller.startOauth({ hostname: 'github.example.com' });
      expect(started.state).toBe('error');
      expect(started.oauthConfigured).toBe(false);
      expect(started.error).toContain('DOCKFLOW_GITHUB_OAUTH_CLIENT_ID');
      expect(started.error).toContain('No client secret is needed');
      expect(started.code).toBeNull();
      delete process.env.DOCKFLOW_GITHUB_OAUTH_HOSTNAME;

      process.env.DOCKFLOW_GITHUB_OAUTH_CLIENT_ID = CLIENT_ID;
      process.env.DOCKFLOW_GITHUB_OAUTH = 'off';
      const disabled = await caller.startOauth({});
      expect(disabled.state).toBe('error');
      expect(disabled.error).toContain('disabled on this host');
      expect((await caller.status()).oauthConfigured).toBe(false);
      expect((await caller.status()).oauthEnabled).toBe(false);

      // App bound to another host: fail closed naming that host,
      // without any device-code request to the wrong host.
      process.env.DOCKFLOW_GITHUB_OAUTH = 'on';
      process.env.DOCKFLOW_GITHUB_OAUTH_HOSTNAME = 'github.example.com';
      const bound = await caller.status();
      expect(bound.oauthConfigured).toBe(true);
      expect(bound.oauthHostname).toBe('github.example.com');
      const mismatched = await caller.startOauth({ hostname: 'github.com' });
      expect(mismatched.state).toBe('error');
      expect(mismatched.error).toContain('registered on github.example.com');
      expect(mismatched.code).toBeNull();
    } finally {
      keys.forEach((key, index) => {
        if (previous[index] === undefined) delete process.env[key];
        else process.env[key] = previous[index];
      });
    }
  });

  test('PAT option rejects a malformed token through the router before any network call', async () => {
    const caller = githubAuthRouter.createCaller({
      session: { user: { id: 'pat-test-user' } },
      headers: new Headers(),
    } as Parameters<typeof githubAuthRouter.createCaller>[0]);
    const rejected = await caller.connectPat({ token: 'not-a-github-token' });
    expect(rejected.state).toBe('error');
    expect(rejected.error).toContain('expected github_pat_… or ghp_…');
    expect(rejected.login).toBeNull();
    expect(rejected.authMethod).toBeNull();
    const spaced = await caller.connectPat({ token: 'ghp_ has spaces in it' });
    expect(spaced.state).toBe('error');
    expect(spaced.error).toContain('Tokens contain no spaces');
  });
});
