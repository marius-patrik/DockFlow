import type { EditModeRegionState } from './layout-edit-forms';

/**
 * Edit mode guarantee: every region renders expanded and selectable
 * regardless of zen mode, hidden regions or collapsed state; that
 * state is a badge, never removal. Outside edit mode the persisted
 * visibility applies exactly, so exiting restores it untouched.
 */
export function resolveEditModeRegion(input: {
  editMode: boolean;
  hidden: boolean;
  collapsed: boolean;
  zen: boolean;
}): EditModeRegionState {
  if (!input.editMode) {
    return {
      rendered: !input.hidden && !input.zen,
      expanded: !input.collapsed,
      badge: null,
    };
  }
  return {
    rendered: true,
    expanded: true,
    badge: input.hidden ? 'hidden' : input.zen ? 'zen' : input.collapsed ? 'collapsed' : null,
  };
}
