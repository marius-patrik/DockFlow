/**
 * VS Code extension snippets (parity §14, PLAN row 49): the
 * `contributes.snippets` declarations, the snippet files they point
 * at, and expansion of a snippet body (tabstops, placeholders,
 * choices, variables) — as a pure planning engine. User
 * `.code-snippets` files already parse in `lib/snippets/`; this
 * module is the extension-contributed half. Nothing here loads an
 * extension or inserts text into an editor; a plan says exactly
 * which snippets apply to a language and what an expansion would
 * produce, so host, CLI and MCP surfaces agree before any insert.
 *
 * Fail-closed with named issues: a malformed declaration, a path
 * escaping the extension folder, a snippet with no prefix or body,
 * a conflicting mirrored placeholder, an unknown variable, and a
 * regex transform (not modelled) are reported by name and that
 * entry is dropped or expanded empty, never silently guessed at.
 */

export const MAX_SNIPPET_DECLARATIONS = 1_000;
export const MAX_SNIPPETS_PER_FILE = 10_000;
export const MAX_SNIPPET_BODY_CHARS = 100_000;

const EXTENSION_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9-]*\.[A-Za-z0-9][A-Za-z0-9-]*$/;
const LANGUAGE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9+._-]*$/;

/** Variables VS Code substitutes during snippet expansion. */
export const SNIPPET_VARIABLES = [
  'TM_SELECTED_TEXT',
  'TM_CURRENT_LINE',
  'TM_CURRENT_WORD',
  'TM_LINE_INDEX',
  'TM_LINE_NUMBER',
  'TM_FILENAME',
  'TM_FILENAME_BASE',
  'TM_DIRECTORY',
  'TM_FILEPATH',
  'RELATIVE_FILEPATH',
  'CLIPBOARD',
  'WORKSPACE_NAME',
  'WORKSPACE_FOLDER',
  'CURSOR_INDEX',
  'CURSOR_NUMBER',
  'CURRENT_YEAR',
  'CURRENT_YEAR_SHORT',
  'CURRENT_MONTH',
  'CURRENT_MONTH_NAME',
  'CURRENT_MONTH_NAME_SHORT',
  'CURRENT_DATE',
  'CURRENT_DAY_NAME',
  'CURRENT_DAY_NAME_SHORT',
  'CURRENT_HOUR',
  'CURRENT_MINUTE',
  'CURRENT_SECOND',
  'CURRENT_SECONDS_UNIX',
  'CURRENT_TIMEZONE_OFFSET',
  'RANDOM',
  'RANDOM_HEX',
  'UUID',
  'BLOCK_COMMENT_START',
  'BLOCK_COMMENT_END',
  'LINE_COMMENT',
] as const;

export type SnippetIssueCode =
  | 'invalid-extension-id'
  | 'invalid-declaration'
  | 'missing-language'
  | 'invalid-path'
  | 'duplicate-declaration'
  | 'too-many-declarations'
  | 'invalid-snippet-file'
  | 'invalid-snippet-entry'
  | 'missing-prefix'
  | 'missing-body'
  | 'body-too-large'
  | 'invalid-scope'
  | 'too-many-snippets'
  | 'conflicting-placeholder'
  | 'unknown-variable'
  | 'unsupported-transform'
  | 'unterminated-placeholder';

export interface SnippetIssue {
  code: SnippetIssueCode;
  extensionId: string;
  message: string;
  entry?: string | undefined;
}

export interface SnippetDeclaration {
  extensionId: string;
  language: string;
  /** Extension-relative path, normalised without a leading `./`. */
  path: string;
}

