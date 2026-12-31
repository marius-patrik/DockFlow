import { api } from './set-api';

export function stackingKeyForPanel(panelId: string): string | null {
  const panel = api?.getPanel(panelId);
  if (!panel || panel.api.location.type !== 'floating') return null;
  return panel.group.panels[0]?.id ?? null;
}
