/**
 * No native components: app code renders DockFlow components, not
 * raw HTML form controls, so look, behaviour, keyboard handling and
 * adjustability stay in one implementation instead of being
 * re-styled (or forgotten) at every call site.
 *
 * Scanned: .tsx under packages/client/src, plugins and apps/web.
 *
 * Rules (opening JSX tags only):
 *   select, textarea, dialog
 *           forbidden in app code — use the DockFlow component.
 *   button  forbidden outside the vendor dirs below — use the
 *           DockFlow button component.
 *   input   forbidden outside the vendor dirs below, except the
 *           allowlisted types in ALLOWED_INPUT_TYPES (file, range,
 *           hidden; reasons there). Every other type is forbidden
 *           in app code, explicitly including checkbox, text,
 *           radio and password; a missing type defaults to text,
 *           and a dynamic type={...} or a spread that could supply
 *           or override the type cannot prove it is allowlisted,
 *           so both are violations. (A spread object literal with
 *           no type key, e.g. {...{ webkitdirectory: '' }}, cannot
 *           override it and stays legal.)
 *
 * Vendor dirs (VENDOR_DIRS) are allowlisted as the component
 * implementations themselves: hairline, react-bits and ui are
 * where the DockFlow components are built on the native elements,
 * so native tags there are the implementation, not a bypass.
 * node_modules under a scanned tree is third-party code, not app
 * code, and is not scanned.
 *
 * This is a static text scan, not a parser: comments, string and
 * template literals and regex literals are masked out first
 * (line numbers preserved) so a tag named in a comment or string
 * is not a violation, while the literal value of an input's type
 * attribute is still read. JSX text quotes/backticks are handled
 * heuristically; a tag spelled out in JSX text or built via
 * createElement is out of scope.
 *
 * Usage: bun .dev/scripts/no-native-components.ts [--root <dir>]
 *   --root replaces the repo root (the three scanned trees are
 *   looked up under it); if none of them exists under <dir>, <dir>
 *   itself is scanned recursively, which is how a planted test
 *   fixture is checked.
 * Exit 1 on any violation, 0 when clean, 2 on bad usage/root.
 * Each violation prints as file:line; the summary line carries
 * the per-tag counts.
 */

