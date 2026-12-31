import { describe, expect, test } from 'bun:test';
import { mutationConfig } from '../../scripts/mutation-config';
import { mutationDependencyDeclared } from '../../scripts/mutation-dependency-declared';
import { MUTATION_REQUIRED_PACKAGES, MUTATION_TEST_FILES } from '../../scripts/mutation-status';
import { mutationTestingStatus } from '../../scripts/mutation-testing-status';

const root = new URL('../../../', import.meta.url);

describe('mutation testing adapter (ADR-0038)', () => {
  test('absent dependency reports the exact approval ask, no fake score', () => {
    const status = mutationTestingStatus({ devDependencies: {} });
    expect(status.installed).toBe(false);
    expect(status.requiredPackages).toEqual(['@stryker-mutator/core']);
    expect(status.detail).toContain('@stryker-mutator/core is missing');
    expect(status.detail).toContain('no mutation score is claimed');
  });

  test('root package.json carries the approved Stryker dependency', async () => {
    const packageJson = await Bun.file(new URL('package.json', root)).json();
    expect(packageJson.devDependencies?.['@stryker-mutator/core']).toBeDefined();
    expect(mutationTestingStatus(packageJson).installed).toBe(true);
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
    for (const pattern of mutationConfig().mutate!) {
      const matches = await Array.fromAsync(
        new Bun.Glob(pattern as string).scan({ cwd: root.pathname }),
      );
      expect(matches.length).toBeGreaterThan(0);
    }
  });

  test('test command runs exactly the scoped test files, all present', async () => {
    expect(mutationConfig().commandRunner!.command).toBe(
      `bun test --bail=1 ${MUTATION_TEST_FILES.join(' ')}`,
    );
    for (const file of MUTATION_TEST_FILES) {
      expect(await Bun.file(new URL(file, root)).exists()).toBe(true);
    }
    expect(MUTATION_REQUIRED_PACKAGES).toEqual(['@stryker-mutator/core']);
  });

  test('empty devDependencies entry does not shadow a real declaration', () => {
    const pkg = {
      devDependencies: { '@stryker-mutator/core': '' },
      dependencies: { '@stryker-mutator/core': '^10.0.0' },
    };
    expect(mutationDependencyDeclared(pkg)).toBe('^10.0.0');
    expect(mutationTestingStatus(pkg).declared).toBe(true);
  });

  test('blank, unpinned and non-string specs are not a declaration', () => {
    for (const spec of ['', '  ', '*', 'latest', 'x', 10, null]) {
      const pkg = { devDependencies: { '@stryker-mutator/core': spec } };
      expect(mutationDependencyDeclared(pkg)).toBeNull();
      const status = mutationTestingStatus(pkg);
      expect(status.state).toBe('not-declared');
      expect(status.installed).toBe(false);
      expect(status.declaredVersion).toBeNull();
    }
    expect(mutationDependencyDeclared(null)).toBeNull();
    expect(mutationDependencyDeclared('nope')).toBeNull();
    expect(mutationDependencyDeclared({ devDependencies: [] })).toBeNull();
  });

  test('declared but absent from node_modules fails closed, no fake ready', () => {
    const status = mutationTestingStatus(
      { devDependencies: { '@stryker-mutator/core': '^10.0.0' } },
      { packagePresent: false },
    );
    expect(status.declared).toBe(true);
    expect(status.declaredVersion).toBe('^10.0.0');
    expect(status.state).toBe('declared-not-installed');
    expect(status.installed).toBe(false);
    expect(status.detail).toContain('not present in node_modules');
    expect(status.detail).toContain('no mutation score is claimed');
  });

  test('declared and present in node_modules is the only ready state', () => {
    const status = mutationTestingStatus(
      { devDependencies: { '@stryker-mutator/core': ' ^10.0.0 ' } },
      { packagePresent: true },
    );
    expect(status.state).toBe('ready');
    expect(status.installed).toBe(true);
    expect(status.declaredVersion).toBe('^10.0.0');
  });

  test('scoped command exercises the mutated CAD solver targets', async () => {
    // cad/solve-sketch.ts and cad/planegcs-primitives.ts are in the
    // mutate scope, but cad-sketch-geometry.test.ts imports neither:
    // planegcs-primitives.test.ts is the only scoped test reaching
    // them (primitives directly, solveSketch directly and via the
    // server planegcs wrapper). Dropping it would leave every CAD
    // mutant surviving untested while the score still reports.
    expect(mutationConfig().mutate).toContain('plugins/cad/functions/solve-sketch.ts');
    expect(mutationConfig().mutate).toContain('plugins/cad/functions/planegcs-primitives.ts');
    expect(MUTATION_TEST_FILES).toContain('./.dev/tests/unit/planegcs-primitives.test.ts');
    const cadImports = (
      await Bun.file(new URL('.dev/tests/unit/planegcs-primitives.test.ts', root)).text()
    )
      .split('\n')
      .filter((line) => line.startsWith('import '));
    expect(cadImports).toContain(
      "import { planegcsPrimitives } from '@dockflow/plugin-cad/functions/planegcs-primitives';",
    );
    expect(cadImports).toContain(
      "import { measureDimension, solveSketch } from '@dockflow/plugin-cad/functions/solve-sketch';",
    );
  });
});
