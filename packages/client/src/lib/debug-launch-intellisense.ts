/**
 * launch.json schema + IntelliSense (VS Code parity §12): the
 * property catalogue behind editing `.vscode/launch.json` — key
 * completions per object context, enum value completions, hover
 * documentation, whole-configuration snippets, a generated JSON
 * schema and schema diagnostics. Pure, shared client/server; the
 * editor wiring that asks for these at a cursor position remains.
 *
 * Fail-closed where the catalogue can be certain and permissive
 * where it cannot: debug adapters contribute their own properties,
 * so an unknown configuration key is a warning ("the adapter may
 * define it"), never an error, and type-specific keys are only
 * offered once the configuration's `type` is known — offering
 * another adapter's keys would insert configuration the chosen
 * adapter silently ignores. Keys that only make sense for the
 * other `request` kind are not offered, and using one is a named
 * diagnostic, because VS Code accepts and ignores them.
 *
 * Snippet tabstops and variable references are literal text to
 * insert, not template placeholders: they are written split as
 * '$' + '{...}' so no string literal carries a template-curly
 * sequence.
 */

export type LaunchObjectContext = 'root' | 'configuration' | 'compound' | 'input' | 'presentation';

export type LaunchRequestKind = 'launch' | 'attach';

export type LaunchPropertyType = 'string' | 'number' | 'boolean' | 'array' | 'object' | 'enum';

export interface LaunchProperty {
  key: string;
  type: LaunchPropertyType;
  description: string;
  required?: boolean | undefined;
  /** Allowed values when type is 'enum'. */
  enumValues?: readonly string[] | undefined;
  /** Configuration properties only: which request kind they serve. */
  request?: LaunchRequestKind | 'both' | undefined;
  /**
   * Configuration properties only: debug `type`s the key belongs
   * to. Absent means every adapter; present means the key is only
   * offered (and only recognised) for those types.
   */
  debugTypes?: readonly string[] | undefined;
  /** Snippet inserted for the value, tabstops included. */
  valueSnippet: string;
}

const prop = (property: LaunchProperty): LaunchProperty => property;

