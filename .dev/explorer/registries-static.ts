/**
 * Static registry scans for the exhaustive explorer (issue #1735,
 * unit 2/4): the fail-closed guards that keep enumeration honest
 * as the codebase grows.
 *
 * - Every exported `*_COMMANDS` name under `packages/`, `plugins/`
 *   and `apps/` must be registered in `KNOWN_COMMAND_EXPORTS`
 *   (`registries.ts`). A new command array that nobody registered
 *   fails the scan by name instead of silently staying outside the
 *   explorer's action space. This does not build a canonical
 *   command registry — formulation track A owns that; this scan
 *   only consumes/reports the gap.
 * - Same for exported `*EXTENSIONS` names against
 *   `KNOWN_EXTENSION_EXPORTS`.
 * - Non-exported extension sets (`const AUDIO_EXT = new Set([...])`,
 *   regex literals, ...) cannot be imported, so they cannot be
 *   enumerated at runtime. They are reported by name with their
 *   literal values where statically readable, as divergence the
 *   explorer cannot yet account for.
 *
 * Export discovery uses Bun's transpiler scan (the test runtime),
 * which reports a module's export names without executing it.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import {
  KNOWN_COMMAND_EXPORTS,
  KNOWN_EXTENSION_EXPORTS,
  type KnownCommandExport,
  type KnownExtensionExport,
} from './registries';
import { maskNonCode } from './registries-trpc';

export interface ExportedName {
  exportName: string;
  /** Repo-relative path. */
  source: string;
}

const SCAN_ROOTS = ['packages', 'plugins', 'apps'] as const;
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git']);

/** All `.ts`/`.tsx` files under the scan roots, repo-relative. */
export function listSourceFiles(root: string): string[] {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) walk(path.join(dir, entry.name));
      } else if (/\.tsx?$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
        files.push(path.relative(root, path.join(dir, entry.name)).split(path.sep).join('/'));
      }
    }
  };
  for (const scanRoot of SCAN_ROOTS) walk(path.join(root, scanRoot));
  return files.sort();
}

/**
 * Exported names matching `pattern` across the scan roots.
 * Files the transpiler cannot scan are returned in `unscannable`
 * by name — never silently skipped.
 */
export function scanExports(
  root: string,
  namePattern: RegExp,
  textNeedle: string,
): { found: ExportedName[]; unscannable: string[] } {
  const found: ExportedName[] = [];
  const unscannable: string[] = [];
  for (const rel of listSourceFiles(root)) {
    const text = readFileSync(path.join(root, rel), 'utf8');
    // Cheap pre-filter: a matching export name must appear in text.
    if (!text.includes(textNeedle)) continue;
    try {
      const transpiler = new Bun.Transpiler({ loader: rel.endsWith('.tsx') ? 'tsx' : 'ts' });
      for (const exportName of transpiler.scan(text).exports) {
        if (namePattern.test(exportName)) found.push({ exportName, source: rel });
      }
    } catch {
      unscannable.push(rel);
    }
  }
  found.sort((a, b) => `${a.source}#${a.exportName}`.localeCompare(`${b.source}#${b.exportName}`));
  return { found, unscannable };
}

export interface RegistryScanResult {
  /** Exported names found by the scan. */
  found: ExportedName[];
  /** Found but not registered in the known list (the failure). */
  unregistered: ExportedName[];
  /** Registered but no longer found (stale registration). */
  stale: ExportedName[];
  unscannable: string[];
}

function diffAgainstKnown(
  found: ExportedName[],
  unscannable: string[],
  known: readonly { exportName: string; source: string }[],
): RegistryScanResult {
  const key = (entry: ExportedName) => `${entry.source}#${entry.exportName}`;
  const knownKeys = new Set(known.map(key));
  const foundKeys = new Set(found.map(key));
  return {
    found,
    unregistered: found.filter((entry) => !knownKeys.has(key(entry))),
    stale: known
      .filter((entry) => !foundKeys.has(key(entry)))
      .map((entry) => ({ exportName: entry.exportName, source: entry.source })),
    unscannable,
  };
}

