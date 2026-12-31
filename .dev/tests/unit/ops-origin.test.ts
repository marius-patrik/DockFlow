// biome-ignore-all lint/style/useNamingConvention: env var names are the fixture
import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = path.join(import.meta.dir, '../../..');
const ensureStack = path.join(root, '.dev/ops/ensure-stack.sh');

/** Parsed systemd unit: section -> key -> values in order. */
function parseUnit(text: string): Record<string, Record<string, string[]>> {
  const unit: Record<string, Record<string, string[]>> = {};
  let section = '';
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith(';')) continue;
    const header = trimmed.match(/^\[(.+)\]$/);
    if (header) {
      section = header[1] ?? '';
      unit[section] ??= {};
      continue;
    }
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq);
    if (!unit[section]) unit[section] = {};
    const sectionEntries = unit[section] as Record<string, string[]>;
    if (!sectionEntries[key]) sectionEntries[key] = [];
    sectionEntries[key]?.push(trimmed.slice(eq + 1));
  }
  return unit;
}

/** Environment= entries of a parsed unit as a name -> value map. */
function unitEnvironment(unit: Record<string, Record<string, string[]>>): Record<string, string> {
  const entries = unit.Service?.Environment ?? [];
  return Object.fromEntries(
    entries.map((entry) => {
      const eq = entry.indexOf('=');
      return [entry.slice(0, eq), entry.slice(eq + 1)];
    }),
  );
}

/** Parameterised ops origin (TODO row 47): defaults derive from the
 * deployment; render + setup check prove it behaviourally. */
