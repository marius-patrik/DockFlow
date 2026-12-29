import type { ToolbarAction } from '@/lib/toolbar';

/**
 * The one Panels submenu every surface shares (UX §2: every feature
 * reachable three ways): the visible View menu and the context-menu
 * View section both render this list, so a registered panel can never
 * appear in one leg and be missing from the other.
 */
export function buildPanelMenuActions(input: {
  panelIds: readonly string[];
  title: (id: string) => string;
  open: (id: string) => void;
  activeId?: string | null;
}): ToolbarAction[] {
  return input.panelIds.map((id) => ({
    id: `view.panel.${id}`,
    label: input.title(id),
    ...(input.activeId === undefined ? {} : { checked: input.activeId === id }),
    onSelect: () => input.open(id),
  }));
}
