import { describe, expect, test } from 'bun:test';
import {
  LAUNCH_PROPERTIES,
  LAUNCH_SNIPPETS,
  launchDiagnostics,
  launchHover,
  launchKeyCompletions,
  launchSchema,
  launchSnippet,
  launchValueCompletions,
} from '../../../packages/client/src/lib/debug-launch-intellisense';

describe('launch.json IntelliSense (vscode.md §12)', () => {
  test('root completions: required first, existing keys excluded, prefix filters', () => {
    const all = launchKeyCompletions('root');
    expect(all.map((item) => item.key)).toEqual([
      'configurations',
      'version',
      'compounds',
      'inputs',
    ]);
    expect(all[0]?.required).toBe(true);
    expect(all[0]?.insertText).toContain('"configurations":');
    expect(
      launchKeyCompletions('root', { existingKeys: ['version', 'configurations'] }).map(
        (item) => item.key,
      ),
    ).toEqual(['compounds', 'inputs']);
    expect(launchKeyCompletions('root', { prefix: 'IN' }).map((item) => item.key)).toEqual([
      'inputs',
    ]);
    expect(launchKeyCompletions('root', { prefix: 'zzz' })).toEqual([]);
  });

  test('configuration completions narrow by request kind once known', () => {
    const launch = launchKeyCompletions('configuration', { request: 'launch' }).map(
      (item) => item.key,
    );
    expect(launch).toEqual([
      'name',
      'request',
      'type',
      'args',
      'cwd',
      'debugServer',
      'env',
      'envFile',
      'postDebugTask',
      'preLaunchTask',
      'presentation',
      'program',
      'stopOnEntry',
    ]);
    const attach = launchKeyCompletions('configuration', { request: 'attach' }).map(
      (item) => item.key,
    );
    expect(attach).toEqual([
      'name',
      'request',
      'type',
      'address',
      'debugServer',
      'port',
      'postDebugTask',
      'preLaunchTask',
      'presentation',
      'processId',
    ]);
    // Request not typed yet: both kinds still offered.
    const unknown = launchKeyCompletions('configuration').map((item) => item.key);
    expect(unknown).toContain('program');
    expect(unknown).toContain('processId');
  });

  test('type-specific keys only offered for their debug type', () => {
    const generic = launchKeyCompletions('configuration', { request: 'launch' }).map(
      (item) => item.key,
    );
    expect(generic).toEqual([
      'name',
      'request',
      'type',
      'args',
      'cwd',
      'debugServer',
      'env',
      'envFile',
      'postDebugTask',
      'preLaunchTask',
      'presentation',
      'program',
      'stopOnEntry',
    ]);
    const node = launchKeyCompletions('configuration', {
      request: 'launch',
      debugType: 'node',
    }).map((item) => item.key);
    expect(node).toEqual([
      'name',
      'request',
      'type',
      'args',
      'cwd',
      'debugServer',
      'env',
      'envFile',
      'outFiles',
      'postDebugTask',
      'preLaunchTask',
      'presentation',
      'program',
      'runtimeArgs',
      'runtimeExecutable',
      'skipFiles',
      'stopOnEntry',
    ]);
    const go = launchKeyCompletions('configuration', {
      request: 'launch',
      debugType: 'go',
    }).map((item) => item.key);
    expect(go).toEqual([
      'name',
      'request',
      'type',
      'args',
      'cwd',
      'debugServer',
      'env',
      'envFile',
      'mode',
      'postDebugTask',
      'preLaunchTask',
      'presentation',
      'program',
      'stopOnEntry',
    ]);
  });

  test('compound, input and presentation contexts have their own keys', () => {
    expect(launchKeyCompletions('compound').map((item) => item.key)).toEqual([
      'configurations',
      'name',
      'preLaunchTask',
      'presentation',
      'stopAll',
    ]);
    expect(launchKeyCompletions('input').map((item) => item.key)).toContain('password');
    expect(launchKeyCompletions('presentation').map((item) => item.key)).toEqual([
      'group',
      'hidden',
      'order',
    ]);
  });

  test('value completions: enums, debug types, prefix, free-form and unknown keys', () => {
    expect(launchValueCompletions('configuration', 'request')).toEqual(['launch', 'attach']);
    expect(launchValueCompletions('configuration', 'request', 'at')).toEqual(['attach']);
    expect(launchValueCompletions('input', 'type')).toEqual([
      'promptString',
      'pickString',
      'command',
    ]);
    expect(launchValueCompletions('root', 'version')).toEqual(['0.2.0']);
    expect(launchValueCompletions('configuration', 'type', 'no')).toEqual(['node']);
    expect(launchValueCompletions('configuration', 'type')).toContain('debugpy');
    expect(launchValueCompletions('configuration', 'name')).toEqual([]);
    expect(launchValueCompletions('configuration', 'nope')).toEqual([]);
  });

  test('hover documents type, requirement, enum and scope; unknown key is null', () => {
    const request = launchHover('configuration', 'request');
    expect(request).toContain('**request** (enum, required)');
    expect(request).toContain('`launch`');
    const program = launchHover('configuration', 'program');
    expect(program).toContain('Only for `"request": "launch"`');
    const skip = launchHover('configuration', 'skipFiles');
    expect(skip).toContain('`node`');
    expect(launchHover('configuration', 'adapterSpecificKey')).toBeNull();
    expect(launchHover('root', 'program')).toBeNull();
  });

  test('diagnostics: unknown warns, wrong type/enum/request/type error by name', () => {
    expect(
      launchDiagnostics('configuration', {
        name: 'App',
        type: 'node',
        request: 'launch',
        program: 'index.js',
        skipFiles: ['<node_internals>/**'],
      }),
    ).toEqual([]);
    const diagnostics = launchDiagnostics('configuration', {
      name: 'App',
      type: 'node',
      request: 'sideways',
      program: 42,
      processId: '1234',
      justMyCode: true,
      adapterKey: true,
    });
    // request itself is invalid, so request-kind narrowing cannot fire.
    expect(diagnostics.map((entry) => [entry.key, entry.code, entry.severity])).toEqual([
      ['request', 'invalid-enum-value', 'error'],
      ['program', 'wrong-type', 'error'],
      ['justMyCode', 'wrong-debug-type', 'error'],
      ['adapterKey', 'unknown-property', 'warning'],
    ]);
    expect(
      launchDiagnostics('configuration', {
        name: 'App',
        type: 'node',
        request: 'attach',
        program: 'index.js',
        env: { appEnv: '1' },
      }).map((entry) => entry.code),
    ).toEqual(['wrong-request-kind', 'wrong-request-kind']);
    expect(launchDiagnostics('root', { version: '0.2.0', configurations: {} })).toEqual([
      expect.objectContaining({ key: 'configurations', code: 'wrong-type' }),
    ]);
    expect(launchDiagnostics('presentation', { order: 'first' })[0]?.message).toContain(
      'must be a number, not string',
    );
  });

  test('schema is generated from the catalogue and stays adapter-open', () => {
    const schema = launchSchema('configuration') as {
      properties: Record<string, { type: string; enum?: string[] }>;
      required: string[];
      additionalProperties: boolean;
    };
    expect(schema.required).toEqual(['name', 'type', 'request']);
    expect(schema.additionalProperties).toBe(true);
    expect(schema.properties.request?.enum).toEqual(['launch', 'attach']);
    expect(Object.keys(schema.properties).sort()).toEqual(
      LAUNCH_PROPERTIES.configuration.map((property) => property.key).sort(),
    );
    const root = launchSchema('root') as { required: string[] };
    expect(root.required).toEqual(['version', 'configurations']);
  });

  test('snippets carry tabstops and unknown ids refuse by null', () => {
    expect(LAUNCH_SNIPPETS.map((snippet) => snippet.id)).toEqual([
      'node-launch',
      'node-attach',
      'chrome-launch',
      'compound',
      'input-prompt',
    ]);
    for (const snippet of LAUNCH_SNIPPETS) {
      expect(snippet.body).toContain('${1');
      expect(snippet.body).toContain('$0');
      expect(launchSnippet(snippet.id)).toBe(snippet);
    }
    expect(launchSnippet('node-launch')?.body).toContain('"request": "launch"');
    expect(launchSnippet('cobol-launch')).toBeNull();
  });

  test('catalogue invariant: unique keys per context, enums have values', () => {
    for (const properties of Object.values(LAUNCH_PROPERTIES)) {
      const keys = properties.map((property) => property.key);
      expect(new Set(keys).size).toBe(keys.length);
      for (const property of properties) {
        expect(property.description.endsWith('.')).toBe(true);
        expect(property.valueSnippet.length).toBeGreaterThan(0);
        if (property.type === 'enum') {
          expect(property.enumValues?.length ?? 0).toBeGreaterThan(0);
        }
      }
    }
  });
});
