import { describe, expect, test } from 'bun:test';
import { githubAuthRouter } from '../../../packages/server/src/github-auth';
import { deviceFlowError } from '../../../packages/server/src/github-device-flow/device-flow-error';
import { ghEnvironment } from '../../../packages/server/src/github-device-flow/gh-environment';
import { parseDeviceFlowOutput } from '../../../packages/server/src/github-device-flow/parse-device-flow-output';
import { resolveDeviceFlowConfig } from '../../../packages/server/src/github-device-flow/resolve-device-flow-config';

describe('github gh device flow option', () => {
  test('defaults keep the shipped flow: enabled, /usr/bin/gh, scopes, github.com', () => {
    expect(resolveDeviceFlowConfig({})).toEqual({
      enabled: true,
      bin: '/usr/bin/gh',
      extraScopes: ['workflow', 'read:user', 'user:email', 'project'],
      defaultHostname: 'github.com',
    });
  });

  test('host can disable the option, move the binary, set scopes and GHES host', () => {
    expect(
      resolveDeviceFlowConfig({
        DOCKFLOW_GITHUB_DEVICE_FLOW: 'off',
        GH_BIN: '/opt/gh/bin/gh',
        GITHUB_DEVICE_SCOPES: 'repo, read:org,repo',
        GITHUB_DEFAULT_HOSTNAME: 'https://GitHub.Example.com/',
      }),
    ).toEqual({
      enabled: false,
      bin: '/opt/gh/bin/gh',
      extraScopes: ['repo', 'read:org'],
      defaultHostname: 'github.example.com',
    });
    expect(resolveDeviceFlowConfig({ DOCKFLOW_GITHUB_DEVICE_FLOW: 'on' }).enabled).toBe(true);
    expect(resolveDeviceFlowConfig({ GITHUB_DEVICE_SCOPES: ',' }).extraScopes).toEqual([]);
  });

  test('invalid host configuration fails closed naming the variable', () => {
    expect(() => resolveDeviceFlowConfig({ DOCKFLOW_GITHUB_DEVICE_FLOW: 'maybe' })).toThrow(
      'DOCKFLOW_GITHUB_DEVICE_FLOW must be on or off',
    );
    expect(() => resolveDeviceFlowConfig({ GITHUB_DEVICE_SCOPES: 'repo;rm -rf' })).toThrow(
      'GITHUB_DEVICE_SCOPES contains an invalid scope',
    );
    expect(() => resolveDeviceFlowConfig({ GITHUB_DEFAULT_HOSTNAME: '127.0.0.1' })).toThrow(
      'GITHUB_DEFAULT_HOSTNAME is invalid',
    );
  });

  test('parses the one-time code, device url and enter prompt from gh output', () => {
    const output = [
      '! First copy your one-time code: abcd-1234',
      'Press Enter to open https://github.com/login/device in your browser...',
    ].join('\n');
    expect(parseDeviceFlowOutput(output)).toEqual({
      code: 'ABCD-1234',
      url: 'https://github.com/login/device',
      needsEnter: true,
    });
    expect(parseDeviceFlowOutput('Opening browser…')).toEqual({
      code: null,
      url: null,
      needsEnter: false,
    });
  });

  test('flow errors scrub the code and explain network failures', () => {
    expect(
      deviceFlowError(
        '! one-time code: ABCD-1234\n! Failed to authenticate: ABCD-1234',
        'github.com',
      ),
    ).toBe('Failed to authenticate: ••••-••••');
    expect(deviceFlowError('dial tcp: i/o timeout', 'github.example.com')).toContain(
      'could not reach github.example.com',
    );
    expect(deviceFlowError('', 'github.com')).toBe('GitHub CLI login failed');
  });

  test('gh environment isolates the user and scrubs server tokens', () => {
    const env = ghEnvironment({
      configDir: '/data/gh/user-1',
      env: {
        PATH: '/usr/bin',
        GH_TOKEN: 'server-token',
        GITHUB_TOKEN: 'server-token',
        GH_ENTERPRISE_TOKEN: 'server-token',
        GITHUB_ENTERPRISE_TOKEN: 'server-token',
        GH_HOST: 'github.example.com',
      },
      proxy: 'http://proxy.example:3128',
    });
    expect(env.GH_CONFIG_DIR).toBe('/data/gh/user-1');
    expect(env.BROWSER).toBe('/bin/true');
    expect(env.HTTPS_PROXY).toBe('http://proxy.example:3128');
    expect(env.NO_PROXY).toBe('127.0.0.1,localhost,::1');
    expect(env.PATH).toBe('/usr/bin');
    expect(env.GH_TOKEN).toBeUndefined();
    expect(env.GITHUB_TOKEN).toBeUndefined();
    expect(env.GH_ENTERPRISE_TOKEN).toBeUndefined();
    expect(env.GITHUB_ENTERPRISE_TOKEN).toBeUndefined();
    expect(env.GH_HOST).toBeUndefined();
  });

  test('an existing proxy in the service env wins over the fallback', () => {
    const env = ghEnvironment({
      configDir: '/data/gh/user-1',
      env: { HTTPS_PROXY: 'http://service-proxy:8080' },
      proxy: 'http://fallback:3128',
    });
    expect(env.HTTPS_PROXY).toBe('http://service-proxy:8080');
    expect(env.HTTP_PROXY).toBeUndefined();
  });
  test('router reports the disabled option and default host, start fails closed', async () => {
    const previous = {
      toggle: process.env.DOCKFLOW_GITHUB_DEVICE_FLOW,
      hostname: process.env.GITHUB_DEFAULT_HOSTNAME,
    };
    process.env.DOCKFLOW_GITHUB_DEVICE_FLOW = 'off';
    process.env.GITHUB_DEFAULT_HOSTNAME = 'github.example.com';
    try {
      const caller = githubAuthRouter.createCaller({
        session: { user: { id: 'device-flow-test-user' } },
        headers: new Headers(),
      } as Parameters<typeof githubAuthRouter.createCaller>[0]);
      const status = await caller.status();
      expect(status.deviceFlowEnabled).toBe(false);
      expect(status.hostname).toBe('github.example.com');
      const started = await caller.start({});
      expect(started.state).toBe('error');
      expect(started.error).toContain('disabled on this host');
      expect(started.code).toBeNull();
    } finally {
      if (previous.toggle === undefined) delete process.env.DOCKFLOW_GITHUB_DEVICE_FLOW;
      else process.env.DOCKFLOW_GITHUB_DEVICE_FLOW = previous.toggle;
      if (previous.hostname === undefined) delete process.env.GITHUB_DEFAULT_HOSTNAME;
      else process.env.GITHUB_DEFAULT_HOSTNAME = previous.hostname;
    }
  });
});
