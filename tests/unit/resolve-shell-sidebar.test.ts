import { describe, expect, test } from 'bun:test';
import { resolveShellSidebar } from '@/lib/shell-sidebar/resolve-shell-sidebar';

describe('resolveShellSidebar', () => {
  test('stock: one right sidebar, shell content, no rail', () => {
    expect(resolveShellSidebar({})).toEqual({
      side: 'right',
      contentWidth: 256,
      rail: false,
      railOnWindowEdge: true,
      content: 'shell',
      expanded: true,
    });
  });

  test('activity-bar placement is the rail section of the same sidebar', () => {
    const resolved = resolveShellSidebar({
      sidebarPosition: 'left',
      sidebarWidth: 300,
      pinnedPlacement: 'activity-bar',
      activityBarSide: 'left',
    });
    expect(resolved).toMatchObject({
      side: 'left',
      contentWidth: 300,
      rail: true,
      railOnWindowEdge: true,
    });
  });

  test('rail order follows the legacy activity side within the one sidebar', () => {
    expect(
      resolveShellSidebar({
        sidebarPosition: 'right',
        pinnedPlacement: 'activity-bar',
        activityBarSide: 'left',
      }).railOnWindowEdge,
    ).toBe(false);
  });

  test('primary side/width come only from appearance.sidebar*', () => {
    // Secondary sidebar side/width are independent settings and never
    // feed the primary resolver (Patrik 2026-12-28: primary right +
    // secondary left, both open).
    expect(resolveShellSidebar({ sidebarPosition: 'right', sidebarWidth: 320 })).toMatchObject({
      side: 'right',
      contentWidth: 320,
      content: 'shell',
      expanded: true,
    });
    expect(resolveShellSidebar({ sidebarWidth: 'wide' }).contentWidth).toBe(256);
  });

  test('collapsed keeps icon column; region-hidden hides content', () => {
    expect(resolveShellSidebar({ sidebarCollapsed: true })).toMatchObject({
      content: 'shell',
      expanded: false,
    });
    expect(resolveShellSidebar({ sidebarRegionHidden: true }).content).toBe('hidden');
    expect(
      resolveShellSidebar({ sidebarRegionHidden: true, sidebarCollapsed: true }),
    ).toMatchObject({ content: 'hidden', expanded: false });
  });
});
