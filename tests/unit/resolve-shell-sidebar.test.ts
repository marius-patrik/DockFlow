import { describe, expect, test } from 'bun:test';
import { resolveShellSidebar } from '@/lib/shell-sidebar/resolve-shell-sidebar';

describe('resolveShellSidebar', () => {
  test('stock: primary right, secondary left, shell content, no rail', () => {
    expect(resolveShellSidebar({})).toEqual({
      side: 'right',
      contentWidth: 256,
      rail: false,
      railOnWindowEdge: true,
      content: 'shell',
      expanded: true,
      collapsedHidden: false,
      secondarySide: 'left',
      secondaryContentWidth: 280,
      secondaryOpen: false,
    });
  });

  test('activity-bar placement is the rail section of the primary sidebar', () => {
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

  test('rail order follows the activity side within the primary sidebar', () => {
    expect(
      resolveShellSidebar({
        sidebarPosition: 'right',
        pinnedPlacement: 'activity-bar',
        activityBarSide: 'left',
      }).railOnWindowEdge,
    ).toBe(false);
  });

  // Regression (Patrik 2026-12-28): secondary set to left, primary to
  // right — opening the secondary opened it on the right and closed
  // the primary. The secondary is independent: own side/width, and
  // the primary stays open with its shell content.
  test('secondary left + primary right: both show, primary stays open', () => {
    const resolved = resolveShellSidebar({
      sidebarPosition: 'right',
      sidebarWidth: 320,
      secondarySidebarOpen: true,
      secondarySidebarSide: 'left',
      secondarySidebarWidth: 280,
    });
    expect(resolved).toMatchObject({
      side: 'right',
      contentWidth: 320,
      content: 'shell',
      expanded: true,
      secondarySide: 'left',
      secondaryContentWidth: 280,
      secondaryOpen: true,
    });
  });

  test('secondary side/width never move or resize the primary', () => {
    for (const secondarySidebarSide of ['left', 'right'] as const) {
      const resolved = resolveShellSidebar({
        sidebarPosition: 'right',
        sidebarWidth: 256,
        secondarySidebarOpen: true,
        secondarySidebarSide,
        secondarySidebarWidth: 400,
      });
      expect(resolved.side).toBe('right');
      expect(resolved.contentWidth).toBe(256);
      expect(resolved.content).toBe('shell');
      expect(resolved.expanded).toBe(true);
      expect(resolved.secondarySide).toBe(secondarySidebarSide);
      expect(resolved.secondaryContentWidth).toBe(400);
    }
    expect(resolveShellSidebar({ sidebarWidth: 'wide', secondarySidebarWidth: -1 })).toMatchObject({
      contentWidth: 256,
      secondaryContentWidth: 280,
    });
  });

  test('collapsed hides completely by default; icons mode keeps icon column; disabled secondary stays closed', () => {
    expect(resolveShellSidebar({ sidebarCollapsed: true })).toMatchObject({
      content: 'shell',
      expanded: false,
      collapsedHidden: true,
    });
    expect(
      resolveShellSidebar({ sidebarCollapsed: true, sidebarCollapseMode: 'icons' }),
    ).toMatchObject({ expanded: false, collapsedHidden: false });
    expect(resolveShellSidebar({ sidebarCollapseMode: 'hidden' }).collapsedHidden).toBe(false);
    expect(resolveShellSidebar({ sidebarRegionHidden: true }).content).toBe('hidden');
    expect(
      resolveShellSidebar({ secondarySidebarOpen: true, secondarySidebarEnabled: false }),
    ).toMatchObject({ content: 'shell', secondaryOpen: false });
  });
});