export const LAUNCH_PROPERTIES: Readonly<Record<LaunchObjectContext, readonly LaunchProperty[]>> = {
  root: [
    prop({
      key: 'version',
      type: 'enum',
      enumValues: ['0.2.0'],
      required: true,
      description: 'Version of the launch.json format.',
      valueSnippet: '"$' + '{1:0.2.0}"',
    }),
    prop({
      key: 'configurations',
      type: 'array',
      required: true,
      description: 'Launch and attach configurations offered in the Run and Debug view.',
      valueSnippet: '[\n\t$1\n]',
    }),
    prop({
      key: 'compounds',
      type: 'array',
      description: 'Compound configurations that start several configurations together.',
      valueSnippet: '[\n\t$1\n]',
    }),
    prop({
      key: 'inputs',
      type: 'array',
      description:
        'Input variables referenced as $' +
        '{input:id}; the user is prompted when a configuration starts.',
      valueSnippet: '[\n\t$1\n]',
    }),
  ],
  configuration: [
    prop({
      key: 'name',
      type: 'string',
      required: true,
      request: 'both',
      description: 'Name shown in the launch configuration picker; must be unique in the file.',
      valueSnippet: '"$1"',
    }),
    prop({
      key: 'type',
      type: 'string',
      required: true,
      request: 'both',
      description: 'Debug adapter type, e.g. "node", "chrome", "debugpy" or "go".',
      valueSnippet: '"$1"',
    }),
    prop({
      key: 'request',
      type: 'enum',
      enumValues: ['launch', 'attach'],
      required: true,
      request: 'both',
      description:
        '"launch" starts the program under the debugger; "attach" connects to a running one.',
      valueSnippet: '"$' + '{1|launch,attach|}"',
    }),
    prop({
      key: 'preLaunchTask',
      type: 'string',
      request: 'both',
      description: 'Label of a task from tasks.json to run before the session starts.',
      valueSnippet: '"$1"',
    }),
    prop({
      key: 'postDebugTask',
      type: 'string',
      request: 'both',
      description: 'Label of a task from tasks.json to run after the session ends.',
      valueSnippet: '"$1"',
    }),
    prop({
      key: 'presentation',
      type: 'object',
      request: 'both',
      description: 'How the configuration is grouped and ordered in the picker.',
      valueSnippet: '{\n\t$1\n}',
    }),
    prop({
      key: 'debugServer',
      type: 'number',
      request: 'both',
      description:
        'Port of an already-running debug adapter to connect to instead of starting one.',
      valueSnippet: '$1',
    }),
    prop({
      key: 'program',
      type: 'string',
      request: 'launch',
      description: 'Program to run, usually "$' + '{workspaceFolder}/..." to the entry file.',
      valueSnippet: '"$' + '{1:\\$' + '{workspaceFolder}/$2}"',
    }),
    prop({
      key: 'args',
      type: 'array',
      request: 'launch',
      description: 'Command-line arguments passed to the program.',
      valueSnippet: '["$1"]',
    }),
    prop({
      key: 'cwd',
      type: 'string',
      request: 'launch',
      description: 'Working directory the program starts in.',
      valueSnippet: '"$' + '{1:\\$' + '{workspaceFolder}}"',
    }),
    prop({
      key: 'env',
      type: 'object',
      request: 'launch',
      description: 'Environment variables set for the program, as name/value pairs.',
      valueSnippet: '{\n\t"$1": "$2"\n}',
    }),
    prop({
      key: 'envFile',
      type: 'string',
      request: 'launch',
      description: 'File of KEY=value lines loaded into the program environment.',
      valueSnippet: '"$' + '{1:\\$' + '{workspaceFolder}/.env}"',
    }),
    prop({
      key: 'stopOnEntry',
      type: 'boolean',
      request: 'launch',
      description: 'Pause at the first line of the program instead of running until a breakpoint.',
      valueSnippet: '$' + '{1|true,false|}',
    }),
    prop({
      key: 'processId',
      type: 'string',
      request: 'attach',
      description:
        'Process to attach to: a pid, "$' + '{command:PickProcess}", or a picker variable.',
      valueSnippet: '"$' + '{1:\\$' + '{command:PickProcess}}"',
    }),
    prop({
      key: 'port',
      type: 'number',
      request: 'attach',
      description: 'Port the running program listens on for the debugger.',
      valueSnippet: '$1',
    }),
    prop({
      key: 'address',
      type: 'string',
      request: 'attach',
      description: 'Host the running program listens on; defaults to localhost.',
      valueSnippet: '"$' + '{1:localhost}"',
    }),
    prop({
      key: 'url',
      type: 'string',
      request: 'attach',
      debugTypes: ['chrome', 'msedge'],
      description: 'URL of the page to attach to in the browser.',
      valueSnippet: '"$' + '{1:http://localhost:3000}"',
    }),
    prop({
      key: 'runtimeExecutable',
      type: 'string',
      request: 'launch',
      debugTypes: ['node'],
      description: 'Runtime to launch the program with instead of the default node.',
      valueSnippet: '"$1"',
    }),
    prop({
      key: 'runtimeArgs',
      type: 'array',
      request: 'launch',
      debugTypes: ['node'],
      description: 'Arguments passed to the runtime itself, before the program.',
      valueSnippet: '["$1"]',
    }),
    prop({
      key: 'skipFiles',
      type: 'array',
      request: 'both',
      debugTypes: ['node', 'chrome', 'msedge'],
      description: 'Glob patterns for files stepping skips over, e.g. "<node_internals>/**".',
      valueSnippet: '["$' + '{1:<node_internals>/**}"]',
    }),
    prop({
      key: 'outFiles',
      type: 'array',
      request: 'launch',
      debugTypes: ['node'],
      description: 'Glob patterns locating generated JavaScript for breakpoint mapping.',
      valueSnippet: '["$' + '{1:\\$' + '{workspaceFolder}/dist/**/*.js}"]',
    }),
    prop({
      key: 'webRoot',
      type: 'string',
      request: 'both',
      debugTypes: ['chrome', 'msedge'],
      description: 'Workspace folder served as the web root, for mapping URLs to files.',
      valueSnippet: '"$' + '{1:\\$' + '{workspaceFolder}}"',
    }),
    prop({
      key: 'module',
      type: 'string',
      request: 'launch',
      debugTypes: ['debugpy', 'python'],
      description: 'Python module to run as __main__ instead of a program file.',
      valueSnippet: '"$1"',
    }),
    prop({
      key: 'justMyCode',
      type: 'boolean',
      request: 'both',
      debugTypes: ['debugpy', 'python'],
      description: 'Restrict stepping and breakpoints to user code, skipping library code.',
      valueSnippet: '$' + '{1|true,false|}',
    }),
    prop({
      key: 'mode',
      type: 'enum',
      enumValues: ['debug', 'test', 'exec'],
      request: 'launch',
      debugTypes: ['go'],
      description: 'What the Go adapter runs: a program, its tests, or a prebuilt binary.',
      valueSnippet: '"$' + '{1|debug,test,exec|}"',
    }),
  ],
  compound: [
    prop({
      key: 'name',
      type: 'string',
      required: true,
      description: 'Name shown in the launch configuration picker; must be unique in the file.',
      valueSnippet: '"$1"',
    }),
    prop({
      key: 'configurations',
      type: 'array',
      required: true,
      description: 'Names of configurations to start together.',
      valueSnippet: '["$1"]',
    }),
    prop({
      key: 'stopAll',
      type: 'boolean',
      description: 'Stop every configuration in the compound when one of them stops.',
      valueSnippet: '$' + '{1|true,false|}',
    }),
    prop({
      key: 'preLaunchTask',
      type: 'string',
      description: 'Label of a task from tasks.json to run before the compound starts.',
      valueSnippet: '"$1"',
    }),
    prop({
      key: 'presentation',
      type: 'object',
      description: 'How the compound is grouped and ordered in the picker.',
      valueSnippet: '{\n\t$1\n}',
    }),
  ],
  input: [
    prop({
      key: 'id',
      type: 'string',
      required: true,
      description: 'Identifier referenced from configurations as $' + '{input:id}.',
      valueSnippet: '"$1"',
    }),
    prop({
      key: 'type',
      type: 'enum',
      enumValues: ['promptString', 'pickString', 'command'],
      required: true,
      description:
        'How the value is obtained: typed, picked from options, or returned by a command.',
      valueSnippet: '"$' + '{1|promptString,pickString,command|}"',
    }),
    prop({
      key: 'description',
      type: 'string',
      description: 'Prompt text shown when the value is requested.',
      valueSnippet: '"$1"',
    }),
    prop({
      key: 'default',
      type: 'string',
      description: 'Value used when the user accepts the prompt unchanged.',
      valueSnippet: '"$1"',
    }),
    prop({
      key: 'options',
      type: 'array',
      description: 'Choices offered by a pickString input.',
      valueSnippet: '["$1"]',
    }),
    prop({
      key: 'password',
      type: 'boolean',
      description: 'Mask the typed value, for secrets.',
      valueSnippet: '$' + '{1|true,false|}',
    }),
    prop({
      key: 'command',
      type: 'string',
      description: 'Command whose result supplies the value, for a command input.',
      valueSnippet: '"$1"',
    }),
    prop({
      key: 'args',
      type: 'object',
      description: 'Arguments passed to the command of a command input.',
      valueSnippet: '{\n\t$1\n}',
    }),
  ],
  presentation: [
    prop({
      key: 'group',
      type: 'string',
      description: 'Picker group the configuration is listed under.',
      valueSnippet: '"$1"',
    }),
    prop({
      key: 'order',
      type: 'number',
      description: 'Sort order within the group; lower comes first.',
      valueSnippet: '$1',
    }),
    prop({
      key: 'hidden',
      type: 'boolean',
      description: 'Hide the configuration from the picker; it can still be started by a compound.',
      valueSnippet: '$' + '{1|true,false|}',
    }),
  ],
};

