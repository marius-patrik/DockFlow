import type { DockviewApi } from 'dockview-react';
import type { PanelId } from '@/lib/layout/panel-registry';
import { panelTitle } from '@/lib/layout/panel-title';
import { api } from './set-api';

export function addPanel(
  id: PanelId,
  position?: Parameters<DockviewApi['addPanel']>[0]['position'] | undefined,
) {
  if (!api) return undefined;
  return api.addPanel({
    id,
    component: id,
    title: panelTitle(id),
    ...(position ? { position } : {}),
  });
}
