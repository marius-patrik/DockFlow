import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { requestClosePanelById } from './request-close-panel-by-id';
import { api } from './set-api';

export function closeActivePanel() {
  const active = api?.activePanel;
  if (!active) return;
  fireAndForget('close active panel', requestClosePanelById(active.id));
}
