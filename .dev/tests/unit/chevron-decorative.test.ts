import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolveChevronAction } from '../../../packages/client/src/lib/shell-sidebar/resolve-chevron-action';
import { tsStructure } from '../../scripts/ts-structure';

const renderer = tsStructure(
  readFileSync('packages/client/src/components/shell-elements/part-02.tsx', 'utf8'),
);

describe('placeable chevrons are decorative by default', () => {
  test('unknown/missing actions resolve to decorative, never a toggle', () => {
    for (const junk of [undefined, null, '', 'toggle', 'sidebar', 0, true, {}]) {
      expect(resolveChevronAction(junk)).toBe('none');
    }
  });
  test('decorative chevron is not a button', () => {
    expect(renderer.comparisons).toContain("action === 'none'");
    expect(renderer.jsxUsages.some((usage) => usage.includes('aria-hidden="true"'))).toBe(true);
    expect(renderer.templates.some((template) => template.includes('pointer-events-none'))).toBe(
      true,
    );
  });
  test('inspector defaults to decorative, action still adjustable', () => {
    const panel = tsStructure(readFileSync('plugins/layout/components/ShellEditPanel.tsx', 'utf8'));
    expect(panel.memberChains).toContain('instance.props?.action');
    expect(panel.stringLiterals).toContain('none');
    expect(panel.jsxUsages).toContain('SelectItem value="none"');
    expect(panel.jsxUsages).toContain('SelectItem value="toggle-sidebar"');
  });

  test('explicit toggle actions pass through exactly', () => {
    expect(resolveChevronAction('none')).toBe('none');
    expect(resolveChevronAction('toggle-sidebar')).toBe('toggle-sidebar');
    expect(resolveChevronAction('toggle-secondary-sidebar')).toBe('toggle-secondary-sidebar');
    expect(resolveChevronAction('toggle-secondary-panel')).toBe('toggle-secondary-panel');
  });
});
