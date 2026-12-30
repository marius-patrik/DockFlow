/**
 * Merge-artefact gate (.agents/notes/plans/autonomy.md item 17, TODO row 108):
 * deterministic, no-dependency check for the failure mode parallel
 * slices keep producing — a merge that "succeeded" but left fused
 * content behind. Recurring examples: conflict markers committed in a
 * panel, two whats-new entries fused into one object (losing a
 * date/title), and profile JSON fused into invalid JSON or duplicate
 * keys (the later value silently wins, so the loss is invisible at
 * runtime).
 *
 *   bun .dev/scripts/merge-artefacts.ts            tracked files (git ls-files)
 *   bun .dev/scripts/merge-artefacts.ts --staged   staged files only
 *   bun .dev/scripts/merge-artefacts.ts <path>...  named files, cwd-relative
 *   bun .dev/scripts/merge-artefacts.ts --json
 *
 * Verify runs the tracked-files mode. Findings print rule + path +
 * line + detail; exit 1 on any finding. There is no baseline: a merge
 * artefact is never intentional, so the fix is always to split/union
 * the fused content properly, never to allowlist it. Binary files
 * (NUL byte / known binary extension) and files over 5 MB are
 * skipped. A marker example in docs must be indented or fenced
 * mid-line: a line that is exactly a marker is a finding.
 *
 * Beyond markers, fused whats-new entries and duplicate JSON keys,
 * the gate catches the other silent-loss fusions: duplicate YAML /
 * TOML keys (settings/profile layers are YAML — later value wins),
 * duplicate TODO table rows, an exactly repeated adjacent block,
 * and (in `merge-artefacts-code.ts`) duplicate declarations, import
 * bindings, exports, object keys/methods and switch cases in TS/JS.
 * `scanText` is the single dispatch every entry point shares, so
 * the CLI, verify and autonomy-smoke can never drift apart.
 *
 * Two naming families share one implementation each: the `scan*`
 * names (autonomy-smoke, unit tests) and the `find*`/`check*` names
 * (unit tests, `scanMergeArtefacts`). `scanWhatsNew` reports fused
 * entries at the entry line; `checkWhatsNewText` is the stricter
 * token-level check (orphan strings, unknown/empty/bad-date fields,
 * verbatim-duplicated entries) used by `scanText` and the CLI.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { isCodePath, scanDuplicateDeclarations } from './merge-artefacts-code';
import {
  isPlanPath,
  isTodoPath,
  PLAN_OPEN_BOX_CAP,
  PLAN_SECTIONS,
  PLAN_UMBRELLA_TITLE,
  type PlanSection,
  parseTodoRows,
  todoFileForRow,
  todoItemKey,
  todoRowIsBacklog,
  todoRowNeedsMaintainerApproval,
  todoRowNotAgentClosable,
  todoRowNumber,
  todoSectionForRow,
} from './todo-table';

export { isCodePath, scanDuplicateDeclarations };

export interface ArtefactFinding {
  rule: string;
  path: string;
  line: number;
  detail: string;
}

/** Alias kept for the `find*`/`check*` API family; same shape. */
export type MergeArtefactFinding = ArtefactFinding;

export const WHATS_NEW_PATH = 'packages/client/src/lib/help/whats-new.ts';
/** Entries live in part files under whats-new/ since the god-file split;
 * whats-new.ts only spreads them. Both are checked. */
export const isWhatsNewPath = (relPath: string) =>
  relPath === WHATS_NEW_PATH ||
  relPath.endsWith(`/${WHATS_NEW_PATH}`) ||
  /(^|\/)src\/lib\/help\/whats-new\/part-\d+\.ts$/.test(relPath);

const MAX_BYTES = 5 * 1024 * 1024;
const BINARY_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.ico',
  '.icns',
  '.svgz',
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.eot',
  '.mp3',
  '.mp4',
  '.wav',
  '.ogg',
  '.webm',
  '.pdf',
  '.zip',
  '.gz',
  '.xz',
  '.bz2',
  '.7z',
  '.wasm',
  '.node',
  '.dylib',
  '.dll',
  '.so',
  '.exe',
  '.bin',
  '.db',
  '.sqlite',
]);

function lineAt(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i++) if (text[i] === '\n') line++;
  return line;
}

// --- Conflict markers ------------------------------------------------------
// Git conflict markers are exactly seven characters at line start,
// followed by a space + label or end of line: `<<<<<<< ref`,
// `||||||| base` (diff3), `=======` alone, `>>>>>>> ref`. Hand-fused
// copies also show up with the label jammed against the marker
// (`<<<<<<<HEAD`) and trailing whitespace on the separator; both
// are findings. Six or eight chars, an indented marker, a separator
// with a label, or a longer markdown setext underline is ordinary
// text.
const CONFLICT_MARKER = /^(<{7}(?:\s|$|[\w])|[|]{7}(?:\s|$|[\w])|={7}[ \t]*$|>{7}(?:\s|$|[\w]))/;

export function scanConflictMarkers(filePath: string, text: string): ArtefactFinding[] {
  const findings: ArtefactFinding[] = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!.replace(/\r$/, '');
    if (CONFLICT_MARKER.test(line)) {
      findings.push({
        rule: 'conflict-marker',
        path: filePath,
        line: i + 1,
        detail: `unresolved merge conflict marker: ${line.slice(0, 40)}`,
      });
    }
  }
  return findings;
}

export function findConflictMarkers(filePath: string, text: string): MergeArtefactFinding[] {
  return scanConflictMarkers(filePath, text);
}

