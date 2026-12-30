import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = path.join(import.meta.dir, '../../..');
const ensureStack = path.join(root, '.dev/ops/ensure-stack.sh');
const hostSh = path.join(root, '.dev/ops/host/dockflow-host.sh');
const hostPs1 = readFileSync(path.join(root, '.dev/ops/host/dockflow-host.ps1'), 'utf8');

/** PLAN row 102 prep: ops entry points fail closed on arguments. An
 * unknown ensure-stack flag must never fall through to install + start,
 * and an unknown host command must never fall through to status. */
describe('ops argument validation fails closed (PLAN row 102)', () => {
  test('ensure-stack rejects unknown, extra, and incomplete arguments with exit 2', () => {
    const cases: string[][] = [
      ['--bogus'],
      ['install'],
      [''],
      ['--check', 'extra'],
      ['--hygiene-only', 'extra'],
      ['--render-only'],
      ['--render-only', ''],
      ['--render-only', '/tmp/out', 'extra'],
      ['--check', '--hygiene-only'],
    ];
    for (const args of cases) {
      const result = spawnSync('sh', [ensureStack, ...args], { encoding: 'utf8' });
      expect(result.status).toBe(2);
      expect(result.stderr).toContain('unknown argument');
      expect(result.stderr).toContain(
        'usage: ensure-stack.sh [--check|--hygiene-only|--render-only DIR]',
      );
      expect(result.stdout).toBe('');
    }
  });

  test('ensure-stack still accepts the documented --check form', () => {
    const home = mkdtempSync(path.join(tmpdir(), 'ops-args-home-'));
    try {
      const envFile = path.join(home, '.env');
      writeFileSync(envFile, 'placeholder=1\n');
      const result = spawnSync('sh', [ensureStack, '--check'], {
        encoding: 'utf8',
        env: {
          ...process.env,
          HOME: home,
          DOCKFLOW_HOME: home,
          DOCKFLOW_ENV_FILE: envFile,
          DOCKFLOW_PUBLIC_URL: 'https://dockflow.example.ts.net:8443',
        },
      });
      expect(result.status).toBe(0);
      expect(result.stdout).toContain('setup check ok');
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });

  test('dockflow-host.sh rejects unknown commands before creating its log dir', () => {
    const fixture = mkdtempSync(path.join(tmpdir(), 'ops-host-args-'));
    try {
      const hostDir = path.join(fixture, '.dev/ops/host');
      mkdirSync(hostDir, { recursive: true });
      const script = path.join(hostDir, 'dockflow-host.sh');
      copyFileSync(hostSh, script);
      const cases: string[][] = [
        ['bogus'],
        [''],
        ['status', 'dev', 'extra'],
        ['status', ''],
        ['--help'],
      ];
      for (const args of cases) {
        const result = spawnSync('sh', [script, ...args], { encoding: 'utf8' });
        expect(result.status).toBe(2);
        expect(result.stderr).toContain('usage: dockflow-host.sh <install|start|stop|restart|');
        expect(existsSync(path.join(fixture, 'data/host-logs'))).toBe(false);
      }
      // A documented command is still accepted and dispatched: stop with
      // no pid files is a clean no-op inside the fixture checkout.
      const stop = spawnSync('sh', [script, 'stop'], { encoding: 'utf8' });
      expect(stop.status).toBe(0);
      expect(existsSync(path.join(fixture, 'data/host-logs'))).toBe(true);
    } finally {
      rmSync(fixture, { recursive: true, force: true });
    }
  });

  test('dockflow-host.ps1 validates the command at binding and in the switch', () => {
    // Parsed PowerShell: attributes, ValidateSet, param defaults,
    // switch arms and the default arm's error + exit code.
    const attributes = [...hostPs1.matchAll(/^\s*\[(\w+)(?:\(([^)]*)\))?\]/gm)].map((match) => ({
      name: match[1],
      args: match[2] ?? '',
    }));
    expect(attributes.map((attribute) => attribute.name)).toContain('CmdletBinding');
    const validateSet = attributes.find((attribute) => attribute.name === 'ValidateSet');
    expect([...(validateSet?.args.matchAll(/'([^']+)'/g) ?? [])].map((match) => match[1])).toEqual([
      'install',
      'start',
      'stop',
      'restart',
      'status',
      'update',
      'watchdog',
      'supervise',
      'autostart',
      'no-autostart',
      'seed-e2e',
    ]);
    const defaults = new Map(
      [...hostPs1.matchAll(/\[string\]\$(\w+) = '([^']*)'/g)].map(
        (match) => [match[1], match[2]] as const,
      ),
    );
    expect([...defaults]).toEqual([
      ['Command', 'status'],
      ['Branch', 'dev'],
    ]);
    const arms = [...hostPs1.matchAll(/^\s*'([\w-]+)'\s*\{/gm)].map((match) => match[1]);
    expect(arms).toEqual([
      'install',
      'start',
      'stop',
      'restart',
      'supervise',
      'update',
      'watchdog',
      'seed-e2e',
      'autostart',
      'no-autostart',
      'status',
    ]);
    const lines = hostPs1.split('\n').map((line) => line.trim());
    const defaultAt = lines.indexOf('default {');
    expect(lines.slice(defaultAt, defaultAt + 5)).toEqual([
      'default {',
      '[Console]::Error.WriteLine("unknown command: $Command")',
      "[Console]::Error.WriteLine('usage: dockflow-host.ps1 <install|start|stop|restart|status|update|watchdog|supervise|autostart|no-autostart|seed-e2e> [branch] [-Apply] [-ConfirmLiveHost]')",
      'exit 2',
      '}',
    ]);
  });
});
