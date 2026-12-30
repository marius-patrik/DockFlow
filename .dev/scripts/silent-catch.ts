import path from 'node:path';
import { isGated } from './silent-catch-is-gated';
import { scanTree } from './silent-catch-scan-tree';
import { summarize } from './summarize';

export const root = path.resolve(import.meta.dir, '../..');

export type SilentCatchKind =
  'empty-catch' | 'catch-fallback' | 'promise-catch-empty' | 'void-fire-and-forget';

export interface SilentCatchFinding {
  file: string;
  line: number;
  kind: SilentCatchKind;
  snippet: string;
}

/**
 * Scopes triaged to zero findings; the gate enforces exactly these
 * (PLAN row 5). Every shipped source tree is gated — packages,
 * plugins and the native app shell. `.dev/` tooling is not shipped
 * and stays measured-but-ungated (bare run with explicit paths).
 */
export const GATED_SCOPES: string[] = [
  'packages/client/src/',
  'packages/lib/src/',
  'packages/server/src/',
  'plugins/',
  'apps/',
];

/**
 * The only exclusions inside gated scopes: vendored component trees
 * (upstream code, not edited here), checked-in db migrations, and
 * node_modules. Pinned by the audit gate test so the exclusion set
 * cannot silently grow.
 */
export const EXCLUDED_SCOPES: string[] = [
  'components/hairline/',
  'components/react-bits/',
  'src/db/migrations/',
  'node_modules/',
];

export interface Token {
  value: string;
  line: number; // 1-based
  start: number;
  end: number;
  kind: 'id' | 'string' | 'number' | 'punct';
}

export interface CommentRange {
  start: number;
  end: number;
  startLine: number;
  endLine: number;
}

export const MULTI_PUNCT = [
  '...',
  '===',
  '!==',
  '=>',
  '==',
  '!=',
  '<=',
  '>=',
  '&&',
  '||',
  '??',
  '?.',
  '++',
  '--',
  '+=',
  '-=',
  '*=',
  '/=',
  '%=',
  '**',
  '<<',
  '>>',
];

export const SURFACING_NAME = /^(report|log|capture|warn|error|notify|toast)/i;

if (import.meta.main) {
  const args = process.argv.slice(2);
  const gate = args.includes('--gate');
  const json = args.includes('--json');
  const paths = args.filter((a) => !a.startsWith('--'));
  // The gate scans only the triaged scopes (fast, zero required); a
  // bare run measures the whole remainder across packages/.
  const findings = scanTree(paths.length > 0 ? paths : gate ? GATED_SCOPES : undefined);
  const gated = findings.filter((f) => isGated(f.file));
  if (json) {
    console.log(JSON.stringify({ counts: summarize(findings), gated, findings }, null, 2));
  } else {
    const counts = summarize(findings);
    for (const [kind, n] of Object.entries(counts)) {
      console.log(`${kind}: ${n}`);
    }
    console.log(`total: ${findings.length} (gated scopes: ${GATED_SCOPES.length})`);
    for (const f of gate ? gated : findings) {
      console.log(`${f.file}:${f.line} ${f.kind} ${f.snippet}`);
    }
  }
  if (gate && gated.length > 0) {
    console.log(`FAIL silent-catch gate: ${gated.length} finding(s) in gated scopes`);
    process.exit(1);
  }
  if (gate) console.log('ok silent-catch gate: gated scopes clean');
}