export interface ExtensionSnippet {
  extensionId: string;
  /** Language of the declaration that contributed the file. */
  language: string;
  name: string;
  prefixes: string[];
  body: string;
  description: string;
  /** Scope languages from the entry; empty = the declared language. */
  scope: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validExtensionId(id: string): boolean {
  return EXTENSION_ID_PATTERN.test(id);
}

/**
 * Parse `contributes.snippets` (`[{ language, path }]`) for a set of
 * extensions. Paths must stay inside the extension folder: relative,
 * no `..` segment, and a `.json` / `.code-snippets` file.
 */
export function parseSnippetContributions(
  extensions: readonly { extensionId: string; snippets?: unknown }[],
): { declarations: SnippetDeclaration[]; issues: SnippetIssue[] } {
  const declarations: SnippetDeclaration[] = [];
  const issues: SnippetIssue[] = [];
  const seen = new Set<string>();
  for (const extension of extensions) {
    const extensionId = extension.extensionId.toLowerCase();
    if (!validExtensionId(extension.extensionId)) {
      issues.push({
        code: 'invalid-extension-id',
        extensionId: extension.extensionId,
        message: `extension id "${extension.extensionId}" is not publisher.name`,
      });
      continue;
    }
    if (extension.snippets === undefined) continue;
    if (!Array.isArray(extension.snippets)) {
      issues.push({
        code: 'invalid-declaration',
        extensionId,
        message: 'contributes.snippets is not an array',
      });
      continue;
    }
    for (const raw of extension.snippets) {
      if (declarations.length >= MAX_SNIPPET_DECLARATIONS) {
        issues.push({
          code: 'too-many-declarations',
          extensionId,
          message: `more than ${MAX_SNIPPET_DECLARATIONS} snippet declarations`,
        });
        return { declarations, issues };
      }
      collectSnippetDeclaration({ declarations, issues, seen }, extensionId, raw);
    }
  }
  return { declarations, issues };
}

interface DeclarationSink {
  declarations: SnippetDeclaration[];
  issues: SnippetIssue[];
  seen: Set<string>;
}

/** Validate one declaration; each refusal is named, never silent. */
function collectSnippetDeclaration(sink: DeclarationSink, extensionId: string, raw: unknown): void {
  const { declarations, issues, seen } = sink;
  if (!isRecord(raw)) {
    issues.push({
      code: 'invalid-declaration',
      extensionId,
      message: 'snippet declaration is not an object',
    });
    return;
  }
  const language = typeof raw.language === 'string' ? raw.language.trim() : '';
  if (!language || !LANGUAGE_ID_PATTERN.test(language)) {
    issues.push({
      code: 'missing-language',
      extensionId,
      message: 'snippet declaration has no valid language id',
      entry: typeof raw.path === 'string' ? raw.path : undefined,
    });
    return;
  }
  const rawPath = typeof raw.path === 'string' ? raw.path.trim() : '';
  const path = rawPath.replace(/^\.\//, '');
  const escapes =
    !path ||
    path.startsWith('/') ||
    /^[A-Za-z]:/.test(path) ||
    path.split(/[\\/]/).includes('..') ||
    path.includes('\\');
  if (escapes || !/\.(json|code-snippets)$/.test(path)) {
    issues.push({
      code: 'invalid-path',
      extensionId,
      message: `snippet path "${rawPath}" must be a relative .json/.code-snippets file inside the extension`,
      entry: rawPath || undefined,
    });
    return;
  }
  const key = `${extensionId} ${language} ${path}`;
  if (seen.has(key)) {
    issues.push({
      code: 'duplicate-declaration',
      extensionId,
      message: `duplicate snippet declaration for ${language} at ${path}`,
      entry: path,
    });
    return;
  }
  seen.add(key);
  declarations.push({ extensionId, language, path });
}

function stringList(value: unknown): string[] {
  if (typeof value === 'string') return value ? [value] : [];
  if (Array.isArray(value)) {
    return value.filter((entry): entry is string => typeof entry === 'string' && entry !== '');
  }
  return [];
}

/**
 * Parse one contributed snippet file (`{ "Name": { prefix, body,
 * description, scope } }`). Unlike the user-snippets parser, every
 * dropped entry is named: an extension author gets the reason.
 */
export function parseExtensionSnippetFile(
  extensionId: string,
  language: string,
  file: unknown,
): { snippets: ExtensionSnippet[]; issues: SnippetIssue[] } {
  const snippets: ExtensionSnippet[] = [];
  const issues: SnippetIssue[] = [];
  const id = extensionId.toLowerCase();
  if (!isRecord(file)) {
    return {
      snippets,
      issues: [
        {
          code: 'invalid-snippet-file',
          extensionId: id,
          message: 'snippet file is not a JSON object',
        },
      ],
    };
  }
  for (const [name, raw] of Object.entries(file)) {
    if (snippets.length >= MAX_SNIPPETS_PER_FILE) {
      issues.push({
        code: 'too-many-snippets',
        extensionId: id,
        message: `more than ${MAX_SNIPPETS_PER_FILE} snippets in one file`,
        entry: name,
      });
      break;
    }
    if (!isRecord(raw)) {
      issues.push({
        code: 'invalid-snippet-entry',
        extensionId: id,
        message: `snippet "${name}" is not an object`,
        entry: name,
      });
      continue;
    }
    const prefixes = stringList(raw.prefix)
      .map((prefix) => prefix.trim())
      .filter(Boolean);
    if (prefixes.length === 0) {
      issues.push({
        code: 'missing-prefix',
        extensionId: id,
        message: `snippet "${name}" has no prefix`,
        entry: name,
      });
      continue;
    }
    const body = stringList(raw.body).join('\n');
    if (!body) {
      issues.push({
        code: 'missing-body',
        extensionId: id,
        message: `snippet "${name}" has no body`,
        entry: name,
      });
      continue;
    }
    if (body.length > MAX_SNIPPET_BODY_CHARS) {
      issues.push({
        code: 'body-too-large',
        extensionId: id,
        message: `snippet "${name}" body exceeds ${MAX_SNIPPET_BODY_CHARS} chars`,
        entry: name,
      });
      continue;
    }
    let scope: string[] = [];
    if (raw.scope !== undefined) {
      if (typeof raw.scope !== 'string') {
        issues.push({
          code: 'invalid-scope',
          extensionId: id,
          message: `snippet "${name}" scope is not a comma-separated string`,
          entry: name,
        });
        continue;
      }
      scope = raw.scope
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean);
      const bad = scope.find((part) => !LANGUAGE_ID_PATTERN.test(part));
      if (bad) {
        issues.push({
          code: 'invalid-scope',
          extensionId: id,
          message: `snippet "${name}" scope language "${bad}" is not a language id`,
          entry: name,
        });
        continue;
      }
    }
    snippets.push({
      extensionId: id,
      language,
      name,
      prefixes,
      body,
      description: typeof raw.description === 'string' && raw.description ? raw.description : name,
      scope,
    });
  }
  return { snippets, issues };
}

/** Snippets applying to a language, optionally prefix-filtered. */
export function resolveSnippetsForLanguage(
  snippets: readonly ExtensionSnippet[],
  language: string,
  prefixQuery?: string,
): ExtensionSnippet[] {
  const query = prefixQuery?.toLowerCase();
  return snippets
    .filter((snippet) =>
      snippet.scope.length > 0 ? snippet.scope.includes(language) : snippet.language === language,
    )
    .filter(
      (snippet) =>
        !query || snippet.prefixes.some((prefix) => prefix.toLowerCase().startsWith(query)),
    )
    .sort(
      (a, b) =>
        (a.prefixes[0] ?? '').localeCompare(b.prefixes[0] ?? '') ||
        a.extensionId.localeCompare(b.extensionId) ||
        a.name.localeCompare(b.name),
    );
}

export interface ExpandedTabstop {
  index: number;
  /** Text inserted at every occurrence (placeholder/choice default). */
  defaultValue: string;
  choices?: string[] | undefined;
  /** Offsets in the expanded text, one per occurrence, in order. */
  offsets: number[];
}

export interface SnippetExpansion {
  text: string;
  /** Tabstops in visit order: 1..n, then the final $0 when present. */
  tabstops: ExpandedTabstop[];
  issues: SnippetIssue[];
}

interface ExpandState {
  extensionId: string;
  variables: Readonly<Record<string, string>>;
  issues: SnippetIssue[];
  defaults: Map<number, string>;
  choices: Map<number, string[]>;
  offsets: Map<number, number[]>;
  out: string;
}

function recordTabstop(state: ExpandState, index: number, value: string): void {
  const existing = state.defaults.get(index);
  if (existing === undefined) {
    state.defaults.set(index, value);
  } else if (value && existing !== value) {
    state.issues.push({
      code: 'conflicting-placeholder',
      extensionId: state.extensionId,
      message: `tabstop $${index} placeholder "${value}" conflicts with "${existing}"; first wins`,
      entry: `$${index}`,
    });
    value = existing;
  } else {
    value = existing;
  }
  const offsets = state.offsets.get(index) ?? [];
  offsets.push(state.out.length);
  state.offsets.set(index, offsets);
  state.out += value;
}

/** Expand `body[start..end)`; returns the index after the segment. */
function expandRange(
  state: ExpandState,
  body: string,
  start: number,
  stopAtBrace: boolean,
): number {
  let i = start;
  while (i < body.length) {
    const char = body[i] ?? '';
    if (stopAtBrace && char === '}') return i;
    if (char === '\\' && i + 1 < body.length && '$}\\'.includes(body[i + 1] ?? '')) {
      state.out += body[i + 1];
      i += 2;
      continue;
    }
    if (char !== '$') {
      state.out += char;
      i += 1;
      continue;
    }
    const rest = body.slice(i + 1);
    const bareTabstop = /^(\d+)/.exec(rest);
    if (bareTabstop) {
      recordTabstop(state, Number(bareTabstop[1]), '');
      i += 1 + (bareTabstop[1] ?? '').length;
      continue;
    }
    const bareVariable = /^([A-Za-z_][A-Za-z0-9_]*)/.exec(rest);
    if (bareVariable && body[i + 1] !== '{') {
      expandVariable(state, bareVariable[1] ?? '', undefined);
      i += 1 + (bareVariable[1] ?? '').length;
      continue;
    }
    if (body[i + 1] === '{') {
      i = expandBraced(state, body, i);
      continue;
    }
    state.out += '$';
    i += 1;
  }
  return i;
}

function expandVariable(state: ExpandState, name: string, fallback: string | undefined): void {
  const value = state.variables[name];
  if (value !== undefined) {
    state.out += value;
    return;
  }
  if (!(SNIPPET_VARIABLES as readonly string[]).includes(name)) {
    // VS Code inserts an unknown variable's name as a placeholder.
    state.issues.push({
      code: 'unknown-variable',
      extensionId: state.extensionId,
      message: `unknown snippet variable $${name}; its name is inserted`,
      entry: name,
    });
    state.out += fallback ?? name;
    return;
  }
  state.out += fallback ?? '';
}

/** Expand a braced construct starting at `dollar`; returns next index. */
function expandBraced(state: ExpandState, body: string, dollar: number): number {
  const inner = body.slice(dollar + 2);
  const head = /^(\d+|[A-Za-z_][A-Za-z0-9_]*)/.exec(inner);
  if (!head) {
    state.issues.push({
      code: 'unterminated-placeholder',
      extensionId: state.extensionId,
      message: 'malformed braced placeholder in snippet body; inserted literally',
    });
    state.out += '$' + '{';
    return dollar + 2;
  }
  const name = head[1] ?? '';
  const after = dollar + 2 + name.length;
  const delimiter = body[after];
  if (delimiter === '}') {
    if (/^\d+$/.test(name)) recordTabstop(state, Number(name), '');
    else expandVariable(state, name, undefined);
    return after + 1;
  }
  if (delimiter === '/') return expandTransform(state, body, after, name);
  if (delimiter === '|' && /^\d+$/.test(name)) return expandChoice(state, body, after, name);
  if (delimiter === ':') return expandPlaceholder(state, body, after, name);
  state.issues.push({
    code: 'unterminated-placeholder',
    extensionId: state.extensionId,
    message: `malformed placeholder for ${name}; inserted literally`,
    entry: name,
  });
  state.out += body.slice(dollar, after);
  return after;
}

/** Regex transform `${1/regex/format/flags}`: named, not modelled. */
function expandTransform(state: ExpandState, body: string, after: number, name: string): number {
  // Scan to the matching brace, honouring nested `${...}` in format.
  let depth = 1;
  let close = -1;
  for (let scan = after; scan < body.length; scan++) {
    if (body[scan] === '\\') scan++;
    else if (body[scan] === '$' && body[scan + 1] === '{') {
      depth++;
      scan++;
    } else if (body[scan] === '}' && --depth === 0) {
      close = scan;
      break;
    }
  }
  state.issues.push({
    code: 'unsupported-transform',
    extensionId: state.extensionId,
    message: `snippet transform on ${name} is not modelled; expands empty`,
    entry: name,
  });
  return close === -1 ? body.length : close + 1;
}

/** Choice tabstop `${1|one,two|}`: first choice is the default. */
function expandChoice(state: ExpandState, body: string, after: number, name: string): number {
  const close = body.indexOf('|}', after);
  if (close === -1) {
    state.issues.push({
      code: 'unterminated-placeholder',
      extensionId: state.extensionId,
      message: `choice tabstop $${name} has no closing |}`,
      entry: `$${name}`,
    });
    return body.length;
  }
  const choices = body
    .slice(after + 1, close)
    .split(/(?<!\\),/)
    .map((choice) => choice.replace(/\\([,|\\])/g, '$1'));
  state.choices.set(Number(name), choices);
  recordTabstop(state, Number(name), choices[0] ?? '');
  return close + 2;
}

/** Placeholder/default `${1:nested}` or `${VAR:fallback}`. */
function expandPlaceholder(state: ExpandState, body: string, after: number, name: string): number {
  // Expand nested content into a scratch buffer so its text becomes
  // the tabstop default (or variable fallback).
  const saved = state.out;
  state.out = '';
  const end = expandRange(state, body, after + 1, true);
  const nested = state.out;
  state.out = saved;
  if (body[end] !== '}') {
    state.issues.push({
      code: 'unterminated-placeholder',
      extensionId: state.extensionId,
      message: `placeholder for ${name} has no closing }`,
      entry: name,
    });
  }
  if (/^\d+$/.test(name)) recordTabstop(state, Number(name), nested);
  else expandVariable(state, name, nested);
  return body[end] === '}' ? end + 1 : end;
}

/**
 * Expand a snippet body against variable values. Mirrored tabstops
 * repeat the first placeholder default; `$0` is the final cursor.
 */
export function expandSnippet(
  body: string,
  variables: Readonly<Record<string, string>> = {},
  extensionId = '',
): SnippetExpansion {
  const state: ExpandState = {
    extensionId: extensionId.toLowerCase(),
    variables,
    issues: [],
    defaults: new Map(),
    choices: new Map(),
    offsets: new Map(),
    out: '',
  };
  expandRange(state, body, 0, false);
  const indexes = [...state.offsets.keys()].sort((a, b) => (a === 0 ? 1 : b === 0 ? -1 : a - b));
  return {
    text: state.out,
    tabstops: indexes.map((index) => ({
      index,
      defaultValue: state.defaults.get(index) ?? '',
      choices: state.choices.get(index),
      offsets: state.offsets.get(index) ?? [],
    })),
    issues: state.issues,
  };
}

export interface ExtensionSnippetsInput {
  extensions: readonly {
    extensionId: string;
    snippets?: unknown;
    /** Parsed snippet-file contents keyed by declaration path. */
    files?: Readonly<Record<string, unknown>> | undefined;
  }[];
  language: string;
  prefixQuery?: string | undefined;
  /** Expand the first resolved snippet with this prefix, when given. */
  expandPrefix?: string | undefined;
  variables?: Readonly<Record<string, string>> | undefined;
}

/** One-call plan for the settings procedure: declarations → files → resolve → expand. */
export function planExtensionSnippets(input: ExtensionSnippetsInput): {
  declarations: SnippetDeclaration[];
  snippets: ExtensionSnippet[];
  resolved: ExtensionSnippet[];
  expansion: (SnippetExpansion & { snippet: ExtensionSnippet }) | null;
  issues: SnippetIssue[];
} {
  const { declarations, issues } = parseSnippetContributions(input.extensions);
  const snippets: ExtensionSnippet[] = [];
  const filesByExtension = new Map(
    input.extensions.map((extension) => [extension.extensionId.toLowerCase(), extension.files]),
  );
  for (const declaration of declarations) {
    const file = filesByExtension.get(declaration.extensionId)?.[declaration.path];
    if (file === undefined) continue;
    const parsed = parseExtensionSnippetFile(declaration.extensionId, declaration.language, file);
    snippets.push(...parsed.snippets);
    issues.push(...parsed.issues);
  }
  const resolved = resolveSnippetsForLanguage(snippets, input.language, input.prefixQuery);
  let expansion: (SnippetExpansion & { snippet: ExtensionSnippet }) | null = null;
  if (input.expandPrefix) {
    const snippet = resolved.find((candidate) =>
      candidate.prefixes.includes(input.expandPrefix ?? ''),
    );
    if (snippet) {
      expansion = {
        snippet,
        ...expandSnippet(snippet.body, input.variables ?? {}, snippet.extensionId),
      };
      issues.push(...expansion.issues);
    }
  }
  return { declarations, snippets, resolved, expansion, issues };
}
