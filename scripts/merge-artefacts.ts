/**
 * Merge-artefact gate (docs/plans/autonomy.md item 17): deterministic,
 * no-dependency check for the failure mode parallel slices keep
 * producing — a merge that "succeeded" but left fused content behind.
 * Recurring examples: conflict markers committed in a panel, two
 * whats-new entries fused into one object (losing a date/title), and
 * profile JSON fused into invalid JSON or duplicate keys (the later
 * value silently wins, so the loss is invisible at runtime).
 *
 *   bun scripts/merge-artefacts.ts            tracked files
 *   bun scripts/merge-artefacts.ts --staged   staged files only
 *   bun scripts/merge-artefacts.ts <path>...  named files
 *   bun scripts/merge-artefacts.ts --json
 *
 * Verify runs the tracked-files mode. Findings print rule + path +
 * line + detail; exit 1 on any finding. There is no baseline: a merge
 * artefact is never intentional, so the fix is always to split/union
 * the fused content properly, never to allowlist it.
 * Merge-artefact gate (TODO row 108): deterministic checks for the
 * damage union merges actually leave behind in this repo — conflict
 * markers committed as text, JSON that no longer parses or carries a
 * duplicated key (the later value silently wins), and fused
 * what's-new entries (two entries merged into one object, orphaning a
 * title string and duplicating `surface`; see scripts/AGENTS.md).
 *
 *   bun scripts/merge-artefacts.ts            tracked files (git ls-files)
 *   bun scripts/merge-artefacts.ts a.ts b.json  explicit paths, cwd-relative
 *   bun scripts/merge-artefacts.ts --json
 *
 * Exit 1 with one `path:line rule detail` line per finding, 0 clean.
 * Binary files (NUL byte / known binary extension) and files over
 * 5 MB are skipped. A marker example in docs must be indented or
 * fenced mid-line: a line that is exactly a marker is a finding.
 *
 * Standalone on purpose: wiring this into scripts/verify.ts is a
 * tier-3 gate change (docs/plans/autonomy.md) for a human to approve;
 * the one-line wiring is `await run('merge artefacts', ['bun',
 * 'scripts/merge-artefacts.ts'])` beside the secret scan.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

export interface ArtefactFinding {
export interface MergeArtefactFinding {
  rule: string;
  path: string;
  line: number;
  detail: string;
}

const MAX_BYTES = 1024 * 1024;
const BINARY_EXT = new Set([
export const WHATS_NEW_PATH = 'src/lib/help/whats-new.ts';
const MAX_BYTES = 5 * 1024 * 1024;
const BINARY_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.ico',
  '.svgz',
  '.icns',
  '.pdf',
  '.zip',
  '.gz',
  '.xz',
  '.bz2',
  '.7z',
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.eot',
  '.mp3',
  '.mp4',
  '.wav',
  '.ogg',
  '.pdf',
  '.zip',
  '.gz',
  '.wasm',
  '.node',
  '.webm',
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

// Git conflict markers are exactly seven characters at line start,
// followed by a space + label or end of line. The `=======` separator
// is only a marker when it is the whole line (markdown setext
// underlines of a different length stay legal).
const MARKER = /^(<{7}|>{7}|\|{7})(?:\s.*)?$|^={7}$/;

export function scanConflictMarkers(filePath: string, text: string): ArtefactFinding[] {
  const findings: ArtefactFinding[] = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (MARKER.test(lines[i])) {
function lineAt(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i++) if (text[i] === '\n') line++;
  return line;
}

// --- Conflict markers ------------------------------------------------------
// Exactly seven marker chars: `<<<<<<< ref`, `||||||| base` (diff3),
// `=======` alone, `>>>>>>> ref`. Six or eight chars, or an indented
// marker, is ordinary text (markdown rules, quoted examples).
const CONFLICT_MARKER = /^(<{7}(?:\s|$)|[|]{7}(?:\s|$)|={7}$|>{7}(?:\s|$))/;

export function findConflictMarkers(filePath: string, text: string): MergeArtefactFinding[] {
  const findings: MergeArtefactFinding[] = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].replace(/\r$/, '');
    if (CONFLICT_MARKER.test(line)) {
      findings.push({
        rule: 'conflict-marker',
        path: filePath,
        line: i + 1,
        detail: `unresolved merge conflict marker: ${lines[i].slice(0, 40)}`,
        detail: `unresolved merge marker: ${line.slice(0, 40)}`,
      });
    }
  }
  return findings;
}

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
 * missing key where the split dropped it. */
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
    if (!/^\s{6}['"]/.test(lines[i])) continue;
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

/** Index of the closing quote of the JSON string starting at `start`. */
function jsonStringEnd(text: string, start: number): number {
  let j = start + 1;
  while (j < text.length && text[j] !== '"') {
    if (text[j] === '\\') j++;
    j++;
  }
  return j;
}

type JsonFrame = { keys: Set<string> | null; expectKey: boolean };

/** Record a string token against the innermost object frame; returns a
 * finding when it repeats a key already seen in that object. */
function recordJsonKey(
  filePath: string,
  frame: JsonFrame | undefined,
  raw: string,
  line: number,
): ArtefactFinding | null {
  if (!frame?.keys || !frame.expectKey) return null;
  let key = raw;
  try {
    key = JSON.parse(raw) as string;
  } catch {
    /* keep raw */
  }
  frame.expectKey = false;
  if (!frame.keys.has(key)) {
    frame.keys.add(key);
    return null;
  }
  return {
    rule: 'duplicate-json-key',
    path: filePath,
    line,
    detail: `duplicate key ${JSON.stringify(key)} in one object — fused merge, earlier value silently lost`,
  };
}

/** Duplicate keys in one JSON object: JSON.parse keeps the last value,
 * so a fused profile/settings merge loses keys silently. Also reports
 * invalid JSON (a missing comma from a fused merge) with its line. */
export function scanJson(filePath: string, text: string): ArtefactFinding[] {
  try {
    JSON.parse(text);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const position = /position (\d+)/.exec(message);
    const line = position ? text.slice(0, Number(position[1])).split('\n').length : 1;
    return [{ rule: 'invalid-json', path: filePath, line, detail: message }];
  }
  const findings: ArtefactFinding[] = [];
  const stack: JsonFrame[] = [];
  let line = 1;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\n') line++;
    else if (ch === '"') {
      const j = jsonStringEnd(text, i);
      const finding = recordJsonKey(filePath, stack[stack.length - 1], text.slice(i, j + 1), line);
      if (finding) findings.push(finding);
      i = j;
    } else if (ch === '{') stack.push({ keys: new Set(), expectKey: true });
    else if (ch === '[') stack.push({ keys: null, expectKey: false });
    else if (ch === '}' || ch === ']') stack.pop();
    else if (ch === ',') {
      const top = stack[stack.length - 1];
      if (top?.keys) top.expectKey = true;
    }
  }
  return findings;
}

export function scanText(filePath: string, text: string): ArtefactFinding[] {
  const findings = scanConflictMarkers(filePath, text);
  if (filePath.endsWith('whats-new.ts')) findings.push(...scanWhatsNew(filePath, text));
  if (filePath.endsWith('.json')) findings.push(...scanJson(filePath, text));
  return findings;
}

function gitFiles(args: string[]): string[] {
  const proc = Bun.spawnSync(['git', ...args], { stdout: 'pipe', stderr: 'pipe' });
  if (proc.exitCode !== 0) {
    console.error(new TextDecoder().decode(proc.stderr));
    process.exit(2);
  }
  return new TextDecoder().decode(proc.stdout).split('\n').filter(Boolean);
// --- JSON: validity + duplicate keys ---------------------------------------
// JSON.parse alone cannot see duplicate keys (last value wins), which
// is exactly what a union merge of two profile/settings files produces.
// This is a small strict recursive-descent parser reporting both.

export function checkJsonText(filePath: string, text: string): MergeArtefactFinding[] {
  const findings: MergeArtefactFinding[] = [];
  let pos = 0;
  const fail = (detail: string, at = pos): never => {
    findings.push({ rule: 'invalid-json', path: filePath, line: lineAt(text, at), detail });
    throw new Error('invalid-json');
  };
  const skipWs = () => {
    while (pos < text.length && ' \t\n\r'.includes(text[pos])) pos++;
  };
  const parseString = (): string => {
    const start = pos;
    pos++; // opening quote
    let out = '';
    while (pos < text.length) {
      const ch = text[pos++];
      if (ch === '"') return out;
      if (ch === '\\') {
        const esc = text[pos++];
        if (esc === 'u') {
          const hex = text.slice(pos, pos + 4);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) fail('bad \\u escape in string', start);
          out += String.fromCharCode(Number.parseInt(hex, 16));
          pos += 4;
        } else if ('"\\/bfnrt'.includes(esc ?? '')) {
          out += { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' }[
            esc as string
          ];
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

// --- What's-new fused entries ----------------------------------------------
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
    const ch = text[cursor.pos];
    if (ch === '\n') {
      cursor.line++;
      cursor.pos++;
    } else if (/\s/.test(ch)) cursor.pos++;
    else if (skipComment()) continue;
    else if (ch === "'" || ch === '"' || ch === '`') tokens.push(readString(ch));
    else if (/[A-Za-z_$]/.test(ch)) {
      const start = cursor.pos;
      while (cursor.pos < text.length && /[\w$]/.test(text[cursor.pos])) cursor.pos++;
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
      if (tokens[i].value === '{') depth++;
      else if (tokens[i].value === '}' && --depth === 0) {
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
  const entryLine = tokens[start].line;
  const seen = new Map<string, Token>();
  let i = start + 1;
  while (i < tokens.length && tokens[i].value !== '}') {
    const token = tokens[i];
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
  let i = tokens.findIndex((t) => t.kind === 'ident' && t.value === 'WHATS_NEW');
  // Skip the type annotation (`: WhatsNewEntry[]`) up to the `= [`.
  while (i >= 0 && i < tokens.length && !(tokens[i].value === '=' && tokens[i + 1]?.value === '['))
    i++;
  if (i < 0 || i >= tokens.length) {
    add('whats-new-missing', 1, 'WHATS_NEW array literal not found');
    return findings;
  }
  i += 2; // past `= [`
  let entryIndex = 0;
  const entrySignatures = new Map<string, number>();
  while (i < tokens.length && tokens[i].value !== ']') {
    if (tokens[i].value === ',') {
      i++;
      continue;
    }
    if (tokens[i].value !== '{') {
      add(
        'whats-new-fused-entry',
        tokens[i].line,
        `entry ${entryIndex}: expected '{', found ${JSON.stringify(tokens[i].value)}`,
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

// --- Scan ------------------------------------------------------------------

export function scanMergeArtefacts(root: string, relPaths: string[]): MergeArtefactFinding[] {
  const findings: MergeArtefactFinding[] = [];
  for (const relPath of relPaths) {
    const absPath = path.join(root, relPath);
    if (!existsSync(absPath)) {
      findings.push({ rule: 'missing-file', path: relPath, line: 0, detail: 'file not found' });
      continue;
    }
    if (BINARY_EXTENSIONS.has(path.extname(relPath).toLowerCase())) continue;
    const stat = statSync(absPath);
    if (!stat.isFile() || stat.size > MAX_BYTES) continue; // e.g. docs -> .agents/notes symlink
    const buffer = readFileSync(absPath);
    if (buffer.includes(0)) continue;
    const text = buffer.toString('utf8');
    findings.push(...findConflictMarkers(relPath, text));
    if (relPath.toLowerCase().endsWith('.json')) findings.push(...checkJsonText(relPath, text));
    if (relPath === WHATS_NEW_PATH || relPath.endsWith(`/${WHATS_NEW_PATH}`))
      findings.push(...checkWhatsNewText(relPath, text));
  }
  return findings;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const asJson = args.includes('--json');
  const named = args.filter((a) => !a.startsWith('--'));
  const files = named.length
    ? named
    : args.includes('--staged')
      ? gitFiles(['diff', '--cached', '--name-only', '--diff-filter=ACMR'])
      : gitFiles(['ls-files']);
  const findings: ArtefactFinding[] = [];
  let scanned = 0;
  for (const file of files) {
    if (BINARY_EXT.has(path.extname(file).toLowerCase())) continue;
    if (file === 'bun.lock') continue;
    // Tracked symlinks can point at directories (docs -> .agents/notes);
    // stat follows them, so require a regular file before reading.
    if (!existsSync(file) || !statSync(file).isFile() || statSync(file).size > MAX_BYTES) continue;
    const text = readFileSync(file, 'utf8');
    if (text.includes('\0')) continue;
    scanned++;
    findings.push(...scanText(file, text));
  }
  if (asJson) {
    console.log(JSON.stringify({ scanned, findings }, null, 2));
  } else if (findings.length) {
    for (const f of findings) console.log(`${f.path}:${f.line} [${f.rule}] ${f.detail}`);
    console.log(
      `merge-artefacts: ${findings.length} finding(s) in ${scanned} files — split/union the fused content, never allowlist`,
    );
  } else {
    console.log(`merge-artefacts: clean (${scanned} files)`);
  }
  process.exit(findings.length ? 1 : 0);
}
 * Merge-artefact gate (TODO row 108): deterministic checks for the
 * damage union merges actually leave behind in this repo — conflict
 * markers committed as text, JSON that no longer parses or carries a
 * duplicated key (the later value silently wins), and fused
 * what's-new entries (two entries merged into one object, orphaning a
 * title string and duplicating `surface`; see scripts/AGENTS.md).
 *   bun scripts/merge-artefacts.ts            tracked files (git ls-files)
 *   bun scripts/merge-artefacts.ts a.ts b.json  explicit paths, cwd-relative
 * Exit 1 with one `path:line rule detail` line per finding, 0 clean.
 * Binary files (NUL byte / known binary extension) and files over
 * 5 MB are skipped. A marker example in docs must be indented or
 * fenced mid-line: a line that is exactly a marker is a finding.
 * Standalone on purpose: wiring this into scripts/verify.ts is a
 * tier-3 gate change (docs/plans/autonomy.md) for a human to approve;
 * the one-line wiring is `await run('merge artefacts', ['bun',
 * 'scripts/merge-artefacts.ts'])` beside the secret scan.
export interface MergeArtefactFinding {
export const WHATS_NEW_PATH = 'src/lib/help/whats-new.ts';
const MAX_BYTES = 5 * 1024 * 1024;
const BINARY_EXTENSIONS = new Set([
  '.icns',
  '.xz',
  '.bz2',
  '.7z',
  '.webm',
  '.dylib',
  '.dll',
  '.so',
  '.exe',
  '.bin',
function lineAt(text: string, index: number): number {
  for (let i = 0; i < index && i < text.length; i++) if (text[i] === '\n') line++;
  return line;
// --- Conflict markers ------------------------------------------------------
// Exactly seven marker chars: `<<<<<<< ref`, `||||||| base` (diff3),
// `=======` alone, `>>>>>>> ref`. Six or eight chars, or an indented
// marker, is ordinary text (markdown rules, quoted examples).
const CONFLICT_MARKER = /^(<{7}(?:\s|$)|[|]{7}(?:\s|$)|={7}$|>{7}(?:\s|$))/;
export function findConflictMarkers(filePath: string, text: string): MergeArtefactFinding[] {
  const findings: MergeArtefactFinding[] = [];
    const line = lines[i].replace(/\r$/, '');
    if (CONFLICT_MARKER.test(line)) {
        detail: `unresolved merge marker: ${line.slice(0, 40)}`,
// --- JSON: validity + duplicate keys ---------------------------------------
// JSON.parse alone cannot see duplicate keys (last value wins), which
// is exactly what a union merge of two profile/settings files produces.
// This is a small strict recursive-descent parser reporting both.
export function checkJsonText(filePath: string, text: string): MergeArtefactFinding[] {
  const findings: MergeArtefactFinding[] = [];
  let pos = 0;
  const fail = (detail: string, at = pos): never => {
    findings.push({ rule: 'invalid-json', path: filePath, line: lineAt(text, at), detail });
    throw new Error('invalid-json');
  const skipWs = () => {
    while (pos < text.length && ' \t\n\r'.includes(text[pos])) pos++;
  const parseString = (): string => {
    const start = pos;
    pos++; // opening quote
    let out = '';
    while (pos < text.length) {
      const ch = text[pos++];
      if (ch === '"') return out;
      if (ch === '\\') {
        const esc = text[pos++];
        if (esc === 'u') {
          const hex = text.slice(pos, pos + 4);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) fail('bad \\u escape in string', start);
          out += String.fromCharCode(Number.parseInt(hex, 16));
          pos += 4;
        } else if ('"\\/bfnrt'.includes(esc ?? '')) {
          out += { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' }[
            esc as string
          ];
        } else fail(`bad escape \\${esc ?? ''} in string`, start);
      } else if (ch < ' ') fail('control character in string', start);
      else out += ch;
    return fail('unterminated string', start);
  const parseObject = (jsonPath: string, depth: number): void => {
    pos++; // '{'
    const seen = new Set<string>();
    skipWs();
    if (text[pos] === '}') {
      pos++;
      return;
    for (;;) {
      skipWs();
      if (text[pos] !== '"') fail(`expected object key at ${jsonPath}`);
      const keyAt = pos;
      const key = parseString();
      if (seen.has(key)) {
          rule: 'duplicate-json-key',
          line: lineAt(text, keyAt),
          detail: `duplicate key ${JSON.stringify(key)} at ${jsonPath} (later value silently wins)`,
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
  const parseArray = (jsonPath: string, depth: number): void => {
    pos++; // '['
    skipWs();
    if (text[pos] === ']') {
      pos++;
      return;
    for (let index = 0; ; index++) {
      parseValue(`${jsonPath}[${index}]`, depth + 1);
      skipWs();
      if (text[pos] === ',') pos++;
      else if (text[pos] === ']') {
        pos++;
        return;
      } else fail(`expected ',' or ']' at ${jsonPath}`);
  const parseLiteral = (jsonPath: string): void => {
    if (text[pos] === '"') parseString();
    else if (text.startsWith('true', pos)) pos += 4;
    else if (text.startsWith('false', pos)) pos += 5;
    else if (text.startsWith('null', pos)) pos += 4;
    else {
      const number = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(pos));
      if (!number) fail(`unexpected token at ${jsonPath}`);
      pos += (number as RegExpExecArray)[0].length;
  const parseValue = (jsonPath: string, depth: number): void => {
    if (depth > 200) fail('nesting deeper than 200 levels');
    skipWs();
    if (text[pos] === '{') parseObject(jsonPath, depth);
    else if (text[pos] === '[') parseArray(jsonPath, depth);
    else parseLiteral(jsonPath);
    parseValue('$', 0);
    skipWs();
    if (pos < text.length) fail('trailing content after top-level value');
    if (!(error instanceof Error) || error.message !== 'invalid-json') throw error;
// --- What's-new fused entries ----------------------------------------------
// Entries are object literals in the WHATS_NEW array: exactly one each
// of date/title/surface, optional target object, nothing else. A fused
// entry shows up as a duplicated key, a missing key, and/or a bare
// string where a key belongs (the orphaned title).
interface Token {
  kind: 'string' | 'ident' | 'punct';
  value: string;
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
    cursor.pos++; // closing quote (or EOF)
    return { kind: 'string', value, line: startLine };
  const skipComment = (): boolean => {
    if (text.startsWith('//', cursor.pos)) {
      while (cursor.pos < text.length && text[cursor.pos] !== '\n') cursor.pos++;
      return true;
    if (text.startsWith('/*', cursor.pos)) {
      const end = text.indexOf('*/', cursor.pos + 2);
      const stop = end === -1 ? text.length : end + 2;
      cursor.line += text.slice(cursor.pos, stop).split('\n').length - 1;
      cursor.pos = stop;
      return true;
    return false;
  while (cursor.pos < text.length) {
    const ch = text[cursor.pos];
    if (ch === '\n') {
      cursor.line++;
      cursor.pos++;
    } else if (/\s/.test(ch)) cursor.pos++;
    else if (skipComment()) continue;
    else if (ch === "'" || ch === '"' || ch === '`') tokens.push(readString(ch));
    else if (/[A-Za-z_$]/.test(ch)) {
      const start = cursor.pos;
      while (cursor.pos < text.length && /[\w$]/.test(text[cursor.pos])) cursor.pos++;
      tokens.push({ kind: 'ident', value: text.slice(start, cursor.pos), line: cursor.line });
    } else {
      tokens.push({ kind: 'punct', value: ch, line: cursor.line });
      cursor.pos++;
  return tokens;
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
      if (tokens[i].value === '{') depth++;
      else if (tokens[i].value === '}' && --depth === 0) {
        i++;
        break;
      i++;
    seen.set(key.value, key);
    return i;
  if (value?.kind !== 'string') {
    add(
      'whats-new-fused-entry',
      value?.line ?? key.line,
      `entry ${entryIndex}: '${key.value}' value is not a string/object literal`,
    return value ? i + 1 : i;
  seen.set(key.value, value);
  if (key.value === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(value.value))
    add(
      'whats-new-bad-date',
      value.line,
      `entry ${entryIndex}: date '${value.value}' is not YYYY-MM-DD`,
  if ((key.value === 'title' || key.value === 'surface') && value.value.trim() === '')
    add('whats-new-empty-field', value.line, `entry ${entryIndex}: empty '${key.value}'`);
  return i + 1;
/** Parse one `{ ... }` entry starting at tokens[start] === '{'. */
function parseWhatsNewEntry(
  tokens: Token[],
  start: number,
  entryIndex: number,
  add: AddFinding,
): { next: number; entryLine: number; seen: Map<string, Token> } {
  const entryLine = tokens[start].line;
  const seen = new Map<string, Token>();
  let i = start + 1;
  while (i < tokens.length && tokens[i].value !== '}') {
    const token = tokens[i];
    if (token.value === ',') {
      i++;
    if (token.kind === 'string') {
      add(
        'whats-new-fused-entry',
        token.line,
        `entry ${entryIndex}: orphan string where a key belongs (fused entries?): ${JSON.stringify(token.value.slice(0, 60))}`,
      );
      i++;
    if (token.kind !== 'ident') {
      add('whats-new-fused-entry', token.line, `entry ${entryIndex}: unexpected ${token.value}`);
      i++;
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
    i = consumeWhatsNewValue(tokens, i + 1, key, entryIndex, seen, add);
  return { next: i + 1, entryLine, seen }; // past '}' (or EOF)
export function checkWhatsNewText(filePath: string, text: string): MergeArtefactFinding[] {
  const findings: MergeArtefactFinding[] = [];
  const add: AddFinding = (rule, line, detail) =>
    findings.push({ rule, path: filePath, line, detail });
  const tokens = tokenizeWhatsNew(text);
  let i = tokens.findIndex((t) => t.kind === 'ident' && t.value === 'WHATS_NEW');
  // Skip the type annotation (`: WhatsNewEntry[]`) up to the `= [`.
  while (i >= 0 && i < tokens.length && !(tokens[i].value === '=' && tokens[i + 1]?.value === '['))
    i++;
  if (i < 0 || i >= tokens.length) {
    add('whats-new-missing', 1, 'WHATS_NEW array literal not found');
    return findings;
  i += 2; // past `= [`
  let entryIndex = 0;
  const entrySignatures = new Map<string, number>();
  while (i < tokens.length && tokens[i].value !== ']') {
    if (tokens[i].value === ',') {
      i++;
    if (tokens[i].value !== '{') {
      add(
        'whats-new-fused-entry',
        tokens[i].line,
        `entry ${entryIndex}: expected '{', found ${JSON.stringify(tokens[i].value)}`,
      );
      i++;
    const entry = parseWhatsNewEntry(tokens, i, entryIndex, add);
    i = entry.next;
    for (const required of WHATS_NEW_REQUIRED) {
      if (!entry.seen.has(required))
        add(
          'whats-new-fused-entry',
          entry.entryLine,
          `entry ${entryIndex}: missing '${required}' (fused entries?)`,
        );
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
    entryIndex++;
// --- Scan ------------------------------------------------------------------
export function scanMergeArtefacts(root: string, relPaths: string[]): MergeArtefactFinding[] {
  const findings: MergeArtefactFinding[] = [];
  for (const relPath of relPaths) {
    const absPath = path.join(root, relPath);
    if (!existsSync(absPath)) {
      findings.push({ rule: 'missing-file', path: relPath, line: 0, detail: 'file not found' });
    if (BINARY_EXTENSIONS.has(path.extname(relPath).toLowerCase())) continue;
    const stat = statSync(absPath);
    if (!stat.isFile() || stat.size > MAX_BYTES) continue; // e.g. docs -> .agents/notes symlink
    const buffer = readFileSync(absPath);
    if (buffer.includes(0)) continue;
    const text = buffer.toString('utf8');
    findings.push(...findConflictMarkers(relPath, text));
    if (relPath.toLowerCase().endsWith('.json')) findings.push(...checkJsonText(relPath, text));
    if (relPath === WHATS_NEW_PATH || relPath.endsWith(`/${WHATS_NEW_PATH}`))
      findings.push(...checkWhatsNewText(relPath, text));
  const explicit = args.filter((a) => a !== '--json');
  const repoRoot = path.resolve(import.meta.dir, '..');
  let root = repoRoot;
  let files = explicit;
  if (explicit.length === 0) {
    const proc = Bun.spawnSync(['git', 'ls-files', '-z'], { cwd: repoRoot });
    if (proc.exitCode !== 0) {
      console.error('merge-artefacts: git ls-files failed');
      process.exit(2);
    files = new TextDecoder()
      .decode(proc.stdout)
      .split('\0')
      .filter((f) => f && existsSync(path.join(repoRoot, f)));
    root = process.cwd();
  const findings = scanMergeArtefacts(root, files);
  if (asJson) console.log(JSON.stringify({ files: files.length, findings }, null, 2));
  else if (findings.length === 0)
    console.log(`merge-artefacts: clean (${files.length} files checked)`);
  else for (const f of findings) console.log(`${f.path}:${f.line} ${f.rule} — ${f.detail}`);
  process.exit(findings.length ? 1 : 0);
}
 * Merge-artefact gate (docs/plans/autonomy.md item 17, TODO row 108):
 * deterministic, no-dependency check for the failure mode parallel
 * slices keep producing — a merge that "succeeded" but left fused
 * content behind. Recurring examples: conflict markers committed in a
 * panel, two whats-new entries fused into one object (losing a
 * date/title), and profile JSON fused into invalid JSON or duplicate
 * keys (the later value silently wins, so the loss is invisible at
 * runtime).
 *   bun scripts/merge-artefacts.ts <path>...  named files, cwd-relative
 * the fused content properly, never to allowlist it. Binary files
 * (NUL byte / known binary extension) and files over 5 MB are
 * skipped. A marker example in docs must be indented or fenced
 * mid-line: a line that is exactly a marker is a finding.
 * Two naming families share one implementation each: the `scan*`
 * names (autonomy-smoke, unit tests) and the `find*`/`check*` names
 * (unit tests, `scanMergeArtefacts`). `scanWhatsNew` reports fused
 * entries at the entry line; `checkWhatsNewText` is the stricter
 * token-level check (orphan strings, unknown/empty/bad-date fields,
 * verbatim-duplicated entries) used by `scanMergeArtefacts` and the
 * CLI.
// followed by a space + label or end of line: `<<<<<<< ref`,
// `||||||| base` (diff3), `=======` alone, `>>>>>>> ref`. Six or
// eight chars, an indented marker, or a longer markdown setext
// underline is ordinary text.
        detail: `unresolved merge conflict marker: ${line.slice(0, 40)}`,
// is exactly what a union merge of two profile/settings files
// produces. This is a small strict recursive-descent parser reporting
// both, with the JSON path of each duplicate; duplicates found before
// a later syntax error are still reported.
          out +=
            { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' }[
              esc as string
            ] ?? '';
    if (path.basename(relPath) === 'bun.lock') continue;
// --- Compatibility API (autonomy item 17 implementation) -------------------
// The gate was implemented twice in parallel; both surfaces are kept:
// scanText/scanJson/scanWhatsNew/scanConflictMarkers for the autonomy
// smoke + unit tests, findConflictMarkers/checkJsonText/
// checkWhatsNewText/scanMergeArtefacts above for the tree scan.
export type ArtefactFinding = MergeArtefactFinding;
  return findConflictMarkers(filePath, text);
  return checkJsonText(filePath, text);
 * missing key where the split dropped it. Findings point at the
 * entry's opening line. */
  if (filePath.toLowerCase().endsWith('.json')) findings.push(...scanJson(filePath, text));
function gitFiles(args: string[], cwd: string): string[] {
  const proc = Bun.spawnSync(['git', ...args], { cwd, stdout: 'pipe', stderr: 'pipe' });
  return new TextDecoder()
    .decode(proc.stdout)
    .split('\0')
    .filter((f) => f && existsSync(path.join(cwd, f)));
  const explicit = args.filter((a) => a !== '--json' && a !== '--staged');
  if (explicit.length === 0 && args.includes('--staged')) {
    files = gitFiles(['diff', '--cached', '--name-only', '-z', '--diff-filter=ACMR'], repoRoot);
  } else if (explicit.length === 0) {
    files = gitFiles(['ls-files', '-z'], repoRoot);
    console.log(JSON.stringify({ files: files.length, scanned: files.length, findings }, null, 2));
  } else if (findings.length === 0) {
      `merge-artefacts: ${findings.length} finding(s) in ${files.length} files — split/union the fused content, never allowlist`,
 * panel, two whats-new entries fused into one object (orphaning a
 * title string and duplicating `surface`, losing a date/title; see
 * scripts/AGENTS.md), and profile JSON fused into invalid JSON or
 * duplicate keys (the later value silently wins, so the loss is
 * invisible at runtime).
 *                                             (e.g. a.ts b.json)
 * Verify runs the tracked-files mode. Findings print
 * `path:line [rule] detail`; exit 1 on any finding, 0 clean. There
 * is no baseline: a merge artefact is never intentional, so the fix
 * is always to split/union the fused content properly, never to
 * allowlist it. Binary files (NUL byte / known binary extension) and
 * files over 5 MB are skipped. A marker example in docs must be
 * indented or fenced mid-line: a line that is exactly a marker is a
 * finding.
/** Alias kept for the `find*`/`check*` API family; same shape. */
export type MergeArtefactFinding = ArtefactFinding;
  return scanConflictMarkers(filePath, text);
// --- What's-new fused entries (scan* family) -------------------------------
      const count = entry.body.match(new RegExp(`^\\s{4}${key}:`, 'gm'))?.length ?? 0;
    const targets = entry.body.match(/^\s{4}target:/gm)?.length ?? 0;
// --- What's-new fused entries (check* family) ------------------------------
