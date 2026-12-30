import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolveChevronAction } from '../../../packages/client/src/lib/shell-sidebar/resolve-chevron-action';

const renderer = readFileSync('packages/client/src/components/shell-elements/part-02.tsx', 'utf8');

describe('placeable chevrons are decorative by default', () => {
  test('unknown/missing actions resolve to decorative, never a toggle', () => {
    for (const junk of [undefined, null, '', 'toggle', 'sidebar', 0, true, {}]) {
      expect(resolveChevronAction(junk)).toBe('none');
    }
  });
  test('decorative chevron is not a button', () => {
    expect(renderer).toContain("if (action === 'none')");
    expect(renderer).toContain('aria-hidden="true"');
    expect(renderer).toContain('pointer-events-none');
  });
  test('inspector defaults to decorative, action still adjustable', () => {
    const panel = readFileSync('plugins/layout/components/ShellEditPanel.tsx', 'utf8');
    expect(panel).toContain("instance.props?.action ?? 'none'");
    expect(panel).toContain('<SelectItem value="none">Decorative</SelectItem>');
    expect(panel).toContain('<SelectItem value="toggle-sidebar">Toggle sidebar</SelectItem>');
  });

  test('explicit toggle actions pass through exactly', () => {
    expect(resolveChevronAction('none')).toBe('none');
    expect(resolveChevronAction('toggle-sidebar')).toBe('toggle-sidebar');
    expect(resolveChevronAction('toggle-secondary-sidebar')).toBe('toggle-secondary-sidebar');
    expect(resolveChevronAction('toggle-secondary-panel')).toBe('toggle-secondary-panel');
  });
});
