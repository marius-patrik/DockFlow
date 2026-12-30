import { MUTATION_TEST_FILES } from './mutation-status';

/** Stryker config for the critical modules named in the autonomy plan. */
export function mutationConfig() {
  return {
    $schema:
      'https://raw.githubusercontent.com/stryker-mutator/stryker/master/packages/core/schema/stryker-schema.json',
    mutate: [
      'packages/client/src/lib/keychain-crypto.ts',
      'packages/client/src/lib/keychain-crypto/*.ts',
      'packages/lib/src/context-bus-core.ts',
      'plugins/sheet/functions/sheet-model.ts',
      'plugins/sheet/functions/sheet-model/*.ts',
      'packages/client/src/lib/cad/solve-sketch.ts',
      'packages/client/src/lib/cad/planegcs-primitives.ts',
      'plugins/preferences/functions/keybindings-json/*.ts',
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
