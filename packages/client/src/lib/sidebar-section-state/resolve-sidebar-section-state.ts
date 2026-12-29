/**
 * Sidebar section memory (UX checklist §20 Shell): expansion, scroll
 * position and stacked-section order per workspace, persisted as the account-synced settings extra
 * `general.sidebarSectionState`. Shape:
 * `{ [workspaceId]: { expanded: { [sectionId]: boolean },
 *                      scroll: { [viewId]: number },
 *                      order: string[] } }`.
 * Parsing is fail-closed: anything malformed resolves to empty memory,
 * never a throw in the shell.
 */
export interface SidebarSectionMemory {
  expanded: Record<string, boolean>;
  scroll: Record<string, number>;
  order: string[];
}

export type SidebarSectionState = Record<string, SidebarSectionMemory>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function resolveExpanded(value: unknown): Record<string, boolean> {
  if (!isRecord(value)) return {};
  const expanded: Record<string, boolean> = {};
  for (const [section, open] of Object.entries(value)) {
    if (section && typeof open === 'boolean') expanded[section] = open;
  }
  return expanded;
}

function resolveScroll(value: unknown): Record<string, number> {
  if (!isRecord(value)) return {};
  const scroll: Record<string, number> = {};
  for (const [view, top] of Object.entries(value)) {
    if (view && typeof top === 'number' && Number.isFinite(top) && top > 0) {
      scroll[view] = Math.round(top);
    }
  }
  return scroll;
}

function resolveOrder(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const order: string[] = [];
  for (const id of value) {
    if (typeof id === 'string' && id && !order.includes(id)) order.push(id);
  }
  return order.slice(0, 32);
}

export function resolveSidebarSectionState(value: unknown): SidebarSectionState {
  if (!isRecord(value)) return {};
  const state: SidebarSectionState = {};
  for (const [workspaceId, memory] of Object.entries(value)) {
    if (!workspaceId || !isRecord(memory)) continue;
    const expanded = resolveExpanded(memory.expanded);
    const scroll = resolveScroll(memory.scroll);
    const order = resolveOrder(memory.order);
    if (Object.keys(expanded).length > 0 || Object.keys(scroll).length > 0 || order.length > 0) {
      state[workspaceId] = { expanded, scroll, order };
    }
  }
  return state;
}
