/**
 * Static tRPC procedure enumeration for the exhaustive explorer
 * (issue #1735, unit 2/4).
 *
 * The procedure surface is derived by parsing source text only:
 * starting at `appRouter` in `packages/server/src/trpc.ts`, router
 * object literals (`t.router({ ... })` and plain procedure-record
 * objects spread into routers) are walked property by property,
 * following imported identifiers and re-export barrels to the file
 * that defines each sub-router. A property whose value is a
 * procedure chain (`.query(` / `.mutation(` / `.subscription(`) is a
 * leaf procedure; a bare identifier is resolved to its definition
 * (sub-router, procedure record, single procedure, or alias).
 *
 * Nothing is imported from the server, so enumeration has no DB,
 * auth, or environment side effects and runs in a plain unit test.
 * Anything the parser cannot classify is returned in `unresolved`
 * by name — never silently dropped, because a dropped procedure is
 * a hole in the explorer's action space.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

export interface TrpcProcedureEntry {
  kind: 'trpc-procedure';
  /** Dotted procedure path, e.g. `files.list`. */
  id: string;
  /** Repo-relative file defining the leaf procedure. */
  source: string;
}

export interface TrpcEnumeration {
  procedures: TrpcProcedureEntry[];
  /** `prefix: expression` strings the parser could not classify. */
  unresolved: string[];
  /** Dotted paths defined more than once at the same prefix (spread
   * collisions; in JS the later definition wins). */
  duplicates: string[];
}

/**
 * Blank out comments, string contents, template literals and regex
 * literals, preserving length and newlines, so brace matching and
 * property splitting only see code structure. Quotes are kept (so
 * quoted keys stay recognisable) but their contents are blanked;
 * callers that need a string value read it from the original text
 * at the same offsets.
 */
interface MaskState {
  text: string;
  out: string[];
}

function blankRange(state: MaskState, from: number, to: number): void {
  for (let i = from; i < to; i++) {
    if (state.out[i] !== '\n') state.out[i] = ' ';
  }
}

// Each scanner returns the index just past the construct it
// consumed. Template expressions recurse into code scanning, so
// strings/regexes/nested templates inside `${ ... }` (e.g. a regex
// character class containing a quote) cannot corrupt the brace
// depth of the surrounding code.
function scanString(state: MaskState, start: number): number {
  const { text } = state;
  const quote = text[start] as string;
  let j = start + 1;
  while (j < text.length && text[j] !== quote && text[j] !== '\n') {
    if (text[j] === '\\') j++;
    j++;
  }
  blankRange(state, start + 1, j);
  return Math.min(j + 1, text.length);
}

function scanRegex(state: MaskState, start: number): number {
  const { text } = state;
  let j = start + 1;
  let inClass = false;
  while (j < text.length && text[j] !== '\n') {
    const t = text[j] as string;
    if (t === '\\') {
      j += 2;
      continue;
    }
    if (t === '[') inClass = true;
    else if (t === ']') inClass = false;
    else if (t === '/' && !inClass) break;
    j++;
  }
  let end = Math.min(j + 1, text.length);
  while (end < text.length && /[a-z]/i.test(text[end] as string)) end++;
  blankRange(state, start, end);
  return end;
}

function scanTemplate(state: MaskState, start: number): number {
  const { text } = state;
  let j = start + 1;
  while (j < text.length) {
    const t = text[j] as string;
    if (t === '\\') {
      j += 2;
    } else if (t === '`') {
      j++;
      break;
    } else if (t === '$' && text[j + 1] === '{') {
      j = scanCode(state, j + 2, true);
    } else {
      j++;
    }
  }
  const end = Math.min(j, text.length);
  blankRange(state, start, end);
  return end;
}

function scanComment(state: MaskState, start: number): number {
  const { text } = state;
  const line = text[start + 1] === '/';
  const end = line ? text.indexOf('\n', start) : text.indexOf('*/', start + 2);
  const stop = end === -1 ? text.length : line ? end : end + 2;
  blankRange(state, start, stop);
  return stop;
}

function nextLastToken(last: string, c: string): string {
  if (/\s/.test(c)) return last;
  return /[\w$]/.test(c) && /[\w$]/.test(last) ? (last + c).slice(-6) : c;
}

function opensRegex(last: string): boolean {
  return last === '' || '(,=:[!&|?{};+-*%<>^~'.includes(last) || last === 'return';
}

