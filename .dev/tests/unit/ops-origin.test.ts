// biome-ignore-all lint/style/useNamingConvention: env var names are the fixture
import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = path.join(import.meta.dir, '../../..');
const ensureStack = path.join(root, '.dev/ops/ensure-stack.sh');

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
      const api = readFileSync(path.join(out, 'dockflow-api.service'), 'utf8');
      expect(api).toContain('Environment=HOME=/home/alice');
      expect(api).toContain('Environment=PUBLIC_URL=https://dockflow.example.ts.net:8443');
      expect(api).toContain('ExecStart=/home/alice/.bun/bin/bun run server');
      expect(api).toContain('Environment=HTTPS_PROXY=\n');
      const pitr = readFileSync(path.join(out, 'dockflow-pitr.service'), 'utf8');
      expect(pitr).toContain(
        'Environment=DOCKFLOW_PITR_DIR=/home/alice/workspace/backups/dockflow-pitr',
      );
      expect(pitr).toContain('.dev/scripts/pitr.ts base-backup');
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
  function render(mode: string): { dev: string | null; api: string } {
    const out = mkdtempSync(path.join(tmpdir(), 'ops-render-mode-'));
    try {
      const result = spawnSync('sh', [ensureStack, '--render-only', out], {
        encoding: 'utf8',
        env: {
          ...process.env,
          HOME: '/home/alice',
          DOCKFLOW_HOME: '/home/alice',
          DOCKFLOW_BUN_BIN: '/home/alice/.bun/bin/bun',
          DOCKFLOW_SERVING_MODE: mode,
          DOCKFLOW_PUBLIC_URL: 'https://dockflow.example.ts.net:8443',
        },
      });
      expect(result.status).toBe(0);
      const devUnit = path.join(out, 'dockflow-dev.service');
      return {
        dev: existsSync(devUnit) ? readFileSync(devUnit, 'utf8') : null,
        api: readFileSync(path.join(out, 'dockflow-api.service'), 'utf8'),
      };
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  }

  test('production renders no dev client unit, API in production mode', () => {
    const { dev, api } = render('production');
    expect(dev).toBeNull();
    expect(api).toContain('Environment=NODE_ENV=production');
  }, 60_000);

  test('dev mode keeps the HMR dev server unit', () => {
    const { dev, api } = render('dev');
    expect(dev).toContain('ExecStart=/home/alice/.bun/bin/bun run dev');
    expect(api).toContain('Environment=NODE_ENV=development');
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
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });
});