// --- JSON: validity + duplicate keys ---------------------------------------
// JSON.parse alone cannot see duplicate keys (last value wins), which
// is exactly what a union merge of two profile/settings files
// produces. This is a small strict recursive-descent parser reporting
// both, with the JSON path of each duplicate; duplicates found before
// a later syntax error are still reported.
export function checkJsonText(filePath: string, text: string): MergeArtefactFinding[] {
  const findings: MergeArtefactFinding[] = [];
  let pos = 0;
  const fail = (detail: string, at = pos): never => {
    findings.push({ rule: 'invalid-json', path: filePath, line: lineAt(text, at), detail });
    throw new Error('invalid-json');
  };
  const skipWs = () => {
    while (pos < text.length && ' \t\n\r'.includes(text[pos]!)) pos++;
  };
  const parseString = (): string => {
    const start = pos;
    pos++; // opening quote
    let out = '';
    while (pos < text.length) {
      const ch = text[pos++]!;
      if (ch === '"') return out;
      if (ch === '\\') {
        const esc = text[pos++];
        if (esc === 'u') {
          const hex = text.slice(pos, pos + 4);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) fail('bad \\u escape in string', start);
          out += String.fromCharCode(Number.parseInt(hex, 16));
          pos += 4;
        } else if ('"\\/bfnrt'.includes(esc ?? '')) {
          out +=
            { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' }[
              esc as string
            ] ?? '';
        } else fail(`bad escape \\${esc ?? ''} in string`, start);
      } else if (ch < ' ') fail('control character in string', start);
      else out += ch;
    }
    return fail('unterminated string', start);
  };
  const parseObject = (jsonPath: string, depth: number): void => {
    pos++; // '{'
    const seen = new Set<string>();
    skipWs();
    if (text[pos] === '}') {
      pos++;
      return;
    }
    for (;;) {
      skipWs();
      if (text[pos] !== '"') fail(`expected object key at ${jsonPath}`);
      const keyAt = pos;
      const key = parseString();
      if (seen.has(key)) {
        findings.push({
          rule: 'duplicate-json-key',
          path: filePath,
          line: lineAt(text, keyAt),
          detail: `duplicate key ${JSON.stringify(key)} at ${jsonPath} (later value silently wins)`,
        });
      }
      seen.add(key);
      skipWs();
      if (text[pos] !== ':') fail(`expected ':' after key ${JSON.stringify(key)}`);
      pos++;
      parseValue(`${jsonPath}.${key}`, depth + 1);
      skipWs();
      if (text[pos] === ',') pos++;
      else if (text[pos] === '}') {
        pos++;
        return;
      } else fail(`expected ',' or '}' at ${jsonPath}`);
    }
  };
  const parseArray = (jsonPath: string, depth: number): void => {
    pos++; // '['
    skipWs();
    if (text[pos] === ']') {
      pos++;
      return;
    }
    for (let index = 0; ; index++) {
      parseValue(`${jsonPath}[${index}]`, depth + 1);
      skipWs();
      if (text[pos] === ',') pos++;
      else if (text[pos] === ']') {
        pos++;
        return;
      } else fail(`expected ',' or ']' at ${jsonPath}`);
    }
  };
  const parseLiteral = (jsonPath: string): void => {
    if (text[pos] === '"') parseString();
    else if (text.startsWith('true', pos)) pos += 4;
    else if (text.startsWith('false', pos)) pos += 5;
    else if (text.startsWith('null', pos)) pos += 4;
    else {
      const number = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(pos));
      if (!number) fail(`unexpected token at ${jsonPath}`);
      pos += (number as RegExpExecArray)[0].length;
    }
  };
  const parseValue = (jsonPath: string, depth: number): void => {
    if (depth > 200) fail('nesting deeper than 200 levels');
    skipWs();
    if (text[pos] === '{') parseObject(jsonPath, depth);
    else if (text[pos] === '[') parseArray(jsonPath, depth);
    else parseLiteral(jsonPath);
  };
  try {
    parseValue('$', 0);
    skipWs();
    if (pos < text.length) fail('trailing content after top-level value');
  } catch (error) {
    if (!(error instanceof Error) || error.message !== 'invalid-json') throw error;
  }
  return findings;
}

export function scanJson(filePath: string, text: string): ArtefactFinding[] {
  return checkJsonText(filePath, text);
}

// --- What's-new fused entries (scan* family) -------------------------------
/** Split a JS/TS array literal body into its top-level object literals,
 * string- and comment-aware, returning each object's start line + body. */
export function topLevelObjects(
  text: string,
  arrayStart: number,
): { line: number; body: string }[] {
  const objects: { line: number; body: string }[] = [];
  let depth = 0;
  let objectStart = -1;
  let objectLine = 1;
  let line = text.slice(0, arrayStart).split('\n').length;
  let quote: string | null = null;
  let lineComment = false;
  let blockComment = false;
  for (let i = arrayStart; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1] ?? '';
    if (ch === '\n') line++;
    if (lineComment) {
      if (ch === '\n') lineComment = false;
      continue;
    }
    if (blockComment) {
      if (ch === '*' && next === '/') blockComment = false;
      continue;
    }
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '/' && next === '/') lineComment = true;
    else if (ch === '/' && next === '*') blockComment = true;
    else if (ch === "'" || ch === '"' || ch === '`') quote = ch;
    else if (ch === '{' || ch === '[') {
      if (depth === 1 && ch === '{') {
        objectStart = i;
        objectLine = line;
      }
      depth++;
    } else if (ch === '}' || ch === ']') {
      depth--;
      if (depth === 1 && ch === '}' && objectStart >= 0) {
        objects.push({
          line: objectLine,
          body: text.slice(objectStart, i + 1),
        });
        objectStart = -1;
      }
      if (depth === 0) break;
    }
  }
  return objects;
}

/** Whats-new entries each carry exactly one date/title/surface (target
 * optional, at most one). A fused merge shows up as a duplicate key —
 * the second entry's date/title silently overwrites the first — or a
 * missing key where the split dropped it. Findings point at the
 * entry's opening line. */