import { existsSync, globSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { toPosixPath } from './posix-path';

const SCAN_ROOTS = ['packages/client/src', 'plugins', 'apps/web'] as const;

const TAGS = ['select', 'textarea', 'dialog', 'input', 'button'] as const;
type Tag = (typeof TAGS)[number];

/**
 * Component-implementation trees: native tags here ARE the DockFlow
 * components (hairline/ui wrap them; react-bits is vendored
 * component code), so they are exempt rather than violations.
 */
const VENDOR_DIRS: { prefix: string; reason: string }[] = [
  {
    prefix: 'packages/client/src/components/hairline/',
    reason: 'hairline component implementations built on native elements',
  },
  {
    prefix: 'packages/client/src/components/react-bits/',
    reason: 'vendored react-bits component implementations',
  },
  {
    prefix: 'packages/client/src/components/ui/',
    reason: 'ui component implementations built on native elements',
  },
];

/**
 * The only native <input> types allowed in app code. Each entry
 * needs its reason: an input type with a DockFlow component
 * equivalent (checkbox, text, radio, password, ...) belongs in
 * that component, not here.
 */
const ALLOWED_INPUT_TYPES: Record<string, string> = {
  // No DockFlow component equivalent for the native file picker;
  // app code triggers this (usually hidden) input from a DockFlow
  // button and reads the chosen files from it.
  file: 'no DockFlow component equivalent for the native file picker',
  // No DockFlow component equivalent for the native range slider
  // in app panels yet; styled by the surrounding DockFlow surface.
  range: 'no DockFlow component equivalent for the native range slider',
  // Not a visible control at all: carries a hidden form value.
  hidden: 'hidden form value, not a visible control',
};

export interface Violation {
  file: string;
  line: number;
  tag: Tag;
  detail: string;
}

export interface FileResult {
  violations: Violation[];
  /** Allowlisted native inputs, counted by type. */
  allowedInputs: Record<string, number>;
  /** Native tags inside vendor dirs, exempt as implementations. */
  vendorOccurrences: number;
}

function isVendorFile(file: string): boolean {
  return VENDOR_DIRS.some((dir) => file.startsWith(dir.prefix));
}

/* ------------------------------------------------------------------ */
/* Masking: blank comments / strings / templates / regex literals,    */
/* preserving length and newlines so offsets and lines stay exact.    */
/* String literal values are kept by opening-quote offset so an       */
/* input's type="file" can still be read after masking.               */
/* ------------------------------------------------------------------ */

interface Literal {
  /** Raw inner text; null for a template with ${...} interpolation. */
  value: string | null;
  /** Offset just past the closing quote/backtick. */
  end: number;
}

interface Masked {
  masked: string;
  literals: Map<number, Literal>;
}

const OPERAND_KEYWORDS = new Set([
  'return',
  'typeof',
  'case',
  'delete',
  'void',
  'in',
  'of',
  'new',
  'yield',
  'await',
  'else',
  'do',
]);

/** The identifier word ending just before offset `at`, if any. */
function prevWord(text: string, at: number): string {
  let j = at - 1;
  while (j >= 0 && /\s/.test(text[j] ?? '')) j--;
  const end = j + 1;
  while (j >= 0 && /[\w$]/.test(text[j] ?? '')) j--;
  return text.slice(j + 1, end);
}

/** Closing-quote offset of the string opening at `at`, or -1. */
function stringLiteralClose(text: string, at: number): number {
  const quote = text[at] ?? '';
  for (let j = at + 1; j < text.length; j++) {
    const c = text[j] ?? '';
    if (c === '\\') j++;
    else if (c === quote) return j;
    else if (c === '\n') return -1;
  }
  return -1;
}

/** Offset past the regex (flags included) opening at `at`, or -1. */
function regexLiteralEnd(text: string, at: number): number {
  let inClass = false;
  for (let j = at + 1; j < text.length; j++) {
    const c = text[j] ?? '';
    if (c === '\\') j++;
    else if (c === '\n') return -1;
    else if (c === '[') inClass = true;
    else if (c === ']') inClass = false;
    else if (c === '/' && !inClass) {
      let end = j + 1;
      while (end < text.length && /[a-z]/i.test(text[end] ?? '')) end++;
      return end;
    }
  }
  return -1;
}

export function maskCommentsAndStrings(text: string): Masked {
  const out = text.split('');
  const literals = new Map<number, Literal>();
  const blank = (from: number, to: number) => {
    for (let k = from; k < to; k++) {
      if (out[k] !== '\n' && out[k] !== '\r') out[k] = ' ';
    }
  };
  // Last significant code character ('' at start; 'x' stands for an
  // operand end such as a string/regex literal). Drives the
  // string/regex/division heuristics below.
  let last = '';
  const operandExpected = (): boolean =>
    last === '' || '=(,[{;:!&|?+-*%<>~^/'.includes(last) || OPERAND_KEYWORDS.has(prevWord(text, i));

  // Template literal state: a stack of open templates (for nested
  // templates inside ${...}) and of ${...} brace depths.
  const templates: { start: number; interpolated: boolean }[] = [];
  const interpolations: number[] = [];
  let inTemplate = false;

  let i = 0;
  while (i < text.length) {
    const ch = text[i] ?? '';
    const next = text[i + 1] ?? '';

    if (inTemplate) {
      if (ch === '\\') {
        blank(i, Math.min(i + 2, text.length));
        i += 2;
      } else if (ch === '`') {
        const open = templates.pop();
        if (open && !open.interpolated) {
          literals.set(open.start, { value: text.slice(open.start + 1, i), end: i + 1 });
        }
        inTemplate = false;
        last = 'x';
        i++;
      } else if (ch === '$' && next === '{') {
        const open = templates[templates.length - 1];
        if (open) open.interpolated = true;
        interpolations.push(1);
        blank(i, i + 2);
        inTemplate = false;
        last = '{';
        i += 2;
      } else {
        blank(i, i + 1);
        i++;
      }
      continue;
    }

    // Comments. A // after a URL scheme in JSX text is not one.
    const urlScheme = /(?:https?|wss?|ftp):$/.test(text.slice(Math.max(0, i - 6), i));
    if (ch === '/' && next === '/' && !urlScheme) {
      let j = i;
      while (j < text.length && text[j] !== '\n') j++;
      blank(i, j);
      i = j;
      continue;
    }
    if (ch === '/' && next === '*') {
      const close = text.indexOf('*/', i + 2);
      const j = close === -1 ? text.length : close + 2;
      blank(i, j);
      i = j;
      continue;
    }

    // Closing brace of a template ${...}: resume the template.
    if (ch === '}' && interpolations.length > 0) {
      const depth = (interpolations[interpolations.length - 1] ?? 1) - 1;
      if (depth === 0) {
        interpolations.pop();
        blank(i, i + 1);
        inTemplate = true;
        i++;
        continue;
      }
      interpolations[interpolations.length - 1] = depth;
    }
    if (ch === '{' && interpolations.length > 0) {
      interpolations[interpolations.length - 1] =
        (interpolations[interpolations.length - 1] ?? 1) + 1;
    }

    // Template literal (including tagged templates). A backtick in
    // JSX text is read as one too, so a paired `code` span naming
    // a tag is masked rather than counted.
    if (ch === '`') {
      templates.push({ start: i, interpolated: false });
      inTemplate = true;
      i++;
      continue;
    }

    // String literal. The previous-character heuristic keeps JSX
    // text apostrophes (don't) from opening a string, and an
    // unterminated quote (unbalanced JSX text quote) is left as
    // text instead of masking to end of line.
    if ((ch === "'" || ch === '"') && (operandExpected() || ')}].'.includes(last))) {
      const close = stringLiteralClose(text, i);
      if (close !== -1) {
        literals.set(i, { value: text.slice(i + 1, close), end: close + 1 });
        blank(i + 1, close); // keep the quotes for attribute parsing
        last = 'x';
        i = close + 1;
        continue;
      }
      last = ch;
      i++;
      continue;
    }

    // Regex literal vs division: a regex only starts where an
    // operand is expected, and must close on the same line.
    if (ch === '/' && operandExpected()) {
      const end = regexLiteralEnd(text, i);
      if (end !== -1) {
        blank(i, end);
        last = 'x';
        i = end;
        continue;
      }
    }

    if (!/\s/.test(ch)) last = ch;
    i++;
  }

  return { masked: out.join(''), literals };
}

/* ------------------------------------------------------------------ */
/* Tag scanning                                                        */
/* ------------------------------------------------------------------ */

/**
 * The input type declared in a masked opening-tag header, read at
 * brace depth 0 so a type= inside an attribute expression does not
 * count. Returns the literal type, 'dynamic' for type={...} that
 * is not a plain string literal, or null when no type attribute
 * is present; spreadAfterType marks a {...spread} that could
 * supply or override the type.
 */
function skipSpaces(masked: string, at: number, end: number): number {
  let j = at;
  while (j < end && /\s/.test(masked[j] ?? '')) j++;
  return j;
}

/** The type value starting at offset `at` in a masked tag header. */
function typeValueAt(
  masked: string,
  literals: Map<number, Literal>,
  at: number,
  headerEnd: number,
): { type: string; dynamicText?: string } {
  const valueCh = masked[at] ?? '';
  if (valueCh === '"' || valueCh === "'") {
    const literal = literals.get(at);
    return literal?.value != null
      ? { type: literal.value }
      : { type: 'dynamic', dynamicText: 'unreadable string' };
  }
  if (valueCh !== '{') {
    return {
      type: 'dynamic',
      dynamicText: masked.slice(at, headerEnd).replace(/\s+/g, ' ').trim().slice(0, 40),
    };
  }
  // type={'file'} / type={`file`} is still a literal type.
  const m = skipSpaces(masked, at + 1, headerEnd);
  const literal =
    masked[m] === '"' || masked[m] === "'" || masked[m] === '`' ? literals.get(m) : undefined;
  if (literal?.value != null && masked[skipSpaces(masked, literal.end, headerEnd)] === '}') {
    return { type: literal.value };
  }
  // Dynamic: report the expression inside the balanced braces.
  let exprDepth = 1;
  let exprEnd = headerEnd;
  for (let n = at + 1; n < headerEnd; n++) {
    if (masked[n] === '{') exprDepth++;
    else if (masked[n] === '}' && --exprDepth === 0) {
      exprEnd = n;
      break;
    }
  }
  return {
    type: 'dynamic',
    dynamicText: masked
      .slice(at + 1, exprEnd)
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 40),
  };
}

