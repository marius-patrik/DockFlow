import { describe, expect, test } from 'bun:test';
import { resolveChevronAction } from '@/lib/shell-sidebar/resolve-chevron-action';
import { resolveShellSidebar } from '@/lib/shell-sidebar/resolve-shell-sidebar';

// TODO row 9: sidebar behaviour — collapse modes are adjustable
// (hidden completely, or icon rail) and chevrons are decorative only
// unless an action is explicitly assigned.
describe('resolveChevronAction', () => {
  test('a chevron with no assigned action is decorative', () => {
    expect(resolveChevronAction(undefined)).toBe('none');
    expect(resolveChevronAction(null)).toBe('none');
    expect(resolveChevronAction('none')).toBe('none');
  });

  test('legacy or unknown actions resolve to decorative, never a toggle', () => {
    for (const action of ['toggle', 'collapse', 'sidebar', '', 42, true, {}]) {
      expect(resolveChevronAction(action)).toBe('none');
    }
  });

  test('explicitly assigned toggle actions are honoured exactly', () => {
    expect(resolveChevronAction('toggle-sidebar')).toBe('toggle-sidebar');
    expect(resolveChevronAction('toggle-secondary-sidebar')).toBe('toggle-secondary-sidebar');
    expect(resolveChevronAction('toggle-secondary-panel')).toBe('toggle-secondary-panel');
  });
});

describe('sidebar collapse modes (row 9)', () => {
  test('collapsed in hidden mode renders nothing; icons mode keeps the rail', () => {
    expect(
      resolveShellSidebar({ sidebarCollapsed: true, sidebarCollapseMode: 'hidden' }),
    ).toMatchObject({ expanded: false, collapsedHidden: true });
    expect(
      resolveShellSidebar({ sidebarCollapsed: true, sidebarCollapseMode: 'icons' }),
    ).toMatchObject({ expanded: false, collapsedHidden: false });
    expect(resolveShellSidebar({ sidebarCollapseMode: 'icons' })).toMatchObject({
      expanded: true,
      collapsedHidden: false,
    });
  });
});