/** Blank string-literal contents so key counting sees structure only
 * (single-line entries count the same as multi-line ones, and a title
 * containing `surface:` is not a key). */
function stripStringLiterals(text: string): string {
  return text.replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`/g, "''");
}

export function scanWhatsNew(filePath: string, text: string): ArtefactFinding[] {
  const arrayAt = text.indexOf('WHATS_NEW');
  if (arrayAt < 0) return [];
  // '= [' skips the `WhatsNewEntry[]` type annotation brackets.
  const bracketAt = text.indexOf('= [', arrayAt) + 2;
  if (bracketAt < 2) return [];
  const findings: ArtefactFinding[] = [];
  // Bare title lines: a fused entry keeps the next entry's title as a
  // bare string after `surface:`/`target:` (invalid syntax, and the
  // key counts can still look right). Title continuations follow a
  // lone `title:` line and are legal.
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (!/^\s{6}['"]/.test(lines[i]!)) continue;
    const prev = lines[i - 1]?.trim() ?? '';
    if (prev === 'title:' || prev.startsWith('title:')) continue;
    if (/^(surface|target):/.test(prev) || /^\s{6}['"]/.test(lines[i - 1] ?? '')) {
      findings.push({
        rule: 'whats-new-fused',
        path: filePath,
        line: i + 1,
        detail: 'bare title string inside entry — fused merge entry, split it into its own entry',
      });
    }
  }
  for (const entry of topLevelObjects(text, bracketAt)) {
    const structure = stripStringLiterals(entry.body);
    for (const key of ['date', 'title', 'surface'] as const) {
      const count = structure.match(new RegExp(`\\b${key}:`, 'g'))?.length ?? 0;
      if (count !== 1) {
        findings.push({
          rule: 'whats-new-fused',
          path: filePath,
          line: entry.line,
          detail: `entry has ${count} \`${key}:\` keys (expected exactly 1) — fused or split merge entry`,
        });
      }
    }
    const targets = structure.match(/\btarget:/g)?.length ?? 0;
    if (targets > 1) {
      findings.push({
        rule: 'whats-new-fused',
        path: filePath,
        line: entry.line,
        detail: `entry has ${targets} \`target:\` keys (expected at most 1) — fused merge entry`,
      });
    }
  }
  return findings;
}

// --- What's-new fused entries (check* family) ------------------------------
// Entries are object literals in the WHATS_NEW array: exactly one each
// of date/title/surface, optional target object, nothing else. A fused
// entry shows up as a duplicated key, a missing key, and/or a bare
// string where a key belongs (the orphaned title).
interface Token {
  kind: 'string' | 'ident' | 'punct';
  value: string;
  line: number;
}

function tokenizeWhatsNew(text: string): Token[] {
  const tokens: Token[] = [];
  const cursor = { pos: 0, line: 1 };
  const readString = (quote: string): Token => {
    const startLine = cursor.line;
    cursor.pos++;
    let value = '';
    while (cursor.pos < text.length && text[cursor.pos] !== quote) {
      if (text[cursor.pos] === '\\') {
        value += text[cursor.pos + 1] ?? '';
        cursor.pos += 2;
      } else {
        if (text[cursor.pos] === '\n') cursor.line++;
        value += text[cursor.pos++];
      }
    }
    cursor.pos++; // closing quote (or EOF)
    return { kind: 'string', value, line: startLine };
  };
  const skipComment = (): boolean => {
    if (text.startsWith('//', cursor.pos)) {
      while (cursor.pos < text.length && text[cursor.pos] !== '\n') cursor.pos++;
      return true;
    }
    if (text.startsWith('/*', cursor.pos)) {
      const end = text.indexOf('*/', cursor.pos + 2);
      const stop = end === -1 ? text.length : end + 2;
      cursor.line += text.slice(cursor.pos, stop).split('\n').length - 1;
      cursor.pos = stop;
      return true;
    }
    return false;
  };
  while (cursor.pos < text.length) {
    const ch = text[cursor.pos]!;
    if (ch === '\n') {
      cursor.line++;
      cursor.pos++;
    } else if (/\s/.test(ch)) cursor.pos++;
    else if (skipComment()) continue;
    else if (ch === "'" || ch === '"' || ch === '`') tokens.push(readString(ch));
    else if (/[A-Za-z_$]/.test(ch)) {
      const start = cursor.pos;
      while (cursor.pos < text.length && /[\w$]/.test(text[cursor.pos]!)) cursor.pos++;
      tokens.push({ kind: 'ident', value: text.slice(start, cursor.pos), line: cursor.line });
    } else {
      tokens.push({ kind: 'punct', value: ch, line: cursor.line });
      cursor.pos++;
    }
  }
  return tokens;
}

const WHATS_NEW_KEYS = new Set(['date', 'title', 'surface', 'target']);
const WHATS_NEW_REQUIRED = ['date', 'title', 'surface'];
type AddFinding = (rule: string, line: number, detail: string) => void;

/** Consume one entry value at tokens[i]; returns the next index. */
function consumeWhatsNewValue(
  tokens: Token[],
  i: number,
  key: Token,
  entryIndex: number,
  seen: Map<string, Token>,
  add: AddFinding,
): number {
  const value = tokens[i];
  if (value?.value === '{') {
    // Nested target object: consume to its matching brace.
    let depth = 0;
    while (i < tokens.length) {
      if (tokens[i]!.value === '{') depth++;
      else if (tokens[i]!.value === '}' && --depth === 0) {
        i++;
        break;
      }
      i++;
    }
    seen.set(key.value, key);
    return i;
  }
  if (value?.kind !== 'string') {
    add(
      'whats-new-fused-entry',
      value?.line ?? key.line,
      `entry ${entryIndex}: '${key.value}' value is not a string/object literal`,
    );
    return value ? i + 1 : i;
  }
  seen.set(key.value, value);
  if (key.value === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(value.value))
    add(
      'whats-new-bad-date',
      value.line,
      `entry ${entryIndex}: date '${value.value}' is not YYYY-MM-DD`,
    );
  if ((key.value === 'title' || key.value === 'surface') && value.value.trim() === '')
    add('whats-new-empty-field', value.line, `entry ${entryIndex}: empty '${key.value}'`);
  return i + 1;
}

