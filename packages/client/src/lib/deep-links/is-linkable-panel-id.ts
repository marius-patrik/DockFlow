import { PANEL_IDS } from '@/lib/layout/panel-ids';

/** Registered panels are the only tab targets a copy-link can name. */
export function isLinkablePanelId(panelId: string): boolean {
  return (PANEL_IDS as readonly string[]).includes(panelId);
}
