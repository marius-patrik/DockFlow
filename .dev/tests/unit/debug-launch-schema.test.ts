import { describe, expect, test } from 'bun:test';
import {
  LAUNCH_PROPERTIES,
  launchCompletions,
  launchHover,
  launchJsonSchema,
  launchKeySuggestion,
  launchSnippets,
  validateLaunchSchema,
} from '../../../packages/client/src/lib/debug-launch-schema';

const validLaunchJson = {
  version: '0.2.0',
  configurations: [
    {
      name: 'Launch app',
      type: 'node',
      request: 'launch',
      program: '$' + '{workspaceFolder}/src/main.ts',
      args: ['--port', '3000'],
      env: Object.fromEntries([['NODE_ENV', 'development']]),
      console: 'integratedTerminal',
      stopOnEntry: false,
      // Adapter-specific attributes stay legal, as in VS Code.
      skipFiles: ['<node_internals>/**'],
      presentation: { group: 'app', order: 1, hidden: false },
    },
    { name: 'Attach', type: 'node', request: 'attach', processId: 4242, port: 9229 },
  ],
  compounds: [{ name: 'Both', configurations: ['Launch app', 'Attach'], stopAll: true }],
  inputs: [
    { id: 'port', type: 'promptString', description: 'Port', default: '3000' },
    { id: 'mode', type: 'pickString', options: ['dev', 'prod'], default: 'dev' },
  ],
};

