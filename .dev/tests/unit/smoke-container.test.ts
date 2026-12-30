import { describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildSmokeContainerCommands } from '../../scripts/smoke-container/build-smoke-container-commands';

describe('buildSmokeContainerCommands', () => {
  const commands = buildSmokeContainerCommands({
    image: 'dockflow-smoke:test',
    databaseUrl: 'postgres://dockflow:dockflow@host.docker.internal:5432/dockflow',
    authSecret: 'test-secret',
  });

  test('builds the app image first', () => {
    expect(commands[0]).toEqual(['docker', 'build', '--tag', 'dockflow-smoke:test', '.']);
  });

  test('runs smokes in the container against the host database', () => {
    const run = commands[1] ?? [];
    expect(run.slice(0, 3)).toEqual(['docker', 'run', '--rm']);
    expect(run).toContain('host.docker.internal:host-gateway');
    expect(run).toContain(
      'DATABASE_URL=postgres://dockflow:dockflow@host.docker.internal:5432/dockflow',
    );
    expect(run).toContain('dockflow-smoke:test');
  });

  // The in-container runner is executed, not string-pinned (#577):
  // it must run every *-smoke.ts except client-smoke (headless
  // shard), report the count, and fail closed on an empty suite
  // or a failing smoke — never a green 0/0.
  const runner = (commands[1] ?? []).at(-1) ?? '';
  const runSuite = (smokes: Record<string, string>) => {
    const dir = mkdtempSync(path.join(tmpdir(), 'dockflow-smoke-container-'));
    try {
      const scripts = path.join(dir, '.dev', 'scripts');
      mkdirSync(scripts, { recursive: true });
      for (const [name, body] of Object.entries(smokes))
        writeFileSync(path.join(scripts, name), body);
      const proc = Bun.spawnSync(['bun', '-e', runner], {
        cwd: dir,
        stdout: 'pipe',
        stderr: 'pipe',
      });
      return {
        code: proc.exitCode ?? -1,
        out: proc.stdout.toString() + proc.stderr.toString(),
      };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };

  test('container runner executes the suite, client-smoke excluded', () => {
    const run = runSuite({
      'alpha-smoke.ts': "console.log('alpha ran');",
      'beta-smoke.ts': "console.log('beta ran');",
      'client-smoke.ts': 'process.exit(9);',
      'helper.ts': 'process.exit(9);',
    });
    expect(run.code).toBe(0);
    expect(run.out).toContain('alpha ran');
    expect(run.out).toContain('beta ran');
    expect(run.out).toContain('2/2 smokes passed in container');
  }, 60_000);

  test('container runner fails closed on an empty suite', () => {
    const run = runSuite({ 'client-smoke.ts': "console.log('never');" });
    expect(run.code).toBe(1);
    expect(run.out).toContain('no smoke tests found in container');
  }, 60_000);

  test('container runner fails when any smoke fails, rest still run', () => {
    const run = runSuite({
      'alpha-smoke.ts': 'process.exit(3);',
      'beta-smoke.ts': "console.log('beta ran');",
    });
    expect(run.code).toBe(1);
    expect(run.out).toContain('beta ran');
    expect(run.out).toContain('1/2 smokes passed in container');
  }, 60_000);
});
