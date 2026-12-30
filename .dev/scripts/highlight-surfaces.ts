/**
 * Selected-surface highlight scanner + gate (PLAN row 39, issue #206).
 *
 * Active/selected indication paints through the one highlight system
 * (ADR-0010): the surface carries `data-highlight-active` (plus
 * aria-current/aria-pressed where the semantics fit) and index.css
 * paints it in the user's highlight style. A conditional bare
 * `bg-accent` class on a selected/active condition double-paints a
 * fill over every style (line/dot/glow still show a fill), so it is
 * the finding this scanner measures.
 *
 * Not findings: hover/focus tints (`hover:bg-accent`), alpha state
 * tints (`bg-accent/50` unread), and unconditional badge/chip fills —
 * none of those is selected indication.
 *
 * Gate: GATED_SCOPES lists the scopes already migrated to zero;
 * verify runs `--gate`, which fails on any finding inside a gated
 * scope. A bare run measures the remainder across components. Each
 * migration tranche adds its scope here in the same change — the
 * gated set only grows, and there is no baseline count to pin.
 *
 * Usage: bun .dev/scripts/highlight-surfaces.ts [--gate] [--json] [path...]
 */
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '../..');

export interface HighlightFinding {
  file: string;
  line: number;
  snippet: string;
}

/** Scopes migrated to the highlight token; the gate enforces these. */
export const GATED_SCOPES: string[] = [
  'packages/client/src/components/FileTreeViews.tsx',
  'packages/client/src/components/SourceControl.tsx',
  'packages/client/src/components/WorkspaceSearch.tsx',
  'packages/client/src/components/github/',
  'packages/client/src/components/illustrator/',
  'packages/client/src/components/kicad/BoardSidebarLists.tsx',
  'packages/client/src/components/settings/SettingsNav.tsx',
  'packages/client/src/components/sheet/',
  'packages/client/src/components/slide/',
];

const EXCLUDED = ['components/hairline/', 'components/react-bits/', 'node_modules/'];

// A conditional class string: `cond && '… bg-accent …'`,
// `cond ? '… bg-accent …'`, or the ternary branch on its own line
// (`? '… bg-accent …'`). Bare bg-accent only: alpha tints
// (bg-accent/50) and bg-accent-foreground are different paints, and
// variant-prefixed tints (hover:bg-accent) are stripped first.
const CONDITIONAL_BG_ACCENT =
  /(?:&&|\?)\s*['"`][^'"`\n]*(?<![\w:/-])bg-accent(?![\w/-])[^'"`\n]*['"`]/;

export function isGated(file: string): boolean {
  return GATED_SCOPES.some((scope) => file === scope || file.startsWith(scope));
}

export function scanSource(file: string, text: string): HighlightFinding[] {
  const findings: HighlightFinding[] = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = (lines[i] ?? '').replace(/(?:hover|focus|focus-visible|active):bg-accent/g, '');
    if (CONDITIONAL_BG_ACCENT.test(line)) {
      findings.push({ file, line: i + 1, snippet: (lines[i] ?? '').trim().slice(0, 120) });
    }
  }
  return findings;
}

export function scanTree(paths?: string[]): HighlightFinding[] {
  const files = (
    paths && paths.length > 0
      ? paths.flatMap((p) =>
          p.endsWith('.tsx') || p.endsWith('.ts')
            ? [p]
            : globSync(`${p.replace(/\/$/, '')}/**/*.tsx`, { cwd: root }),
        )
      : globSync('packages/client/src/components/**/*.tsx', { cwd: root })
  ).filter((f) => !EXCLUDED.some((x) => f.includes(x)));
  return files.flatMap((f) => scanSource(f, readFileSync(path.join(root, f), 'utf8')));
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const gate = args.includes('--gate');
  const json = args.includes('--json');
  const paths = args.filter((a) => !a.startsWith('--'));
  // The gate scans only the migrated scopes (fast, zero required); a
  // bare run measures the whole remainder across components.
  const findings = scanTree(paths.length > 0 ? paths : gate ? GATED_SCOPES : undefined);
  const gated = findings.filter((f) => isGated(f.file));
  if (json) {
    console.log(JSON.stringify({ total: findings.length, gated, findings }, null, 2));
  } else {
    console.log(`total: ${findings.length} (gated scopes: ${GATED_SCOPES.length})`);
    for (const f of gate ? gated : findings) {
      console.log(`${f.file}:${f.line} ${f.snippet}`);
    }
  }
  if (gate && gated.length > 0) {
    console.log(`FAIL highlight-surfaces gate: ${gated.length} finding(s) in gated scopes`);
    process.exit(1);
  }
  if (gate) console.log('ok highlight-surfaces gate: gated scopes clean');
}