/** Parse one `{ ... }` entry starting at tokens[start] === '{'. */
function parseWhatsNewEntry(
  tokens: Token[],
  start: number,
  entryIndex: number,
  add: AddFinding,
): { next: number; entryLine: number; seen: Map<string, Token> } {
  const entryLine = tokens[start]!.line;
  const seen = new Map<string, Token>();
  let i = start + 1;
  while (i < tokens.length && tokens[i]!.value !== '}') {
    const token = tokens[i]!;
    if (token.value === ',') {
      i++;
      continue;
    }
    if (token.kind === 'string') {
      add(
        'whats-new-fused-entry',
        token.line,
        `entry ${entryIndex}: orphan string where a key belongs (fused entries?): ${JSON.stringify(token.value.slice(0, 60))}`,
      );
      i++;
      continue;
    }
    if (token.kind !== 'ident') {
      add('whats-new-fused-entry', token.line, `entry ${entryIndex}: unexpected ${token.value}`);
      i++;
      continue;
    }
    const key = token;
    i++;
    if (!WHATS_NEW_KEYS.has(key.value))
      add('whats-new-unknown-key', key.line, `entry ${entryIndex}: unknown key '${key.value}'`);
    if (seen.has(key.value))
      add(
        'whats-new-fused-entry',
        key.line,
        `entry ${entryIndex}: duplicate '${key.value}' (fused entries? first at line ${seen.get(key.value)?.line})`,
      );
    if (tokens[i]?.value !== ':') {
      add('whats-new-fused-entry', key.line, `entry ${entryIndex}: '${key.value}' has no value`);
      continue;
    }
    i = consumeWhatsNewValue(tokens, i + 1, key, entryIndex, seen, add);
  }
  return { next: i + 1, entryLine, seen }; // past '}' (or EOF)
}

export function checkWhatsNewText(filePath: string, text: string): MergeArtefactFinding[] {
  const findings: MergeArtefactFinding[] = [];
  const add: AddFinding = (rule, line, detail) =>
    findings.push({ rule, path: filePath, line, detail });
  const tokens = tokenizeWhatsNew(text);
  let i = tokens.findIndex(
    (t) => t.kind === 'ident' && (t.value === 'WHATS_NEW' || t.value === 'WHATS_NEW_PART'),
  );
  // Skip the type annotation (`: WhatsNewEntry[]`) up to the `= [`.
  while (i >= 0 && i < tokens.length && !(tokens[i]!.value === '=' && tokens[i + 1]?.value === '['))
    i++;
  if (i < 0 || i >= tokens.length) {
    add('whats-new-missing', 1, 'WHATS_NEW array literal not found');
    return findings;
  }
  i += 2; // past `= [`
  let entryIndex = 0;
  const entrySignatures = new Map<string, number>();
  while (i < tokens.length && tokens[i]!.value !== ']') {
    if (tokens[i]!.value === ',') {
      i++;
      continue;
    }
    if (tokens[i]!.value === '.') {
      // Spread of a part file (`...part01`): its entries are checked in
      // that file, plus cross-part duplicates in scanMergeArtefacts.
      while (tokens[i]?.value === '.') i++;
      if (tokens[i]?.kind === 'ident') i++;
      continue;
    }
    if (tokens[i]!.value !== '{') {
      add(
        'whats-new-fused-entry',
        tokens[i]!.line,
        `entry ${entryIndex}: expected '{', found ${JSON.stringify(tokens[i]!.value)}`,
      );
      i++;
      continue;
    }
    const entry = parseWhatsNewEntry(tokens, i, entryIndex, add);
    i = entry.next;
    for (const required of WHATS_NEW_REQUIRED) {
      if (!entry.seen.has(required))
        add(
          'whats-new-fused-entry',
          entry.entryLine,
          `entry ${entryIndex}: missing '${required}' (fused entries?)`,
        );
    }
    if (WHATS_NEW_REQUIRED.every((required) => entry.seen.has(required))) {
      const signature = WHATS_NEW_REQUIRED.map((required) => entry.seen.get(required)?.value).join(
        '\n',
      );
      const firstAt = entrySignatures.get(signature);
      if (firstAt !== undefined)
        add(
          'whats-new-duplicate-entry',
          entry.entryLine,
          `entry ${entryIndex}: identical date/title/surface to entry ${firstAt} (union merge kept both copies?)`,
        );
      else entrySignatures.set(signature, entryIndex);
    }
    entryIndex++;
  }
  return findings;
}

/** date/title/surface signature per entry, for cross-part duplicate
 * detection (a union merge can duplicate an entry into another part). */
export function whatsNewEntrySignatures(text: string): { signature: string; line: number }[] {
  const tokens = tokenizeWhatsNew(text);
  let i = tokens.findIndex(
    (t) => t.kind === 'ident' && (t.value === 'WHATS_NEW' || t.value === 'WHATS_NEW_PART'),
  );
  while (i >= 0 && i < tokens.length && !(tokens[i]!.value === '=' && tokens[i + 1]?.value === '['))
    i++;
  if (i < 0 || i >= tokens.length) return [];
  i += 2;
  const out: { signature: string; line: number }[] = [];
  let entryIndex = 0;
  while (i < tokens.length && tokens[i]!.value !== ']') {
    if (tokens[i]!.value === ',') {
      i++;
      continue;
    }
    if (tokens[i]!.value !== '{') {
      i++;
      continue;
    }
    const entry = parseWhatsNewEntry(tokens, i, entryIndex++, () => {});
    i = entry.next;
    if (WHATS_NEW_REQUIRED.every((required) => entry.seen.has(required)))
      out.push({
        signature: WHATS_NEW_REQUIRED.map((required) => entry.seen.get(required)?.value).join('\n'),
        line: entry.entryLine,
      });
  }
  return out;
}

