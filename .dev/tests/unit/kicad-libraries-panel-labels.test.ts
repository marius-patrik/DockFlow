import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { THEME_VARIABLES } from '../../../packages/lib/src/theme-registry';

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

describe('KiCad Libraries panel labels (#1844)', () => {
  const panel = read('plugins/pcb/components/kicad/LibrariesPanel.tsx');

  test('cards and rows size to their two lines, never fixed button chrome', () => {
    expect(panel).not.toContain('h-7');
    expect(panel).not.toContain('whitespace-nowrap');
    expect(panel).toContain('min-w-0 flex-1 shrink whitespace-normal');
  });

  test('clipped labels truncate with a full-text tooltip', () => {
    // Catalogue libId + description, library nickname + URI, PCM name + description.
    expect(panel.match(/<TruncatedText/g)?.length).toBeGreaterThanOrEqual(6);
    expect(panel).toContain('text={item.libId}');
    expect(panel).toContain('text={entry.nickname}');
    expect(panel).toContain('text={entry.uri}');
    expect(panel).not.toContain('title=');
    expect(panel).toContain("from '@dockflow/lib/components/TruncatedText'");
  });

  test('card and label-column widths are adjustable theme tokens', () => {
    const names = THEME_VARIABLES.map((variable) => variable.name);
    expect(names).toContain('--card-grid-min-width');
    expect(names).toContain('--list-label-column-width');
    expect(panel).toContain('minmax(min(100%,var(--card-grid-min-width)),1fr)');
    expect(panel).toContain('basis-(--list-label-column-width)');
    expect(panel).not.toContain('240px');
    expect(panel).not.toContain('w-44');
    const generated = read('packages/client/src/theme-defaults.generated.css');
    expect(generated).toContain('--card-grid-min-width: 15rem;');
    expect(generated).toContain('--list-label-column-width: 11rem;');
  });
});