/** Debug adapter types offered for the configuration `type` value. */
export const KNOWN_DEBUG_TYPES: readonly string[] = [
  'node',
  'chrome',
  'msedge',
  'debugpy',
  'go',
  'lldb',
  'cppdbg',
  'coreclr',
  'java',
  'php',
  'ruby',
];

export interface LaunchCompletion {
  key: string;
  detail: string;
  documentation: string;
  required: boolean;
  /** Full `"key": value` snippet to insert, tabstops included. */
  insertText: string;
}

function applies(
  property: LaunchProperty,
  request: LaunchRequestKind | undefined,
  debugType: string | undefined,
): boolean {
  if (
    property.request !== undefined &&
    property.request !== 'both' &&
    request !== undefined &&
    property.request !== request
  ) {
    return false;
  }
  if (property.debugTypes !== undefined) {
    return debugType !== undefined && property.debugTypes.includes(debugType);
  }
  return true;
}

/**
 * Key completions for one launch.json object. Keys already present
 * are excluded, a typed prefix filters case-insensitively, and
 * required keys sort before optional ones (alphabetical within
 * each group) so a fresh configuration completes name/type/request
 * first. `request`/`debugType` narrow configuration keys as
 * described in the module header; omit them while they are not
 * typed yet and request-specific keys are still offered.
 */