/**
 * Scan code from `start`. When `inTemplateExpression`, stop just
 * past the `}` that closes the expression (depth back to zero).
 */
function scanCode(state: MaskState, start: number, inTemplateExpression: boolean): number {
  const { text } = state;
  let i = start;
  let depth = 0;
  // Last significant token, for the regex/division heuristic: a
  // slash where a value is expected opens a regex literal.
  let last = '';
  while (i < text.length) {
    const c = text[i] as string;
    const next = text[i + 1] ?? '';
    if (c === '/' && (next === '/' || next === '*')) {
      i = scanComment(state, i);
    } else if (c === "'" || c === '"') {
      i = scanString(state, i);
      last = c;
    } else if (c === '`') {
      i = scanTemplate(state, i);
      last = '`';
    } else if (c === '/' && opensRegex(last)) {
      i = scanRegex(state, i);
      last = '/';
    } else {
      if (inTemplateExpression && c === '{') depth++;
      else if (inTemplateExpression && c === '}') {
        if (depth === 0) return i + 1;
        depth--;
      }
      last = nextLastToken(last, c);
      i++;
    }
  }
  return i;
}

export function maskNonCode(text: string): string {
  const state: MaskState = { text, out: text.split('') };
  scanCode(state, 0, false);
  return state.out.join('');
}

