import { PANEL_IDS, type PanelId } from '@/lib/layout/panel-ids';

/**
 * The one panel catalogue every discovery surface enumerates (UX §2:
 * every feature reachable three ways — visible UI, command palette,
 * context menu). The tab-group "+" menu (visible), the command
 * palette panel items and the context menu View → Panels submenu all
 * map this list, so registering a panel makes it reachable all three
 * ways in the same change; `featureReachabilityOrphans` audits it.
 */
export function panelCatalogueIds(): PanelId[] {
  return [...PANEL_IDS];
}