describe('launch.json schema + IntelliSense (VS Code debug parity)', () => {
  test('schema requires version/configurations and references definitions', () => {
    const schema = launchJsonSchema();
    expect(schema.$schema).toBe('http://json-schema.org/draft-07/schema#');
    expect(schema.required).toEqual(['version', 'configurations']);
    expect(schema.additionalProperties).toBe(false);
    const properties = schema.properties as Record<string, Record<string, unknown>>;
    expect(properties.version?.enum).toEqual(['0.2.0']);
    expect(properties.configurations?.items).toEqual({ $ref: '#/definitions/configuration' });
    expect(properties.compounds?.items).toEqual({ $ref: '#/definitions/compound' });
    expect(properties.inputs?.items).toEqual({ $ref: '#/definitions/input' });
    const definitions = schema.definitions as Record<string, Record<string, unknown>>;
    expect(definitions.configuration?.required).toEqual(['name', 'type', 'request']);
    // Adapter attributes are allowed on configurations, refused elsewhere.
    expect(definitions.configuration?.additionalProperties).toBe(true);
    expect(definitions.compound?.additionalProperties).toBe(false);
    expect(definitions.input?.additionalProperties).toBe(false);
    const configProps = definitions.configuration?.properties as Record<
      string,
      Record<string, unknown>
    >;
    expect(configProps.request?.enum).toEqual(['launch', 'attach']);
    expect(configProps.console?.enum).toEqual([
      'internalConsole',
      'integratedTerminal',
      'externalTerminal',
    ]);
    expect(configProps.port?.minimum).toBe(1);
    expect(configProps.port?.maximum).toBe(65535);
    expect(configProps.processId?.type).toEqual(['string', 'number']);
    expect(configProps.presentation?.$ref).toBe('#/definitions/presentation');
  });

  test('every catalogue property carries hover documentation', () => {
    for (const [context, docs] of Object.entries(LAUNCH_PROPERTIES)) {
      for (const doc of docs) {
        expect(launchHover(context as keyof typeof LAUNCH_PROPERTIES, doc.name)).toEqual(doc);
        expect(doc.description.length).toBeGreaterThan(10);
      }
    }
    expect(launchHover('configuration', 'preLaunchTask')).toEqual({
      name: 'preLaunchTask',
      type: 'string',
      description: 'Task from tasks.json that runs before debugging starts.',
    });
    expect(launchHover('configuration', 'notAProperty')).toBeNull();
  });

  test('property completions skip present keys and honour the prefix', () => {
    const all = launchCompletions({
      kind: 'property',
      context: 'configuration',
      existingKeys: ['name', 'type', 'request'],
    });
    expect(all.map((entry) => entry.label)).toEqual([
      'program',
      'args',
      'cwd',
      'env',
      'envFile',
      'stopOnEntry',
      'console',
      'internalConsoleOptions',
      'preLaunchTask',
      'postDebugTask',
      'processId',
      'port',
      'address',
      'url',
      'restart',
      'timeout',
      'presentation',
    ]);
    expect(all[0]).toEqual({
      label: 'program',
      kind: 'property',
      detail: 'string',
      insertText: '"program": ',
    });
    expect(
      launchCompletions({ kind: 'property', context: 'root', prefix: 'con' }).map(
        (entry) => entry.label,
      ),
    ).toEqual(['configurations']);
    expect(
      launchCompletions({ kind: 'property', context: 'compound' }).map((entry) => entry.detail),
    ).toEqual(['string (required)', 'array (required)', 'boolean', 'string', 'object']);
  });

  test('value and variable completions offer exactly the supported sets', () => {
    expect(
      launchCompletions({ kind: 'value', context: 'configuration', property: 'request' }).map(
        (entry) => entry.label,
      ),
    ).toEqual(['launch', 'attach']);
    expect(
      launchCompletions({
        kind: 'value',
        context: 'configuration',
        property: 'console',
        prefix: 'integrated',
      }).map((entry) => entry.insertText),
    ).toEqual(['integratedTerminal']);
    expect(launchCompletions({ kind: 'variable' }).map((entry) => entry.label)).toEqual([
      '$' + '{workspaceFolder}',
      '$' + '{workspaceFolderBasename}',
      '$' + '{file}',
      '$' + '{fileBasename}',
      '$' + '{fileDirname}',
      '$' + '{fileExtname}',
      '$' + '{relativeFile}',
      '$' + '{cwd}',
      '$' + '{pathSeparator}',
      '$' + '{env:}',
      '$' + '{config:}',
      '$' + '{input:}',
    ]);
    expect(
      launchCompletions({ kind: 'variable', prefix: 'file' }).map((entry) => entry.label),
    ).toEqual([
      '$' + '{file}',
      '$' + '{fileBasename}',
      '$' + '{fileDirname}',
      '$' + '{fileExtname}',
    ]);
  });

  test('snippets insert valid JSON objects for each entry kind', () => {
    const snippets = launchSnippets();
    expect(snippets.map((entry) => entry.label)).toEqual([
      'Launch program',
      'Attach to port',
      'Compound',
      'Prompt input',
    ]);
    for (const entry of snippets) {
      expect(JSON.parse(entry.insertText)).toEqual(entry.body);
    }
    expect(snippets[0]?.body).toEqual({
      name: 'Launch program',
      type: 'node',
      request: 'launch',
      program: '$' + '{file}',
      args: [],
      cwd: '$' + '{workspaceFolder}',
      console: 'integratedTerminal',
      internalConsoleOptions: 'neverOpen',
    });
    expect(snippets[2]?.body.stopAll).toBe(true);
    // Snippet bodies are schema-clean in their own contexts.
    expect(
      validateLaunchSchema({
        version: '0.2.0',
        configurations: [snippets[0]?.body, snippets[1]?.body],
        compounds: [snippets[2]?.body],
        inputs: [snippets[3]?.body],
      }),
    ).toEqual([]);
  });

  test('a valid launch.json with adapter attributes is schema-clean', () => {
    expect(validateLaunchSchema(validLaunchJson)).toEqual([]);
    expect(validateLaunchSchema('not an object')).toEqual([]);
  });

  test('diagnostics name wrong types, bad enums and out-of-range ports', () => {
    const issues = validateLaunchSchema({
      version: '0.1.0',
      configurations: [
        {
          name: 'Broken',
          type: 'node',
          request: 'sideways',
          args: ['--ok', 42],
          env: Object.fromEntries([['PORT', 3000]]),
          console: 'nowhere',
          stopOnEntry: 'yes',
          port: 70000,
          presentation: { order: 'first', hidden: 'no' },
        },
      ],
    });
    expect(issues.map((issue) => [issue.code, issue.path])).toEqual([
      ['invalid-enum-value', 'version'],
      ['invalid-enum-value', 'configurations[0].request'],
      ['wrong-type', 'configurations[0].args'],
      ['wrong-type', 'configurations[0].env'],
      ['invalid-enum-value', 'configurations[0].console'],
      ['wrong-type', 'configurations[0].stopOnEntry'],
      ['port-out-of-range', 'configurations[0].port'],
      ['wrong-type', 'configurations[0].presentation.order'],
      ['wrong-type', 'configurations[0].presentation.hidden'],
    ]);
  });

  test('mistyped keys in fixed shapes get a did-you-mean suggestion', () => {
    const issues = validateLaunchSchema({
      version: '0.2.0',
      configuratons: [],
      compounds: [{ name: 'Both', configurations: ['A'], stopall: true }],
      inputs: [
        { id: 'mode', type: 'pickString' },
        { id: 'cmd', type: 'command' },
      ],
    });
    expect(issues.map((issue) => [issue.code, issue.path, issue.suggestion])).toEqual([
      ['unknown-key', 'configuratons', 'configurations'],
      ['unknown-key', 'compounds[0].stopall', 'stopAll'],
      ['input-missing-options', 'inputs[0].options', undefined],
      ['input-missing-command', 'inputs[1].command', undefined],
    ]);
    expect(launchKeySuggestion('configuration', 'preLaunchTaks')).toBe('preLaunchTask');
    expect(launchKeySuggestion('root', 'zzzzzz')).toBeUndefined();
  });
});
