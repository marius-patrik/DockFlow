import { mutationConfig } from './mutation-config';
import { mutationDependencyDeclared } from './mutation-dependency-declared';
import {
  MUTATION_REQUIRED_PACKAGES,
  type MutationProbe,
  type MutationState,
  type MutationStatus,
} from './mutation-status';

export function mutationTestingStatus(packageJson: unknown, probe?: MutationProbe): MutationStatus {
  const declaredVersion = mutationDependencyDeclared(packageJson);
  const declared = declaredVersion !== null;
  const state: MutationState = !declared
    ? 'not-declared'
    : probe === undefined
      ? 'declared-unverified'
      : probe.packagePresent
        ? 'ready'
        : 'declared-not-installed';
  const installed = state === 'ready' || state === 'declared-unverified';
  const detail =
    state === 'not-declared'
      ? 'Stryker not installed: @stryker-mutator/core is missing from package.json (ADR-0038). Config is ready in stryker.config.json; no mutation score is claimed.'
      : state === 'declared-not-installed'
        ? `Stryker declared (${declaredVersion}) but not present in node_modules; run bun install --frozen-lockfile. Failing closed: no registry fetch, no mutation score is claimed.`
        : 'Stryker installed; run via bun run test:mutation (heavy-gate it locally).';
  return {
    installed,
    declared,
    declaredVersion,
    state,
    detail,
    requiredPackages: [...MUTATION_REQUIRED_PACKAGES],
    config: mutationConfig(),
  };
}

