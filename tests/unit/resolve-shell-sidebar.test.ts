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
      collapsedHidden: false,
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

  test('secondary tabs swap into the same slot at the canonical side/width', () => {
    const resolved = resolveShellSidebar({
      sidebarPosition: 'right',
      sidebarWidth: 320,
      sidebarCollapsed: true,
      secondarySidebarOpen: true,
      legacySecondarySide: 'left',
      legacySecondaryWidth: 280,
    });
    expect(resolved).toMatchObject({
      side: 'right',
      contentWidth: 320,
      content: 'tabs',
      expanded: true,
    });
  });

  test('legacy secondary side/width are fallbacks only', () => {
    expect(
      resolveShellSidebar({ legacySecondarySide: 'left', legacySecondaryWidth: 280 }),
    ).toMatchObject({ side: 'left', contentWidth: 280 });
    expect(
      resolveShellSidebar({ sidebarWidth: 'wide', legacySecondaryWidth: -1 }).contentWidth,
    ).toBe(256);
  });

  test('collapsed hides completely by default; icons mode keeps icon column', () => {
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
      resolveShellSidebar({ secondarySidebarOpen: true, secondarySidebarEnabled: false }).content,
    ).toBe('shell');
  });
});
