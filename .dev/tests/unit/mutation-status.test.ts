import { describe, expect, test } from 'bun:test';
import {
  MUTATION_REQUIRED_PACKAGES,
  MUTATION_TEST_FILES,
  mutationConfig,
  mutationTestingStatus,
} from '../../scripts/mutation-status';

const root = new URL('../../../', import.meta.url);

describe('mutation testing adapter (PLAN row 33)', () => {
  test('absent dependency reports the exact approval ask, no fake score', () => {
    const status = mutationTestingStatus({ devDependencies: {} });
    expect(status.installed).toBe(false);
    expect(status.requiredPackages).toEqual(['@stryker-mutator/core']);
    expect(status.detail).toContain('dependency approval needed');
    expect(status.detail).toContain('no mutation score is claimed');
  });

  test('installed dependency reports ready to run', () => {
    const status = mutationTestingStatus({
      devDependencies: { '@stryker-mutator/core': '^10.0.0' },
    });
    expect(status.installed).toBe(true);
    expect(status.detail).toContain('bun run test:mutation');
  });

  test('checked-in stryker.config.json resolves to the adapter config', async () => {
    const onDisk = await Bun.file(new URL('stryker.config.json', root)).json();
    expect(onDisk).toEqual(mutationConfig());
  });

  test('config carries exactly the reporting keys, score never gated', () => {
    expect(Object.keys(mutationConfig()).sort()).toEqual([
      '$schema',
      'commandRunner',
      'coverageAnalysis',
      'jsonReporter',
      'mutate',
      'reporters',
      'testRunner',
    ]);
    expect(mutationConfig().testRunner).toBe('command');
    expect(mutationConfig().coverageAnalysis).toBe('off');
  });

  test('every mutate pattern resolves to real files in the tree', async () => {
    for (const pattern of mutationConfig().mutate) {
      const matches = await Array.fromAsync(new Bun.Glob(pattern).scan({ cwd: root.pathname }));
      expect(matches.length).toBeGreaterThan(0);
    }
  });

  test('test command runs exactly the scoped test files, all present', async () => {
    expect(mutationConfig().commandRunner.command).toBe(
      `bun test ${MUTATION_TEST_FILES.join(' ')}`,
    );
    for (const file of MUTATION_TEST_FILES) {
      expect(await Bun.file(new URL(file, root)).exists()).toBe(true);
    }
    expect(MUTATION_REQUIRED_PACKAGES).toEqual(['@stryker-mutator/core']);
  });
});
