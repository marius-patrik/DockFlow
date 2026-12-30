import type { HoverFocusDecision, WindowFocusMode } from './focus-policy';

/**
 * Decide what a pointer hover means. `hoveredPanelId` is the window
 * under the pointer, or null over empty desktop/chrome. Dragging
 * (tab drag, resize, text selection) never steals focus.
 */
export function decideHoverFocus(input: {
  mode: WindowFocusMode;
  hoveredPanelId: string | null;
  activePanelId: string | null;
  dragging?: boolean;
}): HoverFocusDecision {
  if (input.mode === 'click' || input.dragging) return { action: 'keep' };
  if (input.hoveredPanelId) {
    return input.hoveredPanelId === input.activePanelId
      ? { action: 'keep' }
      : { action: 'focus', panelId: input.hoveredPanelId };
  }
  return input.mode === 'strict' && input.activePanelId ? { action: 'clear' } : { action: 'keep' };
}