// --- Canonical PLAN tables: duplicate rows ---------------------------------
// Union merges fused whole older copies of the work list into the file
// (332 rows, 141 duplicates, 2026-12-28). PLAN.md holds TODO, BACKLOG
// and DECISIONS sections, each section containing only its table, all
// frontmatter at the top; legacy split files hold one table each.
// Sequential numbers 1..N in file order, unique items, rows in their
// section-rule home.
// Row detection is deliberately looser than parseTodoRows (which only
// returns well-formed rows): a fused row with a stray pipe or a
// dropped cell must be a finding, not invisible to the gate.
export function scanTodoTable(filePath: string, text: string): ArtefactFinding[] {
  const findings: ArtefactFinding[] = [];
  const lines = text.split('\n');
  const headers = lines.filter((l) =>
    /^\|\s*(?:#\s*\|\s*)?Item\s*\|\s*(?:Section|Priority)\s*\|/.test(l),
  ).length;
  const expectedHeaders = isPlanPath(filePath) ? PLAN_SECTIONS.length : 1;
  if (headers !== expectedHeaders)
    findings.push({
      rule: 'todo-duplicate-table',
      path: filePath,
      line: 1,
      detail: `${headers} PLAN table headers, expected exactly ${expectedHeaders} (union merge fused copies?)`,
    });
  if (isPlanPath(filePath)) {
    for (const section of PLAN_SECTIONS) {
      const count = lines.filter((l) => l.trim() === `## ${section}`).length;
      if (count !== 1)
        findings.push({
          rule: 'todo-duplicate-table',
          path: filePath,
          line: 1,
          detail: `${count} ## ${section} sections, expected exactly 1`,
        });
    }
    // Exact columns, no Section column (AGENTS PLAN rule).
    lines.forEach((raw, index) => {
      if (
        /^\|\s*Item\s*\|/.test(raw) &&
        raw.trim() !== '| Item | Priority | Active | Branch | Files | Status/counts |'
      )
        findings.push({
          rule: 'plan-table-header',
          path: filePath,
          line: index + 1,
          detail:
            'PLAN table header is exactly Item | Priority | Active | Branch | Files | Status/counts',
        });
    });
    // Sections contain only their table: prose lives in frontmatter.
    let inSection = false;
    lines.forEach((raw, index) => {
      if (/^## (TODO|BACKLOG|DECISIONS)\s*$/.test(raw)) inSection = true;
      else if (inSection && raw.trim() && !raw.trim().startsWith('|'))
        findings.push({
          rule: 'plan-section-prose',
          path: filePath,
          line: index + 1,
          detail: 'PLAN sections contain only their table; prose belongs in the frontmatter',
        });
    });
  }
  const byNumber = new Map<string, number>();
  let expectedNumber = 1;
  const byItem = new Map<string, number>();
  let section: PlanSection = filePath.includes('DECISIONS')
    ? 'DECISIONS'
    : filePath.includes('BACKLOG')
      ? 'BACKLOG'
      : 'TODO';
  let lastPriorityBand = -1;
  lines.forEach((raw, index) => {
    const line = index + 1;
    const heading = raw.match(/^## (TODO|BACKLOG|DECISIONS)\s*$/);
    if (heading) {
      section = heading[1] as PlanSection;
      lastPriorityBand = -1;
    }
    // New rows: `| 88. Name | P0 | …` (6 cells). Legacy rows from
    // older branches: `| 88 | Name | Section | …` (8 cells).
    if (!/^\|\s*\d+(?:\.\s|\s*\|)/.test(raw)) return;
    const cells = raw
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((c) => c.trim());
    const legacy = /^\d+$/.test(cells[0]!);
    const expectedCells = legacy ? 8 : 6;
    if (cells.length !== expectedCells)
      findings.push({
        rule: 'todo-malformed-row',
        path: filePath,
        line,
        detail: `TODO row has ${cells.length} cells, expected ${expectedCells} (fused or split row?)`,
      });
    const num = legacy ? cells[0] : (cells[0]!.match(/^(\d+)\./)?.[1] ?? '');
    const item = legacy ? (cells[1] ?? '') : (cells[0] ?? '');
    if (num && isPlanPath(filePath) && Number(num) !== expectedNumber)
      findings.push({
        rule: 'todo-nonsequential-number',
        path: filePath,
        line,
        detail: `row number ${num}, expected ${expectedNumber} (PLAN numbers are sequential 1..N; run bun run plan:renumber)`,
      });
    if (num) expectedNumber++;
    if (num) {
      const firstNum = byNumber.get(num);
      if (firstNum !== undefined)
        findings.push({
          rule: 'todo-duplicate-number',
          path: filePath,
          line,
          detail: `row number ${num} also used at line ${firstNum} (numbers are sequential 1..N)`,
        });
      else byNumber.set(num, line);
    }
    if (item) {
      // Variants of one item across fused copies differ in markdown
      // dressing; compare the plain text.
      const plain = item
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/[`*_]/g, '')
        .replace(/[\s.]+$/, '');
      const key = todoItemKey(plain);
      const firstItem = byItem.get(key);
      if (firstItem !== undefined)
        findings.push({
          rule: 'todo-duplicate-item',
          path: filePath,
          line,
          detail: `duplicate item also at line ${firstItem}: ${item.slice(0, 80)}`,
        });
      else byItem.set(key, line);
    }
    // One row is one task (2026-12-28 21:21 CET): the Item
    // title names one deliverable, so it stays short and list-free;
    // detail lives in Status/counts. Structural gate only — whether a
    // short title still hides an umbrella is same-change judgement.
    const title = item.replace(/^\d+\.\s*/, '');
    if (title.length > 72 || title.includes(';'))
      findings.push({
        rule: 'todo-umbrella-row',
        path: filePath,
        line,
        detail: `row ${num} title is ${title.length} chars${title.includes(';') ? ' with a semicolon list' : ''} (one row is one task; explode it)`,
      });
    // One row is one task (2026-12-30): programme/umbrella titles,
    // checklist rows stating more than PLAN_OPEN_BOX_CAP open boxes,
    // and rows without an issue link are refused mechanically, so a
    // programme row cannot return. Checklist work explodes by
    // section group at or under the cap, stated in Status/counts.
    if (isPlanPath(filePath) && PLAN_UMBRELLA_TITLE.test(title))
      findings.push({
        rule: 'todo-umbrella-marker',
        path: filePath,
        line,
        detail: `row ${num} title carries an umbrella marker (one row is one task; explode it into constituent rows)`,
      });
    if (cells.length === expectedCells) {
      // todoFileForRow reads the new format (priority at index 1).
      const normalized = legacy
        ? [
            `${cells[0]}. ${cells[1]}`,
            cells[3] ?? '',
            cells[4] ?? '',
            cells[5] ?? '',
            cells[6] ?? '',
            cells[7] ?? '',
          ]
        : cells;
      // Active: yes needs live evidence (2026-12-28 17:05 CET:
      // Remote sat Active on a deleted branch): an existing branch in
      // the Branch cell or an open PR linked in Status/counts. The
      // scan is offline, so it checks the evidence is recorded; the
      // audit that the branch/PR still exists is same-change upkeep.
      // Rows order within each section by priority band (AGENTS
      // PLAN rule); sequence inside a band is judgement.
      const band = /^P([0-3])$/.exec(normalized[1] ?? '');
      if (band) {
        const value = Number(band[1]);
        if (value < lastPriorityBand)
          findings.push({
            rule: 'plan-priority-band-order',
            path: filePath,
            line,
            detail: `row ${num} is ${normalized[1]} after a P${lastPriorityBand} row in ## ${section} (rows order by priority band)`,
          });
        lastPriorityBand = Math.max(lastPriorityBand, value);
      }
      // BACKLOG and DECISIONS rows are Active: no (AGENTS PLAN
      // rule): parity/later/approval work is not live work.
      if (isPlanPath(filePath) && section !== 'TODO' && normalized[2] !== 'no')
        findings.push({
          rule: 'plan-backlog-decisions-active',
          path: filePath,
          line,
          detail: `row ${num} in ## ${section} is Active: ${normalized[2]} (BACKLOG/DECISIONS rows are Active: no)`,
        });
      const branchCell = (normalized[3] ?? '').replace(/`/g, '').trim();
      if (
        normalized[2] === 'yes' &&
        (branchCell === '' || branchCell === '—' || branchCell === '-') &&
        !/\bPR #\d+/.test(normalized[5] ?? '')
      )
        findings.push({
          rule: 'todo-active-without-branch',
          path: filePath,
          line,
          detail: `row ${num} is Active: yes with no branch and no PR link (stale active flag?)`,
        });
      if (isPlanPath(filePath)) {
        const status = normalized[5] ?? '';
        const openBoxes = status.match(/(\d+) open(?: boxes)?\b/);
        if (openBoxes && Number(openBoxes[1]) > PLAN_OPEN_BOX_CAP)
          findings.push({
            rule: 'todo-open-box-cap',
            path: filePath,
            line,
            detail: `row ${num} states ${openBoxes[1]} open boxes, cap is ${PLAN_OPEN_BOX_CAP} (one row is one task; explode it by checklist section group)`,
          });
        if (!/Issue #\d+/.test(status))
          findings.push({
            rule: 'todo-missing-issue',
            path: filePath,
            line,
            detail: `row ${num} links no GitHub issue in Status/counts`,
          });
        const homeSection = todoSectionForRow(normalized, section);
        if (homeSection !== section)
          findings.push({
            // Approval-marker rows awaiting the owner live in DECISIONS,
            // never TODO/BACKLOG (2026-12-28 16:58 CET).
            rule: todoRowNeedsMaintainerApproval(normalized)
              ? 'todo-approval-not-in-decisions'
              : todoRowNotAgentClosable(normalized)
                ? 'todo-gated-not-in-decisions'
                : todoRowIsBacklog(normalized)
                  ? 'todo-backlog-not-in-backlog'
                  : 'todo-wrong-file',
            path: filePath,
            line,
            detail: `row ${num} (${normalized[1]}) belongs in PLAN ## ${homeSection} per the section rule`,
          });
      } else {
        const home = todoFileForRow(normalized, filePath);
        if (home !== filePath.replace(/^\.\//, ''))
          findings.push({
            rule: 'todo-wrong-file',
            path: filePath,
            line,
            detail: `row ${num} (${normalized[1]}) belongs in ${home} per the section rule`,
          });
      }
    }
  });
  return findings;
}

// --- YAML / TOML: duplicate keys -------------------------------------------
// Settings schema, profile layers and baselines are YAML; a union
// merge of two copies duplicates mapping keys and the later value
// silently wins, exactly like duplicate JSON keys. Indentation is
// the mapping structure: keys at one indent under one parent form a
// mapping, a sequence item starts a fresh mapping, and block-scalar
// content is not keys at all.
export function checkYamlText(filePath: string, text: string): ArtefactFinding[] {
  const findings: ArtefactFinding[] = [];
  const stack: { indent: number; keys: Map<string, number> }[] = [];
  let blockScalarIndent: number | null = null;
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]!.replace(/\r$/, '');
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    if (trimmed === '---' || trimmed === '...') {
      stack.length = 0;
      blockScalarIndent = null;
      continue;
    }
    const indent = raw.length - raw.trimStart().length;
    if (blockScalarIndent !== null) {
      if (indent > blockScalarIndent) continue;
      blockScalarIndent = null;
    }
    const isSequenceItem = trimmed === '-' || trimmed.startsWith('- ');
    const content = isSequenceItem ? trimmed.slice(1).trim() : trimmed;
    const match = /^(?:"([^"]+)"|'([^']+)'|([^:\s{[\]},][^:]*?))\s*:(?:\s+(.*))?$/.exec(content);
    if (!match) continue;
    const key = (match[1] ?? match[2] ?? match[3] ?? '').trim();
    if (key === '<<') continue; // merge keys may repeat
    const effectiveIndent = isSequenceItem ? indent + 2 : indent;
    if (isSequenceItem) {
      while (stack.length && stack[stack.length - 1]!.indent >= effectiveIndent) stack.pop();
      stack.push({ indent: effectiveIndent, keys: new Map() });
    } else {
      while (stack.length && stack[stack.length - 1]!.indent > indent) stack.pop();
      if (!stack.length || stack[stack.length - 1]!.indent < indent)
        stack.push({ indent, keys: new Map() });
    }
    const mapping = stack[stack.length - 1]!.keys;
    const first = mapping.get(key);
    if (first !== undefined)
      findings.push({
        rule: 'duplicate-yaml-key',
        path: filePath,
        line: i + 1,
        detail: `duplicate key ${JSON.stringify(key)} also at line ${first} (later value silently wins)`,
      });
    else mapping.set(key, i + 1);
    const value = (match[4] ?? '').trim();
    if (/^[|>][+-]?\d*\s*(?:#.*)?$/.test(value)) blockScalarIndent = indent;
  }
  return findings;
}

