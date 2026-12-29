import { describe, expect, test } from 'bun:test';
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
    const script = run[run.length - 1] ?? '';
    expect(script).toContain("globSync('.dev/scripts/*-smoke.ts')");
    expect(script).toContain('client-smoke.ts');
  });
});