/** Index of the `}` matching the `{` at `open` in masked text. */
function matchingBrace(masked: string, open: number): number {
  let depth = 0;
  for (let i = open; i < masked.length; i++) {
    if (masked[i] === '{') depth++;
    else if (masked[i] === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

interface ObjectProperty {
  /** Property key, or null for a spread. */
  key: string | null;
  /** Spread identifier when key is null. */
  spread?: string;
  /** Masked value expression text. */
  value: string;
}

/**
 * Split the top level of an object literal body (masked text between
 * the outer braces) into properties. Nested objects, arrays, calls
 * and function bodies stay inside their property's value text.
 */
function splitObjectProperties(body: string, originalBody: string): ObjectProperty[] {
  const props: ObjectProperty[] = [];
  let depth = 0;
  let start = 0;
  const segments: Array<[number, number]> = [];
  for (let i = 0; i < body.length; i++) {
    const c = body[i] as string;
    if (c === '{' || c === '[' || c === '(') depth++;
    else if (c === '}' || c === ']' || c === ')') depth--;
    else if (c === ',' && depth === 0) {
      segments.push([start, i]);
      start = i + 1;
    }
  }
  segments.push([start, body.length]);
  for (const [from, to] of segments) {
    const segment = body.slice(from, to).trim();
    if (!segment) continue;
    const spread = /^\.\.\.([A-Za-z_$][\w$]*)$/.exec(segment);
    if (spread) {
      props.push({ key: null, spread: spread[1] as string, value: '' });
      continue;
    }
    // Key: identifier or quoted string (contents blanked in masked
    // text, read from the original at the same offsets).
    const keyMatch = /^([A-Za-z_$][\w$]*|'[^']*'|"[^"]*")\s*:/.exec(segment);
    if (!keyMatch) {
      props.push({ key: `?${segment.slice(0, 40)}`, value: segment });
      continue;
    }
    let key = keyMatch[1] as string;
    if (key.startsWith("'") || key.startsWith('"')) {
      const offset = body.indexOf(segment, from);
      key = originalBody.slice(offset + 1, offset + key.length - 1);
    }
    props.push({ key, value: segment.slice(keyMatch[0].length).trim() });
  }
  return props;
}

interface SourceFile {
  /** Absolute path. */
  abs: string;
  /** Repo-relative path with forward slashes. */
  rel: string;
  original: string;
  masked: string;
  /** Local name -> { imported name, module specifier }. */
  imports: Map<string, { name: string; specifier: string }>;
  /** Exported name -> { name in target, module specifier } (barrels). */
  reExports: Map<string, { name: string; specifier: string }>;
  /** `export * from '...'` specifiers. */
  starReExports: string[];
}

const ALIASES: Array<[string, string]> = [
  ['@dockflow/server/', 'packages/server/src/'],
  ['@dockflow/client/', 'packages/client/src/'],
  ['@dockflow/lib/', 'packages/lib/src/'],
  ['@/', 'packages/client/src/'],
];

export class TrpcStaticEnumerator {
  private readonly root: string;
  private readonly cache = new Map<string, SourceFile | null>();
  private readonly procedures: TrpcProcedureEntry[] = [];
  private readonly unresolved: string[] = [];
  private readonly seen = new Map<string, string>();
  private readonly duplicates: string[] = [];

  constructor(root: string) {
    this.root = root;
  }

  enumerate(): TrpcEnumeration {
    const entry = this.load(path.join(this.root, 'packages/server/src/trpc.ts'));
    if (!entry) throw new Error('packages/server/src/trpc.ts not found');
    this.walkDefinition(entry, 'appRouter', '', []);
    const procedures = [...this.procedures].sort((a, b) => a.id.localeCompare(b.id));
    return {
      procedures,
      unresolved: [...this.unresolved].sort(),
      duplicates: [...this.duplicates].sort(),
    };
  }

  private load(abs: string): SourceFile | null {
    const cached = this.cache.get(abs);
    if (cached !== undefined) return cached;
    if (!existsSync(abs)) {
      this.cache.set(abs, null);
      return null;
    }
    const original = readFileSync(abs, 'utf8');
    const file: SourceFile = {
      abs,
      rel: path.relative(this.root, abs).split(path.sep).join('/'),
      original,
      masked: maskNonCode(original),
      imports: new Map(),
      reExports: new Map(),
      starReExports: [],
    };
    // Import / re-export statements are read from the original text:
    // module specifiers are string contents (blanked when masked).
    const importRe =
      /\bimport\s+(?:type\s+)?(?:\{([^}]*)\}|([A-Za-z_$][\w$]*))\s+from\s+['"]([^'"]+)['"]/g;
    for (const match of original.matchAll(importRe)) {
      const specifier = match[3] as string;
      if (match[2]) file.imports.set(match[2], { name: 'default', specifier });
      for (const part of (match[1] ?? '').split(',')) {
        const named = /^\s*(?:type\s+)?([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?\s*$/.exec(
          part,
        );
        if (named) {
          file.imports.set(named[2] ?? (named[1] as string), {
            name: named[1] as string,
            specifier,
          });
        }
      }
    }
    const reExportRe = /\bexport\s+\{([^}]*)\}\s+from\s+['"]([^'"]+)['"]/g;
    for (const match of original.matchAll(reExportRe)) {
      for (const part of (match[1] as string).split(',')) {
        const named = /^\s*(?:type\s+)?([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?\s*$/.exec(
          part,
        );
        if (named) {
          file.reExports.set(named[2] ?? (named[1] as string), {
            name: named[1] as string,
            specifier: match[2] as string,
          });
        }
      }
    }
    for (const match of original.matchAll(/\bexport\s+\*\s+from\s+['"]([^'"]+)['"]/g)) {
      file.starReExports.push(match[1] as string);
    }
    this.cache.set(abs, file);
    return file;
  }

  private resolveModule(from: SourceFile, specifier: string): SourceFile | null {
    let base: string | null = null;
    if (specifier.startsWith('.')) {
      base = path.resolve(path.dirname(from.abs), specifier);
    } else {
      for (const [prefix, target] of ALIASES) {
        if (specifier.startsWith(prefix)) {
          base = path.join(this.root, target, specifier.slice(prefix.length));
          break;
        }
      }
    }
    if (!base) return null;
    for (const candidate of [
      `${base}.ts`,
      `${base}.tsx`,
      path.join(base, 'index.ts'),
      path.join(base, 'index.tsx'),
      base,
    ]) {
      const file = this.load(candidate);
      if (file) return file;
    }
    return null;
  }

  /**
   * The initializer expression of `const <name> = ...` (exported or
   * not) in a file, as masked text, or null when not defined there.
   */
  private initializer(file: SourceFile, name: string): string | null {
    const re = new RegExp(`(?:^|[;\\n])\\s*(?:export\\s+)?const\\s+${name}\\s*(?::[^=;]+)?=`);
    const match = re.exec(file.masked);
    if (!match) return null;
    const start = match.index + match[0].length;
    let depth = 0;
    for (let i = start; i < file.masked.length; i++) {
      const c = file.masked[i] as string;
      if (c === '{' || c === '[' || c === '(') depth++;
      else if (c === '}' || c === ']' || c === ')') depth--;
      else if (c === ';' && depth === 0) return file.masked.slice(start, i).trim();
    }
    return file.masked.slice(start).trim();
  }

  /**
   * Resolve a name to the file + initializer that defines it,
   * following imports and re-export barrels. Null when unresolvable.
   */
  private resolveDefinition(
    file: SourceFile,
    name: string,
    seen: string[] = [],
  ): { file: SourceFile; init: string } | null {
    const guard = `${file.rel}#${name}`;
    if (seen.includes(guard)) return null;
    const init = this.initializer(file, name);
    if (init !== null) return { file, init };
    const imported = file.imports.get(name);
    if (imported) {
      const target = this.resolveModule(file, imported.specifier);
      if (target) return this.resolveDefinition(target, imported.name, [...seen, guard]);
    }
    const reExported = file.reExports.get(name);
    if (reExported) {
      const target = this.resolveModule(file, reExported.specifier);
      if (target) return this.resolveDefinition(target, reExported.name, [...seen, guard]);
    }
    for (const specifier of file.starReExports) {
      const target = this.resolveModule(file, specifier);
      if (target && this.initializer(target, name) !== null) {
        return this.resolveDefinition(target, name, [...seen, guard]);
      }
    }
    return null;
  }

  /** Walk `object.member` where object is a procedure record. */
  private walkMember(
    file: SourceFile,
    object: string,
    member: string,
    prefix: string,
    stack: string[],
  ): void {
    const resolved = this.resolveDefinition(file, object);
    if (!resolved) {
      this.unresolved.push(`${prefix}: cannot resolve ${object} in ${file.rel}`);
      return;
    }
    const init = resolved.init.trim();
    if (/^[A-Za-z_$][\w$]*$/.test(init)) {
      this.walkMember(resolved.file, init, member, prefix, stack);
      return;
    }
    const open = init.indexOf('{');
    const close = open === -1 ? -1 : matchingBrace(init, open);
    if (close === -1) {
      this.unresolved.push(`${prefix}: ${object} is not an object record in ${resolved.file.rel}`);
      return;
    }
    const body = init.slice(open + 1, close);
    const at = resolved.file.masked.indexOf(init);
    const originalBody = at === -1 ? body : resolved.file.original.slice(at + open + 1, at + close);
    for (const prop of splitObjectProperties(body, originalBody)) {
      if (prop.key === member) {
        this.walkExpression(resolved.file, prop.value, prefix, stack, member);
        return;
      }
      if (prop.key === null && prop.spread) {
        // Member may live in a spread record; try it, and only
        // report if no spread yields it (checked by caller count).
        const before = this.procedures.length + this.unresolved.length;
        this.walkMember(resolved.file, prop.spread, member, prefix, stack);
        if (this.procedures.length + this.unresolved.length !== before) return;
      }
    }
    this.unresolved.push(`${prefix}: ${object}.${member} not found in ${resolved.file.rel}`);
  }

  /**
   * Walk a router factory call `createXRouter(deps)`: resolve the
   * function and walk the single `return t.router({ ... })` (or
   * `return { ... }` procedure record) in its body. Arguments are
   * dependencies, not procedure definitions, and are not walked.
   */
  private walkFactory(file: SourceFile, name: string, prefix: string, stack: string[]): void {
    let target = file;
    let fnName = name;
    const imported = file.imports.get(name);
    if (imported) {
      const resolved = this.resolveModule(file, imported.specifier);
      if (resolved) {
        target = resolved;
        fnName = imported.name;
      }
    }
    const fnRe = new RegExp(`function\\s+${fnName}\\s*\\(`);
    const fnMatch = fnRe.exec(target.masked);
    if (!fnMatch) {
      this.unresolved.push(`${prefix || name}: factory ${name} not found via ${file.rel}`);
      return;
    }
    const bodyOpen = target.masked.indexOf('{', fnMatch.index);
    const bodyClose = bodyOpen === -1 ? -1 : matchingBrace(target.masked, bodyOpen);
    if (bodyClose === -1) {
      this.unresolved.push(`${prefix || name}: unbalanced factory ${name} in ${target.rel}`);
      return;
    }
    const body = target.masked.slice(bodyOpen, bodyClose);
    // Only returns at the factory body's top level count; nested
    // helper functions return their own objects.
    const returns = [...body.matchAll(/return\s+((?:t\s*\.\s*)?router\s*\(\s*\{|\{)/g)].filter(
      (match) => {
        let depth = 0;
        for (let i = 0; i < (match.index as number); i++) {
          if (body[i] === '{') depth++;
          else if (body[i] === '}') depth--;
        }
        return depth === 1;
      },
    );
    if (returns.length !== 1) {
      this.unresolved.push(
        `${prefix || name}: factory ${name} in ${target.rel} has ${returns.length} router returns`,
      );
      return;
    }
    const ret = returns[0] as RegExpMatchArray;
    const expr = body.slice((ret.index as number) + ret[0].length - (ret[1] as string).length);
    this.walkExpression(target, expr, prefix, stack, name);
  }

  /**
   * Walk a named definition (router / procedure record / single
   * procedure / alias) reachable from `file`, emitting leaves under
   * `prefix`. `stack` guards reference cycles at the same prefix;
   * the same router mounted twice (e.g. `agent` and its legacy
   * alias `chat`) is walked once per mount, as tRPC serves both.
   */
  private walkDefinition(file: SourceFile, name: string, prefix: string, stack: string[]): void {
    const guard = `${file.rel}#${name}@${prefix}`;
    if (stack.includes(guard)) {
      this.unresolved.push(`${prefix || name}: reference cycle at ${guard}`);
      return;
    }
    const resolved = this.resolveDefinition(file, name);
    if (!resolved) {
      this.unresolved.push(`${prefix || name}: cannot resolve ${name} in ${file.rel}`);
      return;
    }
    this.walkExpression(resolved.file, resolved.init, prefix, [...stack, guard], name);
  }

  /** Classify one value expression at `prefix` and walk into it. */
  private walkExpression(
    file: SourceFile,
    value: string,
    prefix: string,
    stack: string[],
    label: string,
  ): void {
    const trimmed = value.trim();
    const routerCall = /^(?:t\s*\.\s*)?router\s*\(\s*\{/.exec(trimmed);
    if (routerCall || trimmed.startsWith('{')) {
      const open = trimmed.indexOf('{');
      const close = matchingBrace(trimmed, open);
      if (close === -1) {
        this.unresolved.push(`${prefix || label}: unbalanced object in ${file.rel}`);
        return;
      }
      // Quoted keys need original text at the same offsets; the
      // masked initializer is a slice, so locate it in the file.
      const body = trimmed.slice(open + 1, close);
      const at = file.masked.indexOf(trimmed);
      const originalBody = at === -1 ? body : file.original.slice(at + open + 1, at + close);
      for (const prop of splitObjectProperties(body, originalBody)) {
        if (prop.key === null) {
          if (prop.spread) this.walkDefinition(file, prop.spread, prefix, stack);
          continue;
        }
        const childPrefix = prefix ? `${prefix}.${prop.key}` : prop.key;
        this.walkExpression(file, prop.value, childPrefix, stack, prop.key);
      }
      return;
    }
    if (/^[A-Za-z_$][\w$]*$/.test(trimmed)) {
      this.walkDefinition(file, trimmed, prefix, stack);
      return;
    }
    const member = /^([A-Za-z_$][\w$]*)\.([A-Za-z_$][\w$]*)$/.exec(trimmed);
    if (member) {
      this.walkMember(file, member[1] as string, member[2] as string, prefix, stack);
      return;
    }
    const factory = /^([A-Za-z_$][\w$]*)\s*\(/.exec(trimmed);
    if (factory) {
      this.walkFactory(file, factory[1] as string, prefix, stack);
      return;
    }
    if (/\.(?:query|mutation|subscription)\s*\(/.test(trimmed)) {
      this.emit(prefix, file.rel);
      return;
    }
    this.unresolved.push(
      `${prefix || label}: unclassified expression in ${file.rel}: ${trimmed.slice(0, 80)}`,
    );
  }

  private emit(id: string, source: string): void {
    const previous = this.seen.get(id);
    if (previous !== undefined) {
      this.duplicates.push(`${id} (${previous} and ${source})`);
      // Later definition wins in JS object spread; keep one entry
      // pointing at the winning (latest) source.
      const existing = this.procedures.find((p) => p.id === id);
      if (existing) existing.source = source;
      return;
    }
    this.seen.set(id, source);
    this.procedures.push({ kind: 'trpc-procedure', id, source });
  }
}

/** Enumerate every tRPC procedure under `root` (repo root). */
export function enumerateTrpcProcedures(root: string): TrpcEnumeration {
  return new TrpcStaticEnumerator(root).enumerate();
}
