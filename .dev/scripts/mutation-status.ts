import type { mutationConfig } from './mutation-config';
import { mutationTestingStatus } from './mutation-testing-status';

/**
 * Mutation testing status/adapter (autonomy plan: Stryker nightly on
 * critical modules; decision record ADR-0038, proposed).
 *
 * Stryker is a dependency decision for the maintainer and is not
 * installed yet, so this adapter states that plainly (exit 2, no
 * mutation score claimed) and carries the ready-to-use config; once
 * `@stryker-mutator/core` is approved, declared in package.json AND
 * present in node_modules, the same command (`bun run
 * test:mutation`) runs the local binary against the checked-in
 * `stryker.config.json`, which a unit test keeps identical to
 * `mutationConfig()` below. Declared is not installed: the CLI
 * probes node_modules and fails closed (exit 2) when the package or
 * its local `stryker` bin is missing, and it never falls back to
 * `bun x stryker`, which would fetch an unapproved, unpinned
 * package from the registry.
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
export type MutationState =
  'not-declared' | 'declared-not-installed' | 'declared-unverified' | 'ready';

export interface MutationStatus {
  /**
   * Back-compat summary: true only when a valid declaration exists
   * and, if a node_modules probe was supplied, the package is
   * actually present. The CLI always supplies the probe, so its
   * `installed` means ready to run, not merely declared.
   */
  installed: boolean;
  declared: boolean;
  /** The declared version spec, or null when not validly declared. */
  declaredVersion: string | null;
  state: MutationState;
  detail: string;
  requiredPackages: string[];
  config: ReturnType<typeof mutationConfig>;
}

export interface MutationProbe {
  /** Whether node_modules/@stryker-mutator/core is present on disk. */
  packagePresent: boolean;
}

/** The one package approval covers; the command runner ships in core. */
export const MUTATION_REQUIRED_PACKAGES = ['@stryker-mutator/core'];

/** Test files covering the mutation scope, run per mutant. */
export const MUTATION_TEST_FILES = [
  './.dev/tests/unit/keychain-crypto.test.ts',
  './.dev/tests/unit/context-bus-helpers.test.ts',
  './.dev/tests/unit/sheet-calculation.test.ts',
  './.dev/tests/unit/cad-sketch-geometry.test.ts',
  // The only test exercising the mutated CAD targets
  // (cad/solve-sketch.ts, cad/planegcs-primitives.ts): without it
  // every CAD mutant survives untested and the score lies.
  './.dev/tests/unit/planegcs-primitives.test.ts',
  './.dev/tests/unit/keybindings-json.test.ts',
  './.dev/tests/unit/code-profile.test.ts',
  './.dev/tests/unit/dwg-convert.test.ts',
  './.dev/tests/unit/todo-odd-format-media.test.ts',
];

if (import.meta.main) {
  const root = new URL('../../', import.meta.url);
  let packageJson: unknown;
  try {
    packageJson = await Bun.file(new URL('package.json', root)).json();
  } catch (error) {
    const status = mutationTestingStatus({});
    console.log(
      JSON.stringify(
        {
          ...status,
          detail: `package.json unreadable (${error instanceof Error ? error.message : String(error)}); failing closed, no mutation score is claimed.`,
        },
        null,
        2,
      ),
    );
    process.exit(2);
  }
  const packagePresent = await Bun.file(
    new URL('node_modules/@stryker-mutator/core/package.json', root),
  ).exists();
  const status = mutationTestingStatus(packageJson, { packagePresent });
  console.log(JSON.stringify(status, null, 2));
  if (status.state !== 'ready') process.exit(2);
  // Run only the locally installed bin. Never `bun x stryker`: with
  // the package absent that fetches an unapproved, unpinned package
  // from the registry instead of failing closed.
  let bin: string | null = null;
  for (const candidate of ['stryker', 'stryker.cmd', 'stryker.exe']) {
    const path = new URL(`node_modules/.bin/${candidate}`, root);
    if (await Bun.file(path).exists()) {
      bin = path.pathname;
      break;
    }
  }
  if (!bin) {
    console.error(
      'Stryker package present but node_modules/.bin/stryker is missing; failing closed, no mutation score is claimed.',
    );
    process.exit(2);
  }
  const proc = Bun.spawnSync([bin, 'run'], {
    cwd: root.pathname,
    stdout: 'inherit',
    stderr: 'inherit',
  });
  process.exit(proc.exitCode ?? 1);
}
