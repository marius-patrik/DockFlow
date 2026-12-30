import { mutationConfig } from './mutation-config';
import { MUTATION_REQUIRED_PACKAGES, type MutationStatus } from './mutation-status';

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
