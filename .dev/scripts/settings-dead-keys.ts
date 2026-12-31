/**
 * Settings dead-key gate: a key defined in settings.yaml (the canonical
 * schema packages/lib/src/settings-schema.ts imports) must be consumed somewhere
 * in packages/client/src/ or packages/server/src/ — read and acted on — or it is a dead setting: the Settings
 * form renders it, the user changes it, nothing happens.
 *
 * Consumption = a literal key occurrence (boundary-checked, so
 * `general.quietHours` does not claim `general.quietHoursStart`) in
 * packages/client/src/**\/*.{ts,tsx}, outside the non-consumption files below:
 * definition/defaults (settings-schema, settings-defaults), i18n,
 * settings-search metadata, changelog copy, key registries that only
 * declare theme-managed keys (editor/workspace setting-key lists,
 * theme-stack profile/managed data), and alias migration. Tests,
 * scripts, docs and profiles never count: they are not the product
 * reading the value. Comment lines do not count either.
 *
 * Dynamically built keys: a template that completes the last segment
 * (`` `appearance.density${region}` ``) consumes every defined key it
 * can complete. A template that builds a whole segment
 * (`` `video.${key}` ``) proves nothing about which keys are read —
 * catalogue/import code constructs keys that way without consuming
 * values — so it does not count; a genuinely dynamic consumer uses
 * the allowlist with that as its reason.
 *
 * Known-dead keys live in settings-dead-keys.yaml, one entry per key
 * with a reason (required, non-blank). The gate fails on: a dead key
 * with no entry, an entry without a reason, a duplicate entry, an
 * entry for an undefined key, and a stale entry whose key is now
 * consumed (wire the key, delete the entry — the list only shrinks).
 *
 *   bun .dev/scripts/settings-dead-keys.ts [--json]
 */
import { existsSync, globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseYaml } from '../../packages/client/src/lib/parse-yaml';
import { toPosixPath } from './posix-path';

export interface DeadKeyEntry {
  key: string;
  /** Why this key is allowed to stay dead for now. Required. */
  reason: string;
}

export interface SourceFile {
  /** Repo-relative path, e.g. packages/client/src/lib/settings.ts */
  file: string;
  content: string;
}

/** Files that define/default/translate/list keys without consuming them. */
export const NON_CONSUMPTION_FILES: ReadonlySet<string> = new Set([
  'packages/lib/src/settings-schema.ts',
  'packages/lib/src/settings-defaults.ts',
  'packages/lib/src/settings-defaults.generated.ts',
  'packages/lib/src/settings-search/setting-synonyms.ts',
  'packages/client/src/lib/help/whats-new.ts',
  'packages/client/src/lib/editor-options/editor-setting-keys.ts',
  'plugins/preferences/functions/workspace-setting-keys.ts',
  'packages/lib/src/theme-stack.ts',
  'packages/lib/src/setting-key-aliases.ts',
  'packages/lib/src/migrate-setting-keys.ts',
]);

export const NON_CONSUMPTION_PREFIXES: readonly string[] = [
  'packages/client/src/i18n/',
  'packages/lib/src/settings-search/',
];

export function isNonConsumptionFile(rawFile: string): boolean {
  const file = toPosixPath(rawFile);
  return (
    NON_CONSUMPTION_FILES.has(file) ||
    NON_CONSUMPTION_PREFIXES.some((prefix) => file.startsWith(prefix))
  );
}

