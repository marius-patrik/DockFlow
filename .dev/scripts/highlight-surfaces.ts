import path from 'node:path';
import { isGated } from './highlight-surfaces-is-gated';
import { scanTree } from './highlight-surfaces-scan-tree';

export const root = path.resolve(import.meta.dir, '../..');

export interface HighlightFinding {
  file: string;
  line: number;
  snippet: string;
}

/** Every surface tree the one highlight token governs. */
export const GATED_SCOPES: string[] = [
  'packages/client/src/',
  'packages/lib/src/',
  'plugins/',
  'apps/',
];

/**
 * Exact conditional selected-paint debt: file -> finding count.
 * Measured 26 findings / 20 files on 2026-12-30 (row 2); the
 * highlight-debt migration moved every one to
 * `data-highlight-active`, so the map is empty and the gate now
 * fails on any new conditional selected paint. A future entry is
 * only for debt that cannot migrate in the same change, and
 * migrating a surface removes its entry in that change.
 */
export const KNOWN_FINDINGS: Record<string, number> = {};

export const EXCLUDED = ['components/hairline/', 'components/react-bits/', 'node_modules/'];

// variant-prefixed tints (hover:bg-accent) are stripped first.
export const CONDITIONAL_BG_ACCENT =
  /(?:&&|\?)\s*['"`][^'"`\n]*(?<![\w:/-])bg-accent(?![\w/-])[^'"`\n]*['"`]/;

if (import.meta.main) {
  const args = process.argv.slice(2);
  const gate = args.includes('--gate');
  const json = args.includes('--json');
  const paths = args.filter((a) => !a.startsWith('--'));
  const findings = scanTree(paths.length > 0 ? paths : undefined);
  const measured = findingsByFile(findings);
  if (json) {
    console.log(JSON.stringify({ total: findings.length, measured, findings }, null, 2));
  } else {
    console.log(
      `total: ${findings.length} (known debt files: ${Object.keys(KNOWN_FINDINGS).length})`,
    );
    for (const f of findings) console.log(`${f.file}:${f.line} ${f.snippet}`);
  }
  if (gate) {
    const drift = [
      ...Object.entries(measured)
        .filter(([file, count]) => KNOWN_FINDINGS[file] !== count)
        .map(
          ([file, count]) =>
            `new/changed: ${file} measured ${count}, known ${KNOWN_FINDINGS[file] ?? 0}`,
        ),
      ...Object.keys(KNOWN_FINDINGS)
        .filter((file) => !(file in measured))
        .map((file) => `stale known entry (migrated?): ${file}`),
    ];
    if (drift.length > 0) {
      console.log(`FAIL highlight-surfaces gate:\n${drift.join('\n')}`);
      process.exit(1);
    }
    console.log('ok highlight-surfaces gate: measured set equals known debt exactly');
  }
}
