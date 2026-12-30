/**
 * Inline values while debugging (VS Code parity §12): the end-of-line
 * `name = value` decorations VS Code paints for variables referenced on
 * visible source lines while execution is stopped. Pure engine: given
 * the stopped frame's variables and the source lines on screen, decide
 * which decorations exist, in which order, with what text. Rendering
 * them in the editor and fetching variables from a debug adapter
 * remain wiring work.
 *
 * Fail-closed with named issues: duplicate variable names, empty
 * names and invalid/duplicate source lines are reported, never
 * silently merged. Identifiers inside strings and comments never
 * decorate; a member chain (`this.count`) decorates only when the
 * whole chain is a known variable, otherwise its head (`obj` in
 * `obj.prop`) decorates when known. Regex literals are not parsed —
 * identifiers inside one may decorate, a named limitation.
 */

export interface InlineValueVariable {
  /** Variable name as the adapter reports it; may be a member chain. */
  name: string;
  /** Adapter-rendered value, e.g. `42`, `"text"`, `{…}`. */
  value: string;
}

export interface InlineValueSourceLine {
  /** 1-based line number. */
  line: number;
  text: string;
}

export type InlineValuesMode = 'on' | 'off' | 'auto';

export interface InlineValuesOptions {
  /** `debug.inlineValues`: on / off / auto (default on). */
  mode?: InlineValuesMode | undefined;
  /**
   * For mode `auto`, the caller's resolution of when auto shows
   * values; decorations appear only when this is true.
   */
  autoEnabled?: boolean | undefined;
  /** Only decorate lines in this inclusive 1-based range. */
  fromLine?: number | undefined;
  toLine?: number | undefined;
  /** Cap decorations per line (default 4, minimum 1). */
  maxPerLine?: number | undefined;
  /** Truncate each rendered value to this length (default 40). */
  maxValueLength?: number | undefined;
  /** Values from the previous stop, to flag what changed. */
  previousValues?: Record<string, string> | undefined;
}

export interface InlineValueEntry {
  name: string;
  /** Flattened, possibly truncated value as rendered. */
  value: string;
  truncated: boolean;
  /** True when a previous value exists and differs. */
  changed: boolean;
  /** 0-based column of the first reference on the line. */
  column: number;
}

export interface InlineValueDecoration {
  line: number;
  entries: InlineValueEntry[];
  /** End-of-line text, e.g. `x = 1, name = "ada"`. */
  text: string;
}

export interface InlineValueIssue {
  code: 'duplicate-variable' | 'empty-name' | 'invalid-line' | 'duplicate-line';
  message: string;
  name?: string | undefined;
  line?: number | undefined;
}

export interface InlineValuesResult {
  decorations: InlineValueDecoration[];
  issues: InlineValueIssue[];
}

const KEYWORDS = new Set([
  'async',
  'await',
  'break',
  'case',
  'catch',
  'class',
  'const',
  'continue',
  'debugger',
  'default',
  'delete',
  'do',
  'else',
  'export',
  'extends',
  'false',
  'finally',
  'for',
  'function',
  'if',
  'import',
  'in',
  'instanceof',
  'let',
  'new',
  'null',
  'of',
  'return',
  'static',
  'super',
  'switch',
  'this',
  'throw',
  'true',
  'try',
  'typeof',
  'undefined',
  'var',
  'void',
  'while',
  'yield',
]);

/**
 * Blank out string contents and comments, preserving columns, so
 * identifier scanning only sees code. `inBlockComment` carries block
 * comment state across lines.
 */
function blankNonCode(
  text: string,
  inBlockComment: boolean,
): { code: string; inBlockComment: boolean } {
  const chars = [...text];
  let block = inBlockComment;
  let i = 0;
  while (i < chars.length) {
    const c = chars[i] ?? '';
    const next = chars[i + 1] ?? '';
    if (block) {
      if (c === '*' && next === '/') {
        chars[i] = ' ';
        chars[i + 1] = ' ';
        i += 2;
        block = false;
      } else {
        chars[i] = ' ';
        i += 1;
      }
      continue;
    }
    if (c === '/' && next === '*') {
      chars[i] = ' ';
      chars[i + 1] = ' ';
      i += 2;
      block = true;
      continue;
    }
    if (c === '/' && next === '/') {
      for (; i < chars.length; i += 1) chars[i] = ' ';
      break;
    }
    if (c === "'" || c === '"' || c === '`') {
      const quote = c;
      chars[i] = ' ';
      i += 1;
      while (i < chars.length) {
        if (chars[i] === '\\') {
          chars[i] = ' ';
          if (i + 1 < chars.length) chars[i + 1] = ' ';
          i += 2;
          continue;
        }
        const closing = chars[i] === quote;
        chars[i] = ' ';
        i += 1;
        if (closing) break;
      }
      continue;
    }
    i += 1;
  }
  return { code: chars.join(''), inBlockComment: block };
}