/** Defined keys from the parsed settings.yaml schema, in schema order. */
export function extractDefinedKeys(schema: unknown): string[] {
  const sections = (schema as { sections?: unknown }).sections;
  if (!Array.isArray(sections)) throw new Error('settings.yaml: sections must be an array');
  const keys: string[] = [];
  for (const section of sections) {
    const fields = (section as { fields?: unknown }).fields;
    if (!Array.isArray(fields)) throw new Error('settings.yaml: section.fields must be an array');
    for (const field of fields) {
      const key = (field as { key?: unknown }).key;
      if (typeof key !== 'string' || !key) {
        throw new Error('settings.yaml: every field needs a string key');
      }
      keys.push(key);
    }
  }
  return keys;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Comment lines (//, /*, *) mention keys without consuming them. */
function codeLines(content: string): string[] {
  return content.split('\n').filter((line) => {
    const trimmed = line.trimStart();
    return !trimmed.startsWith('//') && !trimmed.startsWith('*') && !trimmed.startsWith('/*');
  });
}

/**
 * Keys consumed by the given source files: literal occurrences plus
 * last-segment template completions (see header). Non-consumption
 * files are skipped even when passed in.
 */
export function findConsumedKeys(keys: string[], files: SourceFile[]): Set<string> {
  const consumed = new Set<string>();
  if (keys.length === 0) return consumed;
  // Longest first so a key that prefixes another wins the match;
  // boundaries stop `general.quietHours` claiming `...quietHoursStart`
  // and stop suffix matches inside longer identifiers.
  const literal = new RegExp(
    `(?<![A-Za-z0-9_.])(?:${[...keys]
      .sort((a, b) => b.length - a.length)
      .map(escapeRegExp)
      .join('|')})(?![A-Za-z0-9_])`,
    'g',
  );
  // `appearance.density${region}` — prefix ends mid-segment.
  const templatePrefix = /`([a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9]+)+)\$\{/g;
  for (const { file, content } of files) {
    if (isNonConsumptionFile(file)) continue;
    for (const line of codeLines(content)) {
      for (const match of line.matchAll(literal)) consumed.add(match[0]);
      for (const match of line.matchAll(templatePrefix)) {
        const prefix = match[1]!;
        for (const key of keys) {
          if (key.startsWith(prefix) && /^[A-Z][a-zA-Z0-9]*$/.test(key.slice(prefix.length))) {
            consumed.add(key);
          }
        }
      }
    }
  }
  return consumed;
}

export interface DeadKeyVerdict {
  ok: boolean;
  violations: string[];
  warnings: string[];
  defined: number;
  consumed: number;
  /** Defined but never consumed, schema order. */
  dead: string[];
  /** Dead keys covered by a valid allowlist entry. */
  allowed: string[];
  /** Dead count by key group (segment before the first dot). */
  deadByGroup: Record<string, number>;
}

export function evaluateDeadKeys(
  defined: string[],
  consumed: ReadonlySet<string>,
  allowlist: DeadKeyEntry[],
): DeadKeyVerdict {
  const violations: string[] = [];
  const warnings: string[] = [];
  const definedSet = new Set<string>();
  for (const key of defined) {
    if (definedSet.has(key)) violations.push(`duplicate defined key in settings.yaml: ${key}`);
    definedSet.add(key);
  }
  const dead = defined.filter((key) => !consumed.has(key));
  const deadSet = new Set(dead);

  const allowed: string[] = [];
  const seen = new Set<string>();
  for (const entry of allowlist) {
    const key = entry.key?.trim() ?? '';
    if (!key) {
      violations.push('allowlist entry missing key');
      continue;
    }
    if (seen.has(key)) violations.push(`duplicate allowlist entry: ${key}`);
    seen.add(key);
    if (!entry.reason?.trim()) {
      violations.push(`allowlist entry missing reason: ${key}`);
      continue;
    }
    if (!definedSet.has(key)) {
      violations.push(`allowlist entry for undefined key (remove it): ${key}`);
    } else if (!deadSet.has(key)) {
      violations.push(`stale allowlist entry, key is now consumed (remove it): ${key}`);
    } else if (!allowed.includes(key)) {
      allowed.push(key);
    }
  }
  for (const key of dead) {
    if (!seen.has(key)) {
      violations.push(
        `dead settings key, never consumed outside definition/defaults/i18n: ${key} — wire it, delete it, or add it to settings-dead-keys.yaml with a reason`,
      );
    }
  }
  if (allowed.length > 0) {
    warnings.push(`${allowed.length} dead settings key(s) allowlisted — count must trend to zero`);
  }
  const deadByGroup: Record<string, number> = {};
  for (const key of dead) {
    const group = key.split('.')[0]!;
    deadByGroup[group] = (deadByGroup[group] ?? 0) + 1;
  }
  return {
    ok: violations.length === 0,
    violations,
    warnings,
    defined: defined.length,
    consumed: defined.filter((key) => consumed.has(key)).length,
    dead,
    allowed,
    deadByGroup,
  };
}

export function loadDefinedKeys(root: string): string[] {
  return extractDefinedKeys(parseYaml(readFileSync(path.join(root, 'settings.yaml'), 'utf8')));
}

export function loadAllowlist(root: string): DeadKeyEntry[] {
  const file = path.join(root, 'settings-dead-keys.yaml');
  if (!existsSync(file)) return [];
  const parsed: unknown = parseYaml(readFileSync(file, 'utf8'));
  const entries = (parsed as { entries?: unknown }).entries;
  if (!Array.isArray(entries)) {
    throw new Error('settings-dead-keys.yaml: entries must be an array');
  }
  return entries as DeadKeyEntry[];
}

export function collectSourceFiles(root: string): SourceFile[] {
  return globSync('{packages/{client,lib,server}/src,plugins}/**/*.{ts,tsx}', { cwd: root })
    .map(toPosixPath)
    .filter((file) => !isNonConsumptionFile(file))
    .filter((file) => !file.includes('node_modules/') && !isNonConsumptionFile(file))
    .map((file) => ({ file, content: readFileSync(path.join(root, file), 'utf8') }));
}

if (import.meta.main) {
  const root = path.resolve(import.meta.dir, '../..');
  const defined = loadDefinedKeys(root);
  const consumed = findConsumedKeys(defined, collectSourceFiles(root));
  const verdict = evaluateDeadKeys(defined, consumed, loadAllowlist(root));
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(verdict, null, 2));
  } else {
    for (const warning of verdict.warnings) console.log(`warn ${warning}`);
    for (const violation of verdict.violations) console.log(`FAIL ${violation}`);
    const groups = Object.entries(verdict.deadByGroup)
      .sort((a, b) => b[1] - a[1])
      .map(([group, count]) => `${group} ${count}`)
      .join(', ');
    console.log(
      verdict.ok
        ? `ok settings dead keys: ${verdict.consumed}/${verdict.defined} consumed, ${verdict.dead.length} dead allowlisted (${groups || 'none'})`
        : `settings dead keys: ${verdict.violations.length} violation(s), ${verdict.dead.length} dead (${groups || 'none'})`,
    );
  }
  process.exit(verdict.ok ? 0 : 1);
}
