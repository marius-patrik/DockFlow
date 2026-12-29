/**
 * Empty-state hint copy adapts to the chrome actually on screen
 * (UX checklist §11): a workspace hint may only name the sidebar when
 * a sidebar is visible (otherwise it points at the command palette),
 * and an edge-area hint only offers drag-and-drop when the area is
 * wide enough to aim at (otherwise the add-tab button). Pure.
 */

export type EmptyHintVariant = 'sidebar' | 'palette' | 'drag' | 'add-tab';

/** Below this area width (px) a drag target is not a fair instruction. */
export const DRAG_HINT_MIN_WIDTH_PX = 300;

export function emptyHintVariant(input: {
  surface: 'workspace' | 'edge';
  sidebarVisible: boolean;
  areaWidthPx: number;
}): EmptyHintVariant {
  if (input.surface === 'edge')
    return input.areaWidthPx >= DRAG_HINT_MIN_WIDTH_PX ? 'drag' : 'add-tab';
  return input.sidebarVisible ? 'sidebar' : 'palette';
}
