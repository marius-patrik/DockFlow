import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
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

function countPhysicalUtilities(source: string): number {
  let count = 0;
  for (const token of source.split(/[\s"'`]+/)) {
    const utility = token.split(':').pop() ?? '';
    if (PHYSICAL.test(utility)) count += 1;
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