/** Fail-closed scan: every exported `*_COMMANDS` must be known. */
export function scanCommandExports(
  root: string,
  known: readonly KnownCommandExport[] = KNOWN_COMMAND_EXPORTS,
): RegistryScanResult {
  const { found, unscannable } = scanExports(root, /_COMMANDS$/, '_COMMANDS');
  return diffAgainstKnown(found, unscannable, known);
}

/** Fail-closed scan: every exported `*EXTENSIONS` must be known. */
export function scanExtensionExports(
  root: string,
  known: readonly KnownExtensionExport[] = KNOWN_EXTENSION_EXPORTS,
): RegistryScanResult {
  const { found, unscannable } = scanExports(root, /EXTENSIONS$/, 'EXTENSIONS');
  return diffAgainstKnown(found, unscannable, known);
}

export interface NonExportedExtensionSet {
  name: string;
  source: string;
  /** Literal string values when statically readable, else null
   * (regex literal or computed set). */
  values: string[] | null;
  form: 'set' | 'array' | 'regex' | 'record';
}

/**
 * Non-exported extension sets in code: `const NAME_EXT... = ...`
 * where the name ends in `_EXT`, `_EXTS` or `EXTENSIONS` and the
 * declaration is not exported. These duplicate/diverge from the
 * exported sets but cannot be imported, so runtime enumeration
 * cannot see them; each one is a named gap.
 */
export function scanNonExportedExtensionSets(root: string): NonExportedExtensionSet[] {
  const results: NonExportedExtensionSet[] = [];
  const declRe =
    /(^|\n)([ \t]*)(export[ \t]+)?const[ \t]+([A-Za-z_$][\w$]*(?:_EXT|_EXTS|EXTENSIONS))[ \t]*(?::[^=]+)?=[ \t]*/g;
  for (const rel of listSourceFiles(root)) {
    const text = readFileSync(path.join(root, rel), 'utf8');
    if (!/_EXT/.test(text)) continue;
    for (const match of text.matchAll(declRe)) {
      if (match[3]) continue; // exported: covered by runtime enumeration
      const name = match[4] as string;
      const rest = text.slice((match.index as number) + match[0].length);
      results.push({ name, source: rel, ...classifyExtensionInitializer(rest) });
    }
  }
  results.sort((a, b) => `${a.source}#${a.name}`.localeCompare(`${b.source}#${b.name}`));
  return results;
}

function classifyExtensionInitializer(rawRest: string): {
  values: string[] | null;
  form: NonExportedExtensionSet['form'];
} {
  const rest = rawRest.trimStart();
  if (rest.startsWith('/')) return { values: null, form: 'regex' };
  const setMatch = /^new Set\(\s*\[/.exec(rest);
  const arrayMatch = /^\[/.exec(rest);
  const recordMatch = /^\{/.exec(rest);
  if (recordMatch) return { values: null, form: 'record' };
  const open = setMatch ? rest.indexOf('[') : arrayMatch ? 0 : -1;
  if (open === -1) return { values: null, form: 'array' };
  // Find the matching ] on masked text so strings cannot fake it,
  // then read the string literals from the original slice.
  const masked = maskNonCode(rest);
  let depth = 0;
  let close = -1;
  for (let i = open; i < masked.length; i++) {
    if (masked[i] === '[') depth++;
    else if (masked[i] === ']') {
      depth--;
      if (depth === 0) {
        close = i;
        break;
      }
    }
  }
  if (close === -1) return { values: null, form: setMatch ? 'set' : 'array' };
  const body = rest.slice(open + 1, close);
  const values = [...body.matchAll(/'([^']*)'|"([^"]*)"/g)].map((m) => (m[1] ?? m[2]) as string);
  // A spread, identifier or regex element means the literal list
  // is not the whole set (e.g. KIND_BY_EXT pairs regexes with kind
  // names); report values as unreadable rather than partial.
  const withoutStrings = body.replace(/'[^']*'|"[^"]*"/g, '');
  const hasComputed = /[A-Za-z_$]/.test(withoutStrings);
  // Track-label arrays (AUDIO_EXT in video-disc-navigation) are not
  // extension sets at all; values with spaces or empty strings
  // give that away.
  const extensionLike = values.every((v) => /^\.?[A-Za-z0-9][A-Za-z0-9._+-]*$/.test(v));
  return {
    values: hasComputed || !extensionLike ? null : values,
    form: setMatch ? 'set' : 'array',
  };
}
