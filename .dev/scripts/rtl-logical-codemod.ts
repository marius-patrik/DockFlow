/**
 * RTL logical-properties codemod (language-pack plan §8.4): converts
 * convertible physical Tailwind utilities to logical ones so chrome
 * mirrors under `dir="rtl"` — spacing `ml/mr/pl/pr-` -> `ms/me/ps/pe-`,
 * `text-left/right` -> `text-start/end`, `border-l/r` ->
 * `border-s/e`, `rounded-l/r` -> `rounded-s/e`, and (only in the
 * named chrome files whose anchors are plain corner/search-icon
 * placement) `left/right-` -> `start/end-`.
 *
 * Intentionally physical, never converted here: vendor clusters
 * (hairline/react-bits, exact allowances in the audit test keyed to
 * JS geometry / physical-axis surfaces), author-specified markdown
 * table alignment, physical document justification/header-footer
 * zones, the Blender `side="right"` PanelSidebar inner edge, and the
 * sheet primitive's physical `side=left|right` API edges.
 * Prose and DOM ids (`right-click`, `pr-base`, `left-to-right`)
 * never match: spacing values must start with a digit, `[`, `auto`
 * or `px`, and text/border/rounded forms are exact utilities.
 *
 * Usage: bun .dev/scripts/rtl-logical-codemod.ts [--check]
 * `--check` reports convertible tokens and exits 1 when any remain
 * outside the exemptions (the zero gate for convertible classes).
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const EXEMPT_DIRS = [
  'packages/client/src/components/hairline',
  'packages/client/src/components/react-bits',
];
const EXEMPT_FILES = new Set([
  'packages/client/src/components/agent/markdown.tsx',
  'packages/client/src/components/document/DocumentSymbolsBar.tsx',
  'packages/client/src/components/document/WysiwygEditorPage.tsx',
  'packages/client/src/panels/BlenderPanel.tsx',
  'packages/client/src/components/ui/sheet.tsx',
]);
/** Chrome files whose left/right anchors are plain placement. */
const POSITIONING_FILES = new Set([
  'packages/client/src/components/database/rows-tab.tsx',
  'plugins/terminal/components/TerminalPanel.tsx',
  'packages/client/src/panels/terminal-panel/CommandBlocksDrawer.tsx',
]);

const SPACING = /(?<![\w-])(-?)(ml|mr|pl|pr)-(?=[\d[]|auto\b|px\b)/g;
const TEXT = /(?<![\w-])text-(left|right)(?![\w-])/g;
const BORDER = /(?<![\w-])border-(l|r)(?=$|[\s"'`]|-(?:\d|\[))/g;
const ROUNDED = /(?<![\w-])rounded-(l|r)(?=$|[\s"'`]|-(?:\d|\[|none|sm|md|lg|xl|full))/g;
const POSITIONING = /(?<![\w-])(-?)(left|right)-(?=[\d[]|auto\b|px\b|full\b)/g;

const SPACING_LOGICAL: Record<string, string> = { ml: 'ms', mr: 'me', pl: 'ps', pr: 'pe' };

export function convertPhysicalUtilities(source: string, positioning: boolean): string {
  let out = source
    .replace(SPACING, (_m, sign: string, kind: string) => `${sign}${SPACING_LOGICAL[kind]}-`)
    .replace(TEXT, (_m, side: string) => `text-${side === 'left' ? 'start' : 'end'}`)
    .replace(BORDER, (_m, side: string) => `border-${side === 'l' ? 's' : 'e'}`)
    .replace(ROUNDED, (_m, side: string) => `rounded-${side === 'l' ? 's' : 'e'}`);
  if (positioning) {
    out = out.replace(
      POSITIONING,
      (_m, sign: string, side: string) => `${sign}${side === 'left' ? 'start' : 'end'}-`,
    );
  }
  return out;
}

export function isExempt(surface: string): boolean {
  return EXEMPT_FILES.has(surface) || EXEMPT_DIRS.some((dir) => surface.startsWith(`${dir}/`));
}

function tsxSurfaces(root: string, base: string): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(path.join(root, dir), { withFileTypes: true })) {
      if (entry.name === 'node_modules') continue;
      const surface = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(surface);
      else if (entry.name.endsWith('.tsx')) out.push(surface);
    }
  };
  walk(base);
  return out.sort();
}

function main(): void {
  const check = process.argv.includes('--check');
  const root = path.join(import.meta.dir, '..', '..');
  let converted = 0;
  const remaining: string[] = [];
  for (const base of ['packages', 'plugins']) {
    for (const surface of tsxSurfaces(root, base)) {
      if (isExempt(surface)) continue;
      const full = path.join(root, surface);
      const source = readFileSync(full, 'utf8');
      const next = convertPhysicalUtilities(source, POSITIONING_FILES.has(surface));
      if (next !== source) {
        const count = source
          .split(/[\s"'`]+/)
          .filter(
            (token) => convertPhysicalUtilities(token, POSITIONING_FILES.has(surface)) !== token,
          ).length;
        converted += count;
        remaining.push(`${surface}: ${count}`);
        if (!check) writeFileSync(full, next);
      }
    }
  }
  if (check && remaining.length > 0) {
    console.error(
      `rtl-logical-codemod: ${converted} convertible tokens remain:\n${remaining.join('\n')}`,
    );
    process.exit(1);
  }
  console.log(
    check
      ? 'rtl-logical-codemod: zero convertible physical utilities outside exemptions'
      : `rtl-logical-codemod: converted ${converted} tokens in ${remaining.length} files`,
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
