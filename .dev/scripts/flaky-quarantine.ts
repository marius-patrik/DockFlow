/**
 * Flaky-test quarantine (.agents/requirements/autonomy.md item 13): the only
 * legal way to skip a test. A `.skip`/`.todo`/`xit`/`xdescribe` in
 * .dev/tests/ must be registered in flaky-quarantine.yaml with an owner, a
 * reason and an expiry at most 30 days out; expired entries, stale
 * entries (no matching skip left) and unregistered skips all fail.
 * Quarantine count trends to zero — verify warns while any entry is
 * active. No dependency; deterministic.
 *
 *   bun .dev/scripts/flaky-quarantine.ts [--json] [--today YYYY-MM-DD]
 */
import { existsSync, globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseYaml } from '../../packages/client/src/lib/parse-yaml';
import { toPosixPath } from './posix-path';

export interface QuarantineEntry {
  /** Repo-relative test file, e.g. .dev/tests/unit/foo.test.ts */
  file: string;
  /** Substring of the skipped test's name (matches the skip line). */
  test: string;
  owner: string;
  reason: string;
  /** YYYY-MM-DD the quarantine started. */
  added: string;
  /** YYYY-MM-DD it must be fixed or re-justified by (<= added + 30d). */
  expires: string;
}

export interface SkipSite {
  file: string;
  line: number;
  text: string;
}

export const MAX_QUARANTINE_DAYS = 30;

export const SKIP_PATTERN =
  /\b(?:test|it|describe)\.(?:skip|todo)\s*\(|\b(?:xit|xdescribe|xtest)\s*\(/;

/** Blank string literals and line comments so a skip mentioned inside
 * fixture data or prose (e.g. a test-discovery preview string) is not
 * mistaken for a real skipped test. A real `test.skip('name', …)` keeps
 * its `test.skip(` code outside the string, so it still matches. */
export function stripStringsAndComments(line: string): string {
  let out = '';
  let quote: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '/' && line[i + 1] === '/') break;
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
      continue;
    }
    out += ch;
  }
  return out;
}

export function findSkips(rawFile: string, content: string): SkipSite[] {
  const file = toPosixPath(rawFile);
  const sites: SkipSite[] = [];
  content.split('\n').forEach((text, index) => {
    if (SKIP_PATTERN.test(stripStringsAndComments(text)))
      sites.push({ file, line: index + 1, text: text.trim() });
  });
  return sites;
}

function parseDate(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const ms = Date.parse(`${value}T00:00:00Z`);
  return Number.isNaN(ms) ? null : ms;
}

const DAY_MS = 86_400_000;

export interface QuarantineVerdict {
  ok: boolean;
  violations: string[];
  warnings: string[];
  active: number;
}

function checkEntryDates(
  entry: QuarantineEntry,
  label: string,
  todayMs: number | null,
  violations: string[],
  warnings: string[],
): void {
  const added = parseDate(entry.added);
  const expires = parseDate(entry.expires);
  if (added === null) violations.push(`entry has invalid added date: ${label}`);
  if (expires === null) violations.push(`entry has invalid expires date: ${label}`);
  if (added === null || expires === null) return;
  if (expires <= added) violations.push(`entry expires on/before it was added: ${label}`);
  if (expires - added > MAX_QUARANTINE_DAYS * DAY_MS) {
    violations.push(
      `entry quarantined longer than ${MAX_QUARANTINE_DAYS} days: ${label} (${entry.added} -> ${entry.expires})`,
    );
  }
  if (todayMs !== null && expires < todayMs) {
    violations.push(`quarantine expired ${entry.expires} (owner ${entry.owner}): ${label}`);
  } else if (todayMs !== null && expires - todayMs <= 7 * DAY_MS) {
    warnings.push(`quarantine expires ${entry.expires} (owner ${entry.owner}): ${label}`);
  }
}

export function evaluateQuarantine(
  entries: QuarantineEntry[],
  skips: SkipSite[],
  today: string,
): QuarantineVerdict {
  const violations: string[] = [];
  const warnings: string[] = [];
  const todayMs = parseDate(today);
  if (todayMs === null) violations.push(`invalid today date: ${today}`);

  const seen = new Set<string>();
  const matchedSkips = new Set<SkipSite>();
  for (const entry of entries) {
    // Registry paths are POSIX; Windows glob results are not.
    const entryFile = toPosixPath(entry.file);
    const label = `${entryFile} :: ${entry.test || '(no test name)'}`;
    const key = `${entryFile}::${entry.test}`;
    if (seen.has(key)) violations.push(`duplicate quarantine entry: ${label}`);
    seen.add(key);
    if (!entryFile.startsWith('.dev/tests/'))
      violations.push(`entry outside .dev/tests/: ${label}`);
    if (!entry.test.trim()) violations.push(`entry missing test name: ${label}`);
    if (!entry.owner.trim()) violations.push(`entry missing owner: ${label}`);
    if (!entry.reason.trim()) violations.push(`entry missing reason: ${label}`);
    checkEntryDates(entry, label, todayMs, violations, warnings);
    const matches = skips.filter(
      (skip) => toPosixPath(skip.file) === entryFile && skip.text.includes(entry.test),
    );
    if (matches.length === 0) {
      violations.push(`stale quarantine entry, no matching skip (remove it): ${label}`);
    }
    for (const match of matches) matchedSkips.add(match);
  }
  for (const skip of skips) {
    if (!matchedSkips.has(skip)) {
      violations.push(
        `unregistered skip at ${toPosixPath(skip.file)}:${skip.line} — register it in flaky-quarantine.yaml with owner/reason/expiry or unskip: ${skip.text}`,
      );
    }
  }
  if (entries.length > 0) {
    warnings.push(
      `${entries.length} test(s) quarantined — count must trend to zero (.agents/requirements/autonomy.md item 13)`,
    );
  }
  return { ok: violations.length === 0, violations, warnings, active: entries.length };
}

export function loadRegistry(root: string): QuarantineEntry[] {
  const file = path.join(root, 'flaky-quarantine.yaml');
  if (!existsSync(file)) return [];
  const parsed: unknown = parseYaml(readFileSync(file, 'utf8'));
  const entries = (parsed as { entries?: unknown }).entries;
  if (!Array.isArray(entries)) throw new Error('flaky-quarantine.yaml: entries must be an array');
  return entries as QuarantineEntry[];
}

export function collectSkips(root: string): SkipSite[] {
  const files = globSync('.dev/tests/**/*.test.{ts,tsx}', { cwd: root });
  return files.flatMap((file) => findSkips(file, readFileSync(path.join(root, file), 'utf8')));
}

if (import.meta.main) {
  const root = path.resolve(import.meta.dir, '../..');
  const todayArg = process.argv.indexOf('--today');
  const today =
    (todayArg >= 0 ? process.argv[todayArg + 1] : undefined) ??
    new Date().toISOString().slice(0, 10);
  const verdict = evaluateQuarantine(loadRegistry(root), collectSkips(root), today);
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(verdict, null, 2));
  } else {
    for (const warning of verdict.warnings) console.log(`warn ${warning}`);
    for (const violation of verdict.violations) console.log(`FAIL ${violation}`);
    console.log(
      verdict.ok
        ? `ok flaky quarantine: ${verdict.active} active, 0 violations`
        : `flaky quarantine: ${verdict.violations.length} violation(s)`,
    );
  }
  process.exit(verdict.ok ? 0 : 1);
}