const CHAIN = /[A-Za-z_$][A-Za-z0-9_$]*(?:\s*\.\s*[A-Za-z_$][A-Za-z0-9_$]*)*/g;

function flattenValue(value: string, maxLength: number): { value: string; truncated: boolean } {
  const flat = value.replace(/\s+/g, ' ').trim();
  if (flat.length <= maxLength) return { value: flat, truncated: false };
  return { value: `${flat.slice(0, Math.max(1, maxLength - 1))}…`, truncated: true };
}

function indexVariables(
  variables: InlineValueVariable[],
  issues: InlineValueIssue[],
): Map<string, InlineValueVariable> {
  const byName = new Map<string, InlineValueVariable>();
  for (const variable of variables) {
    const name = variable.name.trim();
    if (!name) {
      issues.push({ code: 'empty-name', message: 'Inline value variable with an empty name' });
    } else if (byName.has(name)) {
      issues.push({
        code: 'duplicate-variable',
        message: `Duplicate inline value variable "${name}"; first value wins`,
        name,
      });
    } else {
      byName.set(name, { name, value: variable.value });
    }
  }
  return byName;
}

function normaliseLines(
  sourceLines: InlineValueSourceLine[],
  issues: InlineValueIssue[],
): InlineValueSourceLine[] {
  const seen = new Set<number>();
  const lines: InlineValueSourceLine[] = [];
  for (const sourceLine of sourceLines) {
    if (!Number.isInteger(sourceLine.line) || sourceLine.line < 1) {
      issues.push({
        code: 'invalid-line',
        message: `Inline value source line ${sourceLine.line} is not a positive integer`,
        line: sourceLine.line,
      });
    } else if (seen.has(sourceLine.line)) {
      issues.push({
        code: 'duplicate-line',
        message: `Duplicate inline value source line ${sourceLine.line}; first wins`,
        line: sourceLine.line,
      });
    } else {
      seen.add(sourceLine.line);
      lines.push(sourceLine);
    }
  }
  return lines.sort((a, b) => a.line - b.line);
}

function entriesForLine(
  code: string,
  byName: Map<string, InlineValueVariable>,
  maxPerLine: number,
  maxValueLength: number,
  previousValues: Record<string, string> | undefined,
): InlineValueEntry[] {
  const entries: InlineValueEntry[] = [];
  const used = new Set<string>();
  for (const match of code.matchAll(CHAIN)) {
    if (entries.length >= maxPerLine) break;
    const chain = (match[0] ?? '').replace(/\s+/g, '');
    const head = chain.split('.')[0] ?? '';
    const name = byName.has(chain) ? chain : byName.has(head) ? head : undefined;
    if (!name || used.has(name)) continue;
    if (!chain.includes('.') && KEYWORDS.has(name)) continue;
    const variable = byName.get(name);
    if (!variable) continue;
    used.add(name);
    const rendered = flattenValue(variable.value, maxValueLength);
    const previous = previousValues?.[name];
    entries.push({
      name,
      value: rendered.value,
      truncated: rendered.truncated,
      changed: previous !== undefined && previous !== variable.value,
      column: match.index,
    });
  }
  return entries;
}

export function computeInlineValues(
  variables: InlineValueVariable[],
  sourceLines: InlineValueSourceLine[],
  options: InlineValuesOptions = {},
): InlineValuesResult {
  const issues: InlineValueIssue[] = [];
  const byName = indexVariables(variables, issues);
  const lines = normaliseLines(sourceLines, issues);
  const mode = options.mode ?? 'on';
  const enabled = mode === 'on' || (mode === 'auto' && options.autoEnabled === true);
  if (!enabled || byName.size === 0) return { decorations: [], issues };

  const maxPerLine = Math.max(1, Math.floor(options.maxPerLine ?? 4));
  const maxValueLength = Math.max(2, Math.floor(options.maxValueLength ?? 40));
  const decorations: InlineValueDecoration[] = [];
  let inBlockComment = false;
  for (const sourceLine of lines) {
    const blanked = blankNonCode(sourceLine.text, inBlockComment);
    inBlockComment = blanked.inBlockComment;
    if (options.fromLine !== undefined && sourceLine.line < options.fromLine) continue;
    if (options.toLine !== undefined && sourceLine.line > options.toLine) continue;
    const entries = entriesForLine(
      blanked.code,
      byName,
      maxPerLine,
      maxValueLength,
      options.previousValues,
    );
    if (entries.length > 0) {
      decorations.push({
        line: sourceLine.line,
        entries,
        text: entries.map((entry) => `${entry.name} = ${entry.value}`).join(', '),
      });
    }
  }
  return { decorations, issues };
}
