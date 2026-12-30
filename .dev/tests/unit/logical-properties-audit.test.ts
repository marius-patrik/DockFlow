import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * RTL logical-properties ratchet (PLAN 54, language-pack plan §8.4):
 * chrome surfaces convert from physical Tailwind utilities
 * (ml-/mr-/pl-/pr-/left-/right-/text-left/border-r) to logical ones
 * (ms-/me-/ps-/pe-/start-/end-/text-start/border-e) as they are
 * touched, so `dir="rtl"` mirrors them. Canvas/editor surfaces stay
 * physical by design and are out of scope. A surface joins the scope
 * list in the same change that converts it, and stays at zero.
 * Intentionally physical and therefore unlisted: `left-1/2`
 * centring paired with `-translate-x-1/2` (dialog, alert-dialog,
 * resizable) and utilities keyed to an explicit physical
 * `side=left|right` API (sheet, sidebar, tooltip arrow), which must
 * not mirror when the document direction flips.
 */
const CONVERTED_SURFACES = [
  'packages/client/src/components/LanguageMenu.tsx',
  'packages/client/src/components/diagram/Palette.tsx',
  'packages/client/src/components/ui/alert.tsx',
  'packages/client/src/components/ui/badge.tsx',
  'packages/client/src/components/ui/button.tsx',
  'packages/client/src/components/ui/command.tsx',
  'packages/client/src/components/ui/dropdown-menu.tsx',
  'packages/client/src/components/ui/field.tsx',
  'packages/client/src/components/ui/input-group.tsx',
  'packages/client/src/components/ui/menubar.tsx',
  'packages/client/src/components/ui/popover.tsx',
  'packages/client/src/components/ui/preview-card.tsx',
  'packages/client/src/components/ui/progress.tsx',
  'packages/client/src/components/ui/scroll-area.tsx',
  'packages/client/src/components/ui/select.tsx',
  'packages/client/src/components/ui/switch.tsx',
  'packages/client/src/components/ui/table.tsx',
  'packages/client/src/components/ui/tabs.tsx',
  'packages/client/src/components/ui/toast.tsx',
];

const PHYSICAL =
  /^-?(?:ml|mr|pl|pr|left|right)-.+|^-?text-(?:left|right)$|^-?border-(?:l|r)(?:-.+)?$|^-?rounded-(?:l|r)(?:-.+)?$/;

/**
 * Vendor clusters (hairline, react-bits) convert spacing, text
 * alignment, border and radius utilities cluster-wide; `left-`/
 * `right-` positioning stays physical this tranche because glide
 * indicators, chart markers and decorative effects drive it from
 * JS geometry (`style={{ left }}`), where `start-` would fight the
 * inline offset under rtl. The allowance is the exact remaining
 * count per file, each keyed to a physical mechanism: a physical
 * edge/side API (float tuck tab, sidebar drawer, BranchedMenu
 * indent highlight), a fill/gradient/connector anchored to a
 * physical edge (agent-history fade, deck-hero rail, stage-bars,
 * retrieval-results, task-log/web-research tree connectors), or a
 * centring margin paired with physical `left-1/2`/`left-0`
 * (Dock dot, ElasticSlider ticks/thumb).
 */
const CLUSTER_DIRS = [
  'packages/client/src/components/hairline',
  'packages/client/src/components/react-bits',
];
const PHYSICAL_SPACING =
  /^-?(?:ml|mr|pl|pr)-.+|^-?text-(?:left|right)$|^-?border-(?:l|r)(?:-.+)?$|^-?rounded-(?:l|r)(?:-.+)?$/;
const CLUSTER_ALLOWANCE: Record<string, number> = {
  'packages/client/src/components/hairline/agent-history.tsx': 3,
  'packages/client/src/components/hairline/deck-hero.tsx': 1,
  'packages/client/src/components/hairline/float.tsx': 6,
  'packages/client/src/components/hairline/retrieval-results.tsx': 1,
  'packages/client/src/components/hairline/sidebar.tsx': 1,
  'packages/client/src/components/hairline/stage-bars.tsx': 1,
  'packages/client/src/components/hairline/task-log.tsx': 1,
  'packages/client/src/components/hairline/web-research.tsx': 1,
  'packages/client/src/components/react-bits/BranchedMenu.tsx': 2,
  'packages/client/src/components/react-bits/Dock.tsx': 2,
  'packages/client/src/components/react-bits/ElasticSlider.tsx': 3,
};

function countPhysicalUtilities(source: string, pattern: RegExp = PHYSICAL): number {
  let count = 0;
  for (const token of source.split(/[\s"'`]+/)) {
    const utility = token.split(':').pop() ?? '';
    if (pattern.test(utility)) count += 1;
  }
  return count;
}

describe('logical properties audit (PLAN 54)', () => {
  test('the classifier counts physical utilities and passes logical ones', () => {
    expect(countPhysicalUtilities('ml-2 mr-auto pl-4 text-left border-r left-3 hover:pr-1')).toBe(
      7,
    );
    expect(countPhysicalUtilities('ms-2 me-auto ps-4 text-start border-e start-3 hover:pe-1')).toBe(
      0,
    );
  });

  test('converted chrome surfaces carry zero physical utilities', () => {
    const root = path.join(import.meta.dir, '..', '..', '..');
    for (const surface of CONVERTED_SURFACES) {
      const source = readFileSync(path.join(root, surface), 'utf8');
      expect(countPhysicalUtilities(source)).toBe(0);
    }
  });

  test('hairline/react-bits clusters hold the exact physical-spacing allowance', () => {
    expect(countPhysicalUtilities('ml-2 text-right left-1/2', PHYSICAL_SPACING)).toBe(2);
    expect(countPhysicalUtilities('ms-2 text-end left-1/2', PHYSICAL_SPACING)).toBe(0);
    const root = path.join(import.meta.dir, '..', '..', '..');
    const actual: Record<string, number> = {};
    for (const dir of CLUSTER_DIRS) {
      for (const file of readdirSync(path.join(root, dir)).sort()) {
        if (!file.endsWith('.tsx')) continue;
        const surface = `${dir}/${file}`;
        const count = countPhysicalUtilities(
          readFileSync(path.join(root, surface), 'utf8'),
          PHYSICAL_SPACING,
        );
        if (count > 0) actual[surface] = count;
      }
    }
    expect(actual).toEqual(CLUSTER_ALLOWANCE);
  });

  test('ui primitives mirror under rtl: switch thumb, toast corner, inline slide-in', () => {
    const root = path.join(import.meta.dir, '..', '..', '..');
    const read = (surface: string) => readFileSync(path.join(root, surface), 'utf8');
    expect(read('packages/client/src/components/ui/switch.tsx')).toContain(
      'rtl:group-data-[size=default]/switch:data-checked:-translate-x-[calc(100%-2px)]',
    );
    expect(read('packages/client/src/components/ui/toast.tsx')).toContain(
      'sm:end-(--toast-offset) sm:start-auto',
    );
    expect(read('packages/client/src/components/ui/dropdown-menu.tsx')).toContain(
      'rtl:data-[side=inline-end]:slide-in-from-right-2',
    );
    expect(read('packages/client/src/components/ui/tooltip.tsx')).toContain(
      'data-[side=inline-end]:-start-1',
    );
  });
});
