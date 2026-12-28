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
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

export interface ArtefactFinding {
  rule: string;
  path: string;
  line: number;
  detail: string;
}

const MAX_BYTES = 1024 * 1024;
const BINARY_EXT = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.ico',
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
  '.pdf',
  '.zip',
  '.gz',
  '.wasm',
  '.node',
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
      findings.push({
        rule: 'conflict-marker',
        path: filePath,
        line: i + 1,
        detail: `unresolved merge conflict marker: ${lines[i].slice(0, 40)}`,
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