/**
 * Whether the {...spread} at offset `at` could supply/override a
 * type attribute. An object-literal spread with no type key and
 * no nested spread (the webkitdirectory idiom) cannot; anything
 * else (identifier, call, computed keys) is unprovable here.
 */
function spreadCanOverrideType(masked: string, at: number, headerEnd: number): boolean {
  const open = skipSpaces(masked, at + 4, headerEnd);
  if (masked[open] !== '{') return true;
  let depth = 0;
  for (let j = open; j < headerEnd; j++) {
    const ch = masked[j] ?? '';
    if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) {
      const body = masked.slice(open, j + 1);
      return /\btype\b/.test(body) || body.includes('...');
    }
  }
  return true;
}

function inputType(
  masked: string,
  literals: Map<number, Literal>,
  headerStart: number,
  headerEnd: number,
): { type: string | null; spreadAfterType: boolean; dynamicText?: string | undefined } {
  let depth = 0;
  let type: string | null = null;
  let typeAt = -1;
  let dynamicText: string | undefined;
  let lastSpreadAt = -1;

  for (let j = headerStart; j < headerEnd; j++) {
    const ch = masked[j] ?? '';
    if (ch === '{') {
      if (
        depth === 0 &&
        masked.startsWith('{...', j) &&
        spreadCanOverrideType(masked, j, headerEnd)
      ) {
        lastSpreadAt = j;
      }
      depth++;
      continue;
    }
    if (ch === '}') {
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (depth !== 0) continue;
    if (
      masked.startsWith('type', j) &&
      /\s/.test(masked[j - 1] ?? ' ') &&
      /[\s=]/.test(masked[j + 4] ?? '')
    ) {
      let k = skipSpaces(masked, j + 4, headerEnd);
      if (masked[k] !== '=') continue; // boolean attr named type
      k = skipSpaces(masked, k + 1, headerEnd);
      typeAt = j;
      ({ type, dynamicText } = typeValueAt(masked, literals, k, headerEnd));
    }
  }

  return {
    type,
    spreadAfterType: lastSpreadAt !== -1 && (typeAt === -1 || lastSpreadAt > typeAt),
    dynamicText,
  };
}

/** Allowlisted type, or the violation detail, for one native input. */
function classifyInput(
  type: string | null,
  spreadAfterType: boolean,
  dynamicText: string | undefined,
): { allowed?: string; detail?: string } {
  const normalized =
    type === null || type === 'dynamic' ? type : type.replace(/\\(.)/g, '$1').trim().toLowerCase();
  if (spreadAfterType) {
    return {
      detail:
        'native <input> with a spread that could supply/override type; ' +
        'file/range/hidden cannot be proven',
    };
  }
  if (normalized === null) {
    return {
      detail:
        'native <input> with no type in app code (defaults to type="text"); ' +
        'only file/range/hidden are allowlisted',
    };
  }
  if (normalized === 'dynamic') {
    return {
      detail:
        `native <input type={${dynamicText ?? '...'}}> in app code; ` +
        'dynamic type cannot prove file/range/hidden',
    };
  }
  if (normalized in ALLOWED_INPUT_TYPES) return { allowed: normalized };
  return {
    detail:
      `native <input type="${normalized}"> in app code; ` +
      'only file/range/hidden are allowlisted',
  };
}

/**
 * End of an opening-tag header starting at `from`: the > at brace
 * depth 0 (a > inside an attribute expression or masked string
 * does not end it).
 */
function headerEndOf(masked: string, from: number): number {
  let depth = 0;
  for (let j = from; j < masked.length; j++) {
    const ch = masked[j] ?? '';
    if (ch === '{') depth++;
    else if (ch === '}') depth = Math.max(0, depth - 1);
    else if (ch === '>' && depth === 0) return j;
  }
  return masked.length;
}

export function checkFile(rawFile: string, text: string): FileResult {
  // Windows enumeration carries backslashes; vendor prefixes are
  // POSIX, so normalize before comparing (see posix-path.ts).
  const file = toPosixPath(rawFile);
  const vendor = isVendorFile(file);
  const { masked, literals } = maskCommentsAndStrings(text);
  const result: FileResult = { violations: [], allowedInputs: {}, vendorOccurrences: 0 };

  const tagPattern = new RegExp(`<(${TAGS.join('|')})(?=[\\s/>]|$)`, 'gm');
  for (const match of masked.matchAll(tagPattern)) {
    const tag = match[1] as Tag;
    const at = match.index;
    // a<select> / foo<button>(...) is a comparison or generic, not
    // JSX; JSX after an identifier is return/yield <tag>.
    const before = masked[at - 1] ?? '';
    if (/[\w$)\]]/.test(before)) {
      const word = masked.slice(Math.max(0, at - 8), at).match(/[\w$]+$/)?.[0] ?? '';
      if (word !== 'return' && word !== 'yield') continue;
    }
    const line = masked.slice(0, at).split('\n').length;

    if (vendor) {
      result.vendorOccurrences++;
      continue;
    }

    if (tag !== 'input') {
      result.violations.push({
        file,
        line,
        tag,
        detail:
          tag === 'button'
            ? 'native <button> outside the vendor component dirs; use the DockFlow button'
            : `native <${tag}> in app code; use the DockFlow component`,
      });
      continue;
    }

    const headerEnd = headerEndOf(masked, at + match[0].length);
    const { type, spreadAfterType, dynamicText } = inputType(
      masked,
      literals,
      at + match[0].length,
      headerEnd,
    );
    const { allowed, detail } = classifyInput(type, spreadAfterType, dynamicText);
    if (allowed) {
      result.allowedInputs[allowed] = (result.allowedInputs[allowed] ?? 0) + 1;
    } else if (detail) {
      result.violations.push({ file, line, tag, detail });
    }
  }

  return result;
}

