/**
 * Selected-surface highlight scanner + gate (PLAN rows 2/39, #577/#206).
 *
 * Active/selected indication paints through the one highlight system
 * (ADR-0010): the surface carries `data-highlight-active` (plus
 * aria-current/aria-pressed where the semantics fit) and index.css
 * paints it in the user's highlight style. A conditional bare
 * `bg-accent` or `bg-muted` class on a selected/active condition
 * double-paints a fill over every style (line/dot/glow still show a
 * fill), so those are the findings this scanner measures — on every
 * surface tree (client, lib components, plugins, apps), not only
 * client components: the row-2 audit found conditional selected
 * paint in panels/ and plugins/ that a components-only scan missed,
 * and `bg-muted` selected rows the bg-accent-only scan missed.
 *
 * Not findings: hover/focus tints (`hover:bg-accent`), alpha state
 * tints (`bg-accent/50` unread), unconditional badge/chip fills, and
 * `bg-primary` conditional fills (progress bars, checkbox ticks —
 * primary-action paint, not selected-surface indication).
 *
 * Gate: KNOWN_FINDINGS is the exact measured debt (file -> count) at
 * audit time. `--gate` fails when the measured set differs in either
 * direction: a new conditional selected paint fails, and a migrated
 * file left in the map fails as stale, so the map only ever shrinks
 * in the same change that migrates a surface. There is no budget
 * count to hide a swap behind.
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

/** Every surface tree the one highlight token governs. */
export const GATED_SCOPES: string[] = [
  'packages/client/src/',
  'packages/lib/src/',
  'plugins/',
  'apps/',
];

/**
 * Exact conditional selected-paint debt measured 2026-12-30 (row 2):
 * file -> finding count. Migrating a surface to
 * `data-highlight-active` removes its entry in the same change.
 */
export const KNOWN_FINDINGS: Record<string, number> = {
  'packages/client/src/components/cad/AccessibilitySection.tsx': 1,
  'packages/client/src/components/cad/DocumentsSection.tsx': 1,
  'packages/client/src/components/cad/VersionsSection.tsx': 1,
  'packages/client/src/components/document/DocumentDesignBar.tsx': 1,
  'packages/client/src/components/document/DocumentMailingsBar.tsx': 1,
  'packages/client/src/components/music/music-enrichment-view.tsx': 1,
  'packages/client/src/components/music/music-now-playing.tsx': 1,
  'packages/client/src/components/music/music-pages-view.tsx': 3,
  'packages/client/src/components/music/music-playback-controls.tsx': 1,
  'packages/client/src/components/music/music-podcast-view.tsx': 2,
  'packages/client/src/components/music/music-queue-playlist-views.tsx': 1,
  'packages/client/src/components/music/music-remote-sources-view.tsx': 1,
  'packages/client/src/components/music/music-residency-view.tsx': 1,
  'packages/client/src/panels/BlenderPanel.tsx': 1,
  'packages/client/src/panels/CadPanel.tsx': 2,
  'packages/client/src/panels/ImagePanelLayersSection.tsx': 1,
  'packages/client/src/panels/MusicPanel/music-panel-sidebar.tsx': 3,
  'packages/client/src/panels/SlidePanel.tsx': 1,
  'packages/client/src/panels/terminal-panel/CommandHistoryOverlay.tsx': 1,
  'plugins/sheet/components/SheetPanel.tsx': 1,
};

const EXCLUDED = ['components/hairline/', 'components/react-bits/', 'node_modules/'];

// A conditional class string: `cond && '… bg-accent …'`,
// `cond ? '… bg-muted …'`, or the ternary branch on its own line
// (`? '… bg-accent …'`). Bare paints only: alpha tints
// (bg-accent/50) and bg-accent-foreground are different paints, and
// variant-prefixed tints (hover:bg-accent) are stripped first.
const CONDITIONAL_SELECTED_PAINT =
  /(?:&&|\?)\s*['"`][^'"`\n]*(?<![\w:/-])bg-(?:accent|muted)(?![\w/-])[^'"`\n]*['"`]/;

export function isGated(file: string): boolean {
  return GATED_SCOPES.some((scope) => file === scope || file.startsWith(scope));
}

export function scanSource(file: string, text: string): HighlightFinding[] {
  const findings: HighlightFinding[] = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = (lines[i] ?? '').replace(
      /(?:hover|focus|focus-visible|active):bg-(?:accent|muted)/g,
      '',
    );
    if (CONDITIONAL_SELECTED_PAINT.test(line)) {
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
      : globSync('{packages/client/src,packages/lib/src,plugins,apps}/**/*.tsx', { cwd: root })
  ).filter((f) => !EXCLUDED.some((x) => f.includes(x)));
  return files.flatMap((f) => scanSource(f, readFileSync(path.join(root, f), 'utf8')));
}

/** Findings grouped as the exact file -> count map the gate pins. */
export function findingsByFile(findings: HighlightFinding[]): Record<string, number> {
  const byFile: Record<string, number> = {};
  for (const finding of findings) byFile[finding.file] = (byFile[finding.file] ?? 0) + 1;
  return Object.fromEntries(Object.entries(byFile).sort(([a], [b]) => a.localeCompare(b)));
}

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
