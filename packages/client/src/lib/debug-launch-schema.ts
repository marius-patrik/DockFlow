/**
 * launch.json schema + IntelliSense (VS Code parity §12): the JSON
 * Schema an editor validates `.vscode/launch.json` against, the
 * property/value/variable completions and hover docs offered while
 * editing it, insertable configuration snippets, and schema-level
 * diagnostics (wrong types, bad enum values, mistyped keys with a
 * did-you-mean suggestion) on top of `debug-launch.ts` parsing.
 * Pure, shared client/server; wiring these into the Monaco JSON
 * language service and starting a debug adapter remain.
 *
 * Adapter-specific configuration attributes stay legal, exactly as
 * in VS Code: the schema names the common attributes every adapter
 * shares and allows additional properties on a configuration, while
 * the fixed shapes (root, compound, input, presentation) refuse
 * unknown keys by name instead of silently ignoring a typo.
 */

export type LaunchSchemaContext = 'root' | 'configuration' | 'compound' | 'input' | 'presentation';

export interface LaunchPropertyDoc {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'array' | 'object';
  description: string;
  required?: boolean | undefined;
  enumValues?: readonly string[] | undefined;
  defaultValue?: string | number | boolean | undefined;
}

const prop = (
  name: string,
  type: LaunchPropertyDoc['type'],
  description: string,
  extra: Partial<LaunchPropertyDoc> = {},
): LaunchPropertyDoc => ({ name, type, description, ...extra });

/** Properties by the object they belong to; the one canonical catalogue. */
export const LAUNCH_PROPERTIES: Record<LaunchSchemaContext, readonly LaunchPropertyDoc[]> = {
  root: [
    prop('version', 'string', 'launch.json format version; VS Code writes "0.2.0".', {
      required: true,
      enumValues: ['0.2.0'],
      defaultValue: '0.2.0',
    }),
    prop('configurations', 'array', 'Debug configurations offered in the Run and Debug picker.', {
      required: true,
    }),
    prop('compounds', 'array', 'Compound configurations that start several configurations.'),
    prop('inputs', 'array', 'Input prompts referenced as $' + '{input:id} in configurations.'),
  ],
  configuration: [
    prop('name', 'string', 'Name shown in the Run and Debug picker; must be unique.', {
      required: true,
    }),
    prop('type', 'string', 'Debug adapter type, e.g. "node", "chrome" or "python".', {
      required: true,
    }),
    prop('request', 'string', '"launch" starts the program; "attach" connects to a running one.', {
      required: true,
      enumValues: ['launch', 'attach'],
    }),
    prop(
      'program',
      'string',
      'Program to launch; supports $' + '{workspaceFolder} and $' + '{file}.',
    ),
    prop('args', 'array', 'Arguments passed to the program, one string per argument.'),
    prop('cwd', 'string', 'Working directory the program starts in.'),
    prop('env', 'object', 'Environment variables for the program, name to string value.'),
    prop('envFile', 'string', 'Path to a .env file loaded into the program environment.'),
    prop('stopOnEntry', 'boolean', 'Pause immediately when the program starts.', {
      defaultValue: false,
    }),
    prop('console', 'string', 'Where program output goes.', {
      enumValues: ['internalConsole', 'integratedTerminal', 'externalTerminal'],
      defaultValue: 'internalConsole',
    }),
    prop('internalConsoleOptions', 'string', 'When the Debug Console opens for this session.', {
      enumValues: ['neverOpen', 'openOnSessionStart', 'openOnFirstSessionStart'],
      defaultValue: 'openOnFirstSessionStart',
    }),
    prop('preLaunchTask', 'string', 'Task from tasks.json that runs before debugging starts.'),
    prop('postDebugTask', 'string', 'Task from tasks.json that runs after debugging ends.'),
    prop('processId', 'string', 'Attach target: process id, or "$' + '{command:pickProcess}".'),
    prop('port', 'number', 'Attach target: debug port of the running program (1-65535).'),
    prop('address', 'string', 'Attach target: host of the running program.'),
    prop('url', 'string', 'Attach target: URL of the running program, e.g. a browser page.'),
    prop('restart', 'boolean', 'Reconnect automatically when the debuggee restarts.', {
      defaultValue: false,
    }),
    prop('timeout', 'number', 'Milliseconds to wait when attaching before giving up.'),
    prop('presentation', 'object', 'Picker grouping: group, order and hidden.'),
  ],
  compound: [
    prop('name', 'string', 'Name shown in the Run and Debug picker; must be unique.', {
      required: true,
    }),
    prop('configurations', 'array', 'Names of configurations started together, in order.', {
      required: true,
    }),
    prop('stopAll', 'boolean', 'Stop every member when one member stops.', {
      defaultValue: false,
    }),
    prop('preLaunchTask', 'string', 'Task from tasks.json that runs before the compound starts.'),
    prop('presentation', 'object', 'Picker grouping: group, order and hidden.'),
  ],
  input: [
    prop('id', 'string', 'Identifier referenced as $' + '{input:id}; must be unique.', {
      required: true,
    }),
    prop('type', 'string', 'How the value is collected.', {
      required: true,
      enumValues: ['promptString', 'pickString', 'command'],
    }),
    prop('description', 'string', 'Prompt text shown when the value is collected.'),
    prop('default', 'string', 'Value used when the prompt is confirmed empty.'),
    prop('password', 'boolean', 'Mask the typed value (promptString only).', {
      defaultValue: false,
    }),
    prop('options', 'array', 'Choices offered by a pickString input.'),
    prop('command', 'string', 'Command run to produce the value (command inputs).'),
    prop('args', 'object', 'Arguments passed to the input command.'),
  ],
  presentation: [
    prop('group', 'string', 'Picker group the entry is listed under.'),
    prop('order', 'number', 'Sort order inside the group; lower sorts first.'),
    prop('hidden', 'boolean', 'Hide the entry from the picker.', { defaultValue: false }),
  ],
};

