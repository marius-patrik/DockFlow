import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const read = (rel: string) => readFileSync(path.join(process.cwd(), rel), 'utf8');

/** Viewport-cap utility classes a primitive carries, exact set. */
function viewportCaps(file: string): string[] {
  const classes = read(file).match(/[\w\-()[\]:,%./=]+/g) ?? [];
  return [
    ...new Set(
      classes.filter(
        (token) =>
          token.includes('available-height') ||
          token.includes('available-width') ||
          token.includes('100dvh') ||
          token.includes('100%-2rem') ||
          token === 'overflow-y-auto',
      ),
    ),
  ].sort();
}

/**
 * UX checklist §11: narrow windows — dialogs fit with margin, menus
 * flip/shift on-screen, tooltips reposition. Dialog/AlertDialog already
 * cap to the viewport; this gate pins the same contract on the other
 * transient surfaces so tall/wide content scrolls inside the surface
 * instead of spilling past the window edge, and min-width floors never
 * beat the available-width cap.
 */
describe('transient surfaces fit the viewport (UX §11)', () => {
  test('sheet caps height, scrolls, and side sheets keep a margin', () => {
    expect(viewportCaps('packages/client/src/components/ui/sheet.tsx')).toEqual([
      'data-[side=left]:max-w-[calc(100%-2rem)]',
      'data-[side=right]:max-w-[calc(100%-2rem)]',
      'max-h-[100dvh]',
      'overflow-y-auto',
    ]);
  });

  test('popover and preview card cap to available space and scroll', () => {
    for (const file of [
      'packages/client/src/components/ui/popover.tsx',
      'packages/client/src/components/ui/preview-card.tsx',
    ]) {
      expect(viewportCaps(file), file).toEqual([
        'max-h-(--available-height)',
        'max-w-(--available-width)',
        'overflow-y-auto',
      ]);
    }
  });

  test('tooltip never wider than the available space', () => {
    expect(viewportCaps('packages/client/src/components/ui/tooltip.tsx')).toEqual([
      'max-w-[min(var(--tooltip-max-width),var(--available-width))]',
    ]);
  });

  test('menu/select min-width floors yield to available width', () => {
    expect(viewportCaps('packages/client/src/components/ui/dropdown-menu.tsx')).toEqual([
      'max-h-(--available-height)',
      'max-w-(--available-width)',
      'min-w-[min(10rem,var(--available-width))]',
      'overflow-y-auto',
    ]);
    expect(viewportCaps('packages/client/src/components/ui/select.tsx')).toEqual([
      'max-h-(--available-height)',
      'max-w-(--available-width)',
      'min-w-[min(9rem,var(--available-width))]',
      'overflow-y-auto',
    ]);
    expect(viewportCaps('packages/client/src/components/ui/menubar.tsx')).toEqual([
      'min-w-[min(11rem,var(--available-width))]',
    ]);
  });
});
