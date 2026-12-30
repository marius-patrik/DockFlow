import { MUTATION_TEST_FILES } from './mutation-status';

/** Stryker config for the critical modules named in the autonomy plan. */
export function mutationConfig() {
  return {
    $schema:
      'https://raw.githubusercontent.com/stryker-mutator/stryker/master/packages/core/schema/stryker-schema.json',
    mutate: [
      'packages/client/src/lib/keychain-crypto.ts',
      'packages/client/src/lib/keychain-crypto/*.ts',
      'packages/client/src/lib/context-bus-core.ts',
      'packages/client/src/lib/sheet-model.ts',
      'packages/client/src/lib/sheet-model/*.ts',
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