export function launchKeyCompletions(
  context: LaunchObjectContext,
  options: {
    existingKeys?: readonly string[] | undefined;
    prefix?: string | undefined;
    request?: LaunchRequestKind | undefined;
    debugType?: string | undefined;
  } = {},
): LaunchCompletion[] {
  const existing = new Set(options.existingKeys ?? []);
  const prefix = (options.prefix ?? '').toLowerCase();
  return LAUNCH_PROPERTIES[context]
    .filter((property) => !existing.has(property.key))
    .filter((property) => property.key.toLowerCase().startsWith(prefix))
    .filter((property) => applies(property, options.request, options.debugType))
    .map((property) => ({
      key: property.key,
      detail: property.required === true ? `${property.type} (required)` : property.type,
      documentation: property.description,
      required: property.required === true,
      insertText: `"${property.key}": ${property.valueSnippet}`,
    }))
    .sort((a, b) => (a.required === b.required ? a.key.localeCompare(b.key) : a.required ? -1 : 1));
}

/**
 * Value completions for one key: its enum values, or the known
 * debug types for a configuration `type`. Empty for free-form
 * values and for keys the catalogue does not know.
 */
export function launchValueCompletions(
  context: LaunchObjectContext,
  key: string,
  prefix = '',
): string[] {
  const property = LAUNCH_PROPERTIES[context].find((entry) => entry.key === key);
  if (property === undefined) return [];
  const values =
    property.enumValues ?? (context === 'configuration' && key === 'type' ? KNOWN_DEBUG_TYPES : []);
  const lowered = prefix.toLowerCase();
  return values.filter((value) => value.toLowerCase().startsWith(lowered));
}

/**
 * Hover documentation for one key as markdown, or null when the
 * catalogue does not know the key in that context — an adapter
 * property gets no invented documentation.
 */