/** Duplicate TOML section or key: both are parse errors a fused
 * Cargo/config file would otherwise only surface at build time.
 * Array-of-tables (`[[x]]`) legitimately repeats and resets keys. */
export function checkTomlText(filePath: string, text: string): ArtefactFinding[] {
  const findings: ArtefactFinding[] = [];
  const seen = new Map<string, number>();
  let section = '';
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]!.trim();
    if (!raw || raw.startsWith('#')) continue;
    const arrayTable = /^\[\[([^\]]+)\]\]/.exec(raw);
    if (arrayTable) {
      section = `[[${arrayTable[1]!.trim()}]]#${i}`;
      continue;
    }
    const table = /^\[([^\]]+)\]/.exec(raw);
    if (table) {
      section = table[1]!.trim();
      const first = seen.get(`[${section}]`);
      if (first !== undefined)
        findings.push({
          rule: 'duplicate-toml-section',
          path: filePath,
          line: i + 1,
          detail: `duplicate section [${section}] also at line ${first} (fused duplicate?)`,
        });
      else seen.set(`[${section}]`, i + 1);
      continue;
    }
    const key = /^([A-Za-z0-9_-]+(?:\s*\.\s*[A-Za-z0-9_-]+)*)\s*=/.exec(raw);
    if (!key) continue;
    const fullKey = `${section}\n${key[1]!.replace(/\s+/g, '')}`;
    const first = seen.get(fullKey);
    if (first !== undefined)
      findings.push({
        rule: 'duplicate-toml-key',
        path: filePath,
        line: i + 1,
        detail: `duplicate key '${key[1]}' in [${section || 'root'}] also at line ${first} (fused duplicate?)`,
      });
    else seen.set(fullKey, i + 1);
  }
  return findings;
}