/**
 * Variables `substituteLaunchVariables` resolves — completions offer
 * exactly this set, so IntelliSense never suggests a variable the
 * launcher would then refuse as unresolved.
 */
export const LAUNCH_VARIABLES: readonly { name: string; description: string }[] = [
  { name: 'workspaceFolder', description: 'Path of the folder opened in the workspace.' },
  { name: 'workspaceFolderBasename', description: 'Name of the workspace folder.' },
  { name: 'file', description: 'Path of the file open in the active editor.' },
  { name: 'fileBasename', description: 'Name of the active file, with extension.' },
  { name: 'fileDirname', description: 'Folder containing the active file.' },
  { name: 'fileExtname', description: 'Extension of the active file, including the dot.' },
  { name: 'relativeFile', description: 'Active file path relative to the workspace folder.' },
  { name: 'cwd', description: 'Current working directory of the runner.' },
  { name: 'pathSeparator', description: 'Path separator of the host operating system.' },
  { name: 'env:', description: 'Environment variable, e.g. $' + '{env:HOME}.' },
  { name: 'config:', description: 'Setting value, e.g. $' + '{config:editor.fontSize}.' },
  { name: 'input:', description: 'Input prompt answer, e.g. $' + '{input:port}.' },
];

type JsonSchema = Record<string, unknown>;

function propertySchema(doc: LaunchPropertyDoc): JsonSchema {
  const schema: JsonSchema = { type: doc.type, description: doc.description };
  if (doc.enumValues) schema.enum = [...doc.enumValues];
  if (doc.defaultValue !== undefined) schema.default = doc.defaultValue;
  if (doc.name === 'args' && doc.type === 'array') schema.items = { type: 'string' };
  if (doc.name === 'options') schema.items = { type: 'string' };
  if (doc.name === 'env') schema.additionalProperties = { type: 'string' };
  if (doc.name === 'port') {
    schema.minimum = 1;
    schema.maximum = 65535;
  }
  if (doc.name === 'presentation') schema.$ref = '#/definitions/presentation';
  // Attach targets accept a numeric pid as well as "${command:pickProcess}".
  if (doc.name === 'processId') schema.type = ['string', 'number'];
  return schema;
}

function objectSchema(context: LaunchSchemaContext, additionalProperties: boolean): JsonSchema {
  const docs = LAUNCH_PROPERTIES[context];
  return {
    type: 'object',
    required: docs.filter((doc) => doc.required).map((doc) => doc.name),
    additionalProperties,
    properties: Object.fromEntries(docs.map((doc) => [doc.name, propertySchema(doc)])),
  };
}

/** The JSON Schema for `.vscode/launch.json`, built from the catalogue. */
export function launchJsonSchema(): JsonSchema {
  const root = objectSchema('root', false);
  const properties = root.properties as Record<string, JsonSchema>;
  properties.configurations = {
    ...properties.configurations,
    items: { $ref: '#/definitions/configuration' },
  };
  properties.compounds = { ...properties.compounds, items: { $ref: '#/definitions/compound' } };
  properties.inputs = { ...properties.inputs, items: { $ref: '#/definitions/input' } };
  const compound = objectSchema('compound', false);
  (compound.properties as Record<string, JsonSchema>).configurations = {
    type: 'array',
    description: 'Names of configurations started together, in order.',
    items: { type: 'string' },
    minItems: 1,
  };
  return {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: 'Dockflow launch.json (VS Code debug configurations)',
    ...root,
    definitions: {
      // Additional properties stay legal: debug adapters define their
      // own attributes beyond the common catalogue.
      configuration: objectSchema('configuration', true),
      compound,
      input: objectSchema('input', false),
      presentation: objectSchema('presentation', false),
    },
  };
}

