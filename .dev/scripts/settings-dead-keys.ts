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
  /** Repo-relative path, e.g. packages/lib/src/settings.ts */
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
