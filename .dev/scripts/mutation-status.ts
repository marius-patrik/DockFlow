/**
 * Mutation testing status/adapter (autonomy plan: Stryker on diff in
 * CI + nightly on critical modules). Stryker is a dependency decision
 * for the maintainer and is not installed yet, so this adapter states
 * that plainly and carries the ready-to-use config; the moment
 * `@stryker-mutator/core` lands in devDependencies (approved), the
 * same command runs it. Never fakes a mutation score.
 */
export interface MutationStatus {
  installed: boolean;
  detail: string;
  config: ReturnType<typeof mutationConfig>;
}

/** Stryker config for the critical modules named in the autonomy plan. */
export function mutationConfig() {
  return {
    $schema:
      'https://raw.githubusercontent.com/stryker-mutator/stryker/master/packages/core/schema/stryker-schema.json',
    mutate: [
      'src/lib/cad/solve-sketch.ts',
      'src/lib/cad/planegcs-primitives.ts',
      'src/lib/keybindings-json/*.ts',
      'src/lib/code-profile/*.ts',
      'src/server/dwg-convert.ts',
      'src/server/image-ai-provider.ts',
    ],
    testRunner: 'command',
    commandRunner: { command: 'bun test ./.dev/tests/unit' },
    reporters: ['clear-text', 'progress', 'json'],
    coverageAnalysis: 'off',
    thresholds: { high: 80, low: 60, break: null },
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
      ? 'Stryker installed; run via bun x stryker run (heavy-gate it).'
      : 'Stryker not installed: dependency approval needed (@stryker-mutator/core). Config is ready in mutationConfig(); no mutation score is claimed.',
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
