/**
 * Mutation testing status/adapter (autonomy plan: Stryker nightly on
 * critical modules; decision record ADR-0038, proposed).
 *
 * Stryker is a dependency decision for the maintainer and is not
 * installed yet, so this adapter states that plainly (exit 2, no
 * mutation score claimed) and carries the ready-to-use config; the
 * moment `@stryker-mutator/core` lands in devDependencies (approved),
 * the same command (`bun run test:mutation`) runs it against the
 * checked-in `stryker.config.json`, which a unit test keeps identical
 * to `mutationConfig()` below.
 *
 * Scope principle: mutate only pure, deterministic logic where a
 * surviving mutant means a silently wrong answer — keychain crypto,
 * the context bus core, sheet calculation model, the CAD sketch
 * solver, the keybindings/code-profile parsers and serializers, and
 * the server DWG/image-provider validators — each covered by fast
 * targeted unit tests. The command runner reruns the whole test
 * command per mutant and provides no coverage, so the command lists
 * exactly the test files covering the scope, never the full suite.
 *
 * The mutation score is reported, never gated: no thresholds, no
 * ratchet, no arbitrary number to reach. Surviving mutants are read
 * as a list of untested behaviours and fixed by adding tests.
 */
export interface MutationStatus {
  installed: boolean;
  detail: string;
  requiredPackages: string[];
  config: ReturnType<typeof mutationConfig>;
}

/** The one package approval covers; the command runner ships in core. */
export const MUTATION_REQUIRED_PACKAGES = ['@stryker-mutator/core'];

/** Test files covering the mutation scope, run per mutant. */
export const MUTATION_TEST_FILES = [
  './.dev/tests/unit/keychain-crypto.test.ts',
  './.dev/tests/unit/context-bus-helpers.test.ts',
  './.dev/tests/unit/sheet-calculation.test.ts',
  './.dev/tests/unit/cad-sketch-geometry.test.ts',
  './.dev/tests/unit/keybindings-json.test.ts',
  './.dev/tests/unit/code-profile.test.ts',
  './.dev/tests/unit/dwg-convert.test.ts',
  './.dev/tests/unit/todo-odd-format-media.test.ts',
];

/** Stryker config for the critical modules named in the autonomy plan. */
export function mutationConfig() {
  return {
    $schema:
      'https://raw.githubusercontent.com/stryker-mutator/stryker/master/packages/core/schema/stryker-schema.json',
    mutate: [
      'packages/client/src/lib/keychain-crypto.ts',
      'packages/client/src/lib/keychain-crypto/*.ts',
      'packages/client/src/lib/context-bus-core.ts',
      'plugins/sheet/functions/sheet-model.ts',
      'plugins/sheet/functions/sheet-model/*.ts',
      'packages/client/src/lib/cad/solve-sketch.ts',
      'packages/client/src/lib/cad/planegcs-primitives.ts',
      'packages/client/src/lib/keybindings-json/*.ts',
      'packages/client/src/lib/code-profile/*.ts',
      'packages/server/src/dwg-convert.ts',
      'packages/server/src/image-ai-provider.ts',
    ],
    testRunner: 'command',
    commandRunner: { command: `bun test ${MUTATION_TEST_FILES.join(' ')}` },
    reporters: ['clear-text', 'progress', 'json'],
    jsonReporter: { fileName: 'reports/mutation/mutation.json' },
    coverageAnalysis: 'off',
  };
}

export function mutationTestingStatus(packageJson: {
  devDependencies?: Record<string, string>;
  dependencies?: Record<string, string>;
}): MutationStatus {
  const installed = Boolean(
    packageJson.devDependencies?.['@stryker-mutator/core'] ??
      packageJson.dependencies?.['@stryker-mutator/core'],
  );
  return {
    installed,
    detail: installed
      ? 'Stryker installed; run via bun run test:mutation (heavy-gate it locally).'
      : 'Stryker not installed: dependency approval needed (@stryker-mutator/core, ADR-0038). Config is ready in stryker.config.json; no mutation score is claimed.',
    requiredPackages: [...MUTATION_REQUIRED_PACKAGES],
    config: mutationConfig(),
  };
}

if (import.meta.main) {
  const packageJson = await Bun.file(new URL('../../package.json', import.meta.url)).json();
  const status = mutationTestingStatus(packageJson);
  console.log(JSON.stringify(status, null, 2));
  if (!status.installed) process.exit(2);
  const proc = Bun.spawnSync(['bun', 'x', 'stryker', 'run'], {
    stdout: 'inherit',
    stderr: 'inherit',
  });
  process.exit(proc.exitCode ?? 1);
}