// --- Adjacent duplicated block ---------------------------------------------
// A union merge that keeps both copies of a block pastes it back to
// back. Six identical consecutive lines (optionally across one blank
// separator line) with at least four substantive distinct lines is
// that shape; shorter repeats and non-adjacent repeats are ordinary
// code (variants, JSX sections, CSS themes all repeat legitimately).
const BLOCK_LINES = 6;
const TRIVIAL_LINE = new Set(['}', '},', '];', ');', '{', '}, {', ']', ')', ');', '</div>']);

export function scanAdjacentDuplicateBlock(filePath: string, text: string): ArtefactFinding[] {
  const findings: ArtefactFinding[] = [];
  const lines = text.split('\n').map((l) => l.trim());
  let i = 0;
  while (i + 2 * BLOCK_LINES <= lines.length) {
    // Cheap gate first: the repeat must start with the same line.
    if (
      lines[i] !== lines[i + BLOCK_LINES] &&
      !(lines[i + BLOCK_LINES] === '' && lines[i] === lines[i + BLOCK_LINES + 1])
    ) {
      i++;
      continue;
    }
    const block = lines.slice(i, i + BLOCK_LINES);
    const substantive = new Set(block.filter((l) => l.length >= 4 && !TRIVIAL_LINE.has(l)));
    let matched = false;
    if (substantive.size >= 4) {
      for (const gap of [0, 1]) {
        const start = i + BLOCK_LINES + gap;
        if (gap === 1 && lines[i + BLOCK_LINES] !== '') continue;
        if (block.every((l, offset) => lines[start + offset] === l)) {
          findings.push({
            rule: 'duplicate-block',
            path: filePath,
            line: start + 1,
            detail: `${BLOCK_LINES}-line block identical to the block at line ${i + 1} (union merge kept both copies?)`,
          });
          i = start + BLOCK_LINES;
          matched = true;
          break;
        }
      }
    }
    if (!matched) i++;
  }
  return findings;
}

// --- Scan ------------------------------------------------------------------
const BLOCK_EXTENSIONS = /\.(?:ts|tsx|js|jsx|mts|cts|mjs|cjs|css|md|ya?ml|json|toml|html|txt|sh)$/i;

