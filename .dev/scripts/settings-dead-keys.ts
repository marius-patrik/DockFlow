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
import path from 'node:path';
import { collectSourceFiles } from './collect-source-files';
import { evaluateDeadKeys } from './evaluate-dead-keys';
import { findConsumedKeys } from './find-consumed-keys';
import { loadAllowlist } from './load-allowlist';
import { loadDefinedKeys } from './load-defined-keys';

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
  'packages/client/src/lib/settings-search/setting-synonyms.ts',
  'packages/client/src/lib/help/whats-new.ts',
  'packages/client/src/lib/editor-options/editor-setting-keys.ts',
  'packages/client/src/lib/workbench-options/workspace-setting-keys.ts',
  'packages/lib/src/theme-stack.ts',
  'packages/lib/src/setting-key-aliases.ts',
  'packages/lib/src/migrate-setting-keys.ts',
]);

export const NON_CONSUMPTION_PREFIXES: readonly string[] = [
  'packages/client/src/i18n/',
  'packages/client/src/lib/settings-search/',
];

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