export interface LaunchCompletion {
  label: string;
  kind: 'property' | 'value' | 'variable';
  detail: string;
  insertText: string;
}

const matchesPrefix = (label: string, prefix: string): boolean =>
  label.toLowerCase().startsWith(prefix.toLowerCase());

/**
 * Completions for one editing position: property names of a context
 * (minus keys already present), enum values of one property, or
 * `${...}` variables inside a string value.
 */
export function launchCompletions(
  request:
    | { kind: 'property'; context: LaunchSchemaContext; existingKeys?: string[]; prefix?: string }
    | { kind: 'value'; context: LaunchSchemaContext; property: string; prefix?: string }
    | { kind: 'variable'; prefix?: string },
): LaunchCompletion[] {
  const prefix = request.prefix ?? '';
  if (request.kind === 'variable') {
    return LAUNCH_VARIABLES.filter((variable) => matchesPrefix(variable.name, prefix)).map(
      (variable) => ({
        label: `\${${variable.name}}`,
        kind: 'variable' as const,
        detail: variable.description,
        insertText: `\${${variable.name}}`,
      }),
    );
  }
  if (request.kind === 'value') {
    const doc = LAUNCH_PROPERTIES[request.context].find((entry) => entry.name === request.property);
    return (doc?.enumValues ?? [])
      .filter((value) => matchesPrefix(value, prefix))
      .map((value) => ({
        label: value,
        kind: 'value' as const,
        detail: doc?.description ?? '',
        insertText: value,
      }));
  }
  const existing = new Set(request.existingKeys ?? []);
  return LAUNCH_PROPERTIES[request.context]
    .filter((doc) => !existing.has(doc.name) && matchesPrefix(doc.name, prefix))
    .map((doc) => ({
      label: doc.name,
      kind: 'property' as const,
      detail: doc.required ? `${doc.type} (required)` : doc.type,
      insertText: `"${doc.name}": `,
    }));
}

/** Hover documentation for one property; null for an unknown key. */
export function launchHover(
  context: LaunchSchemaContext,
  property: string,
): LaunchPropertyDoc | null {
  return LAUNCH_PROPERTIES[context].find((doc) => doc.name === property) ?? null;
}

export interface LaunchSnippet {
  label: string;
  description: string;
  /** The object the snippet inserts, as data. */
  body: Record<string, unknown>;
  /** `body` rendered as JSON text, ready to insert into launch.json. */
  insertText: string;
}

const snippet = (
  label: string,
  description: string,
  body: Record<string, unknown>,
): LaunchSnippet => ({ label, description, body, insertText: JSON.stringify(body, null, 2) });

/** Insertable starting points for the picker entries people write most. */
export function launchSnippets(): LaunchSnippet[] {
  return [
    snippet('Launch program', 'Launch the active file with the Node adapter', {
      name: 'Launch program',
      type: 'node',
      request: 'launch',
      program: '$' + '{file}',
      args: [],
      cwd: '$' + '{workspaceFolder}',
      console: 'integratedTerminal',
      internalConsoleOptions: 'neverOpen',
    }),
    snippet('Attach to port', 'Attach to a program already listening on a debug port', {
      name: 'Attach to port',
      type: 'node',
      request: 'attach',
      port: 9229,
      restart: true,
    }),
    snippet('Compound', 'Start two configurations together and stop them together', {
      name: 'Compound',
      configurations: ['Launch program', 'Attach to port'],
      stopAll: true,
    }),
    snippet('Prompt input', 'Ask for a value at launch, referenced as $' + '{input:id}', {
      id: 'port',
      type: 'promptString',
      description: 'Port to use',
      default: '3000',
    }),
  ];
}

export interface LaunchSchemaIssue {
  code:
    | 'unknown-key'
    | 'wrong-type'
    | 'invalid-enum-value'
    | 'port-out-of-range'
    | 'input-missing-options'
    | 'input-missing-command';
  message: string;
  /** Dotted path of the offending value, e.g. `configurations[0].port`. */
  path: string;
  /** Did-you-mean key for `unknown-key`, when a close catalogue key exists. */
  suggestion?: string | undefined;
}

function editDistance(a: string, b: string): number {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) rows[0]?.push(j);
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const row = rows[i] as number[];
      const above = rows[i - 1] as number[];
      row[j] = Math.min((above[j] ?? 0) + 1, (row[j - 1] ?? 0) + 1, (above[j - 1] ?? 0) + cost);
    }
  }
  return rows[a.length]?.[b.length] ?? Number.MAX_SAFE_INTEGER;
}