function scan(root: string): { files: string[]; results: FileResult[] } {
  const present = SCAN_ROOTS.filter((dir) => existsSync(path.join(root, dir)));
  const patterns = present.length > 0 ? present.map((dir) => `${dir}/**/*.tsx`) : ['**/*.tsx'];
  const files = patterns
    .flatMap((pattern) => globSync(pattern, { cwd: root }))
    .map(toPosixPath)
    .filter((file) => !file.split('/').includes('node_modules'))
    .sort();
  return {
    files,
    results: files.map((file) => checkFile(file, readFileSync(path.join(root, file), 'utf8'))),
  };
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  let root = path.resolve(import.meta.dir, '../..');
  let usageError = false;
  for (let a = 0; a < args.length; a++) {
    const arg = args[a] ?? '';
    if (arg === '--root' && args[a + 1]) {
      root = path.resolve(args[a + 1] ?? '');
      a++;
    } else if (arg.startsWith('--root=')) {
      root = path.resolve(arg.slice('--root='.length));
    } else {
      usageError = true;
    }
  }
  if (usageError || !existsSync(root) || !statSync(root).isDirectory()) {
    console.error('usage: bun .dev/scripts/no-native-components.ts [--root <dir>]');
    if (!usageError) console.error(`no-native-components: root is not a directory: ${root}`);
    process.exit(2);
  }

  const { files, results } = scan(root);
  const violations = results.flatMap((result) => result.violations);
  const byTag = Object.fromEntries(TAGS.map((tag) => [tag, 0])) as Record<Tag, number>;
  for (const violation of violations) byTag[violation.tag]++;
  const allowed: Record<string, number> = {};
  let vendorOccurrences = 0;
  for (const result of results) {
    vendorOccurrences += result.vendorOccurrences;
    for (const [type, count] of Object.entries(result.allowedInputs)) {
      allowed[type] = (allowed[type] ?? 0) + count;
    }
  }
  const allowedTotal = Object.values(allowed).reduce((sum, count) => sum + count, 0);
  const violationFiles = new Set(violations.map((violation) => violation.file)).size;

  for (const violation of violations) {
    console.log(`FAIL ${violation.file}:${violation.line} <${violation.tag}> ${violation.detail}`);
  }
  console.log(
    `no-native-components: ${violations.length} violation(s) in ${violationFiles} file(s) ` +
      `(${TAGS.map((tag) => `${tag}=${byTag[tag]}`).join(', ')}); ` +
      `${allowedTotal} allowlisted input(s) ` +
      `(${Object.keys(ALLOWED_INPUT_TYPES)
        .map((type) => `${type}=${allowed[type] ?? 0}`)
        .join(', ')}); ` +
      `${vendorOccurrences} vendor occurrence(s) exempt; ${files.length} .tsx file(s) scanned`,
  );
  process.exit(violations.length ? 1 : 0);
}
