import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const read = (rel: string) => readFileSync(path.join(process.cwd(), rel), 'utf8');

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
    const sheet = read('packages/client/src/components/ui/sheet.tsx');
    expect(sheet).toContain('max-h-[100dvh]');
    expect(sheet).toContain('overflow-y-auto');
    expect(sheet).toContain('data-[side=left]:max-w-[calc(100%-2rem)]');
    expect(sheet).toContain('data-[side=right]:max-w-[calc(100%-2rem)]');
  });

  test('popover and preview card cap to available space and scroll', () => {
    for (const file of [
      'packages/client/src/components/ui/popover.tsx',
      'packages/client/src/components/ui/preview-card.tsx',
    ]) {
      const source = read(file);
      expect(source).toContain('max-h-(--available-height)');
      expect(source).toContain('max-w-(--available-width)');
      expect(source).toContain('overflow-y-auto');
    }
  });

  test('tooltip never wider than the available space', () => {
    expect(read('packages/client/src/components/ui/tooltip.tsx')).toContain(
      'max-w-[min(var(--tooltip-max-width),var(--available-width))]',
    );
  });

  test('menu/select min-width floors yield to available width', () => {
    expect(read('packages/client/src/components/ui/dropdown-menu.tsx')).toContain(
      'min-w-[min(10rem,var(--available-width))]',
    );
    expect(read('packages/client/src/components/ui/select.tsx')).toContain(
      'min-w-[min(9rem,var(--available-width))]',
    );
    expect(read('packages/client/src/components/ui/menubar.tsx')).toContain(
      'min-w-[min(11rem,var(--available-width))]',
    );
  });
});
