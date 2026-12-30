import { describe, expect, test } from 'bun:test';
import { resolveChevronAction } from '../../../packages/client/src/lib/shell-sidebar/resolve-chevron-action';

describe('placeable chevrons are decorative by default', () => {
  test('unknown/missing actions resolve to decorative, never a toggle', () => {
    for (const junk of [undefined, null, '', 'toggle', 'sidebar', 0, true, {}]) {
      expect(resolveChevronAction(junk)).toBe('none');
    }
  });

  test('explicit toggle actions pass through exactly', () => {
    expect(resolveChevronAction('none')).toBe('none');
    expect(resolveChevronAction('toggle-sidebar')).toBe('toggle-sidebar');
    expect(resolveChevronAction('toggle-secondary-sidebar')).toBe('toggle-secondary-sidebar');
    expect(resolveChevronAction('toggle-secondary-panel')).toBe('toggle-secondary-panel');
  });
});
