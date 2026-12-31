import { describe, expect, test } from 'bun:test';
import {
  isLoopbackAddress,
  mapLocalPathToRemote,
  mapRemotePathToLocal,
  normalizeDebugPath,
  parseRemoteAttach,
  type RemoteDebugIssue,
  reconnectDelayMs,
  remoteEndpoint,
  translateDebugSources,
} from '../../../packages/client/src/lib/debug-remote';

const mappings = [
  { localRoot: '/home/me/app', remoteRoot: '/srv/app' },
  { localRoot: '/home/me/app/vendor/lib', remoteRoot: '/opt/lib' },
];

describe('debug remote attach (PLAN 48)', () => {
  test('parses address/port/mappings, shorthand merged, defaults applied', () => {
    const { config, issues } = parseRemoteAttach({
      request: 'attach',
      port: 9229,
      localRoot: '/home/me/app/',
      remoteRoot: '/srv/app',
      pathMappings: [{ localRoot: 'C:\\work\\api', remoteRoot: '/srv/api' }],
      restart: true,
      timeout: 10000,
      sourceMaps: true,
    });
    expect(issues).toEqual([]);
    expect(config).toEqual({
      address: 'localhost',
      port: 9229,
      pathMappings: [
        { localRoot: '/home/me/app', remoteRoot: '/srv/app' },
        { localRoot: 'C:\\work\\api', remoteRoot: '/srv/api' },
      ],
      restart: true,
      timeoutMs: 10000,
      sourceMaps: true,
    });
    expect(config && remoteEndpoint(config)).toBe('localhost:9229');
  });

  test('fail-closed named errors yield no config', () => {
    const cases: Array<[unknown, RemoteDebugIssue['code']]> = [
      ['nope', 'not-an-object'],
      [{}, 'missing-port'],
      [{ port: 0 }, 'invalid-port'],
      [{ port: 70000 }, 'invalid-port'],
      [{ port: 9229.5 }, 'invalid-port'],
      [{ port: 9229, address: 'http://box' }, 'invalid-address'],
      [{ port: 9229, address: 'two words' }, 'invalid-address'],
      [{ port: 9229, pathMappings: 'x' }, 'invalid-path-mapping'],
      [{ port: 9229, pathMappings: [{ localRoot: '/a' }] }, 'invalid-path-mapping'],
      [{ port: 9229, localRoot: '/a' }, 'invalid-path-mapping'],
      [
        { port: 9229, pathMappings: [{ localRoot: 'relative/app', remoteRoot: '/srv' }] },
        'relative-root',
      ],
      [
        {
          port: 9229,
          pathMappings: [{ localRoot: '$' + '{workspaceFolder}', remoteRoot: '/srv' }],
        },
        'unresolved-variable',
      ],
      [{ port: 9229, timeout: -1 }, 'invalid-timeout'],
      [{ port: 9229, restart: 'yes' }, 'invalid-option'],
      [
        {
          port: 9229,
          pathMappings: [
            { localRoot: '/a', remoteRoot: '/srv' },
            { localRoot: '/b', remoteRoot: '/srv' },
          ],
        },
        'ambiguous-mapping',
      ],
      [
        {
          port: 9229,
          pathMappings: [
            { localRoot: '/a', remoteRoot: '/srv' },
            { localRoot: '/a', remoteRoot: '/other' },
          ],
        },
        'ambiguous-mapping',
      ],
    ];
    for (const [raw, code] of cases) {
      const { config, issues } = parseRemoteAttach(raw);
      expect(config).toBeNull();
      expect(issues.map((issue) => issue.code)).toContain(code);
    }
  });

  test('warnings keep the config: duplicate mapping, non-loopback', () => {
    const { config, issues } = parseRemoteAttach({
      address: '192.168.1.20',
      port: 9229,
      pathMappings: [
        { localRoot: '/a', remoteRoot: '/srv' },
        { localRoot: '/a/', remoteRoot: '/srv/' },
      ],
    });
    expect(config?.pathMappings).toEqual([{ localRoot: '/a', remoteRoot: '/srv' }]);
    expect(issues.map((issue) => [issue.code, issue.severity])).toEqual([
      ['non-loopback-address', 'warning'],
      ['duplicate-mapping', 'warning'],
    ]);
  });

  test('loopback classification and IPv6 endpoint', () => {
    expect(isLoopbackAddress('localhost')).toBe(true);
    expect(isLoopbackAddress('127.0.0.1')).toBe(true);
    expect(isLoopbackAddress('127.53.0.9')).toBe(true);
    expect(isLoopbackAddress('[::1]')).toBe(true);
    expect(isLoopbackAddress('0.0.0.0')).toBe(false);
    expect(isLoopbackAddress('example.com')).toBe(false);
    expect(remoteEndpoint({ address: '::1', port: 9229 })).toBe('[::1]:9229');
  });

  test('path normalisation: dots, duplicate separators, windows, UNC', () => {
    expect(normalizeDebugPath('/srv//app/./src/../main.ts')).toBe('/srv/app/main.ts');
    expect(normalizeDebugPath('/../../etc/passwd')).toBe('/etc/passwd');
    expect(normalizeDebugPath('c:\\work\\api\\src\\main.ts')).toBe('C:\\work\\api\\src\\main.ts');
    expect(normalizeDebugPath('\\\\files\\share\\app\\main.ts')).toBe(
      '\\\\files\\share\\app\\main.ts',
    );
    expect(normalizeDebugPath('src/main.ts')).toBeNull();
    expect(normalizeDebugPath('/')).toBe('/');
  });

  test('mapping both directions, longest root wins, segment boundary', () => {
    expect(mapRemotePathToLocal('/srv/app/src/main.ts', mappings).mapped).toBe(
      '/home/me/app/src/main.ts',
    );
    expect(mapLocalPathToRemote('/home/me/app/src/main.ts', mappings).mapped).toBe(
      '/srv/app/src/main.ts',
    );
    // Nested mapping refines its parent in both directions.
    expect(mapLocalPathToRemote('/home/me/app/vendor/lib/util.ts', mappings).mapped).toBe(
      '/opt/lib/util.ts',
    );
    expect(mapRemotePathToLocal('/opt/lib/util.ts', mappings).mapped).toBe(
      '/home/me/app/vendor/lib/util.ts',
    );
    // Exact root maps to the other root; a partial segment does not match.
    expect(mapRemotePathToLocal('/srv/app', mappings).mapped).toBe('/home/me/app');
    expect(mapRemotePathToLocal('/srv/application/main.ts', mappings)).toEqual({
      mapped: null,
      reason: 'unmapped',
    });
    expect(mapRemotePathToLocal('src/main.ts', mappings)).toEqual({
      mapped: null,
      reason: 'relative-path',
    });
    expect(mapRemotePathToLocal('/elsewhere/main.ts', mappings).mapped).toBeNull();
  });

  test('windows roots compare case-insensitively, remainder case preserved', () => {
    const win = [{ localRoot: 'C:\\Work\\App', remoteRoot: '/srv/app' }];
    expect(mapLocalPathToRemote('c:\\work\\app\\Src\\Main.ts', win).mapped).toBe(
      '/srv/app/Src/Main.ts',
    );
    expect(mapRemotePathToLocal('/srv/app/Src/Main.ts', win).mapped).toBe(
      'C:\\Work\\App\\Src\\Main.ts',
    );
    // POSIX roots stay case-sensitive.
    expect(mapRemotePathToLocal('/SRV/app/main.ts', mappings).mapped).toBeNull();
  });

  test('batch translation partitions unmapped sources by name', () => {
    expect(
      translateDebugSources(
        ['/srv/app/a.ts', '/usr/lib/node/b.js', '/opt/lib/c.ts'],
        mappings,
        'remote-to-local',
      ),
    ).toEqual({
      translated: [
        { from: '/srv/app/a.ts', to: '/home/me/app/a.ts' },
        { from: '/opt/lib/c.ts', to: '/home/me/app/vendor/lib/c.ts' },
      ],
      unmapped: ['/usr/lib/node/b.js'],
    });
  });

  test('round-trip invariant over generated paths under a mapping', () => {
    // Deterministic generated segments: local -> remote -> local is identity.
    let seed = 48;
    const next = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed;
    };
    for (let i = 0; i < 200; i++) {
      const depth = 1 + (next() % 4);
      const segments = Array.from({ length: depth }, () => `seg${next() % 1000}`);
      const local = `/home/me/app/${segments.join('/')}.ts`;
      const remote = mapLocalPathToRemote(local, mappings).mapped;
      expect(remote).not.toBeNull();
      expect(remote && mapRemotePathToLocal(remote, mappings).mapped).toBe(local);
    }
  });

  test('reconnect backoff doubles to the cap, refuses nonsense', () => {
    expect([1, 2, 3, 4, 5, 6].map((attempt) => reconnectDelayMs(attempt))).toEqual([
      250, 500, 1000, 2000, 4000, 5000,
    ]);
    expect(reconnectDelayMs(3, { baseMs: 100, maxMs: 250 })).toBe(250);
    expect(reconnectDelayMs(0)).toBeNull();
    expect(reconnectDelayMs(1.5)).toBeNull();
    expect(reconnectDelayMs(1, { baseMs: 0 })).toBeNull();
    expect(reconnectDelayMs(1, { baseMs: 500, maxMs: 100 })).toBeNull();
  });
});