describe('parameterised ops origin (TODO row 47)', () => {
  test('render derives home/bun/origin from the environment', () => {
    const out = mkdtempSync(path.join(tmpdir(), 'ops-render-'));
    try {
      const result = spawnSync('sh', [ensureStack, '--render-only', out], {
        encoding: 'utf8',
        env: {
          ...process.env,
          HOME: '/home/alice',
          DOCKFLOW_HOME: '/home/alice',
          DOCKFLOW_BUN_BIN: '/home/alice/.bun/bin/bun',
          DOCKFLOW_PUBLIC_URL: 'https://dockflow.example.ts.net:8443',
          DOCKFLOW_EGRESS_PROXY: '',
        },
      });
      expect(result.status).toBe(0);
      const api = parseUnit(readFileSync(path.join(out, 'dockflow-api.service'), 'utf8'));
      const apiEnv = unitEnvironment(api);
      expect(apiEnv.HOME).toBe('/home/alice');
      expect(apiEnv.PUBLIC_URL).toBe('https://dockflow.example.ts.net:8443');
      expect(apiEnv.HTTPS_PROXY).toBe('');
      expect(api.Service?.ExecStart).toEqual(['/home/alice/.bun/bin/bun run server']);
      const pitr = parseUnit(readFileSync(path.join(out, 'dockflow-pitr.service'), 'utf8'));
      expect(unitEnvironment(pitr).DOCKFLOW_PITR_DIR).toBe(
        '/home/alice/workspace/backups/dockflow-pitr',
      );
      expect(pitr.Service?.ExecStart?.[0]).toEndWith('.dev/scripts/pitr.ts base-backup');
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  }, 60_000);

  test('setup check names missing items and passes when complete', () => {
    const home = mkdtempSync(path.join(tmpdir(), 'ops-home-'));
    try {
      const envFile = path.join(home, '.env');
      const baseEnv = {
        ...process.env,
        HOME: home,
        DOCKFLOW_HOME: home,
        DOCKFLOW_ENV_FILE: envFile,
        DOCKFLOW_PUBLIC_URL: 'not-an-origin',
      };
      const bad = spawnSync('sh', [ensureStack, '--check'], { encoding: 'utf8', env: baseEnv });
      expect(bad.status).toBe(1);
      expect(bad.stdout).toContain(`missing: env file ${envFile}`);
      expect(bad.stdout).toContain('invalid: DOCKFLOW_PUBLIC_URL');

      writeFileSync(envFile, 'DATABASE_URL=postgres://example\n');
      const good = spawnSync('sh', [ensureStack, '--check'], {
        encoding: 'utf8',
        env: { ...baseEnv, DOCKFLOW_PUBLIC_URL: 'https://dockflow.example.ts.net:8443' },
      });
      expect(good.status).toBe(0);
      expect(good.stdout).toContain('setup check ok');
      expect(good.stdout).toContain('origin=https://dockflow.example.ts.net:8443');
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });

  test('setup check rejects a public URL with a path and zero PITR retention', () => {
    const home = mkdtempSync(path.join(tmpdir(), 'ops-home-'));
    try {
      const envFile = path.join(home, '.env');
      writeFileSync(envFile, 'DATABASE_URL=postgres://dockflow@127.0.0.1:5432/dockflow\n');
      const baseEnv = {
        ...process.env,
        HOME: home,
        DOCKFLOW_HOME: home,
        DOCKFLOW_ENV_FILE: envFile,
      };
      const withPath = spawnSync('sh', [ensureStack, '--check'], {
        encoding: 'utf8',
        env: { ...baseEnv, DOCKFLOW_PUBLIC_URL: 'https://dockflow.example.ts.net:8443/app' },
      });
      expect(withPath.status).toBe(1);
      expect(withPath.stdout).toContain('must be an http(s) origin (no path');
      const zeroRetention = spawnSync('sh', [ensureStack, '--check'], {
        encoding: 'utf8',
        env: {
          ...baseEnv,
          DOCKFLOW_PUBLIC_URL: 'https://dockflow.example.ts.net:8443',
          DOCKFLOW_PITR_RETENTION_DAYS: '0',
        },
      });
      expect(zeroRetention.status).toBe(1);
      expect(zeroRetention.stdout).toContain(
        'invalid: DOCKFLOW_PITR_RETENTION_DAYS must be a positive integer',
      );
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });

  test('render-only fails closed on an unrendered placeholder value', () => {
    const out = mkdtempSync(path.join(tmpdir(), 'ops-render-'));
    try {
      const result = spawnSync('sh', [ensureStack, '--render-only', out], {
        encoding: 'utf8',
        env: {
          ...process.env,
          HOME: '/home/alice',
          DOCKFLOW_HOME: '/home/@DOCKFLOW_HOME@',
          DOCKFLOW_BUN_BIN: '/home/alice/.bun/bin/bun',
          DOCKFLOW_EGRESS_PROXY: '',
        },
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('unrendered placeholder @DOCKFLOW_HOME@');
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  }, 60_000);
});

/** Production serving (PLAN row 26): DOCKFLOW_SERVING_MODE=production
 * renders no dev client unit and NODE_ENV=production on the API
 * (which serves dist/ same-origin), dev stays the HMR default, and
 * the setup check fails closed on a bad mode or a production host
 * with no public origin. */
describe('production serving mode (PLAN row 26)', () => {
  function render(
    mode: string,
    extraEnv: Record<string, string> = {},
  ): {
    dev: Record<string, Record<string, string[]>> | null;
    api: Record<string, Record<string, string[]>>;
    tunnel: Record<string, Record<string, string[]>>;
  } {
    const out = mkdtempSync(path.join(tmpdir(), 'ops-render-mode-'));
    try {
      const env: Record<string, string | undefined> = {
        ...process.env,
        HOME: '/home/alice',
        DOCKFLOW_HOME: '/home/alice',
        DOCKFLOW_BUN_BIN: '/home/alice/.bun/bin/bun',
        DOCKFLOW_SERVING_MODE: mode,
        DOCKFLOW_PUBLIC_URL: 'https://dockflow.example.ts.net:8443',
        ...extraEnv,
      };
      // Derivation tests must not inherit a tunnel/API port from the
      // host running the suite.
      if (!('DOCKFLOW_TUNNEL_LOCAL_PORT' in extraEnv)) delete env.DOCKFLOW_TUNNEL_LOCAL_PORT;
      if (!('DOCKFLOW_API_PORT' in extraEnv)) delete env.DOCKFLOW_API_PORT;
      const result = spawnSync('sh', [ensureStack, '--render-only', out], {
        encoding: 'utf8',
        env,
      });
      expect(result.status).toBe(0);
      const devUnit = path.join(out, 'dockflow-dev.service');
      return {
        dev: existsSync(devUnit) ? parseUnit(readFileSync(devUnit, 'utf8')) : null,
        api: parseUnit(readFileSync(path.join(out, 'dockflow-api.service'), 'utf8')),
        tunnel: parseUnit(readFileSync(path.join(out, 'dockflow-tunnel.service'), 'utf8')),
      };
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  }

  test('production renders no dev client unit, API in production mode', () => {
    const { dev, api } = render('production');
    expect(dev).toBeNull();
    expect(unitEnvironment(api).NODE_ENV).toBe('production');
  }, 60_000);

  test('dev mode keeps the HMR dev server unit', () => {
    const { dev, api } = render('dev');
    expect(dev?.Service?.ExecStart).toEqual(['/home/alice/.bun/bin/bun run dev']);
    expect(unitEnvironment(api).NODE_ENV).toBe('development');
  }, 60_000);

  test('tunnel local port derives to the serving port per mode', () => {
    // Production has no dev client on 5173: the tunnel must forward
    // to the API port that serves dist/ same-origin.
    expect(unitEnvironment(render('production').tunnel).DOCKFLOW_TUNNEL_LOCAL_PORT).toBe('3001');
    expect(unitEnvironment(render('dev').tunnel).DOCKFLOW_TUNNEL_LOCAL_PORT).toBe('5173');
    // A custom API port is mirrored into the production derivation.
    expect(
      unitEnvironment(render('production', { DOCKFLOW_API_PORT: '4001' }).tunnel)
        .DOCKFLOW_TUNNEL_LOCAL_PORT,
    ).toBe('4001');
    // An explicit tunnel port always wins over the derivation.
    expect(
      unitEnvironment(render('production', { DOCKFLOW_TUNNEL_LOCAL_PORT: '5173' }).tunnel)
        .DOCKFLOW_TUNNEL_LOCAL_PORT,
    ).toBe('5173');
  }, 60_000);

  test('setup check refuses a bad mode and production without a public origin', () => {
    const home = mkdtempSync(path.join(tmpdir(), 'ops-home-mode-'));
    try {
      const envFile = path.join(home, '.env');
      writeFileSync(envFile, 'placeholder=1\n');
      const baseEnv = {
        ...process.env,
        HOME: home,
        DOCKFLOW_HOME: home,
        DOCKFLOW_ENV_FILE: envFile,
      };
      const badMode = spawnSync('sh', [ensureStack, '--check'], {
        encoding: 'utf8',
        env: { ...baseEnv, DOCKFLOW_SERVING_MODE: 'prod', DOCKFLOW_PUBLIC_URL: '' },
      });
      expect(badMode.status).toBe(1);
      expect(badMode.stdout).toContain('invalid: DOCKFLOW_SERVING_MODE');

      const noOrigin = spawnSync('sh', [ensureStack, '--check'], {
        encoding: 'utf8',
        env: { ...baseEnv, DOCKFLOW_SERVING_MODE: 'production', DOCKFLOW_PUBLIC_URL: '' },
      });
      expect(noOrigin.status).toBe(1);
      expect(noOrigin.stdout).toContain('production serving requires DOCKFLOW_PUBLIC_URL');

      const good = spawnSync('sh', [ensureStack, '--check'], {
        encoding: 'utf8',
        env: {
          ...baseEnv,
          DOCKFLOW_SERVING_MODE: 'production',
          DOCKFLOW_PUBLIC_URL: 'https://dockflow.example.ts.net:8443',
        },
      });
      expect(good.status).toBe(0);
      expect(good.stdout).toContain('mode=production');

      const badTunnelPort = spawnSync('sh', [ensureStack, '--check'], {
        encoding: 'utf8',
        env: {
          ...baseEnv,
          DOCKFLOW_SERVING_MODE: 'production',
          DOCKFLOW_PUBLIC_URL: 'https://dockflow.example.ts.net:8443',
          DOCKFLOW_TUNNEL_LOCAL_PORT: '70000',
        },
      });
      expect(badTunnelPort.status).toBe(1);
      expect(badTunnelPort.stdout).toContain(
        'invalid: DOCKFLOW_TUNNEL_LOCAL_PORT must be a port number 1-65535',
      );
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });
});
