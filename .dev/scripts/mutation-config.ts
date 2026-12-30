import type { Stryker } from '@stryker-mutator/core';
import { MUTATION_TEST_FILES } from './mutation-status';

/** Options accepted by the Stryker constructor (the local bin's engine). */
export type MutationConfig = ConstructorParameters<typeof Stryker>[0] & { $schema: string };

/** Stryker config for the critical modules named in the autonomy plan. */
export function mutationConfig(): MutationConfig {
  return {
    $schema:
      'https://raw.githubusercontent.com/stryker-mutator/stryker/master/packages/core/schema/stryker-schema.json',
    mutate: [
      'plugins/keychain/functions/keychain-crypto.ts',
      'plugins/keychain/functions/keychain-crypto/*.ts',
      'packages/lib/src/context-bus-core.ts',
      'plugins/sheet/functions/sheet-model.ts',
      'plugins/sheet/functions/sheet-model/*.ts',
      'plugins/cad/functions/solve-sketch.ts',
      'plugins/cad/functions/planegcs-primitives.ts',
      'packages/lib/src/keybindings-json/*.ts',
      'plugins/code/functions/code-profile/*.ts',
      'packages/server/src/dwg-convert.ts',
      'packages/server/src/image-ai-provider.ts',
    ],
    testRunner: 'command',
    commandRunner: { command: `bun test --bail=1 ${MUTATION_TEST_FILES.join(' ')}` },
    reporters: ['clear-text', 'progress', 'json'],
    jsonReporter: { fileName: 'reports/mutation/mutation.json' },
    coverageAnalysis: 'off',
  };
}