export function launchHover(context: LaunchObjectContext, key: string): string | null {
  const property = LAUNCH_PROPERTIES[context].find((entry) => entry.key === key);
  if (property === undefined) return null;
  const lines = [
    `**${property.key}** (${property.type}${property.required === true ? ', required' : ''})`,
    '',
    property.description,
  ];
  if (property.enumValues !== undefined) {
    lines.push('', `One of: ${property.enumValues.map((value) => `\`${value}\``).join(', ')}.`);
  }
  if (property.request !== undefined && property.request !== 'both') {
    lines.push('', `Only for \`"request": "${property.request}"\` configurations.`);
  }
  if (property.debugTypes !== undefined) {
    lines.push(
      '',
      `Only for debug type${property.debugTypes.length === 1 ? '' : 's'} ${property.debugTypes
        .map((type) => `\`${type}\``)
        .join(', ')}.`,
    );
  }
  return lines.join('\n');
}

export interface LaunchDiagnostic {
  code:
    | 'unknown-property'
    | 'wrong-type'
    | 'invalid-enum-value'
    | 'wrong-request-kind'
    | 'wrong-debug-type';
  /** 'warning' for unknown keys an adapter may define; the rest are errors. */
  severity: 'error' | 'warning';
  key: string;
  message: string;
}

function jsonTypeOf(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

function typeMatches(property: LaunchProperty, value: unknown): boolean {
  switch (property.type) {
    case 'enum':
      return typeof value === 'string';
    case 'array':
      return Array.isArray(value);
    case 'object':
      return typeof value === 'object' && value !== null && !Array.isArray(value);
    default:
      return typeof value === property.type;
  }
}

/**
 * Schema diagnostics for the properties of one launch.json object.
 * Unknown keys warn (adapters extend the schema); a known key with
 * the wrong JSON type, a value outside its enum, a key belonging
 * to the other request kind, or a key belonging to another debug
 * type is an error naming the key — each is configuration VS Code
 * would accept and silently ignore.
 */
export function launchDiagnostics(
  context: LaunchObjectContext,
  object: Record<string, unknown>,
): LaunchDiagnostic[] {
  const diagnostics: LaunchDiagnostic[] = [];
  const request =
    object.request === 'launch' || object.request === 'attach' ? object.request : undefined;
  const debugType = typeof object.type === 'string' ? object.type : undefined;
  for (const [key, value] of Object.entries(object)) {
    const property = LAUNCH_PROPERTIES[context].find((entry) => entry.key === key);
    if (property === undefined) {
      diagnostics.push({
        code: 'unknown-property',
        severity: 'warning',
        key,
        message: `"${key}" is not a known launch.json property here; a debug adapter may define it.`,
      });
      continue;
    }
    if (!typeMatches(property, value)) {
      diagnostics.push({
        code: 'wrong-type',
        severity: 'error',
        key,
        message: `"${key}" must be ${property.type === 'enum' ? 'a string' : `a ${property.type}`}, not ${jsonTypeOf(value)}.`,
      });
      continue;
    }
    if (
      property.enumValues !== undefined &&
      typeof value === 'string' &&
      !property.enumValues.includes(value)
    ) {
      diagnostics.push({
        code: 'invalid-enum-value',
        severity: 'error',
        key,
        message: `"${key}" must be one of ${property.enumValues.join(', ')}, not "${value}".`,
      });
    }
    if (
      property.request !== undefined &&
      property.request !== 'both' &&
      request !== undefined &&
      property.request !== request
    ) {
      diagnostics.push({
        code: 'wrong-request-kind',
        severity: 'error',
        key,
        message: `"${key}" only applies to "${property.request}" configurations and is ignored on "${request}".`,
      });
    }
    if (
      property.debugTypes !== undefined &&
      debugType !== undefined &&
      !property.debugTypes.includes(debugType)
    ) {
      diagnostics.push({
        code: 'wrong-debug-type',
        severity: 'error',
        key,
        message: `"${key}" belongs to debug type ${property.debugTypes.join('/')}, not "${debugType}", and is ignored.`,
      });
    }
  }
  return diagnostics;
}

/**
 * JSON schema for one launch.json object, generated from the same
 * catalogue the completions use so the two cannot drift.
 * `additionalProperties` stays open for configurations (adapters
 * contribute keys) and closed nowhere else is claimed either —
 * VS Code tolerates extra keys, so the schema does too.
 */
export function launchSchema(context: LaunchObjectContext): Record<string, unknown> {
  const properties: Record<string, unknown> = {};
  const required: string[] = [];
  for (const property of LAUNCH_PROPERTIES[context]) {
    properties[property.key] =
      property.type === 'enum'
        ? {
            type: 'string',
            enum: [...(property.enumValues ?? [])],
            description: property.description,
          }
        : { type: property.type, description: property.description };
    if (property.required === true) required.push(property.key);
  }
  return {
    $schema: 'http://json-schema.org/draft-07/schema#',
    type: 'object',
    properties,
    required,
    additionalProperties: true,
  };
}

export interface LaunchSnippet {
  id: string;
  label: string;
  description: string;
  /** Snippet body with tabstops, for insertion inside configurations/inputs. */
  body: string;
}

export const LAUNCH_SNIPPETS: readonly LaunchSnippet[] = [
  {
    id: 'node-launch',
    label: 'Node: Launch Program',
    description: 'Launch a Node.js program under the debugger.',
    body: [
      '{',
      '\t"type": "node",',
      '\t"request": "launch",',
      '\t"name": "$' + '{1:Launch Program}",',
      '\t"program": "$' + '{2:\\$' + '{workspaceFolder}/index.js}",',
      '\t"skipFiles": ["<node_internals>/**"]$0',
      '}',
    ].join('\n'),
  },
  {
    id: 'node-attach',
    label: 'Node: Attach by Process ID',
    description: 'Attach to a running Node.js process picked from a list.',
    body: [
      '{',
      '\t"type": "node",',
      '\t"request": "attach",',
      '\t"name": "$' + '{1:Attach by Process ID}",',
      '\t"processId": "$' + '{2:\\$' + '{command:PickProcess}}",',
      '\t"skipFiles": ["<node_internals>/**"]$0',
      '}',
    ].join('\n'),
  },
  {
    id: 'chrome-launch',
    label: 'Chrome: Launch',
    description: 'Launch Chrome against a local dev server.',
    body: [
      '{',
      '\t"type": "chrome",',
      '\t"request": "launch",',
      '\t"name": "$' + '{1:Launch Chrome}",',
      '\t"url": "$' + '{2:http://localhost:3000}",',
      '\t"webRoot": "$' + '{3:\\$' + '{workspaceFolder}}"$0',
      '}',
    ].join('\n'),
  },
  {
    id: 'compound',
    label: 'Compound: Start Together',
    description: 'Start two configurations together and stop them together.',
    body: [
      '{',
      '\t"name": "$' + '{1:Full Stack}",',
      '\t"configurations": ["$' + '{2:Server}", "$' + '{3:Client}"],',
      '\t"stopAll": true$0',
      '}',
    ].join('\n'),
  },
  {
    id: 'input-prompt',
    label: 'Input: Prompt for Value',
    description: 'Prompt for a value referenced as $' + '{input:id}.',
    body: [
      '{',
      '\t"id": "$' + '{1:value}",',
      '\t"type": "promptString",',
      '\t"description": "$' + '{2:Value to use}"$0',
      '}',
    ].join('\n'),
  },
];

/** One snippet by id, or null for an unknown id. */
export function launchSnippet(id: string): LaunchSnippet | null {
  return LAUNCH_SNIPPETS.find((snippet) => snippet.id === id) ?? null;
}
