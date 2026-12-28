import {
  resolveSidebarSectionState,
  type SidebarSectionState,
} from './resolve-sidebar-section-state';

/** Workspaces remembered; the least recently touched fall off. */
export const SIDEBAR_SECTION_WORKSPACE_CAP = 24;

export interface SidebarSectionPatch {
  expanded?: Record<string, boolean>;
  scroll?: Record<string, number>;
  order?: string[];
}

/**
 * Merge one workspace's expansion/scroll/order patch into the stored memory.
 * The touched workspace moves to the most-recent end, so the cap prunes
 * stale workspaces first. A patch that changes nothing returns the
 * resolved current state, so callers can skip the settings write.
 */
export function updateSidebarSectionState(
  current: unknown,
  workspaceId: string,
  patch: SidebarSectionPatch,
): SidebarSectionState {
  const state = resolveSidebarSectionState(current);
  if (!workspaceId) return state;
  const memory = state[workspaceId] ?? { expanded: {}, scroll: {}, order: [] };
  const next: SidebarSectionState = { ...state };
  delete next[workspaceId];
  next[workspaceId] = {
    expanded: { ...memory.expanded, ...patch.expanded },
    scroll: { ...memory.scroll },
    order: patch.order ? [...new Set(patch.order.filter(Boolean))].slice(0, 32) : [...memory.order],
  };
  for (const [view, top] of Object.entries(patch.scroll ?? {})) {
    if (Number.isFinite(top) && top > 0) next[workspaceId].scroll[view] = Math.round(top);
    else delete next[workspaceId].scroll[view];
  }
  const ids = Object.keys(next);
  for (const stale of ids.slice(0, Math.max(0, ids.length - SIDEBAR_SECTION_WORKSPACE_CAP))) {
    delete next[stale];
  }
  return next;
}