export function scanText(filePath: string, text: string): ArtefactFinding[] {
  const findings = scanConflictMarkers(filePath, text);
  if (isWhatsNewPath(filePath)) findings.push(...checkWhatsNewText(filePath, text));
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.json')) findings.push(...scanJson(filePath, text));
  if (lower.endsWith('.yaml') || lower.endsWith('.yml'))
    findings.push(...checkYamlText(filePath, text));
  if (lower.endsWith('.toml')) findings.push(...checkTomlText(filePath, text));
  if (isTodoPath(filePath)) findings.push(...scanTodoTable(filePath, text));
  if (isCodePath(filePath)) {
    const declarations = scanDuplicateDeclarations(filePath, text);
    // Whats-new entries are object literals whose duplicate keys the
    // stricter whats-new check already reports; do not double-report.
    findings.push(
      ...(isWhatsNewPath(filePath)
        ? declarations.filter((f) => f.rule !== 'duplicate-object-key')
        : declarations),
    );
  }
  if (BLOCK_EXTENSIONS.test(filePath)) findings.push(...scanAdjacentDuplicateBlock(filePath, text));
  return findings;
}

export function scanMergeArtefacts(root: string, relPaths: string[]): MergeArtefactFinding[] {
  const findings: MergeArtefactFinding[] = [];
  for (const relPath of relPaths) {
    const absPath = path.join(root, relPath);
    if (!existsSync(absPath)) {
      findings.push({ rule: 'missing-file', path: relPath, line: 0, detail: 'file not found' });
      continue;
    }
    if (BINARY_EXTENSIONS.has(path.extname(relPath).toLowerCase())) continue;
    if (path.basename(relPath) === 'bun.lock') continue;
    const stat = statSync(absPath);
    if (!stat.isFile() || stat.size > MAX_BYTES) continue; // e.g. PLAN.md -> .agents/PLAN.md symlink
    const buffer = readFileSync(absPath);
    if (buffer.includes(0)) continue;
    findings.push(...scanText(relPath, buffer.toString('utf8')));
  }
  // Cross-part verbatim duplicates: per-file checks cannot see an entry
  // union-merged into a second part file.
  const seenSignatures = new Map<string, string>();
  for (const relPath of relPaths.filter(isWhatsNewPath)) {
    const absPath = path.join(root, relPath);
    if (!existsSync(absPath)) continue;
    for (const { signature, line } of whatsNewEntrySignatures(readFileSync(absPath, 'utf8'))) {
      const firstAt = seenSignatures.get(signature);
      if (firstAt && !firstAt.startsWith(`${relPath}:`))
        findings.push({
          rule: 'whats-new-duplicate-entry',
          path: relPath,
          line,
          detail: `identical date/title/surface to entry at ${firstAt} (union merge kept both copies?)`,
        });
      else if (!firstAt) seenSignatures.set(signature, `${relPath}:${line}`);
    }
  }
  // Cross-file PLAN duplicates: numbers and items are globally unique
  // across PLAN sections (and legacy split files on old branches).
  const seenRows = new Map<string, string>();
  // Root PLAN.md symlinks .agents/PLAN.md: one canonical file, scanned once.
  const planPaths = relPaths.filter(isTodoPath).filter((p) => p !== 'PLAN.md');
  for (const relPath of planPaths) {
    const absPath = path.join(root, relPath);
    if (!existsSync(absPath)) continue;
    for (const row of parseTodoRows(readFileSync(absPath, 'utf8'))) {
      for (const [kind, key] of [
        ['number', todoRowNumber(row.cells)],
        ['item', todoItemKey(row.cells[0]!)],
      ] as const) {
        const seenKey = `${kind}:${key}`;
        const firstAt = seenRows.get(seenKey);
        if (firstAt && !firstAt.startsWith(`${relPath}:`))
          findings.push({
            rule: `todo-duplicate-${kind}`,
            path: relPath,
            line: row.line,
            detail: `row ${kind} also used at ${firstAt} (unique across PLAN sections)`,
          });
        else if (!firstAt) seenRows.set(seenKey, `${relPath}:${row.line}`);
      }
    }
  }
  return findings;
}

function gitFiles(args: string[], cwd: string): string[] {
  const proc = Bun.spawnSync(['git', ...args], { cwd, stdout: 'pipe', stderr: 'pipe' });
  if (proc.exitCode !== 0) {
    console.error(new TextDecoder().decode(proc.stderr));
    process.exit(2);
  }
  return new TextDecoder()
    .decode(proc.stdout)
    .split('\0')
    .filter((f) => f && existsSync(path.join(cwd, f)));
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const asJson = args.includes('--json');
  const explicit = args.filter((a) => a !== '--json' && a !== '--staged');
  const repoRoot = path.resolve(import.meta.dir, '../..');
  let root = repoRoot;
  let files = explicit;
  if (explicit.length === 0 && args.includes('--staged')) {
    files = gitFiles(['diff', '--cached', '--name-only', '-z', '--diff-filter=ACMR'], repoRoot);
  } else if (explicit.length === 0) {
    files = gitFiles(['ls-files', '-z'], repoRoot);
  } else {
    root = process.cwd();
  }
  const findings = scanMergeArtefacts(root, files);
  if (asJson) {
    console.log(JSON.stringify({ files: files.length, scanned: files.length, findings }, null, 2));
  } else if (findings.length === 0) {
    console.log(`merge-artefacts: clean (${files.length} files checked)`);
  } else {
    for (const f of findings) console.log(`${f.path}:${f.line} [${f.rule}] ${f.detail}`);
    console.log(
      `merge-artefacts: ${findings.length} finding(s) in ${files.length} files — split/union the fused content, never allowlist`,
    );
  }
  process.exit(findings.length ? 1 : 0);
}