/** Closest catalogue key within edit distance 2, for typo suggestions. */
export function launchKeySuggestion(context: LaunchSchemaContext, key: string): string | undefined {
  let best: string | undefined;
  let bestDistance = 3;
  for (const doc of LAUNCH_PROPERTIES[context]) {
    const distance = editDistance(key.toLowerCase(), doc.name.toLowerCase());
    if (distance < bestDistance) {
      best = doc.name;
      bestDistance = distance;
    }
  }
  return best;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function typeMatches(type: LaunchPropertyDoc['type'], value: unknown): boolean {
  switch (type) {
    case 'string':
      return typeof value === 'string';
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'boolean':
      return typeof value === 'boolean';
    case 'array':
      return Array.isArray(value);
    case 'object':
      return isRecord(value);
  }
}

function checkObject(
  context: LaunchSchemaContext,
  value: Record<string, unknown>,
  path: string,
  issues: LaunchSchemaIssue[],
  allowAdditional: boolean,
): void {
  const docs = new Map(LAUNCH_PROPERTIES[context].map((doc) => [doc.name, doc]));
  for (const [key, entry] of Object.entries(value)) {
    const entryPath = path === '' ? key : `${path}.${key}`;
    const doc = docs.get(key);
    if (!doc) {
      if (!allowAdditional) {
        const suggestion = launchKeySuggestion(context, key);
        issues.push({
          code: 'unknown-key',
          message: suggestion
            ? `Unknown key "${key}" — did you mean "${suggestion}"?`
            : `Unknown key "${key}"`,
          path: entryPath,
          suggestion,
        });
      }
      continue;
    }
    checkKnownValue(doc, entry, entryPath, issues);
  }
}

function checkKnownValue(
  doc: LaunchPropertyDoc,
  entry: unknown,
  entryPath: string,
  issues: LaunchSchemaIssue[],
): void {
  const key = doc.name;
  const processIdOk = key === 'processId' && typeof entry === 'number';
  if (!processIdOk && !typeMatches(doc.type, entry)) {
    issues.push({ code: 'wrong-type', message: `"${key}" must be a ${doc.type}`, path: entryPath });
    return;
  }
  if (doc.enumValues && typeof entry === 'string' && !doc.enumValues.includes(entry)) {
    issues.push({
      code: 'invalid-enum-value',
      message: `"${key}" must be one of ${doc.enumValues.join(', ')}`,
      path: entryPath,
    });
  }
  if (key === 'port' && typeof entry === 'number' && (entry < 1 || entry > 65535)) {
    issues.push({
      code: 'port-out-of-range',
      message: `"port" ${entry} is outside 1-65535`,
      path: entryPath,
    });
  }
  if (key === 'args' && Array.isArray(entry) && entry.some((arg) => typeof arg !== 'string')) {
    issues.push({
      code: 'wrong-type',
      message: '"args" must contain only strings',
      path: entryPath,
    });
  }
  if (
    key === 'env' &&
    isRecord(entry) &&
    Object.values(entry).some((envValue) => typeof envValue !== 'string')
  ) {
    issues.push({ code: 'wrong-type', message: '"env" values must be strings', path: entryPath });
  }
  if (key === 'presentation' && isRecord(entry)) {
    checkObject('presentation', entry, entryPath, issues, false);
  }
}

/**
 * Schema-level diagnostics for a launch.json payload: the checks an
 * editor squiggles while typing, complementing `parseLaunchFile`
 * (which owns name/request/compound-reference semantics). A payload
 * that is not an object yields no schema issues — parsing names it.
 */
export function validateLaunchSchema(raw: unknown): LaunchSchemaIssue[] {
  if (!isRecord(raw)) return [];
  const issues: LaunchSchemaIssue[] = [];
  checkObject('root', raw, '', issues, false);
  const checkList = (
    key: 'configurations' | 'compounds' | 'inputs',
    context: LaunchSchemaContext,
    allowAdditional: boolean,
  ): void => {
    const list = raw[key];
    if (!Array.isArray(list)) return;
    list.forEach((entry, index) => {
      if (isRecord(entry)) checkObject(context, entry, `${key}[${index}]`, issues, allowAdditional);
    });
  };
  checkList('configurations', 'configuration', true);
  checkList('compounds', 'compound', false);
  checkList('inputs', 'input', false);
  if (Array.isArray(raw.inputs)) {
    raw.inputs.forEach((input, index) => {
      if (!isRecord(input)) return;
      if (input.type === 'pickString' && !Array.isArray(input.options)) {
        issues.push({
          code: 'input-missing-options',
          message: `Input "${String(input.id ?? index)}" is pickString but lists no options`,
          path: `inputs[${index}].options`,
        });
      }
      if (input.type === 'command' && typeof input.command !== 'string') {
        issues.push({
          code: 'input-missing-command',
          message: `Input "${String(input.id ?? index)}" is a command input with no command`,
          path: `inputs[${index}].command`,
        });
      }
    });
  }
  return issues;
}
